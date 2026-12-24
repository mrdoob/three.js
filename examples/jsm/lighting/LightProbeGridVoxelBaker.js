import {
	Box3,
	ClampToEdgeWrapping,
	Color,
	CubeCamera,
	CubeRenderTarget,
	Data3DTexture,
	DataTexture,
	DataUtils,
	HalfFloatType,
	Matrix4,
	NearestFilter,
	NodeMaterial,
	QuadMesh,
	RGBAFormat,
	RenderTarget,
	SRGBColorSpace,
	Scene,
	Storage3DTexture,
	UnsignedByteType,
	Vector2,
	Vector3,
	Vector4
} from 'three/webgpu';

import {
	Break,
	Fn,
	If,
	Loop,
	abs,
	clamp,
	cos,
	cubeTexture,
	dot,
	float,
	floor,
	fract,
	hash,
	instanceIndex,
	int,
	ivec2,
	ivec3,
	max,
	screenCoordinate,
	select,
	sign,
	sin,
	sqrt,
	step,
	texture,
	texture3D,
	textureStore,
	uint,
	uniform,
	vec3,
	vec4
} from 'three/tsl';

import { ATLAS_PADDING, evaluateGridIrradiance } from '../tsl/lighting/LightProbeGridNode.js';

const IMAGE_SAMPLE_SIZE = 64;
const DILATION_PASSES = 12;
const MAX_HALF_FLOAT = 65504;

const _srgbLUT = /*@__PURE__*/ new Float32Array( 256 );

for ( let i = 0; i < 256; i ++ ) {

	const c = i / 255;
	_srgbLUT[ i ] = ( c < 0.04045 ) ? c * 0.0773993808 : Math.pow( c * 0.9478672986 + 0.0521327014, 2.4 );

}

const _matrix = /*@__PURE__*/ new Matrix4();
const _va = /*@__PURE__*/ new Vector3();
const _vb = /*@__PURE__*/ new Vector3();
const _vc = /*@__PURE__*/ new Vector3();
const _uva = /*@__PURE__*/ new Vector2();
const _uvb = /*@__PURE__*/ new Vector2();
const _uvc = /*@__PURE__*/ new Vector2();
const _uv = /*@__PURE__*/ new Vector2();
const _albedo = /*@__PURE__*/ new Color();
const _emissive = /*@__PURE__*/ new Color();
const _texColor = /*@__PURE__*/ new Color();
const _viewport = /*@__PURE__*/ new Vector4();
const _lightPos = /*@__PURE__*/ new Vector3();
const _targetPos = /*@__PURE__*/ new Vector3();
const _lightDir = /*@__PURE__*/ new Vector3();

function hasColor( color ) {

	return color.r > 0 || color.g > 0 || color.b > 0;

}

function toHalfFloat( value ) {

	return DataUtils.toHalfFloat( Math.min( MAX_HALF_FLOAT, Math.max( 0, value ) ) );

}

function createVoxelTexture( data, width, height, depth, type ) {

	const tex = new Data3DTexture( data, width, height, depth );
	tex.format = RGBAFormat;
	tex.type = type;
	tex.minFilter = NearestFilter;
	tex.magFilter = NearestFilter;
	tex.wrapS = ClampToEdgeWrapping;
	tex.wrapT = ClampToEdgeWrapping;
	tex.wrapR = ClampToEdgeWrapping;
	tex.unpackAlignment = 1;
	return tex;

}

function getImageSampler( tex, cache ) {

	if ( cache.has( tex.uuid ) ) return cache.get( tex.uuid );

	let sampler = null;
	const image = tex.image;

	if ( image && tex.isCompressedTexture !== true ) {

		const srgb = tex.colorSpace === SRGBColorSpace;

		if ( image.data !== undefined && image.width !== undefined ) {

			if ( image.data.length === image.width * image.height * 4 && image.data.BYTES_PER_ELEMENT === 1 ) {

				sampler = { data: image.data, width: image.width, height: image.height, srgb };

			}

		} else if ( image.width > 0 && image.height > 0 ) {

			try {

				const size = IMAGE_SAMPLE_SIZE;
				const canvas = ( typeof OffscreenCanvas !== 'undefined' ) ? new OffscreenCanvas( size, size ) : document.createElement( 'canvas' );
				canvas.width = size;
				canvas.height = size;

				const ctx = canvas.getContext( '2d', { willReadFrequently: true } );
				ctx.imageSmoothingEnabled = true;
				ctx.imageSmoothingQuality = 'high';
				ctx.drawImage( image, 0, 0, size, size );

				sampler = { data: ctx.getImageData( 0, 0, size, size ).data, width: size, height: size, srgb };

			} catch {

				sampler = null;

			}

		}

	}

	cache.set( tex.uuid, sampler );
	return sampler;

}

function sampleTexture( tex, sampler, uv, target ) {

	_uv.copy( uv );
	tex.transformUv( _uv );

	const x = Math.min( sampler.width - 1, Math.max( 0, Math.floor( _uv.x * sampler.width ) ) );
	const y = Math.min( sampler.height - 1, Math.max( 0, Math.floor( _uv.y * sampler.height ) ) );
	const i = ( y * sampler.width + x ) * 4;
	const data = sampler.data;

	if ( sampler.srgb ) {

		target.setRGB( _srgbLUT[ data[ i ] ], _srgbLUT[ data[ i + 1 ] ], _srgbLUT[ data[ i + 2 ] ] );

	} else {

		target.setRGB( data[ i ] / 255, data[ i + 1 ] / 255, data[ i + 2 ] / 255 );

	}

	return data[ i + 3 ] / 255;

}

function getMaterialInfo( material, cache, imageCache ) {

	if ( cache.has( material ) ) return cache.get( material );

	const unlit = material.isMeshBasicMaterial === true || material.isMeshBasicNodeMaterial === true;
	const emissiveIntensity = material.emissiveIntensity !== undefined ? material.emissiveIntensity : 1;
	const emissive = ( ! unlit && material.emissive && emissiveIntensity > 0 && hasColor( material.emissive ) ) ? material.emissive : null;

	const info = {
		unlit,
		opacity: material.transparent === true ? material.opacity : 1,
		alphaTest: material.alphaTest || 0,
		// The renderer ignores the map's alpha on opaque materials
		mapAlpha: material.transparent === true || material.alphaTest > 0,
		color: material.color ? material.color : null,
		emissive,
		emissiveIntensity,
		// glTF sets metalness = 1 as a multiplier whenever a metalnessMap is attached;
		// only attenuate diffuse reflectance by scalar metalness when no metalnessMap is used.
		metalness: ( material.metalnessMap || material.metalness === undefined ) ? 0 : material.metalness,
		map: null,
		mapSampler: null,
		emissiveMap: null,
		emissiveMapSampler: null
	};

	if ( material.map && material.map.isTexture ) {

		info.mapSampler = getImageSampler( material.map, imageCache );
		if ( info.mapSampler !== null ) info.map = material.map;

	}

	if ( emissive !== null && material.emissiveMap && material.emissiveMap.isTexture ) {

		info.emissiveMapSampler = getImageSampler( material.emissiveMap, imageCache );
		if ( info.emissiveMapSampler !== null ) info.emissiveMap = material.emissiveMap;

	}

	if ( info.map !== null && info.map.matrixAutoUpdate === true ) info.map.updateMatrix();
	if ( info.emissiveMap !== null && info.emissiveMap.matrixAutoUpdate === true ) info.emissiveMap.updateMatrix();

	cache.set( material, info );
	return info;

}

/**
 * Flood-fills air voxels reachable from world-space seed points.
 *
 * @private
 * @param {Uint8Array} voxels - RGBA8 voxel buffer (alpha > 0 means solid).
 * @param {Vector3} dims - Voxel grid resolution.
 * @param {Vector3} lo - Voxel grid world minimum.
 * @param {number} voxelSize - World size of one voxel.
 * @param {Array<Array<number>>} seeds - World-space seed points inside open air.
 * @return {Uint8Array} Reachable-air mask (`1` = reachable air, `0` = solid or sealed cavity).
 */
