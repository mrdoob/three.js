import { Color, DataTexture, HalfFloatType, RenderTarget, RepeatWrapping, Vector2, Vector3, Node, QuadMesh, NodeMaterial, RendererUtils, RGBAFormat } from 'three/webgpu';
import { reference, getNormalFromDepth, getViewPosition, getScreenPositionFromClip, nodeObject, Fn, float, NodeUpdateType, uv, uniform, Loop, vec2, vec3, vec4, int, dot, max, min, pow, abs, If, textureSize, sin, cos, PI, texture, passTexture, mat3, normalize, cross, mix, acos, clamp, interleavedGradientNoise, screenCoordinate, fract, rand, context, isBackgroundDepth, projectionDepth, screenUV, reflect, sqrt, exp2, positionViewDirection } from 'three/tsl';

const _quadMesh = /*@__PURE__*/ new QuadMesh();
const _size = /*@__PURE__*/ new Vector2();
const _clearColor = /*@__PURE__*/ new Color( 1, 0.5, 0.5 );

// From Activision GTAO paper: https://www.activision.com/cdn/research/s2016_pbs_activision_occlusion.pptx
const _temporalRotations = [ 60, 300, 180, 240, 120, 0 ];
const _spatialOffsets = [ 0, 0.5, 0.25, 0.75 ];

let _rendererState;

/**
 * Post processing node for applying Ground Truth Ambient Occlusion (GTAO) to a scene.
 * ```js
 * const renderPipeline = new THREE.RenderPipeline( renderer );
 *
 * // pre-pass for normals and depth
 *
 * const prePass = pass( scene, camera );
 * prePass.transparent = false;
 * prePass.setMRT( mrt( {
 * 	output: normalView
 * } ) );
 *
 * const prePassNormal = prePass.getTextureNode();
 * const prePassDepth = prePass.getTextureNode( 'depth' );
 *
 * // scene pass
 *
 * const scenePass = pass( scene, camera );
 *
 * // ao
 *
 * const aoPass = ao( prePassDepth, prePassNormal, camera );
 * const aoPassOutput = aoPass.getTextureNode();
 *
 * // apply the ambient occlusion to the scene
 *
 * scenePass.contextNode = aoPass.getLightingContext();
 *
 * renderPipeline.outputNode = scenePass;
 * ```
 *
 * The output texture stores visibility in R and the encoded view-space bent-normal offset in GBA.
 * getLightingContext() also uses the bent normal for indirect specular occlusion.
 *
 * Reference: [Practical Real-Time Strategies for Accurate Indirect Occlusion](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf).
 *
 * @augments Node
 * @three_import import { ao } from 'three/addons/tsl/display/GTAONode.js';
 */
class GTAONode extends Node {

	static get type() {

		return 'GTAONode';

	}

