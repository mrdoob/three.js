import { EPSILON, Fn, If, abs, clamp, convertToTexture, dFdx, dFdy, dot, exp, float, floor, fwidth, getViewPosition, ivec2, luminance, max, min, mix, nodeObject, normalize, outputStruct, passTexture, screenCoordinate, select, smoothstep, sqrt, struct, texture, textureLoad, uniform, unpackRGBToNormal, uv, vec2, vec3, vec4, velocity, context, OnBeforeRenderPipeline, OnAfterRenderPipeline, isBackgroundDepth, safeClamp } from 'three/tsl';
import { HalfFloatType, Matrix4, RedFormat, NodeMaterial, NodeUpdateType, QuadMesh, RenderTarget, RendererUtils, Node, Vector2 } from 'three/webgpu';
import { Reprojection } from '../../utils/Reprojection.js';
import { ENV_RAY_LENGTH, ENV_RAY_LENGTH_THRESHOLD } from '../utils/SpecularHelpers.js';

// Reprojection helpers

/**
 * Maps a resolve (screen) texel to the corresponding beauty-input texel when resolutions differ.
 *
 * @tsl
 */
const beautyTexelFromScreen = Fn( ( [ screenTexel, beautySize, resolveSize ] ) => {

	return ivec2( floor( vec2( screenTexel ).mul( beautySize ).div( resolveSize ) ) );

}, { screenTexel: 'ivec2', beautySize: 'vec2', resolveSize: 'vec2', return: 'ivec2' } );

/**
 * Projects a world-space position into previous-frame UV coordinates.
 *
 * @tsl
 */
const projectWorldToUV = Fn( ( [ worldPos, previousViewMatrix, previousProjectionMatrix ] ) => {

	const resultUV = vec2( - 1 ).toVar();
	const viewSpace = previousViewMatrix.mul( vec4( worldPos, 1.0 ) );
	const clipSpace = previousProjectionMatrix.mul( viewSpace ).toVar();
	const clipW = clipSpace.w.toVar();

	If( abs( clipW ).greaterThan( float( 1e-5 ) ), () => {

		const ndc = clipSpace.xyz.div( clipW );
		resultUV.assign( ndc.xy.mul( 0.5 ).add( 0.5 ) );
		resultUV.y.assign( resultUV.y.oneMinus() );

	} );

	return resultUV;

}, { worldPos: 'vec3', previousViewMatrix: 'mat4', previousProjectionMatrix: 'mat4', return: 'vec2' } );

// YCoCg variance clipping

/**
 * @param {Node<vec3>} c
 * @returns {Node<vec3>}
 */
const rgbToYCoCg = ( c ) => vec3(
	dot( c, vec3( 0.25, 0.5, 0.25 ) ),
	dot( c, vec3( 0.5, 0.0, - 0.5 ) ),
	dot( c, vec3( - 0.25, 0.5, - 0.25 ) )
);

/**
 * @param {Node<vec3>} c
 * @returns {Node<vec3>}
 */
const ycocgToRGB = ( c ) => vec3(
	c.x.add( c.y ).sub( c.z ),
	c.x.add( c.z ),
	c.x.sub( c.y ).sub( c.z )
);

const VARIANCE_CLIP_LUMA_SCALE = 10;

/**
 * Inverse-luminance compression for HDR variance clipping (Karis-style).
 * Bright samples contribute less to neighbourhood moments so sun pixels do not
 * inflate the YCoCg AABB and cause aggressive clipping flicker.
 *
 * @param {Node<vec3>} rgb
 * @param {Node<float>} flickerSuppression
 * @returns {Node<vec3>}
 */
const dampenForVarianceClip = ( rgb, flickerSuppression ) => {

	const scale = luminance( rgb ).mul( flickerSuppression ).mul( VARIANCE_CLIP_LUMA_SCALE ).add( 1 );
	return rgb.div( scale );

};

/**
 * Clips the history sample to the neighbourhood AABB by projecting it toward the box centre.
 * Reference: https://github.com/playdeadgames/temporal
 *
 * @tsl
 */
const clipToAABB = Fn( ( [ history, boxMin, boxMax ] ) => {

	const pClip = boxMax.add( boxMin ).mul( 0.5 );
	const eClip = boxMax.sub( boxMin ).mul( 0.5 ).add( 1e-7 );
	const vClip = history.sub( pClip );
	const vUnit = vClip.div( eClip );
	const absUnit = vUnit.abs();
	const maxUnit = max( absUnit.x, absUnit.y, absUnit.z );

	return maxUnit.greaterThan( 1 ).select( pClip.add( vClip.div( maxUnit ) ), history );

}, { history: 'vec3', boxMin: 'vec3', boxMax: 'vec3', return: 'vec3' } );

const neighborhoodStruct = struct( {
	mean: 'vec3',
	stdColor: 'vec3',
	meanCoverage: 'float',
	stdCoverage: 'float',
	rayLength: 'float',
	envProbability: 'float',
	stdDevRayLength: 'float'
} );