function floodFillAir( voxels, dims, lo, voxelSize, seeds ) {

	const { x: vx, y: vy, z: vz } = dims;
	const total = vx * vy * vz;
	const strideZ = vx * vy;
	const mask = new Uint8Array( total );
	const queue = new Int32Array( total );
	let head = 0;
	let tail = 0;

	// Marks an air voxel as reachable and queues it, once
	const visit = ( idx ) => {

		if ( mask[ idx ] === 0 && voxels[ idx * 4 + 3 ] === 0 ) {

			mask[ idx ] = 1;
			queue[ tail ++ ] = idx;

		}

	};

	for ( let s = 0; s < seeds.length; s ++ ) {

		const seed = seeds[ s ];
		const ix = Math.max( 0, Math.min( vx - 1, Math.floor( ( seed[ 0 ] - lo.x ) / voxelSize ) ) );
		const iy = Math.max( 0, Math.min( vy - 1, Math.floor( ( seed[ 1 ] - lo.y ) / voxelSize ) ) );
		const iz = Math.max( 0, Math.min( vz - 1, Math.floor( ( seed[ 2 ] - lo.z ) / voxelSize ) ) );

		visit( ix + vx * ( iy + vy * iz ) );

	}

	if ( tail === 0 ) {

		console.warn( 'THREE.LightProbeGridVoxelBaker: No seed is in open air, so no probe will be lit.' );

	}

	while ( head < tail ) {

		const idx = queue[ head ++ ];
		const ix = idx % vx;
		const iy = Math.floor( idx / vx ) % vy;
		const iz = Math.floor( idx / strideZ );

		if ( ix > 0 ) visit( idx - 1 );
		if ( ix < vx - 1 ) visit( idx + 1 );
		if ( iy > 0 ) visit( idx - vx );
		if ( iy < vy - 1 ) visit( idx + vx );
		if ( iz > 0 ) visit( idx - strideZ );
		if ( iz < vz - 1 ) visit( idx + strideZ );

	}

	return mask;

}

/**
 * Voxel-traced L2 Spherical Harmonic baker that populates a {@link LightProbeGrid}.
 *
 * Voxelizes scene geometry (arbitrary meshes via CPU triangle rasterization, or procedural
 * AABB boxes) into a compact RGBA8 3D texture storing `sqrt`-encoded linear albedo (`rgb`)
 * and occupancy (`a`), traces Fibonacci-sphere DDA rays per probe on the GPU, projects the
 * results into L2 SH, runs GPU neighbor dilation over solid/sealed probes, and packs the
 * result directly into the target `LightProbeGrid`'s 3D SH atlas with zero CPU readback.
 *
 * Currently supports a single `DirectionalLight` or `SunLight`, sky illumination from a
 * `SkyMesh` or the scene's background, emissive surfaces (`emissive`, `emissiveIntensity`,
 * `emissiveMap`, and unlit `MeshBasicMaterial` / `MeshBasicNodeMaterial`), and diffuse surfaces
 * using `material.color`, `material.map`, `alphaTest`, `opacity`, and scalar `metalness`.
 *
 * Current limitations (use {@link LightProbeGrid#bake} when these are needed):
 * - No support for `PointLight`, `SpotLight`, `RectAreaLight`, `HemisphereLight`, or multiple directional lights.
 * - Procedural TSL `colorNode` and `emissiveNode` shaders and `metalnessMap` are not evaluated by `voxelizeScene()`.
 * - `voxelizeScene()` ignores vertex colors, instance colors and `geometry.drawRange`, voxelizes
 * skinned and morphed meshes in their rest pose, and does not support `BatchedMesh`.
 * - A voxel that a triangle passes through is solid, so geometry thinner than a voxel (window
 * tracery, railings, foliage) blocks light as a wall of voxels would. Leave it out with the
 * `exclude` option of `voxelizeScene()` where that matters.
 *
 * The sky capture, emissive voxels, the rays' radiance and the SH coefficients are kept in
 * half floats, so values beyond 65504 cannot be stored.
 *
 * @three_import import { LightProbeGridVoxelBaker } from 'three/addons/lighting/LightProbeGridVoxelBaker.js';
 */
class LightProbeGridVoxelBaker {