	/**
	 * Constructs a new GTAO node.
	 *
	 * @param {Node<float>} depthNode - A node that represents the scene's depth.
	 * @param {?Node<vec3>} normalNode - A node that represents the scene's normals.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 */
	constructor( depthNode, normalNode, camera ) {

		super( 'float' );

		/**
		 * A node that represents the scene's depth.
		 *
		 * @type {Node<float>}
		 */
		this.depthNode = depthNode;

		/**
		 * A node that represents the scene's normals. If no normals are passed to the
		 * constructor (because MRT is not available), normals can be automatically
		 * reconstructed from depth values in the shader.
		 *
		 * @type {?Node<vec3>}
		 */
		this.normalNode = normalNode;

		/**
		 * The resolution scale. By default the effect is rendered in full resolution
		 * for best quality but a value of `0.5` should be sufficient for most scenes.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.resolutionScale = 1;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		 * its effect once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * The render target the ambient occlusion is rendered into.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._aoRenderTarget = new RenderTarget( 1, 1, { depthBuffer: false, format: RGBAFormat, type: HalfFloatType } );
		this._aoRenderTarget.texture.name = 'GTAO / AO';

		// uniforms

		/**
		 * The radius of the ambient occlusion.
		 *
		 * @type {UniformNode<float>}
		 */
		this.radius = uniform( 0.25 );

		/**
		 * The maximum view-space depth difference between the shaded point and a sample
		 * for the sample to count as an occluder. Lower values keep thin foreground objects
		 * from darkening the background behind them. Samples farther away than `radius` are
		 * always ignored, so this only has an effect when it is smaller than `radius`.
		 *
		 * @type {UniformNode<float>}
		 */
		this.thickness = uniform( 1 );

		/**
		 * @deprecated since r186. The new distance model "Quadratic Ray Stepping"
		 * does not need it anymore.
		 *
		 * @type {UniformNode<float>}
		 */
		this.distanceExponent = uniform( 1 );

		/**
		 * @deprecated since r186. The new distance model "Quadratic Ray Stepping"
		 * does not need it anymore.
		 *
		 * @type {UniformNode<float>}
		 */
		this.distanceFallOff = uniform( 1 );

		/**
		 * The scale of the ambient occlusion.
		 *
		 * @type {UniformNode<float>}
		 */
		this.scale = uniform( 1 );

		/**
		 * How many samples are used to compute the AO.
		 * A higher value results in better quality but also
		 * in a more expensive runtime behavior.
		 *
		 * Note: Changing this member triggers a shader recompilation.
		 *
		 * @type {UniformNode<float>}
		 */
		this.samples = uniform( 16 );

		/**
		 * Whether to use temporal filtering or not. Setting this property to
		 * `true` requires the usage of `TRAANode`. This will help to reduce noise
		 * although it introduces typical TAA artifacts like ghosting and temporal
		 * instabilities.
		 *
		 * If setting this property to `false`, a manual denoise via `DenoiseNode`
		 * might be required.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.useTemporalFiltering = false;

		/**
		 * The resolution of the effect. Can be scaled via `resolutionScale`.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._resolution = uniform( new Vector2() );

		/**
		 * The internal noise texture used by the AO.
		 *
		 * @private
		 * @type {DataTexture}
		 */
		this._noiseTexture = generateMagicSquareNoise();

		/**
		 * The node represents the internal noise texture used by the AO.
		 *
		 * @private
		 * @type {TextureNode}
		 */
		this._noiseNode = texture( this._noiseTexture );

		/**
		 * Represents the projection matrix of the scene's camera.
		 *
		 * @private
		 * @type {UniformNode<mat4>}
		 */
		this._cameraProjectionMatrix = uniform( camera.projectionMatrix );

		/**
		 * Represents the inverse projection matrix of the scene's camera.
		 *
		 * @private
		 * @type {UniformNode<mat4>}
		 */
		this._cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );

		/**
		 * Represents the near value of the scene's camera.
		 *
		 * @private
		 * @type {ReferenceNode<float>}
		 */
		this._cameraNear = reference( 'near', 'float', camera );

		/**
		 * Represents the far value of the scene's camera.
		 *
		 * @private
		 * @type {ReferenceNode<float>}
		 */
		this._cameraFar = reference( 'far', 'float', camera );

		/**
		 * A reference to the scene's camera.
		 *
		 * @private
		 * @type {Camera}
		 */
		this._camera = camera;

		/**
		 * Temporal rotation of the slices, as a fraction of the angle between two
		 * adjacent slices.
		 *
		 * @private
		 * @type {UniformNode<float>}
		 */
		this._temporalDirection = uniform( 0 );

		/**
		 * Temporal offset added to the initial ray step.
		 *
		 * @private
		 * @type {UniformNode<float>}
		 */
		this._temporalOffset = uniform( 0 );

		/**
		 * Resolution scale uniform.
		 *
		 * @private
		 * @type {UniformNode<float>}
		 */
		this._resolutionScale = uniform( 0 );

		/**
		 * The TSL function that computes the AO. Required for rebuild.
		 *
		 * @private
		 * @type {?Function}
		 * @default null
		 */
		this._ao = null;

		/**
		 * The sample count currently baked into the shader.
		 *
		 * @private
		 * @type {number}
		 */
		this._currentSamples = - 1;

		/**
		 * The shared builder context.  Required for rebuild.
		 *
		 * @private
		 * @type {?Object}
		 * @default null
		 */
		this._sharedContext = null;