/**
 * Single 3×3 neighbourhood pass: the beauty buffer feeds the YCoCg variance-clipping box (colour),
 * the hit distance texture the SSR ray-length statistics.
 *
 * Sampling is done on the beauty-texel grid (`beautyTexel + offset`), so the taps are distinct
 * source texels even when the beauty buffer is lower resolution than the resolve pass (upscaling).
 *
 * @tsl
 */
const collectNeighborhood = Fn( ( [ beautyTexture, beautyTexel, inputColor, flickerSuppression, hitDistanceTexture ] ) => {

	const offsets = [
		[ - 1, - 1 ],
		[ - 1, 1 ],
		[ 1, - 1 ],
		[ 1, 1 ],
		[ 1, 0 ],
		[ 0, - 1 ],
		[ 0, 1 ],
		[ - 1, 0 ],
	];

	// Colour moments (YCoCg) — centre reuses the already-fetched inputColor.
	const center = rgbToYCoCg( dampenForVarianceClip( inputColor.rgb, flickerSuppression ) );
	const moment1 = center.toVar();
	const moment2 = center.pow2().toVar();
	const coverage1 = inputColor.a.toVar();
	const coverage2 = inputColor.a.pow2().toVar();

	// Ray-length statistics (Welford) over screen-space hits only.
	const rayLengthSum = float( 0 ).toVar();
	const rayLengthCount = float( 0 ).toVar();
	const meanRayLength = float( 0 ).toVar();
	const m2RayLength = float( 0 ).toVar();

	const accumulateRayLength = ( x, y ) => {

		if ( hitDistanceTexture === null ) return;

		const rayLength = textureLoad( hitDistanceTexture, beautyTexel.add( ivec2( x, y ) ) ).r.max( 0 ).toConst();

		If( rayLength.lessThan( ENV_RAY_LENGTH_THRESHOLD ), () => {

			rayLengthSum.addAssign( rayLength );
			rayLengthCount.addAssign( 1 );

			const delta = rayLength.sub( meanRayLength ).toVar();
			meanRayLength.addAssign( delta.div( rayLengthCount ) );
			m2RayLength.addAssign( delta.mul( rayLength.sub( meanRayLength ) ) );

		} );

	};

	accumulateRayLength( 0, 0 );

	for ( const [ x, y ] of offsets ) {

		const neighbor = safeClamp( textureLoad( beautyTexture, beautyTexel.add( ivec2( x, y ) ) ) ).toVar();

		const c = rgbToYCoCg( dampenForVarianceClip( neighbor.rgb, flickerSuppression ) );
		moment1.addAssign( c );
		moment2.addAssign( c.pow2() );
		coverage1.addAssign( neighbor.a );
		coverage2.addAssign( neighbor.a.pow2() );

		accumulateRayLength( x, y );

	}

	const N = float( offsets.length + 1 );
	const mean = moment1.div( N );
	const stdColor = moment2.div( N ).sub( mean.pow2() ).max( 0 ).sqrt();
	const meanCoverage = coverage1.div( N );
	const stdCoverage = coverage2.div( N ).sub( meanCoverage.pow2() ).max( 0 ).sqrt();

	// Continuous environment probability: fraction of the 3×3 neighbourhood that missed in screen space
	// and fell back to env (0 = all hits, 1 = all env), for smooth reflection/environment transitions.
	const envProbability = rayLengthCount.div( float( 9 ) ).oneMinus();
	const rayLength = rayLengthCount.lessThan( 0.5 ).select( float( ENV_RAY_LENGTH ), rayLengthSum.div( max( rayLengthCount, float( 1e-4 ) ) ) );
	const stdDevRayLength = sqrt( m2RayLength.div( max( rayLengthCount, float( 1.0 ) ) ) ).max( 1e-3 );

	return neighborhoodStruct( mean, stdColor, meanCoverage, stdCoverage, rayLength, envProbability, stdDevRayLength );

} );

/**
 * Variance clipping in YCoCg space (Salvi, GDC 2016). Uses the colour moments gathered by
 * {@link collectNeighborhood}; `gamma` widens the AABB and is kept out of the gather so the
 * neighbourhood pass stays independent of the per-pixel motion factor.
 *
 * @tsl
 */
const applyVarianceClipping = Fn( ( [ historyColor, mean, stdColor, gamma, flickerSuppression ] ) => {

	const stddev = stdColor.mul( gamma );
	const boxMin = mean.sub( stddev );
	const boxMax = mean.add( stddev );

	const historyRGB = historyColor.rgb.toVar();
	const historyScale = luminance( historyRGB ).mul( flickerSuppression ).mul( VARIANCE_CLIP_LUMA_SCALE ).add( 1 );
	const clipped = clipToAABB( rgbToYCoCg( historyRGB.div( historyScale ) ), boxMin, boxMax );

	return ycocgToRGB( clipped ).mul( historyScale );

} );