	/**
	 * Constructs a new voxel baker targeting `grid`.
	 *
	 * @param {LightProbeGrid} grid - The target probe grid whose 3D L2 SH atlas will be populated.
	 * @param {Object} [options] - Configuration options.
	 * @param {number} [options.voxelSize] - World size of one voxel (defaults to `max(w,h,d) / 128`).
	 * @param {number} [options.rays=128] - Fibonacci-sphere rays traced per probe per pass.
	 * @param {number} [options.bounces=2] - Number of indirect bounce passes after direct light.
	 * @param {number} [options.layersPerFrame=8] - Number of Y probe layers traced per `step()` call.
	 * @param {?Array<Array<number>>} [options.seeds=null] - Optional world-space open-air seed points for flood-fill probe validity.
	 */
	constructor( grid, options = {} ) {

		grid.updateBoundingBox();
		grid._ensureTextures();

		/**
		 * The probe grid that receives the bake.
		 *
		 * @type {LightProbeGrid}
		 * @readonly
		 */
		this.grid = grid;

		const width = grid.width;
		const height = grid.height;
		const depth = grid.depth;
		const px = grid.resolution.x;
		const py = grid.resolution.y;
		const pz = grid.resolution.z;

		const maxSpan = Math.max( width, height, depth );
		const voxelSize = options.voxelSize !== undefined ? options.voxelSize : maxSpan / 128;
		const numRays = options.rays !== undefined ? options.rays : 128;
		const bounces = options.bounces !== undefined ? options.bounces : 2;
		const layersPerFrame = options.layersPerFrame !== undefined ? options.layersPerFrame : 8;

		/**
		 * World size of one voxel. Compiled into the bake shaders, so a
		 * different size needs a new baker.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.voxelSize = voxelSize;

		/**
		 * Fibonacci-sphere rays traced per probe per pass. Compiled into the
		 * bake shaders, so a different count needs a new baker.
		 *
		 * @type {number}
		 * @readonly
		 * @default 128
		 */
		this.rays = numRays;

		/**
		 * Number of indirect bounce passes after the direct light pass.
		 *
		 * @type {number}
		 * @default 2
		 */
		this.bounces = bounces;

		/**
		 * Number of Y probe layers traced per {@link LightProbeGridVoxelBaker#step} call.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.layersPerFrame = layersPerFrame;

		/**
		 * World-space points in open air, as `[ x, y, z ]`. When set, only the
		 * probes in air that can be reached from a seed are traced; the others are
		 * filled in from their neighbors. The air is followed from voxel to voxel,
		 * so this tells the inside of a space from the outside only where the
		 * voxels close it: an opening one voxel wide lets it through. Read by
		 * {@link LightProbeGridVoxelBaker#updateProbeValidity}.
		 *
		 * @type {?Array<Array<number>>}
		 * @default null
		 */
		this.seeds = options.seeds || null;

		const spacingX = width / px;
		const spacingY = height / py;
		const spacingZ = depth / pz;

		// Voxel grid covers the probe volume plus 1 voxel margin on all sides
		const vx = Math.ceil( width / voxelSize ) + 2;
		const vy = Math.ceil( height / voxelSize ) + 2;
		const vz = Math.ceil( depth / voxelSize ) + 2;
		const voxelCount = vx * vy * vz;

		const totalProbes = px * py * pz;
		const probesPerLayer = px * pz;
		const shAtlasW = 7 * px;
		const shAtlasH = py * pz;

		this._shAtlasW = shAtlasW;
		this._shAtlasH = shAtlasH;

		/**
		 * The RGBA8 voxel data: `sqrt`-encoded linear albedo in RGB and
		 * occupancy (0 or 255) in A. The voxels run along x, then y, then z, as
		 * the texels of {@link LightProbeGridVoxelBaker#voxelTexture}, with one
		 * voxel of margin round the grid's bounds. They may be edited in place:
		 * call {@link LightProbeGridVoxelBaker#updateProbeValidity} afterwards
		 * and set `voxelTexture.needsUpdate` to `true`.
		 *
		 * @type {Uint8Array}
		 * @readonly
		 */
		this.voxels = new Uint8Array( voxelCount * 4 );

		/**
		 * The 3D texture holding the voxel data.
		 *
		 * @type {Data3DTexture}
		 * @readonly
		 */
		this.voxelTexture = createVoxelTexture( this.voxels, vx, vy, vz, UnsignedByteType );

		// Placeholder 1x1x1 HDR 3D texture; full-size emissive grid is allocated lazily when needed
		this._emptyEmissiveTexture = createVoxelTexture( new Uint16Array( 4 ), 1, 1, 1, HalfFloatType );
		this._emptyEmissiveTexture.needsUpdate = true;

		this._emissive = null;
		this._emissiveTexture = null;

		// Valid open-air probe mask, read by the trace, project and dilation passes
		this._validRGBA = new Uint8Array( totalProbes * 4 );
		this._validTexture = new DataTexture( this._validRGBA, px, shAtlasH, RGBAFormat, UnsignedByteType );
		this._validTexture.minFilter = NearestFilter;
		this._validTexture.magFilter = NearestFilter;
		this._validTexture.wrapS = ClampToEdgeWrapping;
		this._validTexture.wrapT = ClampToEdgeWrapping;
		this._validTexture.generateMipmaps = false;
		this._validTexture.unpackAlignment = 1;

		// A DDA ray advances one cell per step, so it leaves the grid within this many steps
		const maxSteps = vx + vy + vz;

		this._uniforms = {
			vMin: uniform( new Vector3() ),
			vDims: uniform( new Vector3( vx, vy, vz ) ),
			pMin: uniform( new Vector3() ),
			pMax: uniform( new Vector3() ),
			pDims: uniform( new Vector3( px, py, pz ) ),
			pSpacing: uniform( new Vector3( spacingX, spacingY, spacingZ ) ),
			layer: uniform( 0, 'int' ),
			seed: uniform( 0, 'int' ),
			bounce: uniform( 0 ),
			hasEmissive: uniform( 0 ),
			castShadows: uniform( 1 ),
			toSun: uniform( new Vector3( 0, 1, 0 ) ),
			sun: uniform( new Color( 1, 1, 1 ) ),
			skyIntensity: uniform( 1 ),
			packSlot: uniform( 0, 'int' ),
			packSliceZ: uniform( 0, 'int' )
		};

		const u = this._uniforms;
		const voxelTexNode = texture3D( this.voxelTexture );
		const emissiveTexNode = texture3D( this._emptyEmissiveTexture );
		this._emissiveTexNode = emissiveTexNode;
		const gridAtlas = texture3D( grid.texture );
		const validTexNode = texture( this._validTexture );

		// 64x64 cubemap the sky or the background is captured into
		this._skyTarget = new CubeRenderTarget( 64, { type: HalfFloatType } );
		this._skyCubeCamera = new CubeCamera( 1, 1000000, this._skyTarget );
		this._skyScene = new Scene();
		const skyCubeTexture = this._skyTarget.texture;

		// Evaluate L2 SH irradiance directly from LightProbeGrid's 3D atlas
		const evaluateBounceIrradiance = Fn( ( [ pos, normal ] ) => {

			const range = u.pMax.sub( u.pMin );
			const samplePos = pos.add( normal.mul( u.pSpacing ).mul( 0.5 ).mul( step( 1.5, u.pDims ) ) );
			const halfTexel = vec3( 0.5 ).div( u.pDims );
			const uvw = clamp( samplePos.sub( u.pMin ).div( range ), halfTexel, halfTexel.oneMinus() ).toConst();

			return evaluateGridIrradiance( gridAtlas, uvw, u.pDims, normal );

		} );

		// Fibonacci-sphere direction rotated per probe & pass
		const rayDir = Fn( ( [ probeId, rayIdx ] ) => {

			const h1 = hash( uint( probeId ).mul( uint( 7 ) ).add( uint( u.seed ).mul( uint( 7919 ) ) ) );
			const h2 = hash( uint( probeId ).mul( uint( 13 ) ).add( uint( u.seed ).mul( uint( 104729 ) ) ).add( uint( 3 ) ) );
			const z = float( 1 ).sub( rayIdx.mul( 2 ).add( 1 ).div( numRays ) );
			const r = sqrt( z.mul( z ).oneMinus().max( 0 ) );
			const phi = fract( rayIdx.mul( 0.6180339887 ).add( h1 ) ).mul( Math.PI * 2 );
			const p = vec3( r.mul( cos( phi ) ), r.mul( sin( phi ) ), z );
			const rot = h2.mul( Math.PI * 2 );
			const c = cos( rot );
			const s = sin( rot );
			return vec3( p.x, p.y.mul( c ).sub( p.z.mul( s ) ), p.y.mul( s ).add( p.z.mul( c ) ) );

		} );

		const sampleVoxel = ( cell ) => voxelTexNode.sample( cell.add( 0.5 ).div( u.vDims ) ).level( 0 );
		const sampleEmissive = ( cell ) => emissiveTexNode.sample( cell.add( 0.5 ).div( u.vDims ) ).level( 0 ).rgb;
		const voxelOcc = ( cell ) => sampleVoxel( cell ).a;

		// Steps a ray through the voxel grid, one cell at a time, until it reaches a solid voxel or
		// leaves the grid. `onHit( vox )` runs at the solid voxel and `onStep( mask, tMax, stepSign )`
		// before each step, with `mask` selecting the axis being crossed. Returns the last cell.
		const marchVoxels = ( origin, dir, onHit, onStep = null ) => {

			const p = origin.sub( u.vMin ).div( voxelSize ).toVar();
			const cell = floor( p ).toVar();
			const sd = vec3(
				select( abs( dir.x ).lessThan( 1e-6 ), float( 1e-6 ), dir.x ),
				select( abs( dir.y ).lessThan( 1e-6 ), float( 1e-6 ), dir.y ),
				select( abs( dir.z ).lessThan( 1e-6 ), float( 1e-6 ), dir.z )
			).toConst();
			const stepSign = sign( sd ).toConst();
			const tDelta = abs( float( 1 ).div( sd ) ).toConst();
			const tMax = cell.add( max( stepSign, 0 ) ).sub( p ).div( sd ).toVar();

			Loop( maxSteps, () => {

				If(
					cell.x.lessThan( 0 ).or( cell.y.lessThan( 0 ) ).or( cell.z.lessThan( 0 ) )
						.or( cell.x.greaterThanEqual( u.vDims.x ) )
						.or( cell.y.greaterThanEqual( u.vDims.y ) )
						.or( cell.z.greaterThanEqual( u.vDims.z ) ),
					() => {

						Break();

					}
				);

				const vox = sampleVoxel( cell ).toConst();

				If( vox.a.greaterThan( 0.5 ), () => {

					onHit( vox );
					Break();

				} );

				const mx = tMax.x.lessThan( tMax.y ).and( tMax.x.lessThan( tMax.z ) );
				const my = mx.not().and( tMax.y.lessThan( tMax.z ) );
				const mask = vec3(
					select( mx, float( 1 ), float( 0 ) ),
					select( my, float( 1 ), float( 0 ) ),
					select( mx.or( my ), float( 0 ), float( 1 ) )
				).toConst();

				if ( onStep !== null ) onStep( mask, tMax, stepSign );

				cell.addAssign( stepSign.mul( mask ) );
				tMax.addAssign( tDelta.mul( mask ) );

			} );

			return cell;

		};

		// Shadow ray toward the sun
		const traceSun = Fn( ( [ origin, dir ] ) => {

			const vis = float( 1 ).toVar();

			If( u.castShadows.greaterThan( 0.5 ), () => {

				marchVoxels( origin, dir, () => {

					vis.assign( 0 );

				} );

			} );

			return vis;

		} );

		// Primary ray from a probe position
		const traceRay = Fn( ( [ origin, dir ] ) => {

			const tHit = float( 0 ).toVar();
			const stepNormal = vec3( 0, 1, 0 ).toVar();
			const hit = int( 0 ).toVar();
			const hitAlbedo = vec3( 0 ).toVar();

			const cell = marchVoxels( origin, dir, ( vox ) => {

				hit.assign( 1 );
				hitAlbedo.assign( vox.rgb );

			}, ( mask, tMax, stepSign ) => {

				tHit.assign( dot( tMax, mask ).mul( voxelSize ) );
				stepNormal.assign( stepSign.mul( mask ).negate() );

			} );

			const radiance = vec3( 0 ).toVar();

			If( hit.equal( 1 ), () => {

				// Estimate smooth surface normal from 6-neighbor occupancy gradient, falling back to exact DDA face normal
				const gx = voxelOcc( cell.sub( vec3( 1, 0, 0 ) ) ).sub( voxelOcc( cell.add( vec3( 1, 0, 0 ) ) ) );
				const gy = voxelOcc( cell.sub( vec3( 0, 1, 0 ) ) ).sub( voxelOcc( cell.add( vec3( 0, 1, 0 ) ) ) );
				const gz = voxelOcc( cell.sub( vec3( 0, 0, 1 ) ) ).sub( voxelOcc( cell.add( vec3( 0, 0, 1 ) ) ) );
				const grad = vec3( gx, gy, gz ).toConst();
				const useGrad = grad.length().greaterThan( 0.5 ).and( dot( grad, stepNormal ).greaterThan( 0 ) );
				const hitNormal = select( useGrad, grad.normalize(), stepNormal ).toConst();

				const hitPos = origin.add( dir.mul( tHit ) ).toConst();
				const shadowStart = hitPos.add( hitNormal.mul( voxelSize * 0.75 ) ).toConst();
				const ndl = dot( hitNormal, u.toSun ).max( 0 ).toConst();
				const sunVis = select( ndl.greaterThan( 0 ), traceSun( shadowStart, u.toSun ), float( 0 ) );
				const direct = u.sun.mul( ndl ).mul( sunVis );
				const indirect = select( u.bounce.greaterThan( 0.5 ), evaluateBounceIrradiance( hitPos, hitNormal ), vec3( 0 ) );
				const emitted = vec3( 0 ).toVar();

				If( u.hasEmissive.greaterThan( 0.5 ), () => {

					emitted.assign( sampleEmissive( cell ) );

				} );

				radiance.assign( emitted.add( hitAlbedo.mul( hitAlbedo ).mul( 1 / Math.PI ).mul( direct.add( indirect ) ) ) );

			} ).Else( () => {

				radiance.assign( cubeTexture( skyCubeTexture, dir ).level( 0 ).rgb.mul( u.skyIntensity ) );

			} );

			return radiance;

		} );

		// Pass 1 RT: ray radiance buffer for one Y layer of probes
		const traceWidth = 512;
		const traceHeight = Math.max( 1, Math.ceil( probesPerLayer * numRays / traceWidth ) );
		this._traceRT = new RenderTarget( traceWidth, traceHeight, {
			type: HalfFloatType,
			depthBuffer: false,
			minFilter: NearestFilter,
			magFilter: NearestFilter,
			generateMipmaps: false
		} );

		const traceMaterial = new NodeMaterial();
		traceMaterial.name = 'LightProbeGridVoxelBaker / Trace';
		traceMaterial.depthTest = false;
		traceMaterial.depthWrite = false;
		traceMaterial.outputNode = Fn( () => {

			const idx = int( screenCoordinate.y ).mul( traceWidth ).add( int( screenCoordinate.x ) ).toConst();
			const localProbe = idx.div( numRays ).toConst();
			const rayIdx = idx.sub( localProbe.mul( numRays ) ).toConst();
			const iz = localProbe.div( px ).toConst();
			const ix = localProbe.sub( iz.mul( px ) ).toConst();
			const globalProbe = u.layer.mul( probesPerLayer ).add( localProbe );
			const origin = u.pMin.add( vec3( float( ix ), float( u.layer ), float( iz ) ).add( 0.5 ).mul( u.pSpacing ) );
			const rad = vec3( 0 ).toVar();

			If( localProbe.lessThan( probesPerLayer ), () => {

				const valid = validTexNode.load( ivec2( ix, u.layer.mul( pz ).add( iz ) ) ).r;

				If( valid.greaterThan( 0.5 ), () => {

					rad.assign( traceRay( origin, rayDir( float( globalProbe ), float( rayIdx ) ) ) );

				} );

			} );

			return vec4( rad, 1 );

		} )();

		this._traceMaterial = traceMaterial;

		// Pass 2 & 3 RTs: ping-pong 2D atlases holding all probes packed into 7 L2 SH RGBA slots (w of slot 6 = valid flag)
		const shRTOptions = {
			type: HalfFloatType,
			format: RGBAFormat,
			depthBuffer: false,
			minFilter: NearestFilter,
			magFilter: NearestFilter,
			generateMipmaps: false
		};
		this._shA = new RenderTarget( shAtlasW, shAtlasH, shRTOptions );
		this._shB = new RenderTarget( shAtlasW, shAtlasH, shRTOptions );

		// Pass 2: project one Y layer of traced rays into packed L2 SH slots (0..6)
		const traceTexNode = texture( this._traceRT.texture );

		const projectMaterial = new NodeMaterial();
		projectMaterial.name = 'LightProbeGridVoxelBaker / ProjectL2SH';
		projectMaterial.depthTest = false;
		projectMaterial.depthWrite = false;
		projectMaterial.outputNode = Fn( () => {

			const sx = int( screenCoordinate.x ).toConst();
			const sy = int( screenCoordinate.y ).toConst();
			const slot = sx.div( px ).toConst();
			const ix = sx.sub( slot.mul( px ) ).toConst();
			const iz = sy.sub( u.layer.mul( pz ) ).toConst();
			const valid = validTexNode.load( ivec2( ix, sy ) ).r.toConst();
			const result = vec4( 0 ).toVar();

			If( valid.greaterThan( 0.5 ), () => {

				const localProbe = float( iz.mul( px ).add( ix ) ).toConst();
				const globalProbe = float( u.layer.mul( probesPerLayer ) ).add( localProbe ).toConst();
				const accum = vec4( 0 ).toVar();

				Loop( numRays, ( { i } ) => {

					const r = float( i );
					const flat = localProbe.mul( numRays ).add( r );
					const ty = floor( flat.div( traceWidth ) );
					const tx = flat.sub( ty.mul( traceWidth ) );
					const rad = traceTexNode.load( ivec2( int( tx ), int( ty ) ) ).rgb.toConst();
					const d = rayDir( globalProbe, r ).toConst();

					const dx = d.x, dy = d.y, dz = d.z;

					If( slot.equal( 0 ), () => {

						accum.addAssign( vec4( rad.mul( 0.282095 ), rad.x.mul( dy.mul( 0.488603 ) ) ) );

					} ).ElseIf( slot.equal( 1 ), () => {

						const b1 = dy.mul( 0.488603 );
						const b2 = dz.mul( 0.488603 );
						accum.addAssign( vec4( rad.yz.mul( b1 ), rad.xy.mul( b2 ) ) );

					} ).ElseIf( slot.equal( 2 ), () => {

						const b2 = dz.mul( 0.488603 );
						const b3 = dx.mul( 0.488603 );
						accum.addAssign( vec4( rad.z.mul( b2 ), rad.mul( b3 ) ) );

					} ).ElseIf( slot.equal( 3 ), () => {

						const b4 = dx.mul( dy ).mul( 1.092548 );
						const b5 = dy.mul( dz ).mul( 1.092548 );
						accum.addAssign( vec4( rad.mul( b4 ), rad.x.mul( b5 ) ) );

					} ).ElseIf( slot.equal( 4 ), () => {

						const b5 = dy.mul( dz ).mul( 1.092548 );
						const b6 = dz.mul( dz ).mul( 3.0 ).sub( 1.0 ).mul( 0.315392 );
						accum.addAssign( vec4( rad.yz.mul( b5 ), rad.xy.mul( b6 ) ) );

					} ).ElseIf( slot.equal( 5 ), () => {

						const b6 = dz.mul( dz ).mul( 3.0 ).sub( 1.0 ).mul( 0.315392 );
						const b7 = dx.mul( dz ).mul( 1.092548 );
						accum.addAssign( vec4( rad.z.mul( b6 ), rad.mul( b7 ) ) );

					} ).Else( () => {

						const b8 = dx.mul( dx ).sub( dy.mul( dy ) ).mul( 0.546274 );
						accum.addAssign( vec4( rad.mul( b8 ), float( 0 ) ) );

					} );

				} );

				result.assign( accum.mul( 4 * Math.PI / numRays ) );

				If( slot.equal( 6 ), () => {

					result.w.assign( 1.0 );

				} );

			} );

			return result;

		} )();

		this._projectMaterial = projectMaterial;

		// Pass 3: GPU ping-pong neighbor dilation over solid/cavity probes
		this._dilateTexNode = texture( this._shA.texture );

		const dilateMaterial = new NodeMaterial();
		dilateMaterial.name = 'LightProbeGridVoxelBaker / Dilate';
		dilateMaterial.depthTest = false;
		dilateMaterial.depthWrite = false;
		dilateMaterial.outputNode = Fn( () => {

			const sx = int( screenCoordinate.x ).toConst();
			const sy = int( screenCoordinate.y ).toConst();
			const slot = sx.div( px ).toConst();
			const ix = sx.sub( slot.mul( px ) ).toConst();
			const iy = sy.div( pz ).toConst();
			const iz = sy.sub( iy.mul( pz ) ).toConst();

			const selfVal = this._dilateTexNode.load( ivec2( sx, sy ) ).toConst();
			const selfValid = this._dilateTexNode.load( ivec2( ix.add( 6 * px ), sy ) ).w.toConst();
			const out = selfVal.toVar();

			If( selfValid.lessThan( 0.5 ), () => {

				const acc = vec4( 0 ).toVar();
				const wSum = float( 0 ).toVar();

				Loop( 3, 3, 3, ( { i, j, k } ) => {

					const dx = int( i ).sub( 1 ).toConst();
					const dy = int( j ).sub( 1 ).toConst();
					const dz = int( k ).sub( 1 ).toConst();
					const nx = ix.add( dx ).toConst();
					const ny = iy.add( dy ).toConst();
					const nz = iz.add( dz ).toConst();

					const inBounds = nx.greaterThanEqual( 0 ).and( nx.lessThan( px ) )
						.and( ny.greaterThanEqual( 0 ) ).and( ny.lessThan( py ) )
						.and( nz.greaterThanEqual( 0 ) ).and( nz.lessThan( pz ) );

					If( inBounds, () => {

						const nsy = ny.mul( pz ).add( nz ).toConst();
						const nValid = this._dilateTexNode.load( ivec2( nx.add( 6 * px ), nsy ) ).w;

						If( nValid.greaterThan( 0.5 ), () => {

							const dist = abs( float( dx ) ).add( abs( float( dy ) ) ).add( abs( float( dz ) ) );
							const w = float( 1.0 ).div( max( dist, 1.0 ) );
							const nVal = this._dilateTexNode.load( ivec2( slot.mul( px ).add( nx ), nsy ) );
							acc.addAssign( nVal.mul( w ) );
							wSum.addAssign( w );

						} );

					} );

				} );

				If( wSum.greaterThan( 0.0 ), () => {

					out.assign( acc.div( wSum ) );

					If( slot.equal( 6 ), () => {

						out.w.assign( 1.0 );

					} );

				} ).Else( () => {

					out.assign( vec4( 0.0 ) );

				} );

			} );

			return out;

		} )();

		this._dilateMaterial = dilateMaterial;

		// Pass 4: Pack dilated L2 SH atlas directly into LightProbeGrid._renderTarget slices
		const shATexNode = texture( this._shA.texture );

		const packMaterial = new NodeMaterial();
		packMaterial.name = 'LightProbeGridVoxelBaker / PackGrid';
		packMaterial.depthTest = false;
		packMaterial.depthWrite = false;
		packMaterial.outputNode = Fn( () => {

			const ix = int( screenCoordinate.x ).toConst();
			const iy = int( screenCoordinate.y ).toConst();
			const sx = u.packSlot.mul( px ).add( ix );
			const sy = iy.mul( pz ).add( u.packSliceZ );
			const val = shATexNode.load( ivec2( sx, sy ) );

			return select( u.packSlot.equal( 6 ), vec4( val.xyz, float( 0.0 ) ), val );

		} )();

		this._packMaterial = packMaterial;

		// The WebGPU backend packs the whole atlas, padding slices included, in one compute dispatch
		// into a storage texture, and copies it into the grid at once. The render passes above write
		// one slice each, 7 * ( nz + 2 ) passes, and stay for the WebGL backend

		const paddedSlices = pz + 2 * ATLAS_PADDING;
		const atlasDepth = 7 * paddedSlices;

		this._packTexture = new Storage3DTexture( px, py, atlasDepth );
		this._packTexture.name = 'LightProbeGridVoxelBaker / Pack';
		this._packTexture.type = HalfFloatType;
		this._packTexture.minFilter = NearestFilter;
		this._packTexture.magFilter = NearestFilter;
		this._packTexture.generateMipmaps = false;

		this._packRegion = new Box3( new Vector3( 0, 0, 0 ), new Vector3( px, py, atlasDepth ) );

		this._packNode = Fn( () => {

			const id = int( instanceIndex ).toConst();
			const ix = id.mod( px ).toConst();
			const iy = id.div( px ).mod( py ).toConst();
			const z = id.div( px * py ).toConst();
			const slot = z.div( paddedSlices ).toConst();

			// the padding slices repeat the first and last slice of each sub-volume
			const iz = z.sub( slot.mul( paddedSlices ) ).sub( ATLAS_PADDING ).max( int( 0 ) ).min( int( pz - 1 ) ).toConst();
			const val = shATexNode.load( ivec2( slot.mul( px ).add( ix ), iy.mul( pz ).add( iz ) ) ).toConst();

			textureStore( this._packTexture, ivec3( ix, iy, z ), select( slot.equal( 6 ), vec4( val.xyz, float( 0.0 ) ), val ) );

		} )().compute( px * py * atlasDepth ).setName( 'LightProbeGridVoxelBaker / Pack' );

		this._quad = new QuadMesh();

		/**
		 * The bake state: `'idle'` before the first bake, `'baking'` while
		 * {@link LightProbeGridVoxelBaker#step} has work left and `'done'` once
		 * the last bounce is in the grid.
		 *
		 * @type {('idle'|'baking'|'done')}
		 * @readonly
		 * @default 'idle'
		 */
		this.state = 'idle';

		this._pass = 0;
		this._layer = 0;

		/**
		 * Counts from the last voxelization: `voxels`, `probes`, `validProbes`
		 * and `triangles`.
		 *
		 * @type {Object}
		 * @readonly
		 */
		this.stats = {
			voxels: voxelCount,
			probes: totalProbes,
			validProbes: 0,
			triangles: 0
		};

		this.updateBounds();

	}