		/**
		 * The material that is used to render the effect.
		 *
		 * @private
		 * @type {NodeMaterial}
		 */
		this._material = new NodeMaterial();
		this._material.name = 'GTAO';

		/**
		 * The result of the effect is represented as a separate texture node.
		 *
		 * @private
		 * @type {PassTextureNode}
		 */
		this._textureNode = passTexture( this, this._aoRenderTarget.texture );

	}

	/**
	 * Returns the packed result: ambient visibility in R and bent-normal offset in GBA.
	 * Decode with `normalize( normal + gba * 4 - 2 )` using the receiving surface normal.
	 *
	 * @return {PassTextureNode} A texture node that represents the result of the effect.
	 */
	getTextureNode() {

		return this._textureNode;

	}

	/**
	 * Returns the view-space bent normal, pointing toward the unoccluded hemisphere.
	 * The output texture stores AO in R and the encoded bent-normal offset in GBA.
	 *
	 * @param {Node<vec2>} [uvNode=screenUV] - Sampling coordinates.
	 * @param {?Node<vec3>} [normalNode=null] - Receiving surface normal in view space. Defaults to the normal guide.
	 * @return {Node<vec3>} The normalized bent normal.
	 */
	getBentNormalNode( uvNode = screenUV, normalNode = null ) {

		const normal = normalNode ?? ( this.normalNode !== null ? this.normalNode.sample( uvNode ).rgb.normalize() : getNormalFromDepth( uvNode, this.depthNode.value, this._cameraProjectionMatrixInverse ) );
		return this._textureNode.sample( uvNode ).gba.sub( 0.5 ).mul( 4 ).add( normal ).normalize();

	}

	/**
	 * Applies GTAO to indirect lighting, using bent normals for specular occlusion.
	 * Transparent materials retain their own occlusion. Direct lighting is unaffected.
	 * The visibility cone uses the AO after `scale`, so it is cosine-weighted only when `scale` is `1`.
	 *
	 * @param {Node<vec2>} [uvNode=screenUV] - Sampling coordinates.
	 * @return {ContextNode} A context for a scene pass or material.
	 */
	getLightingContext( uvNode = screenUV ) {

		const visibility = this._textureNode.sample( uvNode ).r;

		return context( {
			ao: visibility,
			getSO: ( { node, normal, roughness }, { material, context } ) => {

				if ( material.transparent === true ) return node;
				const bentNormal = this.getBentNormalNode( uvNode, normal );
				return specularOcclusion( context.ambientOcclusion, bentNormal, normal, reflect( positionViewDirection.negate(), normal ), roughness );

			}
		} );

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width of the effect.
	 * @param {number} height - The height of the effect.
	 */
	setSize( width, height ) {

		width = Math.round( this.resolutionScale * width );
		height = Math.round( this.resolutionScale * height );

		this._resolutionScale.value = this.resolutionScale;
		this._resolution.value.set( width, height );
		this._aoRenderTarget.setSize( width, height );

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		const { renderer } = frame;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		// update temporal uniforms

		if ( this.useTemporalFiltering === true ) {

			const frameId = frame.frameId;

			this._temporalDirection.value = _temporalRotations[ frameId % 6 ] / 360;
			this._temporalOffset.value = _spatialOffsets[ frameId % 4 ];

		} else {

			this._temporalDirection.value = 0;
			this._temporalOffset.value = 1;

		}

		// rebuild the material if the sample count has changed

		if ( this.samples.value !== this._currentSamples ) {

			this._currentSamples = this.samples.value;

			this._material.contextNode = context( this._sharedContext );
			this._material.fragmentNode = this._ao();
			this._material.needsUpdate = true;

		}

		//

		const size = renderer.getDrawingBufferSize( _size );
		this.setSize( size.width, size.height );

		_quadMesh.material = this._material;
		_quadMesh.name = 'AO';

		// Clear to full visibility with a neutral bent-normal offset.

		renderer.setClearColor( _clearColor, 0.5 );

		// ao

		renderer.setRenderTarget( this._aoRenderTarget );
		_quadMesh.render( renderer );

		// restore

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode}
	 */
	setup( builder ) {

		const uvNode = uv();

		const sampleDepth = ( uv ) => projectionDepth( this.depthNode.sample( uv ).r, this._cameraNear, this._cameraFar );
		const sampleNoise = ( uv ) => this._noiseNode.sample( uv );
		const sampleNormal = ( uv ) => ( this.normalNode !== null ) ? this.normalNode.sample( uv ).rgb.normalize() : getNormalFromDepth( uv, this.depthNode.value, this._cameraProjectionMatrixInverse );

		const isValidSample = Fn( ( [ uv, centerTexel, size ] ) => {

			const texel = uv.mul( size ).floor().toConst();

			// rejects off-screen samples and samples that fall into the center texel

			return uv.x.greaterThan( 0 ).and( uv.x.lessThan( 1 ) ).and( uv.y.greaterThan( 0 ) ).and( uv.y.lessThan( 1 ) )
				.and( texel.x.notEqual( centerTexel.x ).or( texel.y.notEqual( centerTexel.y ) ) );

		}, { uv: 'vec2', centerTexel: 'vec2', size: 'vec2', return: 'bool' } );

		this._ao = Fn( () => {

			const depth = float( 0 ).toVar();
			const normalUV = uvNode.toVar();

			If( this._resolutionScale.lessThan( 1 ), () => {

				// Use the nearest depth texel to avoid banding, and take the normal from the same texel. A normal blended
				// across two surfaces belongs to neither and shows up as dotted rims at silhouettes and dashes along creases.

				const g = this.depthNode.gather().sample( uvNode ).toConst();
				const minD = min( min( g.x, g.y ), min( g.z, g.w ) ).toConst();
				const maxD = max( max( g.x, g.y ), max( g.z, g.w ) ).toConst();
				const d = builder.renderer.reversedDepthBuffer === true ? maxD : minD;

				depth.assign( projectionDepth( d, this._cameraNear, this._cameraFar ) );

				const size = vec2( textureSize( this.depthNode, 0 ) ).toConst();
				const offset = g.w.equal( d ).select( vec2( 0.5, 0.5 ), g.z.equal( d ).select( vec2( 1.5, 0.5 ), g.y.equal( d ).select( vec2( 1.5, 1.5 ), vec2( 0.5, 1.5 ) ) ) ).toConst();

				normalUV.assign( uvNode.mul( size ).sub( 0.5 ).floor().add( offset ).div( size ) );

			} ).Else( () => {

				depth.assign( sampleDepth( uvNode ) );

			} );

			isBackgroundDepth( depth ).discard();

			const depthSize = vec2( textureSize( this.depthNode, 0 ) ).toConst();
			const centerTexel = uvNode.mul( depthSize ).floor().toConst();

			const viewPosition = getViewPosition( uvNode, depth, this._cameraProjectionMatrixInverse ).toConst();
			const viewNormal = sampleNormal( normalUV ).toConst();

			const radius = this.radius;
			const invRadius = radius.reciprocal().toConst();
			const viewDir = ( this._camera.isPerspectiveCamera === true ) ? normalize( viewPosition.xyz.negate() ).toConst() : vec3( 0, 0, 1 ).toConst();
			// Nudge the shaded point toward the camera (proportional to depth) so depth and normal
			// quantization do not make coplanar neighbors register as occluders on grazing surfaces. (XeGTAO)
			const biasedViewPosition = viewPosition.add( viewDir.mul( viewPosition.z.abs().mul( 0.0005 ) ) ).toConst();
			const clipPosition = this._cameraProjectionMatrix.mul( vec4( viewPosition, 1.0 ) ).toConst();

			const noiseResolution = textureSize( this._noiseNode, 0 );
			let noiseUv = vec2( uvNode.x, uvNode.y.oneMinus() );
			noiseUv = noiseUv.mul( this._resolution.div( noiseResolution ) );

			const noiseTexel = sampleNoise( noiseUv );
			const randomVec = noiseTexel.xyz.mul( 2.0 ).sub( 1.0 );
			const tangent = vec3( randomVec.xy, 0.0 ).normalize();
			const bitangent = vec3( tangent.y.mul( - 1.0 ), tangent.x, 0.0 );
			const kernelMatrix = mat3( tangent, bitangent, vec3( 0.0, 0.0, 1.0 ) );

			// The sample count is baked into the shader so loop unrolling works

			const SAMPLES = this.samples.value;
			const DIRECTIONS = SAMPLES < 30 ? 3 : 5;
			const STEPS = Math.ceil( SAMPLES / DIRECTIONS );
			const invSteps = 1 / STEPS;

			const ao = float( 0 ).toVar();
			const bentNormal = viewNormal.toVar();

			// Per-pixel offset of the ray-march steps in [0, 1), so all steps stay inside the radius.
			// The per-frame hash decorrelates the pattern over time, which helps TAA convergence.
			const noiseJitterIdx = this._temporalDirection.mul( 0.02 );
			const stepJitter = fract( interleavedGradientNoise( screenCoordinate.add( this._temporalOffset ) ).add( rand( uvNode.add( noiseJitterIdx ) ) ) );

			// Each iteration analyzes one vertical "slice" of the 3D space around the fragment.

			Loop( { start: int( 0 ), end: int( DIRECTIONS ), type: 'int', condition: '<' }, ( { i } ) => {

				// Slices are spaced π / DIRECTIONS apart. The temporal rotation is a fraction of that
				// spacing, so the six rotations cover the gap between two slices evenly over time.
				const angle = float( i ).add( this._temporalDirection ).div( DIRECTIONS ).mul( PI ).toConst();
				const sampleDir = kernelMatrix.mul( vec3( cos( angle ), sin( angle ), 0 ) ).toConst();
				const clipDirRadius = this._cameraProjectionMatrix.mul( vec4( sampleDir, 0.0 ) ).mul( radius ).toConst();

				const sliceBitangent = normalize( cross( sampleDir, viewDir ) ).toConst();
				const sliceTangent = cross( sliceBitangent, viewDir ).toConst();

				// Project the view normal onto the slice plane (remove component along sliceBitangent).
				// The unnormalized length is the foreshortening weight applied at slice integration.
				// (Activision GTAO paper, Section 3.2 "Per-pixel sampling".)
				const projNRaw = viewNormal.sub( sliceBitangent.mul( dot( viewNormal, sliceBitangent ) ) ).toConst();
				const projNLen = projNRaw.length().toConst();
				const projN = projNRaw.div( max( projNLen, float( 0.0001 ) ) ).toConst();

				// γ — angle of projN within the slice plane, signed by the tangent direction.
				const nSin = dot( projN, sliceTangent ).toConst();
				const nCos = clamp( dot( projN, viewDir ), 0, 1 ).toConst();
				const signNSin = nSin.greaterThanEqual( 0 ).select( float( 1 ), float( - 1 ) );
				const angleN = signNSin.mul( acos( nCos ) ).toConst();

				const tangentToNormalInSlice = cross( projN, sliceBitangent ).toConst();
				const cosHorizon = dot( viewDir, tangentToNormalInSlice ).toConst();
				const cosHorizons = vec2( cosHorizon, cosHorizon.negate() ).toVar();

				// For each slice, the inner loop performs ray marching to find the horizons.

				Loop( { end: int( STEPS ), type: 'int', name: 'j', condition: '<' }, ( { j } ) => {

					// Quadratic step distribution ( sampleDist = t² ) concentrates samples in the
					// near-field. (Blender's Eevee adaptation)
					const t = float( j ).add( stepJitter ).mul( invSteps ).toConst();
					const sampleDist = t.mul( t );
					const clipOffset = clipDirRadius.mul( sampleDist ).toConst();

					// The loop marches in two opposite directions (x and y) along the slice's line to find the horizon on both sides.

					// x

					const sampleScreenPositionX = getScreenPositionFromClip( clipPosition.add( clipOffset ) ).toConst();
					const sampleDepthX = sampleDepth( sampleScreenPositionX ).toConst();
					const sampleSceneViewPositionX = getViewPosition( sampleScreenPositionX, sampleDepthX, this._cameraProjectionMatrixInverse ).toConst();
					const viewDeltaX = sampleSceneViewPositionX.sub( biasedViewPosition ).toConst();
					const lenX = viewDeltaX.length().toConst();

					// Manual normalize guards against zero-length delta.
					const sHX = dot( viewDir, viewDeltaX ).div( max( lenX, float( 0.0001 ) ) );

					// Sphere falloff: ( dist / radius )² fades the sample's horizon contribution
					// back toward the prior horizon as it approaches the radius boundary. (EEVEE legacy)
					const distFacX = min( lenX.mul( invRadius ), 1 );
					const distFacSqX = distFacX.mul( distFacX );

					If( isValidSample( sampleScreenPositionX, centerTexel, depthSize ).and( abs( viewDeltaX.z ).lessThan( this.thickness ) ), () => {

						cosHorizons.x.assign( mix( max( cosHorizons.x, sHX ), cosHorizons.x, distFacSqX ) );

					} );

					// y

					const sampleScreenPositionY = getScreenPositionFromClip( clipPosition.sub( clipOffset ) ).toConst();
					const sampleDepthY = sampleDepth( sampleScreenPositionY ).toConst();
					const sampleSceneViewPositionY = getViewPosition( sampleScreenPositionY, sampleDepthY, this._cameraProjectionMatrixInverse ).toConst();
					const viewDeltaY = sampleSceneViewPositionY.sub( biasedViewPosition ).toConst();
					const lenY = viewDeltaY.length().toConst();

					const sHY = dot( viewDir, viewDeltaY ).div( max( lenY, float( 0.0001 ) ) );

					const distFacY = min( lenY.mul( invRadius ), 1 );
					const distFacSqY = distFacY.mul( distFacY );

					If( isValidSample( sampleScreenPositionY, centerTexel, depthSize ).and( abs( viewDeltaY.z ).lessThan( this.thickness ) ), () => {

						cosHorizons.y.assign( mix( max( cosHorizons.y, sHY ), cosHorizons.y, distFacSqY ) );

					} );

				} );

				// Cosine-weighted inner integral, closed-form (Activision GTAO paper, Eq. 7).
				// Per horizon h_i:    term_i = −cos( 2 h_i − γ ) + cos( γ ) + 2 h_i sin( γ )
				// The 0.25 factor comes from the integral itself: ∫₀ʰ cos( θ − γ ) sin( θ ) dθ = ¼ term( h ).
				// The two half-slice terms are summed, not averaged.
				//
				// In this slice setup `sliceTangent = cross( sliceBitangent, viewDir )` works out
				// opposite to `sampleDir`, so the +sampleDir samples (cosHorizons.x) live on the
				// −T side of the slice and −sampleDir samples (cosHorizons.y) on the +T side.
				// γ is signed by +T (sliceTangent), so hPos must read from cosHorizons.y.

				const hPos = acos( clamp( cosHorizons.y, - 1, 1 ) ).toConst();
				const hNeg = acos( clamp( cosHorizons.x, - 1, 1 ) ).negate().toConst();

				const termPos = cos( hPos.mul( 2 ).sub( angleN ) ).negate().add( nCos ).add( hPos.mul( 2 ).mul( nSin ) );
				const termNeg = cos( hNeg.mul( 2 ).sub( angleN ) ).negate().add( nCos ).add( hNeg.mul( 2 ).mul( nSin ) );
				const a = termPos.add( termNeg ).mul( 0.25 );

				// |projN| is the foreshortening weight from the per-slice normal projection.
				ao.addAssign( projNLen.mul( a ) );

				// Bent normal: cosine-weighted first moment of the visible slice (GTAO paper, Algorithm 2).
				// Subtracting the open slice from N removes quadrature bias at low direction counts.
				const moment = ( h ) => {

					const c = cos( h );
					const s = sin( h );
					const c3 = c.mul( c ).mul( c );
					const s3 = s.mul( s ).mul( s );
					return viewDir.mul( nCos.mul( c3 ).negate().add( nSin.mul( s3 ) ).div( 3 ) )
						.add( sliceTangent.mul( nCos.mul( s3 ).div( 3 ).add( nSin.mul( c.negate().add( c3.div( 3 ) ) ) ) ) );

				};

				const openPos = angleN.add( PI.div( 2 ) );
				const openNeg = angleN.sub( PI.div( 2 ) );
				bentNormal.addAssign( moment( hPos ).add( moment( hNeg ) ).sub( moment( openPos ) ).sub( moment( openNeg ) ).mul( projNLen.mul( 1.5 / DIRECTIONS ) ) );

			} );

			ao.assign( clamp( ao.div( DIRECTIONS ), 0, 1 ) );
			ao.assign( pow( ao, this.scale ) );

			// Keep the moment in the surface hemisphere, including fully occluded pixels.
			bentNormal.addAssign( viewNormal.mul( dot( bentNormal, viewNormal ).negate().max( 0 ).add( 0.0001 ) ) );
			// Preserve receiving surface detail when interpolating the coarse bent normal.
			// Half float represents the neutral offset exactly.
			return vec4( ao, normalize( bentNormal ).sub( viewNormal ).mul( 0.25 ).add( 0.5 ) );

		} );

		this._sharedContext = builder.getSharedContext();
		this._currentSamples = this.samples.value;

		this._material.contextNode = context( builder.getSharedContext() );
		this._material.fragmentNode = this._ao();
		this._material.needsUpdate = true;

		//

		return this._textureNode.r;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		super.dispose();

		this._aoRenderTarget.dispose();

		this._noiseTexture.dispose();

		this._material.dispose();

	}

}