// History sampling

const bilinearTapStruct = struct( { color: 'vec4', frameWeight: 'float', weight: 'float', confidence: 'float' } );
const resolveStruct = struct( { color: 'vec4', frameWeight: 'float' } );
const historyResultStruct = struct( { color: 'vec4', frameWeight: 'float', tapConfidence: 'float', minConfidence: 'float' } );

/**
 * Single bilinear history tap with plane-distance and normal confidence.
 *
 * @tsl
 */
const createSampleBilinearTap = ( normalDecode ) => Fn( ( [
	historyTexture,
	historyFrameWeightTexture,
	previousDepthNode,
	previousNormalNode,
	resolution,
	previousProjectionMatrixInverse,
	previousCameraWorldMatrix,
	previousCameraViewMatrix,
	tapCoord,
	bilinearWeight,
	worldPosition,
	worldNormal
] ) => {

	const color = safeClamp( textureLoad( historyTexture, tapCoord ) );
	const frameWeight = textureLoad( historyFrameWeightTexture, tapCoord ).r;
	const reprojDepth = textureLoad( previousDepthNode, tapCoord ).r;
	const reprojViewPos = getViewPosition( vec2( tapCoord ).add( 0.5 ).div( resolution ), reprojDepth, previousProjectionMatrixInverse );
	const reprojWorldPos = previousCameraWorldMatrix.mul( vec4( reprojViewPos, 1.0 ) ).xyz;
	const reprojWorldNorm = normalDecode( textureLoad( previousNormalNode, tapCoord ) ).transformNormalByInverseViewMatrix( previousCameraViewMatrix );

	const planeDiff = abs( dot( reprojWorldPos.sub( worldPosition ), worldNormal ) ).toVar();
	planeDiff.divAssign( abs( reprojViewPos.z ) );
	const normalConfidence = smoothstep( 0.95, 0.999, reprojWorldNorm.dot( worldNormal ) );
	const confidence = smoothstep( 0, 0.01, planeDiff ).oneMinus().mul( normalConfidence );
	const weight = bilinearWeight.mul( confidence );

	return bilinearTapStruct( color.mul( weight ), frameWeight.mul( weight ), weight, confidence );

} );

/**
 * @param {Object} ctx - Shared {@link sampleBilinearTap} inputs plus `reprojICoord`.
 * @param {Node<ivec2>} tapOffset
 * @param {Node<float>} bilinearWeight
 */
function bilinearHistoryTap( ctx, tapOffset, bilinearWeight ) {

	return ctx.sampleBilinearTap(
		ctx.historyTexture,
		ctx.historyFrameWeightTexture,
		ctx.previousDepthNode,
		ctx.previousNormalNode,
		ctx.resolution,
		ctx.previousProjectionMatrixInverse,
		ctx.previousCameraWorldMatrix,
		ctx.previousCameraViewMatrix,
		ctx.reprojICoord.add( tapOffset ),
		bilinearWeight,
		ctx.worldPosition,
		ctx.worldNormal
	);

}

/**
 * Geometrically-weighted 4-tap bilinear history sample.
 *
 * @tsl
 */
const createSampleHistory4Tap = ( normalDecode ) => Fn( ( [
	historyTexture,
	historyFrameWeightTexture,
	previousDepthNode,
	previousNormalNode,
	resolution,
	previousProjectionMatrixInverse,
	previousCameraWorldMatrix,
	previousCameraViewMatrix,
	reprojUV,
	worldPosition,
	worldNormal,
	inputColor
] ) => {

	const sampleBilinearTap = createSampleBilinearTap( normalDecode );

	const reprojPixelCoord = reprojUV.mul( resolution ).sub( 0.5 ).toVar();
	const reprojICoord = ivec2( floor( reprojPixelCoord ) );
	const fCoord = reprojPixelCoord.fract();

	const fx = fCoord.x;
	const fy = fCoord.y;
	const f00 = float( 1 ).sub( fx ).mul( float( 1 ).sub( fy ) );
	const f10 = fx.mul( float( 1 ).sub( fy ) );
	const f01 = float( 1 ).sub( fx ).mul( fy );
	const f11 = fx.mul( fy );

	const tapCtx = {
		sampleBilinearTap,
		historyTexture,
		historyFrameWeightTexture,
		previousDepthNode,
		previousNormalNode,
		resolution,
		previousProjectionMatrixInverse,
		previousCameraWorldMatrix,
		previousCameraViewMatrix,
		reprojICoord,
		worldPosition,
		worldNormal
	};

	const tap00 = bilinearHistoryTap( tapCtx, ivec2( 0, 0 ), f00 );
	const tap10 = bilinearHistoryTap( tapCtx, ivec2( 1, 0 ), f10 );
	const tap01 = bilinearHistoryTap( tapCtx, ivec2( 0, 1 ), f01 );
	const tap11 = bilinearHistoryTap( tapCtx, ivec2( 1, 1 ), f11 );

	const colorSum = tap00.get( 'color' ).add( tap10.get( 'color' ) ).add( tap01.get( 'color' ) ).add( tap11.get( 'color' ) );
	const frameWeightSum = tap00.get( 'frameWeight' ).add( tap10.get( 'frameWeight' ) ).add( tap01.get( 'frameWeight' ) ).add( tap11.get( 'frameWeight' ) );
	const weightSum = tap00.get( 'weight' ).add( tap10.get( 'weight' ) ).add( tap01.get( 'weight' ) ).add( tap11.get( 'weight' ) );
	const maxConf = max( max( tap00.get( 'confidence' ), tap10.get( 'confidence' ) ), max( tap01.get( 'confidence' ), tap11.get( 'confidence' ) ) );
	const minConf = min( min( tap00.get( 'confidence' ), tap10.get( 'confidence' ) ), min( tap01.get( 'confidence' ), tap11.get( 'confidence' ) ) );

	const valid = weightSum.greaterThan( 0.01 );

	return historyResultStruct(
		select( valid, colorSum.div( weightSum ), inputColor ),
		select( valid, frameWeightSum.div( weightSum ), float( 1 ) ),
		maxConf,
		minConf
	);

} );