	/**
	 * How far the bake has got, from `0` to `1`: the share of the probe layers of
	 * all its passes that are traced. `0` before the first bake and `1` once it is
	 * done.
	 *
	 * @type {number}
	 * @readonly
	 */
	get progress() {

		if ( this.state === 'idle' ) return 0;
		if ( this.state === 'done' ) return 1;

		const layers = this.grid.resolution.y;
		const passes = Math.max( 0, Math.round( this.bounces ) ) + 1;

		return Math.min( 1, ( this._pass * layers + this._layer ) / ( passes * layers ) );

	}

	/**
	 * Synchronizes probe and voxel grid bounds with the target `LightProbeGrid`.
	 */
	updateBounds() {

		const grid = this.grid;
		grid.updateBoundingBox();

		const { min, max } = grid.boundingBox;
		const u = this._uniforms;

		u.pMin.value.copy( min );
		u.pMax.value.copy( max );
		u.vMin.value.copy( min ).subScalar( this.voxelSize );

	}

	_ensureEmissiveTexture() {

		if ( this._emissiveTexture !== null ) return;

		const { x: vx, y: vy, z: vz } = this._uniforms.vDims.value;
		this._emissive = new Uint16Array( vx * vy * vz * 4 );
		this._emissiveTexture = createVoxelTexture( this._emissive, vx, vy, vz, HalfFloatType );
		this._emissiveTexNode.value = this._emissiveTexture;

	}