export default GTAONode;

/**
 * Generates the AO's noise texture for the given size.
 *
 * @param {number} [size=5] - The noise size.
 * @return {DataTexture} The generated noise texture.
 */
function generateMagicSquareNoise( size = 5 ) {

	const noiseSize = Math.floor( size ) % 2 === 0 ? Math.floor( size ) + 1 : Math.floor( size );
	const magicSquare = generateMagicSquare( noiseSize );
	const noiseSquareSize = magicSquare.length;
	const data = new Uint8Array( noiseSquareSize * 4 );

	for ( let inx = 0; inx < noiseSquareSize; ++ inx ) {

		const iAng = magicSquare[ inx ];
		const angle = ( 2 * Math.PI * iAng ) / noiseSquareSize;
		const randomVec = new Vector3(
			Math.cos( angle ),
			Math.sin( angle ),
			0
		).normalize();
		data[ inx * 4 ] = ( randomVec.x * 0.5 + 0.5 ) * 255;
		data[ inx * 4 + 1 ] = ( randomVec.y * 0.5 + 0.5 ) * 255;
		data[ inx * 4 + 2 ] = 127;
		data[ inx * 4 + 3 ] = 255;

	}

	const noiseTexture = new DataTexture( data, noiseSize, noiseSize );
	noiseTexture.wrapS = RepeatWrapping;
	noiseTexture.wrapT = RepeatWrapping;
	noiseTexture.needsUpdate = true;

	return noiseTexture;

}