// Diffuse reprojection

/**
 * Reprojection-stretch confidence — detects history magnification (surface stretching).
 *
 * Differentiates the per-pixel history UV with hardware screen-space derivatives to form the
 * reprojection Jacobian `J = ∂(historyPixel)/∂(screenPixel)`, then returns its **minimum
 * singular value**, clamped to `[0,1]`.
 *
 * `σ_min < 1` means the most-stretched axis magnifies history — a few history pixels are smeared
 * over many current pixels (e.g. a surface seen at grazing in the previous frame, face-on now), so
 * history is undersampled and its confidence should be reduced. `σ_min ≥ 1` (history minified) is
 * safe and clamps to 1. Using the minimum singular value rather than the Jacobian determinant
 * catches anisotropic 1-D stretch that an area-only measure would smear out.
 *
 * Works for any reprojection (surface-velocity or parallax hit-point) since it differentiates the
 * final history UV, so the same factor applies to both the diffuse and specular paths.
 *
 * @tsl
 */
const reprojectionStretchConfidence = Fn( ( [ historyUV, resolution ] ) => {

	// Jacobian columns in pixels: how the history sample position moves per screen pixel.
	const jx = dFdx( historyUV ).mul( resolution ).toVar();
	const jy = dFdy( historyUV ).mul( resolution ).toVar();

	// Singular values of the 2×2 J are sqrt( eigenvalues of JᵀJ ), with
	// trace( JᵀJ ) = ‖J‖²_F and det( JᵀJ ) = det( J )².
	const det = jx.x.mul( jy.y ).sub( jx.y.mul( jy.x ) );
	const fro2 = dot( jx, jx ).add( dot( jy, jy ) );
	const disc = fro2.mul( fro2 ).mul( 0.25 ).sub( det.mul( det ) ).max( 0 ).sqrt();
	const sigMin = fro2.mul( 0.5 ).sub( disc ).max( 0 ).sqrt();

	return sigMin.saturate();

}, { historyUV: 'vec2', resolution: 'vec2', return: 'float' } );

// Specular reprojection

/**
 * Parallax-corrected hit-point reprojection into previous-frame UVs.
 *
 * @tsl
 */
const reprojectHitPoint = Fn( ( [
	rayOrig,
	rayLength,
	cameraWorldPosition,
	previousViewMatrix,
	previousProjectionMatrix
] ) => {

	const cameraRay = normalize( rayOrig.sub( cameraWorldPosition ) ).toVar();
	const parallaxHitPoint = rayOrig.add( cameraRay.mul( rayLength ) );

	return projectWorldToUV( parallaxHitPoint, previousViewMatrix, previousProjectionMatrix );

}, {
	rayOrig: 'vec3',
	rayLength: 'float',
	cameraWorldPosition: 'vec3',
	previousViewMatrix: 'mat4',
	previousProjectionMatrix: 'mat4',
	return: 'vec2'
} );

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();

let _rendererState;

const DEFAULT_MAX_VELOCITY_LENGTH = 128;
const VARIANCE_GAMMA_MIN = 0.5;
const VARIANCE_GAMMA_MAX = 1;

/**
 * @typedef {'diffuse' | 'specular'} TemporalReprojectMode
 */

/**
 * @typedef {Object} TemporalReprojectNodeOptions
 * @property {TemporalReprojectMode} [mode='diffuse'] - `diffuse` for SSGI/scene colour; `specular` for SSR reflections.
 * @property {boolean} [hitPointReprojection] - Parallax hit-point reprojection (specular mode only). Defaults to `true` in specular mode.
 * @property {boolean} [accumulate=false] - When `true`, history is stored in this pass (classic temporal resolve). When `false`,
 * use {@link TemporalReprojectNode#setHistoryTexture} to read history from another pass (e.g. denoise output).
 * @property {Function} [normalDecode] - Decodes a sample of the normal texture into a unit view-space normal. Defaults to {@link unpackRGBToNormal}.
 * @property {?TextureNode} [hitDistance=null] - Hit distance of the input at its resolution for the hit-point reprojection (specular mode only), e.g. {@link SSRNode#getHitDistanceNode}.
 */