	/**
	 * Voxelizes all visible meshes under `root` on the CPU via triangle rasterization,
	 * sampling per-triangle material colors, emissive colors and maps into the 3D voxel textures.
	 *
	 * Every visible mesh under `root` becomes solid, helpers included, so pass the
	 * geometry's own subtree or list the others in `exclude`.
	 *
	 * @param {Object3D} root - Scene or object hierarchy to voxelize.
	 * @param {Object} [options] - Voxelizer options.
	 * @param {number} [options.minOpacity=0.2] - Materials/texels below this opacity are skipped.
	 * @param {?Set<Object3D>} [options.exclude=null] - Meshes to skip.
	 */
	voxelizeScene( root, options = {} ) {

		this.updateBounds();
		root.updateMatrixWorld( true );

		const minOpacity = options.minOpacity !== undefined ? options.minOpacity : 0.2;
		const exclude = options.exclude || null;

		const { x: vx, y: vy, z: vz } = this._uniforms.vDims.value;
		const { x: loX, y: loY, z: loZ } = this._uniforms.vMin.value;
		const voxelSize = this.voxelSize;
		const invVoxel = 1 / voxelSize;
		const stepSize = voxelSize / 3;
		const voxelCount = vx * vy * vz;

		const sumR = new Uint32Array( voxelCount );
		const sumG = new Uint32Array( voxelCount );
		const sumB = new Uint32Array( voxelCount );
		const counts = new Uint32Array( voxelCount );
		let sumER = null;
		let sumEG = null;
		let sumEB = null;

		const materialCache = new Map();
		const imageCache = new Map();
		let triangleCount = 0;

		const rasterizeTriangle = ( ax, ay, az, bx, by, bz, cx, cy, cz, r8, g8, b8, er, eg, eb ) => {

			const hasTriEmissive = er > 0 || eg > 0 || eb > 0;

			let dAB = ( bx - ax ) * ( bx - ax ) + ( by - ay ) * ( by - ay ) + ( bz - az ) * ( bz - az );
			const dBC = ( cx - bx ) * ( cx - bx ) + ( cy - by ) * ( cy - by ) + ( cz - bz ) * ( cz - bz );
			const dCA = ( ax - cx ) * ( ax - cx ) + ( ay - cy ) * ( ay - cy ) + ( az - cz ) * ( az - cz );

			if ( dBC >= dAB && dBC >= dCA ) {

				const tx = ax, ty = ay, tz = az;
				ax = bx; ay = by; az = bz;
				bx = cx; by = cy; bz = cz;
				cx = tx; cy = ty; cz = tz;
				dAB = dBC;

			} else if ( dCA >= dAB && dCA >= dBC ) {

				const tx = ax, ty = ay, tz = az;
				ax = cx; ay = cy; az = cz;
				cx = bx; cy = by; cz = bz;
				bx = tx; by = ty; bz = tz;
				dAB = dCA;

			}

			const abX = bx - ax, abY = by - ay, abZ = bz - az;
			const acX = cx - ax, acY = cy - ay, acZ = cz - az;
			const baseLen = Math.sqrt( dAB ) || 1e-9;

			const crX = abY * acZ - abZ * acY;
			const crY = abZ * acX - abX * acZ;
			const crZ = abX * acY - abY * acX;
			const altitude = Math.sqrt( crX * crX + crY * crY + crZ * crZ ) / baseLen;

			const nRows = Math.max( 1, Math.ceil( altitude / stepSize ) );

			for ( let row = 0; row <= nRows; row ++ ) {

				const v = row / nRows;
				const oneMinusV = 1 - v;
				const nCols = Math.max( 1, Math.ceil( baseLen * oneMinusV / stepSize ) );

				const px0 = ax + acX * v;
				const py0 = ay + acY * v;
				const pz0 = az + acZ * v;
				const sx = abX * oneMinusV;
				const sy = abY * oneMinusV;
				const sz = abZ * oneMinusV;

				for ( let col = 0; col <= nCols; col ++ ) {

					const u = col / nCols;
					const ix = Math.floor( ( px0 + sx * u - loX ) * invVoxel );
					const iy = Math.floor( ( py0 + sy * u - loY ) * invVoxel );
					const iz = Math.floor( ( pz0 + sz * u - loZ ) * invVoxel );

					if ( ix < 0 || iy < 0 || iz < 0 || ix >= vx || iy >= vy || iz >= vz ) continue;

					const idx = ix + vx * ( iy + vy * iz );
					sumR[ idx ] += r8;
					sumG[ idx ] += g8;
					sumB[ idx ] += b8;
					counts[ idx ] ++;

					if ( hasTriEmissive ) {

						sumER[ idx ] += er;
						sumEG[ idx ] += eg;
						sumEB[ idx ] += eb;

					}

				}

			}

		};

		const processMesh = ( mesh, matrixWorld ) => {

			const geometry = mesh.geometry;
			const posAttr = geometry.getAttribute( 'position' );
			if ( posAttr === undefined ) return;

			const index = geometry.index;
			const materials = Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ];
			const vertexCount = index !== null ? index.count : posAttr.count;
			const groups = ( Array.isArray( mesh.material ) && geometry.groups.length > 0 )
				? geometry.groups
				: [ { start: 0, count: vertexCount, materialIndex: 0 } ];

			const hiX = loX + vx * voxelSize;
			const hiY = loY + vy * voxelSize;
			const hiZ = loZ + vz * voxelSize;

			for ( let g = 0; g < groups.length; g ++ ) {

				const group = groups[ g ];
				const material = materials[ group.materialIndex ];
				if ( ! material || material.visible === false ) continue;

				const info = getMaterialInfo( material, materialCache, imageCache );
				if ( info.opacity < minOpacity ) continue;

				const uvAttr = info.map !== null ? geometry.getAttribute( info.map.channel > 0 ? 'uv' + info.map.channel : 'uv' ) : null;
				const emissiveUVAttr = info.emissiveMap !== null ? geometry.getAttribute( info.emissiveMap.channel > 0 ? 'uv' + info.emissiveMap.channel : 'uv' ) : null;
				// Metals have no diffuse albedo, but only diffuse bounces are traced:
				// keep part of it to stand in for the light they reflect specularly
				const diffuseScale = 1 - info.metalness * 0.7;
				const start = group.start;
				const end = Math.min( vertexCount, group.start + group.count );

				for ( let i = start; i + 2 < end; i += 3 ) {

					const ia = index !== null ? index.getX( i ) : i;
					const ib = index !== null ? index.getX( i + 1 ) : i + 1;
					const ic = index !== null ? index.getX( i + 2 ) : i + 2;

					_va.fromBufferAttribute( posAttr, ia ).applyMatrix4( matrixWorld );
					_vb.fromBufferAttribute( posAttr, ib ).applyMatrix4( matrixWorld );
					_vc.fromBufferAttribute( posAttr, ic ).applyMatrix4( matrixWorld );

					if ( Math.max( _va.x, _vb.x, _vc.x ) < loX || Math.min( _va.x, _vb.x, _vc.x ) > hiX ) continue;
					if ( Math.max( _va.y, _vb.y, _vc.y ) < loY || Math.min( _va.y, _vb.y, _vc.y ) > hiY ) continue;
					if ( Math.max( _va.z, _vb.z, _vc.z ) < loZ || Math.min( _va.z, _vb.z, _vc.z ) > hiZ ) continue;

					let alpha = info.opacity;
					if ( info.color !== null ) _albedo.copy( info.color ); else _albedo.setRGB( 1, 1, 1 );

					if ( uvAttr !== null && uvAttr !== undefined ) {

						_uva.fromBufferAttribute( uvAttr, ia );
						_uvb.fromBufferAttribute( uvAttr, ib );
						_uvc.fromBufferAttribute( uvAttr, ic );
						_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

						const texAlpha = sampleTexture( info.map, info.mapSampler, _uva, _texColor );
						if ( info.mapAlpha === true ) alpha *= texAlpha;
						_albedo.multiply( _texColor );

					}

					if ( info.alphaTest > 0 && alpha < info.alphaTest ) continue;
					if ( alpha < minOpacity ) continue;

					if ( info.unlit ) {

						_emissive.copy( _albedo );
						_albedo.setRGB( 0, 0, 0 );

					} else if ( info.emissive !== null ) {

						_emissive.copy( info.emissive ).multiplyScalar( info.emissiveIntensity );

						if ( emissiveUVAttr !== null && emissiveUVAttr !== undefined ) {

							_uva.fromBufferAttribute( emissiveUVAttr, ia );
							_uvb.fromBufferAttribute( emissiveUVAttr, ib );
							_uvc.fromBufferAttribute( emissiveUVAttr, ic );
							_uva.add( _uvb ).add( _uvc ).multiplyScalar( 1 / 3 );

							sampleTexture( info.emissiveMap, info.emissiveMapSampler, _uva, _texColor );
							_emissive.multiply( _texColor );

						}

					} else {

						_emissive.setRGB( 0, 0, 0 );

					}

					const er = Math.max( 0, _emissive.r );
					const eg = Math.max( 0, _emissive.g );
					const eb = Math.max( 0, _emissive.b );

					if ( ( er > 0 || eg > 0 || eb > 0 ) && sumER === null ) {

						sumER = new Float32Array( voxelCount );
						sumEG = new Float32Array( voxelCount );
						sumEB = new Float32Array( voxelCount );

					}

					const r8 = Math.min( 255, Math.max( 0, Math.round( _albedo.r * diffuseScale * 255 ) ) );
					const g8 = Math.min( 255, Math.max( 0, Math.round( _albedo.g * diffuseScale * 255 ) ) );
					const b8 = Math.min( 255, Math.max( 0, Math.round( _albedo.b * diffuseScale * 255 ) ) );

					rasterizeTriangle( _va.x, _va.y, _va.z, _vb.x, _vb.y, _vb.z, _vc.x, _vc.y, _vc.z, r8, g8, b8, er, eg, eb );
					triangleCount ++;

				}

			}

		};