/**
 * Computes an array of magic square values required to generate the noise texture.
 *
 * @param {number} size - The noise size.
 * @return {Array<number>} The magic square values.
 */
function generateMagicSquare( size ) {

	const noiseSize = Math.floor( size ) % 2 === 0 ? Math.floor( size ) + 1 : Math.floor( size );
	const noiseSquareSize = noiseSize * noiseSize;
	const magicSquare = Array( noiseSquareSize ).fill( 0 );
	let i = Math.floor( noiseSize / 2 );
	let j = noiseSize - 1;

	for ( let num = 1; num <= noiseSquareSize; ) {

		if ( i === - 1 && j === noiseSize ) {

			j = noiseSize - 2;
			i = 0;

		} else {

			if ( j === noiseSize ) {

				j = 0;

			}

			if ( i < 0 ) {

				i = noiseSize - 1;

			}

		}

		if ( magicSquare[ i * noiseSize + j ] !== 0 ) {

			j -= 2;
			i ++;
			continue;

		} else {

			magicSquare[ i * noiseSize + j ] = num ++;

		}

		j ++;
		i --;

	}

	return magicSquare;

}

/**
 * TSL function for creating a Ground Truth Ambient Occlusion (GTAO) effect.
 *
 * @tsl
 * @function
 * @param {Node<float>} depthNode - A node that represents the scene's depth.
 * @param {?Node<vec3>} normalNode - A node that represents the scene's normals.
 * @param {Camera} camera - The camera the scene is rendered with.
 * @returns {GTAONode}
 */