/**
 * Temporal reprojection pass for denoising screen-space effects (SSGI, SSR, etc.).
 *
 * Both modes share geometrically-weighted 4-tap bilinear history sampling and YCoCg variance clipping.
 * Surface velocity reprojection is always sampled first. Specular mode then blends in
 * hit-point parallax history on top of that surface result.
 * Diffuse mode applies velocity-field divergence to detect surface stretching.
 *
 * Unlike jitter-based TAA/TAAU, this node does not apply camera sub-pixel jitter — it only
 * reprojects and accumulates history using motion vectors.
 *
 * References:
 * - {@link https://alextardif.com/TAA.html}
 * - {@link https://www.elopezr.com/temporal-aa-and-the-quest-for-the-holy-trail/}
 *
 * @augments Node
 * @three_import import { temporalReproject } from 'three/addons/tsl/display/TemporalReprojectNode.js';
 */
class TemporalReprojectNode extends Node {

	static get type() {

		return 'TemporalReprojectNode';

	}

	/**
	 * @param {TextureNode} beautyNode
	 * @param {TextureNode} depthNode
	 * @param {TextureNode} normalNode
	 * @param {TextureNode} velocityNode
	 * @param {Camera} camera
	 * @param {TemporalReprojectNodeOptions} [options]
	 */
	constructor( beautyNode, depthNode, normalNode, velocityNode, camera, options = {} ) {

		super( 'vec4' );

		const {
			mode = 'diffuse',
			hitPointReprojection = mode === 'specular',
			accumulate = false,
			normalDecode = ( value ) => unpackRGBToNormal( value.rgb ),
			hitDistance = null
		} = options;

		if ( mode !== 'specular' && mode !== 'diffuse' ) {

			throw new Error( 'TemporalReprojectNode: `mode` must be `diffuse` or `specular`.' );

		}

		this.isTemporalReprojectNode = true;
		this.updateBeforeType = NodeUpdateType.FRAME;

		this.beautyNode = beautyNode;
		this.depthNode = depthNode;
		this.normalNode = normalNode;
		this.normalDecode = normalDecode;
		this.velocityNode = velocityNode;
		this.hitDistanceNode = hitDistance;
		this.camera = camera;

		/**
		 * @type {TemporalReprojectMode}
		 */
		this.mode = mode;

		/**
		 * When `true`, resolve output is copied into the internal history buffer each frame.
		 * When `false`, history is supplied externally via {@link TemporalReprojectNode#setHistoryTexture}.
		 *
		 * @type {boolean}
		 */
		this.accumulate = accumulate;

		this.maxVelocityLength = DEFAULT_MAX_VELOCITY_LENGTH;

		this._resolution = uniform( new Vector2() );

		this._reprojection = new Reprojection( depthNode, velocityNode, camera );
		this._reprojection.previousDepthNode.value.name = 'Temporal Reproject / Previous Depth';

		this.maxFrames = uniform( 32 );
		this.hitPointReprojection = uniform( hitPointReprojection, 'bool' );
		this.clampIntensity = uniform( 1 );
		this.flickerSuppression = uniform( 1 );

		// RGB is the signal premultiplied by its coverage in alpha, the second texture holds the frame weight (1 / frame count)

		this._historyRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: 2 } );
		this._historyRenderTarget.textures[ 0 ].name = 'Temporal Reproject / History';
		this._historyRenderTarget.textures[ 1 ].name = 'Temporal Reproject / History Frame Weight';
		this._historyRenderTarget.textures[ 1 ].format = RedFormat;
		this._historyTextureNode = texture( this._historyRenderTarget.textures[ 0 ] );
		this._historyFrameWeightNode = texture( this._historyRenderTarget.textures[ 1 ] );

		this._resolveRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, type: HalfFloatType, count: 2 } );
		this._resolveRenderTarget.textures[ 0 ].name = 'Temporal Reproject / Resolve';
		this._resolveRenderTarget.textures[ 1 ].name = 'Temporal Reproject / Frame Weight';
		this._resolveRenderTarget.textures[ 1 ].format = RedFormat;

		this._resolveMaterial = new NodeMaterial();
		this._resolveMaterial.name = 'TemporalReproject.resolve';

		this._seedMaterial = new NodeMaterial();
		this._seedMaterial.name = 'TemporalReproject.seed';

		this._textureNode = passTexture( this, this._resolveRenderTarget.textures[ 0 ] );
		this._frameWeightNode = passTexture( this, this._resolveRenderTarget.textures[ 1 ] );

		this._originalProjectionMatrix = new Matrix4();

		this._previousNormalTexture = normalNode.value.clone();
		this._previousNormalNode = texture( this._previousNormalTexture );

		this._needsPostProcessingSync = false;
		this._externalHistoryRenderTarget = null;

		this._syncHistoryTextureBinding();

	}

	getTextureNode() {

		return this._textureNode;

	}

	/**
	 * Returns the frame weight of the resolved history, `1 / frame count`.
	 *
	 * @return {PassTextureNode} The frame weight.
	 */
	getFrameWeightNode() {

		return this._frameWeightNode;

	}

	setSize( width, height ) {

		if ( width === null || height === null ) return;

		this._historyRenderTarget.setSize( width, height );
		this._resolveRenderTarget.setSize( width, height );

		this._resolution.value.set( width, height );

	}

	setViewOffset() {

		this._originalProjectionMatrix.copy( this.camera.projectionMatrix );
		velocity.setProjectionMatrix( this._originalProjectionMatrix );

	}

	clearViewOffset() {

		velocity.setProjectionMatrix( null );

	}

	updateBefore( frame ) {

		const { renderer } = frame;

		const drawingBufferSize = renderer.getDrawingBufferSize( _size );
		const width = drawingBufferSize.width;
		const height = drawingBufferSize.height;

		if ( this._needsPostProcessingSync === true ) {

			this.setViewOffset();
			this._needsPostProcessingSync = false;

		}

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		const needsRestart = this._reprojection.needsHistoryReset() ||
			this._historyRenderTarget.width !== width || this._historyRenderTarget.height !== height;
		this.setSize( width, height );

		let historySwappedForRestart = false;

		if ( needsRestart === true ) {

			this._previousNormalTexture.dispose();
			this._previousNormalTexture = this.normalNode.value.clone();
			this._previousNormalNode.value = this._previousNormalTexture;

			// External history (e.g. denoise feedback) is incompatible after a restart — use
			// freshly seeded internal history for this frame instead.
			if ( this.accumulate === false && this._externalHistoryRenderTarget !== null ) {

				this._historyTextureNode.value = this._historyRenderTarget.textures[ 0 ];
				this._historyFrameWeightNode.value = this._historyRenderTarget.textures[ 1 ];
				historySwappedForRestart = true;

			}

			renderer.setRenderTarget( this._historyRenderTarget );
			_quadMesh.material = this._seedMaterial;
			_quadMesh.name = 'Temporal Reproject / Seed';
			_quadMesh.render( renderer );
			renderer.setRenderTarget( null );

		}

		renderer.setRenderTarget( this._resolveRenderTarget );

		_quadMesh.material = this._resolveMaterial;
		_quadMesh.name = 'Temporal Reproject';
		_quadMesh.render( renderer );
		renderer.setRenderTarget( null );

		if ( historySwappedForRestart === true ) {

			this._syncHistoryTextureBinding();

		} else if ( this.accumulate === true ) {

			renderer.copyTextureToTexture( this._resolveRenderTarget.textures[ 0 ], this._historyRenderTarget.textures[ 0 ] );
			renderer.copyTextureToTexture( this._resolveRenderTarget.textures[ 1 ], this._historyRenderTarget.textures[ 1 ] );

		}

		// store the depth, camera matrices and normals for the next frame

		this._reprojection.update( renderer );
		renderer.copyTextureToTexture( this.normalNode.value, this._previousNormalTexture );

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	setup( builder ) {

		// Ensures the pass providing the depth updates before this node.

		this.depthNode.build( builder );

		const sharedContext = context( builder.getSharedContext() );

		if ( builder.renderPipeline && ! builder.context.renderPipelineState.viewOffsetOwner ) {

			builder.context.renderPipelineState.viewOffsetOwner = this;

			this._needsPostProcessingSync = true;

			OnBeforeRenderPipeline( () => {

				this.setViewOffset();

			} );

			OnAfterRenderPipeline( () => {

				this.clearViewOffset();

			} );

		}

		this._resolveMaterial.contextNode = sharedContext;
		this._resolveMaterial.fragmentNode = this._buildResolve();
		this._resolveMaterial.needsUpdate = true;

		this._buildSeed( sharedContext );

		return this._textureNode;

	}

	_buildSeed( sharedContext ) {

		const seed = Fn( () => {

			const screenTexel = ivec2( floor( screenCoordinate.xy.sub( 0.5 ) ) );
			const beautySize = this.beautyNode.size();
			const beautyTexel = beautyTexelFromScreen( screenTexel, beautySize, this._resolution );

			return safeClamp( textureLoad( this.beautyNode, beautyTexel ) );

		} );

		this._seedMaterial.contextNode = sharedContext;
		this._seedMaterial.fragmentNode = outputStruct( seed(), float( 1 ) );
		this._seedMaterial.needsUpdate = true;

	}

	_buildResolve() {

		const isSpecular = this.mode === 'specular';
		const reprojection = this._reprojection;
		const sampleHistory4Tap = createSampleHistory4Tap( this.normalDecode );

		const resolve = Fn( () => {

			const uvNode = uv();

			const screenTexel = ivec2( floor( screenCoordinate.xy.sub( 0.5 ) ) );
			const depth = textureLoad( this.depthNode, screenTexel ).r.toVar();
			isBackgroundDepth( depth ).discard();

			const beautySize = this.beautyNode.size();
			const beautyTexel = beautyTexelFromScreen( screenTexel, beautySize, this._resolution );

			const inputColor = safeClamp( textureLoad( this.beautyNode, beautyTexel ) ).toVar();
			const viewNormal = this.normalDecode( textureLoad( this.normalNode, screenTexel ) ).toVar();

			// 3×3 neighbourhood: the variance-clip box and the SSR ray-length stats.
			const neighborhood = collectNeighborhood( this.beautyNode, beautyTexel, inputColor, this.flickerSuppression, this.hitDistanceNode );
			const worldNormal = viewNormal.transformNormalByInverseViewMatrix( reprojection.cameraViewMatrix ).toVar();

			const viewPosition = getViewPosition( uvNode, depth, reprojection.cameraProjectionMatrixInverse ).toVar();
			const worldPosition = reprojection.cameraWorldMatrix.mul( vec4( viewPosition, 1.0 ) ).xyz.toVar();

			const sampleHistory = ( reprojUV ) => sampleHistory4Tap(
				this._historyTextureNode,
				this._historyFrameWeightNode,
				reprojection.previousDepthNode,
				this._previousNormalNode,
				this._resolution,
				reprojection.previousCameraProjectionMatrixInverse,
				reprojection.previousCameraWorldMatrix,
				reprojection.previousCameraViewMatrix,
				reprojUV,
				worldPosition,
				worldNormal,
				inputColor
			);

			// Surface-velocity reprojection — the base history for both modes. `historyUV` is
			// reused below for the stretch guard, so it is computed once here.
			const historyUV = reprojection.getHistoryUV( uvNode, screenTexel ).toVar();
			const motionFactor = uvNode.sub( historyUV ).mul( this._resolution ).length().div( float( this.maxVelocityLength ) ).saturate();

			const surf = sampleHistory( historyUV );

			const historyColor = surf.get( 'color' ).toVar();
			const historyFrameWeight = surf.get( 'frameWeight' ).toVar();
			const totalConfidence = float( 1 ).toVar();
			const historyTrust = float( 0 ).toVar();

			// Specular: blend parallax hit-point history on top of the surface result. Returns the resolved
			// color, its confidence, and the hit-vs-surface trust. The frame weight stays with the surface tap.
			const resolveSpecularHistory = () => {

				const surfValid = historyUV.x.greaterThanEqual( 0 ).and( historyUV.x.lessThanEqual( 1 ) )
					.and( historyUV.y.greaterThanEqual( 0 ) ).and( historyUV.y.lessThanEqual( 1 ) );

				const historyUV_hit = reprojectHitPoint(
					worldPosition,
					neighborhood.get( 'rayLength' ),
					reprojection.cameraWorldMatrix.element( 3 ).xyz,
					reprojection.previousCameraViewMatrix,
					reprojection.previousCameraProjectionMatrix
				).toVar();

				const hitValid = historyUV_hit.x.greaterThanEqual( 0 ).and( historyUV_hit.x.lessThanEqual( 1 ) )
					.and( historyUV_hit.y.greaterThanEqual( 0 ) ).and( historyUV_hit.y.lessThanEqual( 1 ) )
					.and( this.hitPointReprojection );

				const hit = sampleHistory( historyUV_hit );

				const hcHit = hit.get( 'color' ).max( 0 );
				const hcSurf = surf.get( 'color' ).max( 0 );

				const confHit = hitValid.select( hit.get( 'tapConfidence' ), float( 0 ) );
				const confSurf = surfValid.select( surf.get( 'tapConfidence' ), float( 0 ) );
				const minConfHit = hit.get( 'minConfidence' );

				const reflectionEdgeFactor = neighborhood.get( 'stdDevRayLength' );
				reflectionEdgeFactor.assign( reflectionEdgeFactor.mul( motionFactor.mul( 100 ).min( 1 ) ).mul( 3.5 ).min( 1 ).oneMinus() );

				const curvatureFactor = fwidth( worldNormal.xyz ).length().mul( 50 ).clamp();

				const envProbability = neighborhood.get( 'envProbability' );

				const wHitRaw = minConfHit
					.mul( reflectionEdgeFactor )
					.mul( curvatureFactor.oneMinus() )
					.mul( confHit ).toConst();

				const wHit = wHitRaw.mul( envProbability.pow2().oneMinus() );
				const wSurf = wHit.oneMinus().mul( confSurf );
				const wSum = max( wHit.add( wSurf ), float( EPSILON ) );

				const color = hcHit.mul( wHit ).add( hcSurf.mul( wSurf ) ).div( wSum ).toVar();
				const confidence = confHit.mul( wHit ).add( confSurf.mul( wSurf ) ).div( wSum );

				// Neither tap was usable — fall back to the current frame.
				If( wHit.add( wSurf ).lessThan( EPSILON ), () => {

					color.assign( inputColor );
					historyFrameWeight.assign( 1 );

				} );

				return { color, confidence, trust: wHitRaw }; // without env probability

			};

			if ( isSpecular ) {

				const spec = resolveSpecularHistory();
				historyColor.assign( spec.color );
				totalConfidence.assign( spec.confidence );
				historyTrust.assign( spec.trust );

			}

			const a = historyFrameWeight.max( EPSILON );

			// Universal stretch guard: reduce confidence where a "small area" is projected over a "large area".
			const stretchConfidence = reprojectionStretchConfidence( historyUV, this._resolution );
			totalConfidence.mulAssign( stretchConfidence.pow( 2 ) );

			const varianceGamma = mix( float( VARIANCE_GAMMA_MIN ), float( VARIANCE_GAMMA_MAX ), motionFactor.oneMinus().pow2() );

			const clippedRGB = applyVarianceClipping(
				historyColor,
				neighborhood.get( 'mean' ),
				neighborhood.get( 'stdColor' ),
				varianceGamma,
				this.flickerSuppression
			).toVar();

			const clampIntensity = this.clampIntensity.mul( max( motionFactor.mul( 10 ).min( 1 ), 0.25 ) ).mul(
				float( 1 ).add( stretchConfidence.oneMinus().add( historyTrust.oneMinus() ).clamp() )
			);
			const originalHistoryColor = vec3( historyColor.rgb );
			historyColor.rgb.assign( mix( historyColor.rgb, clippedRGB, clampIntensity ) );

			// clip the coverage like the color, so the premultiplied color keeps its coverage
			const coverageExtent = neighborhood.get( 'stdCoverage' ).mul( varianceGamma );
			const clippedCoverage = clamp( historyColor.a, neighborhood.get( 'meanCoverage' ).sub( coverageExtent ), neighborhood.get( 'meanCoverage' ).add( coverageExtent ) );
			historyColor.a.assign( mix( historyColor.a, clippedCoverage, clampIntensity ) );

			totalConfidence.mulAssign( exp( originalHistoryColor.sub( clippedRGB ).length().mul( clampIntensity ).mul( 30 ).negate() ) );
			totalConfidence.mulAssign( mix( float( 1 ), historyTrust.mul( 0.05 ).add( 0.95 ), motionFactor.mul( 100 ).clamp() ) );

			If( totalConfidence.lessThan( EPSILON ), () => {

				historyColor.assign( inputColor );

			} );

			// a miss is a valid sample with zero coverage, so every frame counts
			const currentFrameCount = float( 1 ).div( a ).mul( totalConfidence ).add( 1 ).min( this.maxFrames );

			return resolveStruct( historyColor, float( 1 ).div( currentFrameCount ) );

		} );

		const resolved = resolve();

		return outputStruct( resolved.get( 'color' ), resolved.get( 'frameWeight' ) );

	}

	_syncHistoryTextureBinding() {

		const renderTarget = ( this.accumulate === true || this._externalHistoryRenderTarget === null ) ? this._historyRenderTarget : this._externalHistoryRenderTarget;

		this._historyTextureNode.value = renderTarget.textures[ 0 ];
		this._historyFrameWeightNode.value = renderTarget.textures[ 1 ];

	}

	/**
	 * Supplies an external history source (e.g. a {@link RecurrentDenoiseNode}) whose render target
	 * holds the color with coverage and the frame weight like this node's output. Only used when
	 * {@link TemporalReprojectNode#accumulate} is `false`.
	 *
	 * @param {?Object} source
	 */
	setHistoryTexture( source ) {

		this._externalHistoryRenderTarget = source !== null ? source.getRenderTarget() : null;
		this._syncHistoryTextureBinding();

	}

	dispose() {

		super.dispose();

		this._previousNormalTexture.dispose();

		this._reprojection.dispose();
		this._historyRenderTarget.dispose();
		this._resolveRenderTarget.dispose();
		this._resolveMaterial.dispose();
		this._seedMaterial.dispose();

	}

}

export default TemporalReprojectNode;

/**
 * @param {TextureNode} beautyNode
 * @param {TextureNode} depthNode
 * @param {TextureNode} normalNode
 * @param {TextureNode} velocityNode
 * @param {Camera} camera
 * @param {TemporalReprojectNodeOptions} [options]
 * @returns {TemporalReprojectNode}
 */
export const temporalReproject = ( beautyNode, depthNode, normalNode, velocityNode, camera, options = {} ) => new TemporalReprojectNode(
	convertToTexture( beautyNode ),
	nodeObject( depthNode ),
	nodeObject( normalNode ),
	nodeObject( velocityNode ),
	camera,
	options
);