		root.traverseVisible( ( object ) => {

			if ( object.isMesh !== true || object.isSkyMesh === true || object.geometry === undefined ) return;
			if ( exclude !== null && exclude.has( object ) ) return;

			if ( object.isInstancedMesh === true ) {

				for ( let i = 0; i < object.count; i ++ ) {

					object.getMatrixAt( i, _matrix );
					_matrix.premultiply( object.matrixWorld );
					processMesh( object, _matrix );

				}

			} else {

				processMesh( object, object.matrixWorld );

			}

		} );

		const voxels = this.voxels;

		for ( let i = 0; i < voxelCount; i ++ ) {

			const c = counts[ i ];
			const off = i * 4;

			if ( c > 0 ) {

				voxels[ off ] = Math.min( 255, Math.round( Math.sqrt( sumR[ i ] / ( c * 255 ) ) * 255 ) );
				voxels[ off + 1 ] = Math.min( 255, Math.round( Math.sqrt( sumG[ i ] / ( c * 255 ) ) * 255 ) );
				voxels[ off + 2 ] = Math.min( 255, Math.round( Math.sqrt( sumB[ i ] / ( c * 255 ) ) * 255 ) );
				voxels[ off + 3 ] = 255;

			} else {

				voxels[ off ] = 0;
				voxels[ off + 1 ] = 0;
				voxels[ off + 2 ] = 0;
				voxels[ off + 3 ] = 0;

			}

		}