export const ao = ( depthNode, normalNode, camera ) => new GTAONode( nodeObject( depthNode ), nodeObject( normalNode ), camera );

/**
 * Solid angle of the intersection of two spherical caps (Oat and Sander 2007, Mazonka 2012).
 *
 * @private
 * @param {Node<float>} r1 - Aperture of the first cap in radians.
 * @param {Node<float>} r2 - Aperture of the second cap in radians.
 * @param {Node<float>} d - Angle between the cap centers in radians.
 * @return {Node<float>} The solid angle.
 */
const sphericalCapIntersection = /*@__PURE__*/ Fn( ( [ r1, r2, d ] ) => {

	const cos1 = cos( r1 );
	const cos2 = cos( r2 );
	const area = float( 0 ).toVar();

	If( d.lessThanEqual( abs( r1.sub( r2 ) ) ), () => {

		area.assign( max( cos1, cos2 ).oneMinus().mul( 2 * Math.PI ) );

	} ).ElseIf( d.lessThan( r1.add( r2 ) ), () => {

		const sin1 = sin( r1 );
		const sin2 = sin( r2 );
		const sinD = sin( d );
		const cosD = cos( d );
		const a = acos( cos2.sub( cos1.mul( cosD ) ).div( sin1.mul( sinD ).max( 1e-6 ) ).clamp( - 1, 1 ) );
		const b = acos( cos1.sub( cos2.mul( cosD ) ).div( sin2.mul( sinD ).max( 1e-6 ) ).clamp( - 1, 1 ) );
		const c = acos( cosD.sub( cos1.mul( cos2 ) ).div( sin1.mul( sin2 ).max( 1e-6 ) ).clamp( - 1, 1 ) );
		area.assign( PI.sub( a.mul( cos1 ) ).sub( b.mul( cos2 ) ).sub( c ).mul( 2 ) );

	} );

	return area;

} );

/**
 * Cone-cone specular occlusion (GTSO) from GTAO, Section 6 and Appendix B.
 * All directions must be normalized and in the same coordinate space.
 *
 * Unlike the paper, the visible part of the specular cone is divided by its part above the
 * surface rather than by the whole cone, so unoccluded surfaces keep their grazing reflections.
 *
 * Reference: [Practical Realtime Strategies for Accurate Indirect Occlusion](https://www.iryoku.com/downloads/Practical-Realtime-Strategies-for-Accurate-Indirect-Occlusion.pdf).
 *
 * @tsl
 * @function
 * @param {Node<float>} visibility - Cosine-weighted ambient visibility in [0, 1].
 * @param {Node<vec3>} bentNormal - Direction of the visibility cone.
 * @param {Node<vec3>} normal - Surface normal.
 * @param {Node<vec3>} reflectionDirection - Specular reflection direction.
 * @param {Node<float>} roughness - Perceptual roughness in [0, 1].
 * @return {Node<float>} Specular visibility in [0, 1].
 */
export const specularOcclusion = /*@__PURE__*/ Fn( ( [ visibility, bentNormal, normal, reflectionDirection, roughness ] ) => {

	// cone apertures, Eq. 18 and Eq. 26 (the paper's r is GGX alpha)

	const visibilityAperture = acos( sqrt( visibility.clamp().oneMinus() ) );
	const specularAperture = acos( exp2( roughness.clamp().pow2().pow2().mul( - 3.321928 ) ) ).max( 0.05 );

	const visible = sphericalCapIntersection( visibilityAperture, specularAperture, acos( dot( bentNormal, reflectionDirection ).clamp( - 1, 1 ) ) );
	const unoccluded = sphericalCapIntersection( PI.div( 2 ), specularAperture, acos( dot( normal, reflectionDirection ).clamp( - 1, 1 ) ) );

	return visible.div( unoccluded.max( 1e-6 ) ).clamp();

} );