		let hasEmissive = false;

		if ( sumER !== null ) {

			this._ensureEmissiveTexture();
			const emissive = this._emissive;
			emissive.fill( 0 );

			for ( let i = 0; i < voxelCount; i ++ ) {

				const c = counts[ i ];

				if ( c > 0 && ( sumER[ i ] > 0 || sumEG[ i ] > 0 || sumEB[ i ] > 0 ) ) {

					const off = i * 4;
					const invC = 1 / c;
					emissive[ off ] = toHalfFloat( sumER[ i ] * invC );
					emissive[ off + 1 ] = toHalfFloat( sumEG[ i ] * invC );
					emissive[ off + 2 ] = toHalfFloat( sumEB[ i ] * invC );
					hasEmissive = true;

				}

			}

			if ( hasEmissive ) this._emissiveTexture.needsUpdate = true;

		}

		this._uniforms.hasEmissive.value = hasEmissive ? 1 : 0;

		this.updateProbeValidity();
		this.voxelTexture.needsUpdate = true;
		this.stats.triangles = triangleCount;

	}

	/**
	 * Fast-path CPU voxelizer for axis-aligned box arrays `{ x, y, z, w, h, d, color, emissive }`.
	 *
	 * @param {Array<Object>} boxes - Boxes with center `(x, y, z)`, extents `(w, h, d)`, linear `Color` `color`, and optional linear `Color` `emissive`.
	 */
	voxelizeBoxes( boxes ) {

		this.updateBounds();

		const { x: vx, y: vy, z: vz } = this._uniforms.vDims.value;
		const { x: loX, y: loY, z: loZ } = this._uniforms.vMin.value;
		const voxelSize = this.voxelSize;
		const voxels = this.voxels;

		voxels.fill( 0 );

		const hasEmissive = boxes.some( ( b ) => b.emissive !== undefined && b.emissive !== null && hasColor( b.emissive ) );
		let emissive = null;

		if ( hasEmissive ) {

			this._ensureEmissiveTexture();
			emissive = this._emissive;
			emissive.fill( 0 );

		}

		for ( let i = 0; i < boxes.length; i ++ ) {

			const b = boxes[ i ];
			const r8 = Math.min( 255, Math.max( 0, Math.round( Math.sqrt( Math.max( 0, b.color.r ) ) * 255 ) ) );
			const g8 = Math.min( 255, Math.max( 0, Math.round( Math.sqrt( Math.max( 0, b.color.g ) ) * 255 ) ) );
			const b8 = Math.min( 255, Math.max( 0, Math.round( Math.sqrt( Math.max( 0, b.color.b ) ) * 255 ) ) );

			const hasBoxEmissive = emissive !== null && b.emissive !== undefined && b.emissive !== null;
			const er16 = hasBoxEmissive ? toHalfFloat( b.emissive.r ) : 0;
			const eg16 = hasBoxEmissive ? toHalfFloat( b.emissive.g ) : 0;
			const eb16 = hasBoxEmissive ? toHalfFloat( b.emissive.b ) : 0;

			const x0 = Math.max( 0, Math.floor( ( b.x - b.w / 2 - loX ) / voxelSize ) );
			const x1 = Math.min( vx - 1, Math.floor( ( b.x + b.w / 2 - loX ) / voxelSize ) );
			const y0 = Math.max( 0, Math.floor( ( b.y - b.h / 2 - loY ) / voxelSize ) );
			const y1 = Math.min( vy - 1, Math.floor( ( b.y + b.h / 2 - loY ) / voxelSize ) );
			const z0 = Math.max( 0, Math.floor( ( b.z - b.d / 2 - loZ ) / voxelSize ) );
			const z1 = Math.min( vz - 1, Math.floor( ( b.z + b.d / 2 - loZ ) / voxelSize ) );

			for ( let iz = z0; iz <= z1; iz ++ ) {

				const zOff = iz * vy;

				for ( let iy = y0; iy <= y1; iy ++ ) {

					const rowOff = ( zOff + iy ) * vx;

					for ( let ix = x0; ix <= x1; ix ++ ) {

						const off = ( rowOff + ix ) * 4;
						voxels[ off ] = r8;
						voxels[ off + 1 ] = g8;
						voxels[ off + 2 ] = b8;
						voxels[ off + 3 ] = 255;

						if ( emissive !== null ) {

							emissive[ off ] = er16;
							emissive[ off + 1 ] = eg16;
							emissive[ off + 2 ] = eb16;
							emissive[ off + 3 ] = 0;

						}

					}

				}

			}

		}

		if ( hasEmissive ) this._emissiveTexture.needsUpdate = true;
		this._uniforms.hasEmissive.value = hasEmissive ? 1 : 0;

		this.updateProbeValidity();
		this.voxelTexture.needsUpdate = true;
		this.stats.triangles = 0;

	}

	/**
	 * Updates which probes are in open air from the voxels and the seeds: those are
	 * traced, the others are filled in from their neighbors. `voxelizeScene()` and
	 * `voxelizeBoxes()` call it; call it after editing {@link LightProbeGridVoxelBaker#voxels}
	 * or {@link LightProbeGridVoxelBaker#seeds}. For the rays to see edited voxels
	 * too, set `voxelTexture.needsUpdate` to `true`.
	 */
	updateProbeValidity() {

		const u = this._uniforms;
		const { x: vx, y: vy, z: vz } = u.vDims.value;
		const { x: loX, y: loY, z: loZ } = u.vMin.value;
		const { x: pMinX, y: pMinY, z: pMinZ } = u.pMin.value;
		const { x: spX, y: spY, z: spZ } = u.pSpacing.value;
		const res = this.grid.resolution;
		const px = res.x;
		const py = res.y;
		const pz = res.z;
		const voxelSize = this.voxelSize;
		const voxels = this.voxels;
		const validRGBA = this._validRGBA;

		const airMask = ( this.seeds !== null && this.seeds.length > 0 )
			? floodFillAir( voxels, u.vDims.value, u.vMin.value, voxelSize, this.seeds )
			: null;

		let validCount = 0;

		for ( let iy = 0; iy < py; iy ++ ) {

			const wy = pMinY + ( iy + 0.5 ) * spY;
			const viy = Math.max( 0, Math.min( vy - 1, Math.floor( ( wy - loY ) / voxelSize ) ) );

			for ( let iz = 0; iz < pz; iz ++ ) {

				const wz = pMinZ + ( iz + 0.5 ) * spZ;
				const viz = Math.max( 0, Math.min( vz - 1, Math.floor( ( wz - loZ ) / voxelSize ) ) );
				const baseV = ( viz * vy + viy ) * vx;

				for ( let ix = 0; ix < px; ix ++ ) {

					const wx = pMinX + ( ix + 0.5 ) * spX;
					const vix = Math.max( 0, Math.min( vx - 1, Math.floor( ( wx - loX ) / voxelSize ) ) );
					const vIdx = baseV + vix;
					const pIdx = ( iy * pz + iz ) * px + ix;
					const isValid = airMask !== null ? airMask[ vIdx ] : ( voxels[ vIdx * 4 + 3 ] === 0 ? 1 : 0 );
					validCount += isValid;

					const off = pIdx * 4;
					const v8 = isValid ? 255 : 0;
					validRGBA[ off ] = v8;
					validRGBA[ off + 1 ] = v8;
					validRGBA[ off + 2 ] = v8;
					validRGBA[ off + 3 ] = 255;

				}

			}

		}

		this._validTexture.needsUpdate = true;
		this.stats.validProbes = validCount;

	}

	/**
	 * Starts (or restarts) an incremental multi-bounce GPU bake by inspecting `scene`
	 * for the active directional/sun light and sky (or background).
	 *
	 * @param {WebGPURenderer} renderer - The active renderer (used to capture the sky cubemap).
	 * @param {Scene} scene - The scene containing the directional light and optional sky.
	 */
	startBake( renderer, scene ) {

		this.updateBounds();

		// Discover active directional / sun light and optional SkyMesh in the scene
		let dirLight = null;
		let skyMesh = null;

		scene.traverseVisible( ( object ) => {

			if ( dirLight === null && ( object.isDirectionalLight === true || object.isSunLight === true ) ) dirLight = object;
			if ( skyMesh === null && object.isSkyMesh === true ) skyMesh = object;

		} );

		if ( dirLight !== null ) {

			dirLight.updateMatrixWorld( true );
			dirLight.getWorldPosition( _lightPos );

			if ( dirLight.target ) {

				dirLight.target.updateMatrixWorld( true );
				dirLight.target.getWorldPosition( _targetPos );
				_lightDir.subVectors( _lightPos, _targetPos );

			} else {

				_lightDir.copy( _lightPos );

			}

			if ( _lightDir.lengthSq() > 0 ) _lightDir.normalize(); else _lightDir.set( 0, 1, 0 );

			this._uniforms.toSun.value.copy( _lightDir );
			this._uniforms.sun.value.copy( dirLight.color ).multiplyScalar( dirLight.intensity );
			this._uniforms.castShadows.value = ( dirLight.castShadow && renderer.shadowMap.enabled ) ? 1 : 0;

		} else {

			this._uniforms.toSun.value.set( 0, 1, 0 );
			this._uniforms.sun.value.setRGB( 0, 0, 0 );
			this._uniforms.castShadows.value = 0;

		}

		// Capture the sky, or the background, into the cubemap that escaping rays sample
		const hasSky = skyMesh !== null || scene.background !== null || Boolean( scene.backgroundNode );

		if ( hasSky ) {

			const prevRT = renderer.getRenderTarget();
			const prevCubeFace = renderer.getActiveCubeFace();
			const prevMipLevel = renderer.getActiveMipmapLevel();
			const prevXrEnabled = renderer.xr.enabled;
			const prevInspector = renderer.inspector ? renderer.inspector.enabled : false;
			const hasSunDisc = skyMesh !== null && skyMesh.showSunDisc !== undefined;
			const prevSunDisc = hasSunDisc ? skyMesh.showSunDisc.value : false;

			try {

				if ( renderer.inspector ) renderer.inspector.enabled = false;
				renderer.xr.enabled = false;

				if ( skyMesh !== null ) {

					// Render the sky on its own, in place, so the scene graph is left untouched
					if ( hasSunDisc ) skyMesh.showSunDisc.value = false;
					this._skyCubeCamera.update( renderer, skyMesh );

				} else {

					const skyScene = this._skyScene;
					skyScene.background = scene.background;
					skyScene.backgroundNode = scene.backgroundNode;
					skyScene.backgroundIntensity = scene.backgroundIntensity;
					skyScene.backgroundRotation.copy( scene.backgroundRotation );
					this._skyCubeCamera.update( renderer, skyScene );

				}

			} finally {

				if ( hasSunDisc ) skyMesh.showSunDisc.value = prevSunDisc;
				renderer.xr.enabled = prevXrEnabled;
				renderer.setRenderTarget( prevRT, prevCubeFace, prevMipLevel );
				if ( renderer.inspector ) renderer.inspector.enabled = prevInspector;

			}

		}

		this._uniforms.skyIntensity.value = hasSky ? 1 : 0;
		this._pass = 0;
		this._layer = 0;
		this.state = 'baking';

	}

	_dilateAndPack( renderer ) {

		const res = this.grid.resolution;
		const nx = res.x;
		const ny = res.y;
		const nz = res.z;
		const u = this._uniforms;

		const quad = this._quad;

		// Ping-pong GPU dilation (even count leaves final dilated result in _shA)
		this._shA.viewport.set( 0, 0, this._shAtlasW, this._shAtlasH );
		this._shB.viewport.set( 0, 0, this._shAtlasW, this._shAtlasH );
		quad.material = this._dilateMaterial;

		for ( let iter = 0; iter < DILATION_PASSES; iter ++ ) {

			const src = ( iter & 1 ) === 0 ? this._shA : this._shB;
			const dst = ( iter & 1 ) === 0 ? this._shB : this._shA;

			this._dilateTexNode.value = src.texture;
			renderer.setRenderTarget( dst );
			quad.render( renderer );

		}

		// Pack dilated L2 SH into LightProbeGrid._renderTarget (with boundary padding)

		if ( renderer.backend.isWebGPUBackend === true ) {

			renderer.compute( this._packNode );
			renderer.copyTextureToTexture( this._packTexture, this.grid._renderTarget.texture, this._packRegion );

			return;

		}

		const gridRT = this.grid._renderTarget;
		const paddedSlices = nz + 2 * ATLAS_PADDING;
		_viewport.copy( gridRT.viewport );
		gridRT.viewport.set( 0, 0, nx, ny );
		quad.material = this._packMaterial;

		for ( let t = 0; t < 7; t ++ ) {

			u.packSlot.value = t;
			const base = t * paddedSlices;

			for ( let iz = 0; iz < nz; iz ++ ) {

				u.packSliceZ.value = iz;

				renderer.setRenderTarget( gridRT, base + ATLAS_PADDING + iz );
				quad.render( renderer );

				if ( iz === 0 ) {

					renderer.setRenderTarget( gridRT, base );
					quad.render( renderer );

				}

				if ( iz === nz - 1 ) {

					renderer.setRenderTarget( gridRT, base + ATLAS_PADDING + nz );
					quad.render( renderer );

				}

			}

		}

		gridRT.viewport.copy( _viewport );

	}

	/**
	 * Advances the incremental bake by up to `this.layersPerFrame` Y layers.
	 *
	 * @param {WebGPURenderer} renderer - The active renderer.
	 */
	step( renderer ) {

		if ( this.state !== 'baking' || renderer.initialized === false ) return;

		const res = this.grid.resolution;
		const py = res.y;
		const pz = res.z;
		const u = this._uniforms;
		const quad = this._quad;

		const prevRT = renderer.getRenderTarget();
		const prevCubeFace = renderer.getActiveCubeFace();
		const prevMipLevel = renderer.getActiveMipmapLevel();
		const prevAutoClear = renderer.autoClear;
		const prevXrEnabled = renderer.xr.enabled;
		const prevInspector = renderer.inspector ? renderer.inspector.enabled : false;

		if ( renderer.inspector ) renderer.inspector.enabled = false;
		renderer.xr.enabled = false;
		renderer.autoClear = false;

		try {

			for ( let k = 0; k < this.layersPerFrame && this._layer < py; k ++ ) {

				const layer = this._layer ++;
				u.layer.value = layer;
				u.seed.value = this._pass * 131 + 1;
				u.bounce.value = this._pass > 0 ? 1 : 0;

				quad.material = this._traceMaterial;
				renderer.setRenderTarget( this._traceRT );
				quad.render( renderer );

				quad.material = this._projectMaterial;
				this._shA.viewport.set( 0, layer * pz, this._shAtlasW, pz );
				renderer.setRenderTarget( this._shA );
				quad.render( renderer );

			}

			if ( this._layer >= py ) {

				this._dilateAndPack( renderer );

				const totalBounces = Math.max( 0, Math.round( this.bounces ) );
				this._layer = 0;
				this._pass ++;

				if ( this._pass > totalBounces ) {

					this.state = 'done';

				}

			}

		} finally {

			renderer.autoClear = prevAutoClear;
			renderer.xr.enabled = prevXrEnabled;
			renderer.setRenderTarget( prevRT, prevCubeFace, prevMipLevel );
			if ( renderer.inspector ) renderer.inspector.enabled = prevInspector;

		}

	}

	/**
	 * Frees all GPU resources owned by this baker (does not dispose the target `LightProbeGrid`).
	 */
	dispose() {

		this.voxelTexture.dispose();
		this._emptyEmissiveTexture.dispose();
		if ( this._emissiveTexture !== null ) this._emissiveTexture.dispose();
		this._validTexture.dispose();
		this._traceRT.dispose();
		this._shA.dispose();
		this._shB.dispose();
		this._skyTarget.dispose();
		this._traceMaterial.dispose();
		this._projectMaterial.dispose();
		this._dilateMaterial.dispose();
		this._packMaterial.dispose();
		this._packTexture.dispose();
		this._packNode.dispose();

	}

}

export { LightProbeGridVoxelBaker };
