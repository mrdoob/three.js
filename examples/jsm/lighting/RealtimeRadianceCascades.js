import { BackSide, Box3, BufferAttribute, BufferGeometry, DepthTexture, EquirectangularReflectionMapping, EquirectangularRefractionMapping, FloatType, FrontSide, GPUTimer, HalfFloatType, Matrix4, NodeMaterial, QuadMesh, ReadbackBuffer, RenderTarget, Sphere, StorageBufferAttribute, StorageTexture, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Break, Fn, If, LTC_Evaluate, Loop, abs, atan, atomicAdd, atomicLoad, atomicMax, atomicMin, atomicStore, cameraPosition, ceil, clamp, cos, cross, diffuseColor, dot, equirectUV, exp, exp2, float, floatBitsToUint, floor, fract, getDistanceAttenuation, getViewPosition, hash, instanceIndex, int, invocationLocalIndex, isBackgroundDepth, ivec2, ivec3, ivec4, log2, mat3, max, metalness, min, mix, mrt, normalWorld, normalWorldGeometry, normalize, output, packHalf2x16, packUnorm2x16, pmremTexture, positionWorld, screenUV, select, sharedUniformGroup, sin, smoothstep, sqrt, step, storage, texture, textureStore, uint, uintBitsToFloat, uniform, uniformArray, unpackHalf2x16, unpackUnorm2x16, uv, uvec2, uvec3, vec2, vec3, vec4, velocity, workgroupArray, workgroupBarrier } from 'three/tsl';

import { MeshBVH, SAH } from 'three-mesh-bvh';
import { BVHComputeData, rayIntersectionResultStruct, rayStruct, wgslTagFn } from 'three-mesh-bvh/webgpu';

// empty slots of the hash tables, and missing probes

const EMPTY = 0xffffffff;
const NONE = 0xffffffff;

// the most slots a hash table lookup or insertion probes, the tables are at most a quarter full

const MAX_PROBES = 64;

// the deposits of a frame are summed as fixed point integers, since WGSL has no float atomics: the
// radiance per channel, the rays that pass the interval and the rays of a bin

const SCALE = 2 ** 14;
const WORDS = 5;

// a bin takes at most this many rays per frame, so that the sums of the clamped radiance of its rays fit in
// 32 bits: close to the camera, a probe covers thousands of pixels

const MAX_RAYS = 512;

// the rays with which a probe of the finest cascade gets half of its full weight, four times as many per cascade: new
// probes with few rays count less, but among converged ones, those that cover more pixels do not count more

const CONVERGED_RAYS = 128;

// surfaces select their cells from a point this share of the spacing in front of them: the positions of the
// G-buffer come from a depth buffer, so a surface on a cell boundary, e.g. a floor at y = 0, would select the
// cells on both sides of it from pixel to pixel

const KEY_OFFSET = 0.25;

// fixed point increments of the R2 low-discrepancy sequence, as in chandra

const R2 = [ 3242174889, 2447445413 ];

// the texels of the octahedral irradiance maps of the probes along each axis

const IRRADIANCE_SIZE = 6;
const IRRADIANCE_TEXELS = IRRADIANCE_SIZE * IRRADIANCE_SIZE;

// the counters of a frame, per cascade: the slots allocated, the slots freed for the next frame and the probes;
// then the probes allocated in the finest cascade and the rays of the coarsest probes

const ALLOCATED = 0, FREED = 1, PROBES = 2;

// the most point and spot lights, and the most rect area lights, that light the hits: every hit weighs all of them

const MAX_LIGHTS = 256;

// the share of the light of a hit below which the lights trace their shadow ray only sometimes, see _lightRadiance()

const LIGHT_SHARE = 0.1;

// the words of a triangle in the scene buffer: its material, and with textures the half floats of the means of its
// diffuse and emissive textures, and the points of a triangle at which they are averaged

const TRIANGLE_WORDS = 4;
const TEXTURE_SAMPLES = 16;

const _position = /*@__PURE__*/ new Vector3();
const _direction = /*@__PURE__*/ new Vector3();
const _rotation = /*@__PURE__*/ new Matrix4();
const _entry = /*@__PURE__*/ new Float32Array( 8 );
const _size = /*@__PURE__*/ new Vector2();

/**
 * Real-time diffuse global illumination with "Split Radiance Cascades" (Freeman, Sannikov and Pitt-Francis,
 * 2026), following its reference implementation [chandra]{@link https://github.com/entropylost/chandra} as
 * closely as WebGPU allows.
 *
 * Every frame:
 *
 * - The scene is rendered into a G-buffer of the lit color, the diffuse color, the geometry normal, depth
 * and, with `velocity`, the velocity.
 * - Every visible surface allocates the probe of its cell in sparse hash tables, one per cascade. The cells
 * grow with the Chebyshev distance to the camera in levels of detail, and near the boundary of a level the
 * surfaces use both levels ("blending radius"). Secondary probes, two levels coarser, sit at the hits of the
 * rays of the last frame. The coarser cascades halve the cells of the finer ones.
 * - The probes keep their slot, and so their history, while they live: primary probes as long as a pixel
 * lands in them, secondary ones for 10 frames after a hit landed in them, coarser ones as long as a finer
 * probe in them does. Freed slots go to a free list.
 * - Every pixel traces a ray through a {@link https://github.com/gkjohnson/three-mesh-bvh three-mesh-bvh} BVH of the scene, in a direction of an
 * R2 sequence over the rays of its probes, and every hit of the last frame traces a secondary ray. A hit adds
 * its emission, the light of the sun, which a shadow ray or the shadow map of the sun (`useShadowMap`) occludes,
 * the light of one of the point, spot and rect area lights, picked in proportion to its light at the hit, which a
 * shadow ray occludes, and the irradiance of its secondary probe ("infinite bounces"). A ray adds its radiance to the cascade whose interval holds its hit distance, and its
 * transmittance to the cascades below ("ray splitting").
 * - The bins sum their rays, and decay their sums by `qualityDecay` every frame. The probes count their rays
 * likewise ("quality"), and probes with few rays weigh less in the merge and the final gather.
 * - The cascades are merged from the coarsest one down, and the probes of the finest one are projected into
 * octahedral maps of their irradiance, which the pixels interpolate.
 *
 * Differences from chandra, due to WebGPU: the hash tables only hold 32-bit keys, with the cells modulo 512,
 * and are rebuilt every frame with lock-free insertions by `atomicMin()`, since TSL has no compare-exchange;
 * the probes find their slot of the last frame in the last frame's table. The deposits are summed in fixed
 * point, since WGSL has no float atomics, and the radiance of a ray is clamped to `maxRadiance`. Rays start
 * a share of the probe spacing off the surface, since the G-buffer positions come from a depth buffer. Two changes
 * lower the error against path tracing: the weights of the probes saturate with their ray counts, see
 * `CONVERGED_RAYS`, and the bins of the finest cascade keep where in them their light comes from, see
 * `encodeCentroid()`.
 *
 * The options are properties that can change at any time, they apply in the next `update()`, or before it in
 * `getCompositeNode()`, `getIrradianceNode()` and `getTextureNode()`: the ones of the probe layout and of the
 * levels of detail (`spacing`, `levelDistance`, `levels`, `cascades`, `directions`, `maxProbes`,
 * `orientations`) clear the probes and rebuild the passes, `secondary`, `useQualityWeight`,
 * `velocity`, `composite` and `useShadowMap` rebuild the passes, the others are uniforms. `velocity` and `composite`
 * also replace the G-buffer. Fetch the nodes again after the passes were rebuilt, before `update()`, which renders the
 * G-buffer they read.
 *
 * The light reaches the image in one of two ways. `getCompositeNode()` adds it to the lit colors of the G-buffer, for
 * temporal anti-aliasing. Or the materials light themselves with `getIrradiance()` while the scene renders again, e.g.
 * in a multisampled pass, which applies it in their own lighting:
 * ```js
 * const cascades = new RealtimeRadianceCascades( { composite: false } );
 * const scenePass = pass( scene, camera, { samples: 4 } );
 * scenePass.contextNode = builtinIndirectDiffuseContext( cascades.getIrradiance() );
 * ```
 *
 * The geometry of the scene is static, see `setScene()` and `setSceneData()`. The camera, the lights and the colors
 * of the materials can change every frame: the sun, see `sun`, and the visible point, spot and rect area lights of
 * the scene of `update()`, at most 256 of each. The direct light of the analytic lights is left to the materials of
 * the G-buffer, the cascades add its bounces; emissive surfaces and the sky, an equirectangular or cube texture in
 * `scene.background`, light the scene only through the cascades. The rays see the colors and the emissive colors of
 * the materials, times the mean of their `map`, `metalnessMap`, `emissiveMap` and vertex colors over each triangle, which
 * `setScene()` takes once: large triangles bounce one color. Meshes parented to a light, e.g. its helper or bulb, are left out, and the
 * shadow rays see every other mesh, so a light inside a closed mesh does not bounce.
 *
 * A hit that the lights reach traces a shadow ray to one of them, and every hit weighs all of them. Point and spot
 * lights reach everything by default: give local ones a `distance`, beyond which they reach nothing, so that the hits
 * beyond it trace no shadow ray for them. Lights that add less than a tenth of the light of a hit trace it only
 * sometimes.
 *
 * Adapting the quality to the frame time is left to the application, e.g. to a {@link RadianceCascadesAdaptiveQuality}.
 * To control the cost, `quality` and `halfResolution` can change every frame, and `renderSize` when the G-buffer may
 * be resized. To measure it, `frame`, `finishedFrame` and `finishedTime` tell how fast the GPU finishes the frames,
 * `readGPUTime()` the GPU time of the passes, and `version` when the passes were built again.
 *
 * This class can only be used with {@link WebGPURenderer} and a WebGPU backend.
 *
 * @three_import import { RealtimeRadianceCascades } from 'three/addons/lighting/RealtimeRadianceCascades.js';
 */
class RealtimeRadianceCascades {

	/**
	 * Constructs new real-time radiance cascades.
	 *
	 * @param {Object} [options] - The options.
	 * @param {number} [options.spacing=0.0625] - The probe spacing of the finest cascade in the first level of detail, in world units.
	 * @param {number} [options.levelDistance=4] - The Chebyshev distance from the camera that the first level of detail covers, every
	 * further level doubles it and the spacing. `2 * levelDistance / spacing` must stay below 510.
	 * @param {number} [options.levels=16] - The levels of detail, at most 16, surfaces beyond the last one get no light.
	 * @param {number} [options.blendingRadius=1.1] - Surfaces within this factor of the distance of the next level of detail use both
	 * levels, `1` uses one level, `2` blends across the whole level.
	 * @param {number} [options.cascades=4] - The cascades.
	 * @param {number} [options.directions=4] - The directions of the finest cascade along the polar axis, there are twice as many
	 * around it, so 4 gives 32 directions. Every cascade doubles them along both axes.
	 * @param {number} [options.maxProbes=32768] - The most probes of the finest cascade, every coarser one has 1.25 / 3^n as many.
	 * @param {number} [options.rayStride=1] - The size of the cells of pixels of which a random pixel traces a ray every frame, `1`
	 * traces a ray from every pixel, as in chandra. Lower qualities widen the cells, see `quality`.
	 * @param {boolean} [options.secondary=true] - Whether the hits of the rays get the light of secondary probes.
	 * @param {number} [options.qualityDecay=0.97] - The factor of the sums of the bins and of the ray counts of the probes per frame.
	 * @param {number} [options.minDirectionWeight=2] - The sums of a bin with at most this many rays do not decay.
	 * @param {boolean} [options.useQualityWeight=true] - Whether probes with few rays weigh less in the merge and the final
	 * gather.
	 * @param {number} [options.maxLifetime=1] - The frames a primary probe lives after a ray of a pixel was deposited into it.
	 * @param {boolean} [options.orientations=false] - Whether the probes of a cell are split by the dominant axis of the normals, so
	 * that e.g. a floor and a wall meeting in a cell do not share probes. chandra does not split them.
	 * @param {number} [options.secondaryLifetime=10] - The frames a secondary probe lives after a hit landed in it.
	 * @param {number} [options.maxRadiance=500] - The radiance of a ray is clamped to this, for the fixed point sums.
	 * @param {boolean} [options.adaptiveLOD=true] - Whether the levels of detail coarsen while the cascades are nearly full, so that
	 * views that need more probes than `maxProbes` get coarser probes instead of none, see `lodBias`.
	 * @param {boolean} [options.velocity=false] - Whether the G-buffer has a velocity texture, e.g. for {@link TRAANode}. TRAA jitters
	 * the camera in the render pipeline, so call `update()` there too, e.g. from `OnBeforeFrameUpdate()` in a `Fn()` that
	 * returns the composite.
	 * @param {boolean} [options.composite=true] - Whether the G-buffer has the lit and the diffuse color that `getCompositeNode()`
	 * reads. Without them, it is a cheaper pre-pass, for materials that light themselves with `getIrradiance()`.
	 * @param {boolean} [options.useShadowMap=true] - Whether the hits read the light of the sun from its shadow map, where the map
	 * covers them, instead of tracing a shadow ray. The sun must cast shadows.
	 * @param {number} [options.quality=1] - The share of the rays and the fineness of the probes, from 0 to 1, see `quality`.
	 * @param {boolean} [options.halfResolution=false] - Whether the pixels interpolate the light of a grid of 2x2 pixels, see `halfResolution`.
	 * @param {?Vector2} [options.renderSize=null] - The size of the G-buffer in pixels, or null for the drawing buffer's, see `renderSize`.
	 */
	constructor( { spacing = 0.0625, levelDistance = 4, levels = 16, blendingRadius = 1.1, cascades = 4, directions = 4, maxProbes = 32768, rayStride = 1, secondary = true, qualityDecay = 0.97, minDirectionWeight = 2, useQualityWeight = true, maxLifetime = 1, secondaryLifetime = 10, orientations = false, maxRadiance = 500, adaptiveLOD = true, velocity = false, composite = true, useShadowMap = true, quality = 1, halfResolution = false, renderSize = null, useHalfFloat = true, useDenseHits = true, useCompactProbes = false, useClusteredBVH = false } = {} ) {

		this._blendingOctaves = uniform( 0 );
		this._maxLifetime = uniform( 1, 'uint' );
		this._secondaryLifetime = uniform( 10, 'uint' );

		this.spacing = spacing;
		this.levelDistance = levelDistance;
		this.levels = levels;
		this.blendingRadius = blendingRadius;
		this.cascades = cascades;
		this.directions = directions;
		this.maxProbes = maxProbes;
		this.rayStride = rayStride;
		this.secondary = secondary;
		this.useQualityWeight = useQualityWeight;
		this.maxLifetime = maxLifetime;
		this.secondaryLifetime = secondaryLifetime;
		this.orientations = orientations;
		this.adaptiveLOD = adaptiveLOD;
		this.velocity = velocity;
		this.composite = composite;
		this.useShadowMap = useShadowMap;
		this.useHalfFloat = useHalfFloat;
		this.useDenseHits = useDenseHits;
		this.useCompactProbes = useCompactProbes;
		this.useClusteredBVH = useClusteredBVH;

		/**
		 * The octaves added to the distances of the levels of detail. With `adaptiveLOD`, it rises while a cascade
		 * wants more than 85% of its probes, by half of the octaves that would bring it to 75%, and falls by 0.01 while
		 * all have less than 70%, so that it returns after a spike of probes, after the probe counts of a frame are read
		 * back. A level of detail has about a quarter of the probes of the one before, and the blending of the levels
		 * hides the fractional steps. Below `quality` 1, the finest cascade counts against its share of the probes at that
		 * quality, a quarter per octave, so that the bias does not undo the coarser levels of the quality.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.lodBias = 0;

		/**
		 * The quality of the light for its cost, from 0 to 1. Every frame, a pixel of each cell of
		 * `rayStride * 2 ** ( 2 * ( 1 - quality ) )` pixels traces a ray, so a sixteenth as many rays at 0, and the
		 * levels of detail are `1 - quality` octaves coarser, as with `lodBias`, so a quarter as many probes. The
		 * tracing costs in proportion to the rays and most other passes to the probes. Lower qualities are noisier and
		 * blurrier, and the light takes longer to settle. It can change every frame.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.quality = quality;

		/**
		 * Whether the pixels interpolate the light of a grid of cells of 2x2 pixels, by their planes and normals,
		 * instead of gathering their own, and the probes are inserted from its points: a quarter of the cost of the
		 * passes of the pixels, for little change to the smooth light. It can change every frame.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.halfResolution = halfResolution;

		/**
		 * The size of the G-buffer in pixels, or null for the size of the drawing buffer. The rays, the probes that are
		 * inserted and the light of the pixels are per pixel of the G-buffer, so their cost falls with it. For an
		 * upscaler that renders at a lower resolution: the composite and the textures of `getTextureNode()` then have
		 * this size. A change resizes the G-buffer.
		 *
		 * @type {?Vector2}
		 * @default null
		 */
		this.renderSize = renderSize;

		/**
		 * The factor of the interval lengths between cascades.
		 *
		 * @type {number}
		 * @default 4
		 */
		this.lengthScale = 4;

		/**
		 * The length of the interval of the finest cascade over its probe spacing: the spacing of the ends of
		 * its rays then equals the probe spacing.
		 *
		 * @type {number}
		 */
		this.intervalScale = 0;

		/**
		 * The bytes of the storage buffers.
		 *
		 * @type {number}
		 */
		this.memory = 0;

		/**
		 * The probes of each cascade in the last frame, see `readStats()`.
		 *
		 * @type {Array<number>}
		 */
		this.probes = [];

		/**
		 * The most probes of each cascade.
		 *
		 * @type {Array<number>}
		 */
		this.capacities = [];

		/**
		 * The probes of the finest cascade allocated in the last frame, see `readStats()`.
		 *
		 * @type {number}
		 */
		this.newProbes = 0;

		/**
		 * The number of frames, which `update()` counts.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.frame = 0;

		/**
		 * The last frame whose passes the GPU has finished, as `frame` was after its `update()`: the counters of the
		 * probes are read back after the passes of a frame, one read at a time. With `finishedTime`, it tells how
		 * fast the GPU renders the frames, which the animation loop does not where a browser runs it ahead of the GPU.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.finishedFrame = 0;

		/**
		 * The time of `performance.now()` in milliseconds at which the read after `finishedFrame` returned.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.finishedTime = 0;

		/**
		 * Counts how many times `update()` built the passes: in the first frame, and again after an option that they
		 * depend on changed or the G-buffer grew beyond their buffers. That frame and the next ones take longer, while
		 * the passes compile and the probes fill.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.version = 0;

		/**
		 * What the composite shows: `0` the lit scene, `1` the indirect light only, `2` the irradiance,
		 * `3` the probes of the finest cascade, `4` the levels of detail and their cells.
		 *
		 * @type {UniformNode<int>}
		 */
		this.mode = uniform( 0, 'int' );

		/**
		 * The radiance of the sky without an environment map.
		 *
		 * @type {UniformNode<color>}
		 */
		this.skyColor = uniform( new Vector3( 0, 0, 0 ) );

		/**
		 * The scale of the indirect light in the composite.
		 *
		 * @type {UniformNode<float>}
		 */
		this.intensity = uniform( 1 );

		/**
		 * The directional light that lights the hits, see `useShadowMap`: `undefined` takes the first visible
		 * directional light of the scene, `null` none.
		 *
		 * @type {DirectionalLight|null|undefined}
		 * @default undefined
		 */
		this.sun = undefined;

		// the scene that the rays trace: its BVH, the material of each triangle, the materials and the sky

		this._bvh = null;
		this._sceneData = null;
		this._collectedGeometry = null;
		this._materials = [];
		this._materialData = null;
		this._triangleOffset = 0;
		this._triangleWords = 1;
		this._trace = null;
		this._faceNormal = null;
		this._visibility = null;
		this._environment = null;
		this._environmentIntensity = uniform( 1 );
		this._environmentRotation = uniform( new Matrix4() );
		this._skyTarget = null;
		this._gbuffer = null;
		this._gbuffers = [ null, null, null, null ];
		this._mrts = [ null, null, null, null ];
		this._hits = null;
		this._kernels = null;
		this._frameKernels = null;
		this._compositeNode = null;
		this._irradianceNode = null;
		this._surfaceIrradianceNode = null;
		this._layout = null;
		this._buffers = [];
		this._bufferKey = null;
		this._kernelKey = null;
		this._hitCapacity = 0;
		this._shadowTexture = null;

		this._parity = uniform( 0, 'uint' );
		this._frameNode = uniform( 0, 'uint' );
		this._jitter = uniform( new Vector2() );
		this._cameraPosition = uniform( new Vector3() );
		this._projectionInverse = uniform( new Matrix4() );
		this._cameraWorld = uniform( new Matrix4() );
		this._resolution = uniform( new Vector2() );
		this._qualityDecay = uniform( qualityDecay );
		this._minDirectionWeight = uniform( minDirectionWeight );
		this._maxRadiance = uniform( maxRadiance );
		this._sunDirection = uniform( new Vector3( 0, 1, 0 ) );
		this._sunColor = uniform( new Vector3() );
		this._shadowMatrix = uniform( new Matrix4() );
		this._shadowSize = uniform( new Vector2() );
		this._shadowOffset = uniform( 0 );
		this._shadowSign = uniform( 1 );
		this._lights = null;
		this._lightCount = uniform( 0, 'uint' );
		this._sceneLights = [];
		this._rectLights = null;
		this._rectLightCount = uniform( 0, 'uint' );
		this._sceneRectLights = [];
		this._lodBias = uniform( 0 );
		this._screenWidth = uniform( 1, 'uint' );
		this._screenHeight = uniform( 1, 'uint' );

		// the rays of this frame and of the last one: the size of the cells of pixels that trace one, the cells per
		// row and the rays, see _createFrameKernels()

		this._rays = uniform( new Vector3( 0, 1, 0 ) );
		this._previousRays = uniform( new Vector3( 0, 1, 0 ) );

		// the grid on which the pixels gather the light: the size of its cells, the cells per row and the cells, and the
		// light of its points, see _createFrameKernels() and getIrradianceNode()

		this._shading = uniform( new Vector3( 1, 1, 0 ) );
		this._shadeTexture = new StorageTexture( 1, 1 );
		this._shadeTexture.type = HalfFloatType;
		this._shadeTexture.name = 'RealtimeRadianceCascades.irradiance';
		this._shadeTexture.generateMipmaps = false;
		this._passes = null;
		// the GPU time of the passes is measured on request, see readGPUTime()

		this._gpuTimer = null;
		this._gpuTimeRequests = [];

		// the uniforms that change from frame to frame are written once per frame, see update(), into a buffer for each
		// set of them that a shader reads, instead of into a buffer of every pass

		this._frameUniforms = sharedUniformGroup( 'radianceCascades' );

		for ( const node of [ this._parity, this._frameNode, this._jitter, this._cameraPosition, this._projectionInverse, this._cameraWorld, this._resolution, this._rays, this._previousRays, this._shading, this._lodBias, this._screenWidth, this._screenHeight, this._sunDirection, this._sunColor, this._shadowMatrix, this._shadowSize, this._shadowOffset, this._shadowSign, this._lightCount, this._rectLightCount ] ) {

			node.setGroup( this._frameUniforms );

		}

		this._reading = false;
		this._readback = null;

		this._applyChanges();

	}

	/**
	 * Surfaces within this factor of the distance of the next level of detail use both levels, `1` uses one level,
	 * `2` blends across the whole level.
	 *
	 * @type {number}
	 */
	get blendingRadius() {

		return this._blendingRadius;

	}

	set blendingRadius( value ) {

		this._blendingRadius = value;
		this._blendingOctaves.value = Math.log2( Math.max( value, 1 ) );

	}

	/**
	 * The factor of the sums of the bins and of the ray counts of the probes per frame: the light of the probes is
	 * an average over about `1 / ( 1 - qualityDecay )` frames, 33 for chandra's 0.97. Lower values follow changes of
	 * the light faster and are noisier. Every bounce of the secondary probes adds such a delay.
	 *
	 * @type {number}
	 */
	get qualityDecay() {

		return this._qualityDecay.value;

	}

	set qualityDecay( value ) {

		this._qualityDecay.value = value;

	}

	/**
	 * The sums of a bin with at most this many rays do not decay, so that bins with few rays keep their light.
	 *
	 * @type {number}
	 */
	get minDirectionWeight() {

		return this._minDirectionWeight.value;

	}

	set minDirectionWeight( value ) {

		this._minDirectionWeight.value = value;

	}

	/**
	 * The frames a primary probe lives after a ray of a pixel was deposited into it.
	 *
	 * @type {number}
	 */
	get maxLifetime() {

		return this._maxLifetime.value;

	}

	set maxLifetime( value ) {

		this._maxLifetime.value = Math.max( Math.round( value ), 1 );

	}

	/**
	 * The frames a secondary probe lives after a hit landed in it.
	 *
	 * @type {number}
	 */
	get secondaryLifetime() {

		return this._secondaryLifetime.value;

	}

	set secondaryLifetime( value ) {

		this._secondaryLifetime.value = Math.max( Math.round( value ), 1 );

	}

	/**
	 * Builds the BVH of the visible meshes of a scene, which the rays trace, and takes the sky from its background.
	 * Call it again after changing the geometry or the textures or assigning other materials, whose textures must have
	 * loaded. The colors of the materials are read every frame.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 */
	async setScene( renderer, scene ) {

		if ( this.useClusteredBVH ) {

			await this._setClusteredScene( renderer, scene );
			return;

		}

		const data = this._collect( scene );

		await this.setSceneData( renderer, data, scene );

		// the geometry is the cascades', disposed with the scene

		this._collectedGeometry = data.geometry;

	}

	async _setClusteredScene( renderer, scene ) {

		this._clearScene();
		this._setEnvironment( scene );

		scene.updateMatrixWorld();

		const meshes = [];

		scene.traverseVisible( ( object ) => {

			if ( object.isMesh !== true ) return;

			for ( let parent = object.parent; parent !== null; parent = parent.parent ) if ( parent.isLight === true ) return;

			meshes.push( object );

		} );

		const bvh = new BVHComputeData( meshes, { attributes: { position: 'vec4f' } } );
		await bvh.update();

		const materials = [];
		const materialMap = new Map();
		const objectInfos = bvh.getAllObjectInfo();
		const objectMaterials = new Uint32Array( Math.max( objectInfos.length, 1 ) );

		for ( const info of objectInfos ) {

			const { object, group, objectIndex } = info;
			const geometry = object.geometry;
			const material = Array.isArray( object.material )
				? object.material[ geometry.groups[ group ]?.materialIndex ?? 0 ]
				: object.material;

			if ( material === undefined ) continue;

			if ( materialMap.has( material ) === false ) {

				materialMap.set( material, materials.length );
				materials.push( material );

			}

			const flipped = object.matrixWorld.determinant() < 0 ? 0x80000000 : 0;
			objectMaterials[ objectIndex ] = ( materialMap.get( material ) | flipped ) >>> 0;

		}

		const offset = materials.length * 8;
		const sceneArray = new Uint32Array( offset + objectMaterials.length );
		const materialData = new Float32Array( sceneArray.buffer, 0, offset );

		materials.forEach( ( material, i ) => materialEntry( material, materialData.subarray( i * 8, i * 8 + 8 ) ) );
		sceneArray.set( objectMaterials, offset );

		this._bvh = bvh;
		this._sceneData = storage( new StorageBufferAttribute( sceneArray, 1 ), 'uint' ).toReadOnly();
		this._materials = materials.slice();
		this._materialData = materialData;
		this._triangleOffset = offset;
		this._triangleWords = 1;
		this._clusteredTrace = true;

		const sphere = new Box3().setFromObject( scene ).getBoundingSphere( new Sphere() );
		this._createTrace( sphere );
		this._createSky( renderer );

		this._bufferKey = this._kernelKey = null;
		this._applyChanges();

	}

	/**
	 * Sets the triangles that the rays trace from data instead of the meshes of a scene, e.g. with a BVH that was
	 * built in a worker or loaded. Call it again after changing the geometry.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Object} data - The triangles.
	 * @param {BufferGeometry} data.geometry - The triangles in world space, one per three vertices: a non-indexed
	 * geometry, or one whose index was the identity before its BVH sorted it. Its `boundsTree`, a `MeshBVH`, is built
	 * if it has none. Materials with textures or vertex colors need its `uv` (`uv1`, ...) and `color` attributes.
	 * @param {Array<Material>} data.materials - The materials, which the rays see as in `setScene()`. Objects with the
	 * `color`, `emissive`, `emissiveIntensity`, `metalness` and `side` of a material will do, and its textures.
	 * @param {?(Array<number>|Uint8Array|Uint16Array|Uint32Array)} [data.materialIndices=null] - The index of the
	 * material of each triangle, or null for the first material.
	 * @param {?Scene} [scene=null] - The scene whose background is the sky.
	 */
	async setSceneData( renderer, { geometry, materials, materialIndices = null }, scene = null ) {

		this._clearScene();
		this._setEnvironment( scene );

		// the BVH sorts the triangles of its index but the vertices keep their order, so the first vertex of a hit
		// gives its triangle. A SAH tree with small leaves traces the rays faster than the default one

		geometry.boundsTree ??= new MeshBVH( geometry, { strategy: SAH, targetLeafSize: 4 } );

		const bvh = new BVHComputeData( geometry, { attributes: { position: 'vec4f' } } );
		await bvh.update();

		// one buffer, which saves a binding: the materials as the bits of floats, see materialEntry(), then the words of
		// each triangle, only its material if there are no textures

		const textured = materials.some( ( material ) => surfaceTextures( material, geometry ) !== null );
		const triangleWords = textured ? TRIANGLE_WORDS : 1;
		const triangleCount = geometry.getAttribute( 'position' ).count / 3;
		const offset = materials.length * 8;
		const sceneArray = new Uint32Array( offset + Math.max( triangleCount, 1 ) * triangleWords );
		const materialData = new Float32Array( sceneArray.buffer, 0, offset );

		materials.forEach( ( material, i ) => materialEntry( material, materialData.subarray( i * 8, i * 8 + 8 ) ) );

		if ( materialIndices !== null ) for ( let i = 0; i < triangleCount; i ++ ) sceneArray[ offset + i * triangleWords ] = materialIndices[ i ];

		this._bvh = bvh;
		this._sceneData = storage( new StorageBufferAttribute( sceneArray, 1 ), 'uint' ).toReadOnly();
		this._materials = materials.slice();
		this._materialData = materialData;
		this._triangleOffset = offset;
		this._triangleWords = triangleWords;
		this._clusteredTrace = false;

		if ( textured ) this._averageTextures( renderer, geometry, materials, materialIndices );

		this._createTrace( geometry.boundsTree.getBoundingBox( new Box3() ).getBoundingSphere( new Sphere() ) );
		this._createSky( renderer );

		// the probes of the last scene are cleared, and the passes trace the new BVH

		this._bufferKey = this._kernelKey = null;
		this._applyChanges();

	}

	/**
	 * Renders the sky of `scene.background` for the rays again, after the background, its intensity or its
	 * rotation changed. `setScene()` and `setSceneData()` render it once.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Scene} scene - The scene with the background.
	 */
	updateSky( renderer, scene ) {

		const hadSky = this._skyTarget !== null;

		this._setEnvironment( scene );
		this._createSky( renderer );

		// the passes sample the sky only if there is one when they are built

		if ( hadSky !== ( this._skyTarget !== null ) ) this._disposeKernels( false );

	}

	/**
	 * Returns a texture of the G-buffer: `'normal'`, `'depth'`, with `composite` `'output'` and `'albedo'`, or with
	 * `velocity` `'velocity'`, e.g. for {@link TRAANode}.
	 *
	 * @param {string} name - The name of the texture.
	 * @return {TextureNode} The texture.
	 */
	getTextureNode( name ) {

		this._applyChanges();

		const gbuffer = this._getGBuffer( 1, 1 );
		const map = name === 'depth' ? gbuffer.depthTexture : gbuffer.textures.find( ( map ) => map.name === name );

		if ( map === undefined ) throw new Error( `THREE.RealtimeRadianceCascades: The G-buffer has no ${ name } texture with these options, see velocity and composite.` );

		return texture( map );

	}

	/**
	 * Returns the node of the indirect light at a surface, by default the fragment of the material that uses it, e.g. for
	 * `builtinIndirectDiffuseContext()`: the irradiance times `intensity`, and 1, or 0 where no probe holds light, e.g.
	 * on transparent surfaces, which are not in the G-buffer. The materials scale it by their own diffuse color, so that
	 * metals and unlit materials get none, and their normal maps shade it.
	 *
	 * Surfaces only have probes where the camera of `update()` sees them. The renderer only lights materials in scenes with
	 * a light: a scene that only emissive surfaces or the sky light needs one, e.g. a black `AmbientLight`.
	 *
	 * @param {Node<vec3>} [position=positionWorld] - The world position.
	 * @param {?Node<vec3>} [normal=null] - The world normal of the surface, which selects the probes, by default the one of
	 * the geometry on the side of the visible face.
	 * @param {Node<vec3>} [shadingNormal=normalWorld] - The world normal that the light is gathered around.
	 * @return {Node<vec4>} The irradiance and its coverage.
	 */
	getIrradiance( position = positionWorld, normal = null, shadingNormal = normalWorld ) {

		this._applyChanges();

		const isDefault = position === positionWorld && normal === null && shadingNormal === normalWorld;

		if ( isDefault && this._surfaceIrradianceNode !== null ) return this._surfaceIrradianceNode;

		const irradiance = Fn( () => {

			const light = this._gather( vec3( position ).toVar(), vec3( normal ?? visibleNormal() ).toVar(), normalize( shadingNormal ).toVar() ).toVar();

			return vec4( light.rgb.mul( this.intensity.mul( Math.PI ) ), light.w.greaterThan( 0 ) );

		} )();

		if ( isDefault ) this._surfaceIrradianceNode = irradiance;

		return irradiance;

	}

	/**
	 * Returns the node of the indirect light at the pixels of the G-buffer, at their screen position: the radiance
	 * that a white diffuse surface reflects, times `intensity`. Times the diffuse color, it is the light that the
	 * composite adds, so materials can light themselves with it in a pass of their own.
	 *
	 * @return {Node<vec3>} The indirect light.
	 */
	getIrradianceNode() {

		this._applyChanges();

		if ( this._irradianceNode ) return this._irradianceNode;

		const normalMap = this.getTextureNode( 'normal' );
		const albedoMap = this.composite ? this.getTextureNode( 'albedo' ) : null;
		const depthMap = this.getTextureNode( 'depth' );

		const shadeMap = texture( this._shadeTexture );

		this._irradianceNode = Fn( () => {

			const result = vec3( 0 ).toVar();
			const depth = depthMap.sample( screenUV ).x.toVar();

			If( isBackgroundDepth( depth ).not(), () => {

				const position = this._worldPosition( screenUV, depth ).toVar();
				const normalTexel = normalMap.sample( screenUV ).toVar();
				const normal = this._facingNormal( normalTexel.xyz ).toVar();
				const shadingNormal = normal.toVar();
				const shading = this._shading;
				const grid = screenUV.mul( this._resolution ).div( shading.x ).sub( 0.5 ).toVar();
				const sum = vec4( 0 ).toVar();
				const plain = vec4( 0 ).toVar();

				If( shading.x.greaterThanEqual( 1.5 ), () => {

					// the 4 points of the grid around the pixel, weighted by their distance on the screen and by how close
					// they lie to the plane and the normal of the pixel, within 2% of its distance to the camera

					const lower = ivec2( floor( grid ) ).toVar();
					const f = fract( grid ).toVar();
					const last = ivec2( int( shading.y ).sub( 1 ), int( ceil( this._resolution.y.div( shading.x ) ) ).sub( 1 ) ).toVar();
					const tolerance = position.sub( this._cameraPosition ).length().mul( 0.02 ).max( 1e-4 ).toVar();

					for ( let corner = 0; corner < 4; corner ++ ) {

						const cell = lower.add( ivec2( corner & 1, corner >> 1 ) ).clamp( ivec2( 0 ), last ).toVar();
						const light = shadeMap.load( cell ).toVar();
						const pixel = ivec2( vec2( cell ).add( 0.5 ).mul( shading.x ) ).min( ivec2( this._resolution ).sub( 1 ) ).toVar();
						const point = this._worldPosition( vec2( pixel ).add( 0.5 ).div( this._resolution ), depthMap.load( pixel ).x );
						const pointNormal = this._facingNormal( normalMap.load( pixel ).xyz );
						const bilinear = ( corner & 1 ? f.x : f.x.oneMinus() ).mul( corner & 2 ? f.y : f.y.oneMinus() ).mul( light.w.greaterThan( 0 ) ).toVar();
						const geometry = exp( abs( dot( normal, point.sub( position ) ) ).div( tolerance ).negate() ).mul( dot( normal, pointNormal ).max( 0 ).pow( 4 ) );

						sum.addAssign( vec4( light.rgb, 1 ).mul( bilinear.mul( geometry ) ) );
						plain.addAssign( vec4( light.rgb, 1 ).mul( bilinear ) );

					}

				} ).Else( () => {

					// the light around the normal of the material, e.g. of its normal map, see _getGBuffer()

					if ( albedoMap !== null ) shadingNormal.assign( octahedralDecode( vec2( normalTexel.w, albedoMap.sample( screenUV ).w ) ) );

				} );

				// a pixel of fine cells, or unlike the points around it, e.g. of a thin object, gathers its own light, or else
				// takes theirs

				If( sum.w.greaterThan( 1e-3 ), () => {

					result.assign( sum.rgb.div( sum.w ) );

				} ).Else( () => {

					const light = this._gather( position, normal, shadingNormal ).toVar();

					result.assign( select( light.w.greaterThan( 0 ), light.rgb, plain.rgb.div( plain.w.max( 1e-5 ) ) ) );

				} );

				result.mulAssign( this.intensity );

			} );

			return result;

		} )();

		return this._irradianceNode;

	}

	/**
	 * Returns the node that composites the lit scene and the indirect light, e.g. for the `outputNode` of a
	 * {@link RenderPipeline}. Needs `composite`.
	 *
	 * @return {Node<vec4>} The composite.
	 */
	getCompositeNode() {

		this._applyChanges();

		if ( this._compositeNode ) return this._compositeNode;

		const color = this.getTextureNode( 'output' );
		const albedo = this.getTextureNode( 'albedo' );
		const normalMap = this.getTextureNode( 'normal' );
		const depthMap = this.getTextureNode( 'depth' );
		const irradiance = this.getIrradianceNode();

		this._compositeNode = Fn( () => {

			const lit = color.sample( screenUV ).rgb.toVar();
			const result = lit.toVar();
			const depth = depthMap.sample( screenUV ).x.toVar();

			If( isBackgroundDepth( depth ).not(), () => {

				const position = this._worldPosition( screenUV, depth ).toVar();
				const normal = this._facingNormal( normalMap.sample( screenUV ).xyz ).toVar();
				const diffuse = albedo.sample( screenUV ).rgb.toVar();

				If( this.mode.equal( 0 ), () => {

					result.assign( lit.add( diffuse.mul( irradiance ) ) );

				} ).ElseIf( this.mode.equal( 1 ), () => {

					result.assign( diffuse.mul( irradiance ) );

				} ).ElseIf( this.mode.equal( 2 ), () => {

					result.assign( irradiance );

				} ).ElseIf( this.mode.equal( 3 ), () => {

					// the probe of the cell

					const level = this._primaryLevel( position ).toVar();
					const slot = uint( NONE ).toVar();

					If( level.greaterThanEqual( 0 ), () => {

						slot.assign( this._lookup( 0, this._keyOf( this._surfaceCell( position, normal, level, 0 ), level ), this._groupOf( normal ) ) );

					} );

					result.assign( select( slot.equal( NONE ), vec3( 1, 0, 1 ), vec3( hash( slot ), hash( slot.add( 7 ) ), hash( slot.add( 13 ) ) ) ) );

				} ).ElseIf( this.mode.equal( 4 ), () => {

					// a color per level of detail, with the edges of the cells

					const level = this._primaryLevel( position ).toVar();
					const tint = cos( vec3( 0, 0.33, 0.67 ).add( float( level ).mul( 0.17 ) ).mul( 2 * Math.PI ) ).mul( 0.5 ).add( 0.5 );
					const spacing = this._spacingOf( level.max( 0 ), 0 ).toVar();
					const f = fract( position.add( normal.mul( spacing.mul( KEY_OFFSET ) ) ).div( spacing ) ).toVar();
					const edge = min( f.oneMinus(), f ).toVar();
					const line = select( min( edge.x, min( edge.y, edge.z ) ).lessThan( 0.03 ), float( 0.4 ), float( 1 ) );

					result.assign( select( level.greaterThanEqual( 0 ), tint.mul( line ).mul( lit.dot( vec3( 0.3, 0.6, 0.1 ) ).min( 1 ).mul( 0.6 ).add( 0.4 ) ), vec3( 0 ) ) );

				} );

			} );

			return vec4( result, 1 );

		} )();

		return this._compositeNode;

	}

	/**
	 * Renders the G-buffer, then allocates the probes, traces the rays, and accumulates and merges the cascades
	 * for a frame.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @param {Camera} camera - The camera.
	 */
	update( renderer, scene, camera ) {

		this._applyChanges();

		const size = this.renderSize !== null ? _size.copy( this.renderSize ) : renderer.getDrawingBufferSize( _size );
		const width = Math.max( Math.floor( size.x ), 1 ), height = Math.max( Math.floor( size.y ), 1 );
		const gbuffer = this._getGBuffer( width, height );
		const pixels = width * height;

		// a pixel of each cell of rayStride x rayStride pixels traces a ray, up to 4 times as wide at lower qualities

		const quality = Math.min( Math.max( this.quality, 0 ), 1 );
		const cell = this.rayStride * 2 ** ( 2 * ( 1 - quality ) );
		const columns = Math.ceil( width / cell );
		const rays = columns * Math.ceil( height / cell );
		const previousRays = this._rays.value.z;

		// the passes read the size of the screen from uniforms, only the buffer of the hits grows

		if ( width !== gbuffer.width || height !== gbuffer.height ) gbuffer.setSize( width, height );

		const neededHits = this.useDenseHits ? rays : pixels;

		if ( neededHits > this._hitCapacity ) {

			this._hitCapacity = Math.ceil( neededHits * 1.25 );
			this._disposeKernels( false );

		}

		this._screenWidth.value = width;
		this._screenHeight.value = height;

		// at half resolution, the pixels interpolate the light of a grid of cells of 2 pixels, and the probes are inserted
		// from its points. With cells of 1 pixel, the pixels gather their own light, which costs less than the grid. Its
		// texture holds the grid of cells of one pixel

		const shadingCell = this.halfResolution ? 2 : 1;
		const shadingColumns = Math.ceil( width / shadingCell );
		const shadingRows = Math.ceil( height / shadingCell );
		const shadingPoints = shadingColumns * shadingRows;

		this._shading.value.set( shadingCell, shadingColumns, shadingPoints );
		this._shadeTexture.setSize( this.halfResolution ? shadingColumns : 1, this.halfResolution ? shadingRows : 1 );

		// the G-buffer

		const previousTarget = renderer.getRenderTarget();
		const previousMRT = renderer.getMRT();

		renderer.setRenderTarget( gbuffer );
		renderer.setMRT( this._mrt );
		renderer.render( scene, camera );
		renderer.setMRT( previousMRT );
		renderer.setRenderTarget( previousTarget );

		// the uniforms of the frame

		camera.updateMatrixWorld();

		this.frame ++;
		this._frameNode.value = this.frame;
		this._parity.value = this.frame & 1;

		this._cameraPosition.value.setFromMatrixPosition( camera.matrixWorld );
		this._projectionInverse.value.copy( camera.projectionMatrixInverse );
		this._cameraWorld.value.copy( camera.matrixWorld );
		this._resolution.value.set( width, height );

		// the random offset of the directions of the frame, pcg3df( tick, 29, 968 ) in chandra

		const random = pcg3d( this.frame, 29, 968 );
		this._jitter.value.set( random[ 0 ] / 0xffffffff, random[ 1 ] / 0xffffffff );

		this._previousRays.value.copy( this._rays.value );
		this._rays.value.set( cell, columns, rays );

		// the passes are built after the G-buffer, whose render creates the shadow map of the sun

		this._updateMaterials();

		const shadowTexture = this._updateLights( renderer, scene );

		if ( shadowTexture !== this._shadowTexture ) {

			this._shadowTexture = shadowTexture;
			this._disposeKernels( false );

		}

		if ( this._kernels === null ) this._kernels = this._createKernels();
		if ( this._frameKernels === null ) this._frameKernels = this._createFrameKernels();

		this._lodBias.value = this.lodBias + 1 - quality;

		// the passes of the frame, in one submission. The passes of the pixels and of the rays run over as many threads
		// as they have

		if ( this._passes === null ) {

			this._passes = this._createPasses();
			this.version ++;

		}

		const frameKernels = this._frameKernels;

		frameKernels.gather.dispatchSize = shadingPoints;
		frameKernels.shade.dispatchSize = shadingCell === 1 ? 1 : shadingPoints;
		frameKernels.count.dispatchSize = rays;
		frameKernels.trace.dispatchSize = rays;

		if ( this.secondary ) frameKernels.gatherSecondary.dispatchSize = frameKernels.traceSecondary.dispatchSize = Math.max( previousRays, 1 );

		// the uniforms of the frame are set: their buffers are written when the passes and the irradiance bind them next

		this._frameUniforms.needsUpdate = true;

		// the passes are timed only for the frames that readGPUTime() asked for

		const requests = this._gpuTimeRequests;

		if ( requests.length > 0 ) {

			if ( this._gpuTimer === null || this._gpuTimer.renderer !== renderer ) this._gpuTimer = new GPUTimer( renderer );

			this._gpuTimeRequests = [];
			this._gpuTimer.begin();

		}

		renderer.compute( this._passes );

		if ( requests.length > 0 ) {

			this._gpuTimer.end().then( ( result ) => {

				const time = result === null ? null : result.delta;

				for ( const resolve of requests ) resolve( time );

			} );

		}

		this._readCounters( renderer );

	}

	/**
	 * Returns the passes of a frame in order.
	 *
	 * @private
	 * @return {Array<ComputeNode>} The passes.
	 */
	_createPasses() {

		const kernels = this._kernels;
		const frameKernels = this._frameKernels;

		// the probes of the pixels and of the hits of the last frame, then the offsets of their rays in the R2 sequence

		const passes = [ kernels.clear, frameKernels.gather, frameKernels.gatherSecondary, kernels.keep, kernels.assign[ 0 ] ];

		for ( let n = 1; n < this.cascades; n ++ ) passes.push( kernels.fill[ n ], kernels.assign[ n ] );

		passes.push( ...kernels.free, frameKernels.count, ...kernels.countUp.slice( 1 ), ...kernels.offsets.slice().reverse() );

		// the rays, their light in the probes, the merge of the cascades from the coarsest, and the irradiance

		passes.push( frameKernels.traceSecondary, frameKernels.trace, ...kernels.accumulate, ...kernels.merge.slice().reverse() );
		passes.push( kernels.irradiance, frameKernels.shade );

		const result = passes.filter( ( kernel ) => kernel );
		result.name = 'RealtimeRadianceCascades';

		return result;

	}

	/**
	 * Reads back the counters after the passes of the frame, one read at a time. Their probe counts adapt `lodBias`,
	 * and when the read returns tells when the GPU finished the frame, see `finishedFrame`.
	 *
	 * @private
	 * @param {WebGPURenderer} renderer - The renderer.
	 */
	_readCounters( renderer ) {

		if ( this._reading ) return;

		this._reading = true;

		const frame = this.frame;
		const quality = Math.min( Math.max( this.quality, 0 ), 1 );
		const atomics = this._atomics;
		const byteLength = this._layout.counters * 8;
		const readback = this._readback ??= new ReadbackBuffer( byteLength );

		renderer.getArrayBufferAsync( atomics.value, readback, 0, byteLength ).then( () => {

			const counts = new Uint32Array( readback.buffer.slice( 0, byteLength ) );

			readback.release();
			this._reading = false;

			if ( this._atomics !== atomics ) return;

			this.finishedFrame = frame;
			this.finishedTime = performance.now();

			if ( this.adaptiveLOD ) this._adaptLOD( counts, frame, quality );

		} ).catch( () => {

			// disposed

			this._reading = false;

		} );

	}

	/**
	 * Adapts `lodBias` to how full the cascades were in a frame (after zalo's adaptive LOD bias for chandra).
	 *
	 * @private
	 * @param {Uint32Array} counts - The counters read after the frame.
	 * @param {number} frame - The frame.
	 * @param {number} quality - The quality of the frame.
	 */
	_adaptLOD( counts, frame, quality ) {

		const base = ( frame & 1 ) * this._layout.counters;
		const previous = ( ( frame + 1 ) & 1 ) * this._layout.counters;
		const capacities = this.capacities;
		const cascades = this.cascades;

		// the probes a cascade wanted: the ones it has, and the new ones beyond the free slots of the last frame. Below
		// quality 1, the levels of detail are 1 - quality octaves coarser, a quarter of the probes per octave, which
		// would let the bias fall by as much and undo them: the finest cascade counts against that share of its
		// capacity. The coarser ones cover the view with few probes, which hardly shrink with the levels

		const share = 4 ** ( quality - 1 );

		let fullness = 0;

		for ( let n = 0; n < cascades; n ++ ) {

			const failed = Math.max( counts[ base + ALLOCATED * cascades + n ] - counts[ previous + FREED * cascades + n ], 0 );

			fullness = Math.max( fullness, ( counts[ base + PROBES * cascades + n ] + failed ) / ( capacities[ n ] * ( n === 0 ? share : 1 ) ) );

		}

		// a level of detail has about a quarter of the probes of the one before: up by half of the octaves that
		// would bring the cascades to 75%, at least 0.05, and down slowly until they are close to it, so that they
		// do not stay coarse after a spike of probes

		if ( fullness > 0.85 ) this.lodBias += Math.max( Math.log2( fullness / 0.75 ) / 4, 0.05 );
		else if ( fullness < 0.7 ) this.lodBias = Math.max( this.lodBias - 0.01, 0 );

	}

	/**
	 * Reads back the probe counts of the cascades into `probes`, and the probes allocated in the finest one into
	 * `newProbes`.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @return {Promise<Array<number>>} The counts.
	 */
	async readStats( renderer ) {

		const frame = this.frame;
		const counters = new Uint32Array( await renderer.getArrayBufferAsync( this._atomics.value, null, 0, this._layout.counters * 8 ) );
		const base = ( frame & 1 ) * this._layout.counters;

		this.probes = Array.from( { length: this.cascades }, ( _, n ) => counters[ base + PROBES * this.cascades + n ] );
		this.newProbes = counters[ base + 3 * this.cascades ];

		return this.probes;

	}

	/**
	 * Returns the GPU time of the passes of the next frame of `update()` in milliseconds, measured with a
	 * {@link GPUTimer}, or null when the renderer has no timestamp queries or the cascades are disposed first.
	 *
	 * @return {Promise<?number>} The time.
	 */
	readGPUTime() {

		return new Promise( ( resolve ) => this._gpuTimeRequests.push( resolve ) );

	}

	/**
	 * Frees all internal resources.
	 */
	dispose() {

		this._clearScene();
		this._skyTarget?.dispose();
		for ( const gbuffer of this._gbuffers ) gbuffer?.dispose();
		this._shadeTexture.dispose();

		this._disposeKernels();
		this._disposeBuffers();

		for ( const resolve of this._gpuTimeRequests ) resolve( null );

		this._gpuTimeRequests = [];

	}

	/**
	 * Applies changed options: rebuilds the buffers if the layout of the probes or the levels of detail changed,
	 * which clears the probes, and the passes if they depend on a changed option.
	 *
	 * @private
	 */
	_applyChanges() {

		const bufferKey = [ this.spacing, this.levelDistance, this.levels, this.cascades, this.directions, this.maxProbes, this.orientations, this.useHalfFloat, this.useCompactProbes ].join();
		const kernelKey = [ bufferKey, this.secondary, this.useQualityWeight, this.velocity, this.composite, this.useDenseHits ].join();

		if ( kernelKey === this._kernelKey ) return;

		if ( bufferKey !== this._bufferKey ) {

			// the cells of a level of detail must span less than 512 cells along each axis, see _keyOf()

			const span = 2 * this.levelDistance / this.spacing + 4;

			if ( span >= 510 ) throw new Error( 'THREE.RealtimeRadianceCascades: The levels of detail span too many cells, increase spacing or decrease levelDistance.' );
			if ( this.levels > 16 ) throw new Error( 'THREE.RealtimeRadianceCascades: At most 16 levels of detail.' );

			this._disposeBuffers();

			this.intervalScale = Math.sqrt( 2 * this.directions * this.directions / ( 4 * Math.PI ) );
			this._layout = this._createLayout();
			this.capacities = this._layout.cascades.map( ( cascade ) => cascade.capacity );
			this._createBuffers();
			this._bufferKey = bufferKey;

		}

		// the passes and the composite read the textures of the G-buffer, which depend on velocity and composite: the
		// G-buffers of the other options stay, so that the render objects of the scene for them do too, but the textures of
		// the one that is not used are freed

		if ( this._gbuffer !== null && this._gbuffer !== this._gbuffers[ this._gbufferIndex() ] ) {

			this._gbuffer.dispose();
			this._gbuffer = null;

		}

		this._disposeKernels();
		this._compositeNode = this._irradianceNode = this._surfaceIrradianceNode = null;
		this._kernelKey = kernelKey;

	}

	/**
	 * Frees the storage buffers of the probes.
	 *
	 * @private
	 */
	_disposeBuffers() {

		for ( const buffer of this._buffers ) buffer.value.dispose();

		// the readback of the counters has their size, the reads in flight finish with an error

		this._readback?.dispose();
		this._readback = null;

		this._buffers = [];
		this.memory = 0;

	}

	/**
	 * Frees the pipelines of the passes, and the per pixel buffer of the passes that depend on the size of the
	 * screen. They are created again in the next update.
	 *
	 * @private
	 * @param {boolean} [all=true] - Whether to free the passes that do not depend on the size of the screen too.
	 */
	_disposeKernels( all = true ) {

		for ( const kernels of all ? [ this._kernels, this._frameKernels ] : [ this._frameKernels ] ) {

			for ( const kernel of Object.values( kernels ?? {} ).flat() ) kernel?.dispose();

		}

		if ( all ) this._kernels = null;

		this._frameKernels = null;
		this._passes = null;
		this._hits?.value.dispose();
		this._hits = null;

	}

	/**
	 * Returns the sizes and offsets of the cascades in the buffers.
	 *
	 * @private
	 * @return {Object} The layout.
	 */
	_createLayout() {

		const cascades = [];
		const groups = this.orientations ? 6 : 1;
		let tables = 0, slots = 0, bins = 0, merged = 0;

		for ( let n = 0; n < this.cascades; n ++ ) {

			const theta = this.directions * 2 ** n;
			// a coarser cell holds about four finer probes on a surface, but fewer at edges, on thin geometry and with
			// the orientations split: about three in the courtyard

			const capacity = n === 0 ? this.maxProbes : Math.max( Math.ceil( this.maxProbes * 1.25 / 3 ** n ), 64 );
			// a table per orientation, which holds a share of the probes

			const tableSize = 2 ** Math.ceil( Math.log2( capacity * ( groups > 1 ? 2 : 4 ) ) );
			const binCount = 2 * theta * theta;

			// the merged radiance of the finest cascade at full resolution, of the coarser ones averaged over the
			// four bins within each bin of the next finer one

			const outputs = n === 0 ? binCount : binCount / 4;

			cascades.push( { theta, capacity, tableSize, bins: binCount, outputs, tableOffset: tables, slotOffset: slots, binOffset: bins, mergedOffset: merged } );

			tables += tableSize * groups;
			slots += capacity;
			bins += capacity * binCount;
			merged += capacity * outputs;

		}

		return { cascades, groups, tables, slots, bins, merged, counters: 3 * this.cascades + 2 };

	}

	/**
	 * Creates the storage buffers. The probes keep their slots while they live, the hash tables alternate
	 * between the current frame's and the last frame's.
	 *
	 * WebGPU limits the storage buffers of a shader stage, to 8 by default and at most 10 in Chrome on macOS, so
	 * they are three pools, the atomic words, the words and the vectors, and each buffer is a view of a range of
	 * its pool. The keys, qualities and weights are stored as the bits of words.
	 *
	 * @private
	 */
	_createBuffers() {

		const { cascades, tables, slots, bins, merged, counters } = this._layout;

		const rangesOf = ( sizes ) => {

			const ranges = { length: 0 };

			for ( const name in sizes ) {

				ranges[ name ] = ranges.length;
				ranges.length += sizes[ name ];

			}

			return ranges;

		};

		// the counters come first, so that they are read back alone

		const irradianceCount = cascades[ 0 ].capacity * IRRADIANCE_TEXELS;
		const atomics = rangesOf( { counters: counters * 2, table: tables * 2, expiry: slots, deposited: slots, rayCount: slots, rayIndex: cascades[ 0 ].capacity, deposits: bins * WORDS } );
		const words = rangesOf( {
			slotOf: tables * 2, freeList: slots, born: slots, alive: slots, rayOffset: slots, keys: slots * 4, quality: slots, weights: bins,
			...( this.useCompactProbes ? { aliveList: slots } : {} ),
			...( this.useHalfFloat ? { merged: merged * 2, irradiance: irradianceCount * 2 } : {} )
		} );
		const vectors = rangesOf( this.useHalfFloat ? { fluence: bins } : { fluence: bins, merged, irradiance: irradianceCount } );

		const atomicArray = new Uint32Array( atomics.length );
		const wordArray = new Uint32Array( words.length );

		// the tables start empty, and the free lists with all slots, and the counts of free slots of both frames
		// with the capacities

		atomicArray.fill( EMPTY, atomics.table, atomics.table + tables * 2 );
		wordArray.fill( NONE, words.slotOf, words.slotOf + tables * 2 );

		for ( let n = 0; n < this.cascades; n ++ ) {

			const { capacity, slotOffset } = cascades[ n ];

			for ( let i = 0; i < capacity; i ++ ) wordArray[ words.freeList + slotOffset + i ] = i;

			atomicArray[ atomics.counters + FREED * this.cascades + n ] = capacity;
			atomicArray[ atomics.counters + counters + FREED * this.cascades + n ] = capacity;

		}

		this._atomics = storage( new StorageBufferAttribute( atomicArray, 1 ), 'uint', atomics.length ).toAtomic();
		this._words = storage( new StorageBufferAttribute( wordArray, 1 ), 'uint', words.length );
		this._vectors = storage( new StorageBufferAttribute( new Float32Array( vectors.length * 4 ), 4 ), 'vec4', vectors.length );

		const view = ( pool, offset ) => ( { element: ( index ) => pool.element( offset === 0 ? index : ( typeof index === 'number' ? index + offset : index.add( offset ) ) ) } );

		this._counters = view( this._atomics, atomics.counters );
		this._table = view( this._atomics, atomics.table );
		this._expiry = view( this._atomics, atomics.expiry );
		this._deposited = view( this._atomics, atomics.deposited );
		this._rayCount = view( this._atomics, atomics.rayCount );
		this._rayIndex = view( this._atomics, atomics.rayIndex );
		this._deposits = view( this._atomics, atomics.deposits );

		// per slot: its free list entry, the frames it was allocated and last alive, its first ray in the R2
		// sequence of the probe, its cell and level, and its quality. Per bin: the weights of the fluence

		this._slotOf = view( this._words, words.slotOf );
		this._freeList = view( this._words, words.freeList );
		this._born = view( this._words, words.born );
		this._alive = view( this._words, words.alive );
		this._rayOffset = view( this._words, words.rayOffset );
		this._aliveList = this.useCompactProbes ? view( this._words, words.aliveList ) : null;
		this._ranges = words;

		// per bin: the weighted fluence, and the merged radiance; per texel of the finest probes: the irradiance

		this._fluence = view( this._vectors, vectors.fluence );
		this._merged = this.useHalfFloat ? view( this._words, words.merged ) : view( this._vectors, vectors.merged );
		this._irradiance = this.useHalfFloat ? view( this._words, words.irradiance ) : view( this._vectors, vectors.irradiance );

		this._buffers = [ this._atomics, this._words, this._vectors ];
		this.memory = this._buffers.reduce( ( total, buffer ) => total + buffer.value.array.byteLength, 0 );

	}

	/**
	 * The merged radiance of a bin, and where in it its light comes from, see `encodeCentroid()`.
	 *
	 * @private
	 */
	_readMerged( index ) {

		if ( this.useHalfFloat ) {

			const base = uint( index ).mul( 2 ).toVar();
			const last = this._merged.element( base.add( 1 ) ).toVar();

			return vec4( unpackHalf2x16( this._merged.element( base ) ), unpackHalf2x16( last ).x, float( last.shiftRight( uint( 16 ) ) ) );

		}

		return this._merged.element( index );

	}

	/**
	 * Stores the merged radiance of a bin and its encoded centroid.
	 *
	 * @private
	 */
	_writeMerged( index, value ) {

		if ( this.useHalfFloat ) {

			const base = uint( index ).mul( 2 ).toVar();
			const v = value.toVar();
			const radiance = clamp( v.xyz, 0, 65504 ).toVar();
			this._merged.element( base ).assign( packHalf2x16( radiance.xy ) );
			this._merged.element( base.add( 1 ) ).assign( packHalf2x16( vec2( radiance.z, 0 ) ).bitOr( uint( v.w ).shiftLeft( uint( 16 ) ) ) );

		} else {

			this._merged.element( index ).assign( value );

		}

	}

	_readIrradiance( index ) {

		if ( this.useHalfFloat ) {

			const base = uint( index ).mul( 2 ).toVar();
			return vec4( unpackHalf2x16( this._irradiance.element( base ) ), unpackHalf2x16( this._irradiance.element( base.add( 1 ) ) ) );

		}

		return this._irradiance.element( index );

	}

	_writeIrradiance( index, value ) {

		if ( this.useHalfFloat ) {

			const base = uint( index ).mul( 2 ).toVar();
			const v = clamp( value, 0, 65504 ).toVar();
			this._irradiance.element( base ).assign( packHalf2x16( v.xy ) );
			this._irradiance.element( base.add( 1 ) ).assign( packHalf2x16( v.zw ) );

		} else {

			this._irradiance.element( index ).assign( value );

		}

	}

	/**
	 * The cell and level of the probe in a slot.
	 *
	 * @private
	 */
	_key( slot ) {

		const base = uint( slot ).mul( 4 ).add( this._ranges.keys ).toVar();

		return ivec4( ...[ 0, 1, 2, 3 ].map( ( k ) => int( this._words.element( base.add( k ) ) ) ) );

	}

	/**
	 * Stores the cell and level of the probe in a slot.
	 *
	 * @private
	 */
	_setKey( slot, key ) {

		const base = uint( slot ).mul( 4 ).add( this._ranges.keys ).toVar();
		const value = ivec4( key ).toVar();

		for ( const [ k, c ] of [ 'x', 'y', 'z', 'w' ].entries() ) this._words.element( base.add( k ) ).assign( uint( value[ c ] ) );

	}

	/**
	 * The quality of the probe in a slot, or the weight of the fluence of a bin.
	 *
	 * @private
	 */
	_float( name, index ) {

		return uintBitsToFloat( this._words.element( uint( index ).add( this._ranges[ name ] ) ) );

	}

	/**
	 * The weight of the probe in a slot of a cascade by its ray count, see `useQualityWeight` and `CONVERGED_RAYS`.
	 *
	 * @private
	 */
	_confidence( n, slot ) {

		if ( this.useQualityWeight === false ) return float( 1 );

		const quality = this._float( 'quality', slot ).toVar();

		return quality.div( quality.add( CONVERGED_RAYS * 4 ** n ) );

	}

	/**
	 * Stores the quality of the probe in a slot, or the weight of the fluence of a bin.
	 *
	 * @private
	 */
	_setFloat( name, index, value ) {

		this._words.element( uint( index ).add( this._ranges[ name ] ) ).assign( floatBitsToUint( float( value ) ) );

	}

	/**
	 * The index of the G-buffer for the options.
	 *
	 * @private
	 * @return {number} The index.
	 */
	_gbufferIndex() {

		return ( this.velocity ? 1 : 0 ) + ( this.composite ? 2 : 0 );

	}

	/**
	 * Returns the G-buffer, created on first use.
	 *
	 * @private
	 */
	_getGBuffer( width, height ) {

		if ( this._gbuffer !== null ) return this._gbuffer;

		const index = this._gbufferIndex();

		if ( this._gbuffers[ index ] !== null ) {

			this._mrt = this._mrts[ index ];

			return this._gbuffer = this._gbuffers[ index ];

		}

		// the composite also needs the lit color, and the share of the light that the surface reflects diffusely: none for
		// unlit materials and metals. The alphas hold the normal of the material, whose normal map shades the light

		const outputs = {};

		if ( this.composite ) {

			const shadingNormal = octahedralEncode( normalWorld );
			const diffuse = Fn( ( { material } ) => isUnlit( material ) ? vec3( 0 ) : diffuseColor.rgb.mul( metalness.oneMinus() ) )();

			outputs.output = output;
			outputs.albedo = vec4( diffuse, shadingNormal.y );
			outputs.normal = vec4( visibleNormal(), shadingNormal.x );

		} else {

			outputs.normal = vec4( visibleNormal(), 1 );

		}

		// the velocity needs the transforms of the last frame of every object, so it is only there on request

		if ( this.velocity ) outputs.velocity = velocity;

		const names = Object.keys( outputs );
		const gbuffer = new RenderTarget( width, height, { count: names.length, type: HalfFloatType } );

		names.forEach( ( name, i ) => gbuffer.textures[ i ].name = name );
		gbuffer.depthTexture = new DepthTexture( width, height, FloatType );

		this._gbuffer = this._gbuffers[ index ] = gbuffer;
		this._mrt = this._mrts[ index ] = mrt( outputs );

		return gbuffer;

	}

	/**
	 * Disposes the BVH and the buffers of the scene.
	 *
	 * @private
	 */
	_clearScene() {

		this._bvh?.dispose();
		this._sceneData?.value.dispose();
		this._collectedGeometry?.dispose();

		this._bvh = this._sceneData = this._materialData = this._collectedGeometry = null;
		this._materials = [];

	}

	/**
	 * Takes the sky from the background of a scene: an equirectangular or cube texture, oriented like the rendered
	 * background.
	 *
	 * @private
	 * @param {?Scene} scene - The scene.
	 */
	_setEnvironment( scene ) {

		const background = scene !== null ? scene.background : null;

		if ( background !== null && ( background.isCubeTexture === true || background.mapping === EquirectangularReflectionMapping || background.mapping === EquirectangularRefractionMapping ) ) {

			this._environment = background;
			this._environmentIntensity.value = scene.backgroundIntensity;
			this._environmentRotation.value.makeRotationFromEuler( scene.backgroundRotation ).transpose();

		} else {

			this._environment = null;

		}

	}

	/**
	 * Merges the visible meshes of a scene into one world space geometry, with the material of each triangle, see
	 * `setSceneData()`.
	 *
	 * @private
	 * @param {Scene} scene - The scene.
	 * @return {{geometry: BufferGeometry, materials: Array<Material>, materialIndices: Uint32Array}} The triangles.
	 */
	_collect( scene ) {

		scene.updateMatrixWorld();

		const meshes = [];
		const materials = [];
		const indices = new Map();
		let triangleCount = 0;

		scene.traverseVisible( ( object ) => {

			if ( object.isMesh !== true || object.isSkinnedMesh === true || object.isInstancedMesh === true || object.isBatchedMesh === true ) return;

			// the meshes of a light, e.g. its helper or bulb, would add its light again and occlude its shadow rays

			for ( let parent = object.parent; parent !== null; parent = parent.parent ) if ( parent.isLight === true ) return;

			const geometry = object.geometry;
			const position = geometry.getAttribute( 'position' );
			const index = geometry.getIndex();
			const count = index !== null ? index.count : position.count;
			const drawStart = Math.max( 0, geometry.drawRange.start );
			const drawEnd = Math.min( count, geometry.drawRange.start + geometry.drawRange.count );

			// geometry groups only apply to material arrays

			const groups = Array.isArray( object.material ) ? geometry.groups : [ { start: 0, count: Infinity, materialIndex: 0 } ];

			for ( const group of groups ) {

				const material = Array.isArray( object.material ) ? object.material[ group.materialIndex ] : object.material;

				if ( material === undefined || material.visible === false ) continue;

				if ( indices.has( material ) === false ) {

					indices.set( material, materials.length );
					materials.push( material );

				}

				const start = Math.max( drawStart, group.start );
				const end = Math.min( drawEnd, group.start + group.count );
				const tris = Math.max( 0, Math.floor( ( end - start ) / 3 ) );

				if ( tris > 0 ) {

					meshes.push( { object, position, index, start, end: start + tris * 3, materialIndex: indices.get( material ) } );
					triangleCount += tris;

				}

			}

		} );

		const vertexCount = triangleCount * 3;
		const positions = new Float32Array( vertexCount * 3 );
		const attributes = {};

		// the texture coordinates and vertex colors that the materials use, zero and white for the meshes without them

		for ( const { object, materialIndex } of meshes ) {

			for ( const name of surfaceAttributes( materials[ materialIndex ] ) ) {

				if ( object.geometry.hasAttribute( name ) && attributes[ name ] === undefined ) {

					attributes[ name ] = name === 'color' ? new Float32Array( vertexCount * 4 ).fill( 1 ) : new Float32Array( vertexCount * 2 );

				}

			}

		}

		const indexArray = new Uint32Array( vertexCount );
		const materialIndices = new Uint32Array( triangleCount );

		for ( let i = 0; i < vertexCount; i ++ ) indexArray[ i ] = i;

		let pOffset = 0;
		let tOffset = 0;

		for ( const { object, position, index, start, end, materialIndex } of meshes ) {

			// mirrored transforms flip the winding of the world space triangles

			const flipped = object.matrixWorld.determinant() < 0;
			const o1 = flipped ? 2 : 1;
			const o2 = flipped ? 1 : 2;

			for ( const name in attributes ) {

				const attribute = object.geometry.getAttribute( name );

				if ( attribute === undefined ) continue;

				const target = attributes[ name ];
				const size = name === 'color' ? 4 : 2;
				const components = Math.min( size, attribute.itemSize );

				for ( let i = start, v = tOffset * 3; i < end; i ++, v ++ ) {

					const corner = ( i - start ) % 3;
					const vertex = i - corner + ( corner === 0 ? 0 : corner === 1 ? o1 : o2 );

					for ( let k = 0; k < components; k ++ ) target[ v * size + k ] = attribute.getComponent( index !== null ? index.getX( vertex ) : vertex, k );

				}

			}

			for ( let i = start; i < end; i += 3 ) {

				_position.fromBufferAttribute( position, index !== null ? index.getX( i ) : i ).applyMatrix4( object.matrixWorld );
				positions[ pOffset ++ ] = _position.x;
				positions[ pOffset ++ ] = _position.y;
				positions[ pOffset ++ ] = _position.z;

				_position.fromBufferAttribute( position, index !== null ? index.getX( i + o1 ) : i + o1 ).applyMatrix4( object.matrixWorld );
				positions[ pOffset ++ ] = _position.x;
				positions[ pOffset ++ ] = _position.y;
				positions[ pOffset ++ ] = _position.z;

				_position.fromBufferAttribute( position, index !== null ? index.getX( i + o2 ) : i + o2 ).applyMatrix4( object.matrixWorld );
				positions[ pOffset ++ ] = _position.x;
				positions[ pOffset ++ ] = _position.y;
				positions[ pOffset ++ ] = _position.z;

				materialIndices[ tOffset ++ ] = materialIndex;

			}

		}

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', new BufferAttribute( positions, 3 ) );
		geometry.setIndex( new BufferAttribute( indexArray, 1 ) );

		for ( const name in attributes ) geometry.setAttribute( name, new BufferAttribute( attributes[ name ], name === 'color' ? 4 : 2 ) );

		return { geometry, materials, materialIndices };

	}

	/**
	 * Writes the means of the textures of the materials and of the vertex colors over each triangle into the scene
	 * buffer: the diffuse reflectance, without the share that metals do not reflect diffusely, and the emission. The GPU
	 * samples the textures, so they can have any format, in mipmaps whose texels are as large as a sample's share of the
	 * triangle.
	 *
	 * @private
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {BufferGeometry} geometry - The triangles, see `setSceneData()`.
	 * @param {Array<Material>} materials - The materials.
	 * @param {?(Array<number>|Uint8Array|Uint16Array|Uint32Array)} materialIndices - The material of each triangle.
	 */
	_averageTextures( renderer, geometry, materials, materialIndices ) {

		// a pass per set of textures, over the triangles that have them, which are listed one set after the other

		const triangleCount = geometry.getAttribute( 'position' ).count / 3;
		const sets = new Map();
		const setOf = materials.map( ( material ) => {

			const textures = surfaceTextures( material, geometry );
			const key = textures !== null ? Object.values( textures ).map( ( value ) => value?.isTexture ? value.uuid : value ).join() : '';

			if ( sets.has( key ) === false ) sets.set( key, { textures: textures ?? {}, count: 0, first: 0 } );

			return sets.get( key );

		} );

		const setOfTriangle = ( i ) => setOf[ materialIndices !== null ? materialIndices[ i ] : 0 ];

		for ( let i = 0; i < triangleCount; i ++ ) setOfTriangle( i ).count ++;

		let first = 0;

		for ( const set of sets.values() ) {

			set.first = first;
			first += set.count;
			set.count = 0;

		}

		const list = new Uint32Array( triangleCount );

		for ( let i = 0; i < triangleCount; i ++ ) {

			const set = setOfTriangle( i );

			list[ set.first + set.count ++ ] = i;

		}

		const buffers = new Map();
		const bufferOf = ( name, size ) => {

			if ( buffers.has( name ) === false ) {

				const array = name === '' ? list : floatsOf( geometry.getAttribute( name ), size );

				buffers.set( name, storage( new StorageBufferAttribute( array, size ), size === 1 ? 'uint' : `vec${ size }`, array.length / size ).toReadOnly() );

			}

			return buffers.get( name );

		};

		const sceneData = storage( this._sceneData.value, 'uint' );
		const passes = [];

		for ( const { textures, first, count } of sets.values() ) {

			if ( count === 0 ) continue;

			const { map, metalnessMap, emissiveMap, vertexColors, metalness = 0, unlit, cutout } = textures;
			const start = uniform( first, 'uint' );

			passes.push( Fn( () => {

				const triangle = bufferOf( '', 1 ).element( instanceIndex.add( start ) ).toVar();
				const vertices = [ 0, 1, 2 ].map( ( k ) => triangle.mul( 3 ).add( k ) );
				const diffuse = vec4( 0 ).toVar();
				const emission = vec3( 0 ).toVar();

				// the samples of a texture: the mipmap whose texels are as large as the area of a sample

				const samplerOf = ( value ) => {

					if ( ! value ) return () => vec4( 1 );

					if ( value.matrixAutoUpdate === true ) value.updateMatrix();

					const matrix = uniform( value.matrix );
					const node = texture( value );
					const [ a, b, c ] = vertices.map( ( vertex ) => matrix.mul( vec3( bufferOf( uvName( value ), 2 ).element( vertex ), 1 ) ).xy.toVar() );
					const size = vec2( node.size( int( 0 ) ) ).toVar();
					const e1 = b.sub( a ).mul( size ).toVar(), e2 = c.sub( a ).mul( size ).toVar();
					const level = log2( abs( e1.x.mul( e2.y ).sub( e1.y.mul( e2.x ) ) ).mul( 0.5 / TEXTURE_SAMPLES ).max( 1 ) ).mul( 0.5 ).toVar();

					return ( u, v ) => node.sample( a.add( b.sub( a ).mul( u ) ).add( c.sub( a ).mul( v ) ) ).level( level );

				};

				const color = samplerOf( map ), metal = samplerOf( metalnessMap ), emissive = samplerOf( emissiveMap );

				Loop( { start: uint( 0 ), end: uint( TEXTURE_SAMPLES ), type: 'uint', condition: '<' }, ( { i } ) => {

					// the points of the R2 sequence in the unit square, folded into the triangle

					const point = fract( vec2( float( i.mul( R2[ 0 ] ) ), float( i.mul( R2[ 1 ] ) ) ).mul( 2 ** - 32 ).add( 0.5 / TEXTURE_SAMPLES ) ).toVar();

					point.assign( select( point.x.add( point.y ).greaterThan( 1 ), point.oneMinus(), point ) );

					const value = color( point.x, point.y ).toVar();

					// the color of the transparent texels of a cutout does not show

					diffuse.addAssign( vec4( value.rgb.mul( metal( point.x, point.y ).b.mul( metalness ).oneMinus() ), 1 ).mul( cutout ? value.a : 1 ) );
					emission.addAssign( emissive( point.x, point.y ).rgb );

				} );

				diffuse.divAssign( diffuse.w.max( 1e-4 ) );
				emission.divAssign( TEXTURE_SAMPLES );

				if ( vertexColors ) {

					const [ a, b, c ] = vertices.map( ( vertex ) => bufferOf( 'color', 4 ).element( vertex ).rgb );

					diffuse.rgb.mulAssign( a.add( b ).add( c ).div( 3 ) );

				}

				// unlit surfaces emit their color

				if ( unlit ) emission.assign( diffuse.rgb );

				const target = triangle.mul( TRIANGLE_WORDS ).add( this._triangleOffset + 1 ).toVar();

				sceneData.element( target ).assign( packHalf2x16( diffuse.xy ) );
				sceneData.element( target.add( 1 ) ).assign( packHalf2x16( vec2( diffuse.z, emission.x ) ) );
				sceneData.element( target.add( 2 ) ).assign( packHalf2x16( emission.yz ) );

			} )().compute( count ).setName( 'RC.AverageTextures' ) );

		}

		renderer.compute( passes );

		for ( const pass of passes ) pass.dispose();
		for ( const buffer of buffers.values() ) buffer.value.dispose();

	}

	/**
	 * Creates the functions that trace rays through the BVH.
	 *
	 * @private
	 * @param {Sphere} sphere - The bounding sphere of the scene.
	 */
	_createTrace( sphere ) {

		const { raycastFirstHit, raycastAnyHit } = this._bvh.fns;
		const { center, radius } = sphere;

		// whether a ray is traced: not if it isn't finite, as it passes every bounds test and walks the whole BVH,
		// which can hang the GPU (the exponent bits are tested since WGSL may assume that there are no NaNs), nor if
		// it starts far outside the scene, from where the boxes of the BVH collapse within the precision of a float
		// and a ray toward the scene walks it all too, though the scene covers a negligible part of its sky

		const traceable = wgslTagFn/* wgsl */`
			// fn
			fn realtimeRadianceCascadesTraceable( origin: vec3f, direction: vec3f ) -> bool {

				let infinite = vec3u( 0x7f800000u );

				if ( any( ( bitcast<vec3u>( origin ) & infinite ) == infinite ) || any( ( bitcast<vec3u>( direction ) & infinite ) == infinite ) ) {

					return false;

				}

				return distance( origin, vec3f( ${ center.x }, ${ center.y }, ${ center.z } ) ) < ${ radius * 100 };

			}
		`;

		// traces a ray and returns the octahedral-encoded facing normal of the closest hit, its triangle plus one,
		// negated for back faces, and its distance, or zeros if nothing is hit

		this._trace = wgslTagFn/* wgsl */`
			// fn
			fn realtimeRadianceCascadesTrace( origin: vec3f, direction: vec3f ) -> vec4f {

				if ( ! ${ traceable }( origin, direction ) ) {

					return vec4f( 0.0 );

				}

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = 0.0;

				var hit: ${ rayIntersectionResultStruct };
				${ raycastFirstHit }( ray, &hit );

				if ( ! hit.didHit ) {

					return vec4f( 0.0 );

				}

				let n = hit.normal / max( abs( hit.normal.x ) + abs( hit.normal.y ) + abs( hit.normal.z ), 1e-20 );
				let signs = step( vec2f( 0.0 ), n.xy ) * 2.0 - 1.0;
				let oct = select( ( 1.0 - abs( n.yx ) ) * signs, n.xy, n.z >= 0.0 ) * 0.5 + 0.5;

				return vec4f( oct, hit.side * ( f32( ${ this._clusteredTrace ? 'hit.objectIndex' : 'hit.indices.x / 3u' } ) + 1.0 ), hit.dist );

			}
		`;

		// decodes the facing normal of the hit packed into hit.xy by _trace()

		this._faceNormal = ( hit ) => octahedralDecode( hit.xy );

		// whether a shadow ray reaches a distance, zero means unbounded

		this._visibility = wgslTagFn/* wgsl */`
			// fn
			fn realtimeRadianceCascadesVisibility( origin: vec3f, direction: vec3f, maxDist: f32 ) -> f32 {

				if ( ! ${ traceable }( origin, direction ) ) {

					return 0.0;

				}

				var ray: ${ rayStruct };
				ray.origin = origin;
				ray.direction = direction;
				ray.maxDist = maxDist;

				return select( 1.0, 0.0, ${ raycastAnyHit }( ray ) );

			}
		`;

	}

	/**
	 * The radiance of the sky in a world direction.
	 *
	 * @private
	 * @param {Node<vec3>} direction - The direction.
	 * @return {Node<vec3>} The radiance.
	 */
	_skyRadiance( direction ) {

		return pmremTexture( this._environment, this._environmentRotation.mul( vec4( direction, 0 ) ).xyz, float( 0 ) ).rgb.mul( this._environmentIntensity );

	}

	/**
	 * The material of a hit: whether its side is visible, its diffuse color and its emitted radiance.
	 *
	 * @private
	 * @param {Node<vec4>} hit - The hit, see `_trace`.
	 * @return {{facing: Node<float>, albedo: Node<vec3>, emission: Node<vec3>}} The material.
	 */
	_hitMaterial( hit ) {

		const data = this._sceneData;
		const triangle = uint( abs( hit.z ) ).sub( 1 ).mul( this._triangleWords ).add( this._triangleOffset ).toVar();
		const raw = data.element( triangle ).toVar();
		const entry = ( this._clusteredTrace ? raw.bitAnd( 0x7fffffff ) : raw ).mul( 8 ).toVar();
		const word = ( i ) => uintBitsToFloat( data.element( entry.add( i ) ) );
		const isBack = this._clusteredTrace ? hit.z.lessThan( 0 ).notEqual( raw.shiftRight( 31 ).notEqual( 0 ) ) : hit.z.lessThan( 0 );

		const albedo = vec3( word( 0 ), word( 1 ), word( 2 ) ).toVar();
		const emission = vec3( word( 4 ), word( 5 ), word( 6 ) ).toVar();

		if ( this._triangleWords === TRIANGLE_WORDS ) {

			// the means of the textures over the triangle, see _averageTextures()

			const [ a, b, c ] = [ 1, 2, 3 ].map( ( i ) => unpackHalf2x16( data.element( triangle.add( i ) ) ).toVar() );

			albedo.mulAssign( vec3( a, b.x ) );
			emission.mulAssign( vec3( b.y, c ) );

		}

		return { facing: select( isBack, word( 7 ), word( 3 ) ), albedo, emission };

	}

	/**
	 * Renders the sky of the scene background into an equirectangular texture, which the rays sample:
	 * compute shaders can not sample a PMREM, whose cube texture defaults to the reflection vector of the camera.
	 *
	 * @private
	 */
	_createSky( renderer ) {

		if ( this._environment === null ) {

			this._skyTarget?.dispose();
			this._skyTarget = null;
			return;

		}

		// the texture is kept, so that the passes that sample it need not be built again when the sky changes

		const target = this._skyTarget ?? new RenderTarget( 256, 128, { type: HalfFloatType, depthBuffer: false } );
		const material = new NodeMaterial();

		material.fragmentNode = Fn( () => {

			const phi = uv().x.sub( 0.5 ).mul( 2 * Math.PI );
			const theta = uv().y.sub( 0.5 ).mul( Math.PI );
			const direction = vec3( cos( theta ).mul( cos( phi ) ), sin( theta ), cos( theta ).mul( sin( phi ) ) );

			return vec4( this._skyRadiance( direction ), 1 );

		} )();

		const quad = new QuadMesh( material );
		const previousTarget = renderer.getRenderTarget();

		renderer.setRenderTarget( target );
		quad.render( renderer );
		renderer.setRenderTarget( previousTarget );

		material.dispose();

		this._skyTarget = target;

	}

	/**
	 * Copies the colors of the materials that changed into the scene buffer.
	 *
	 * @private
	 */
	_updateMaterials() {

		const data = this._materialData;

		if ( data === null ) return;

		let changed = false;

		for ( let i = 0; i < this._materials.length; i ++ ) {

			materialEntry( this._materials[ i ], _entry );

			for ( let k = 0; k < 8; k ++ ) {

				if ( data[ i * 8 + k ] !== _entry[ k ] ) {

					data[ i * 8 + k ] = _entry[ k ];
					changed = true;

				}

			}

		}

		if ( changed ) {

			const attribute = this._sceneData.value;

			attribute.clearUpdateRanges();
			attribute.addUpdateRange( 0, data.length );
			attribute.needsUpdate = true;

		}

	}

	/**
	 * Returns a uniform array with room for some lights, three vectors each: the given one if it has room, else a
	 * larger one, which rebuilds the passes. The room only grows, so that lights that come and go do not rebuild them.
	 *
	 * @private
	 * @param {?UniformArrayNode} lights - The uniform array of the lights, or null.
	 * @param {number} count - The lights.
	 * @return {?UniformArrayNode} The uniform array, or null without lights.
	 */
	_fitLights( lights, count ) {

		if ( count <= ( lights !== null ? lights.array.length / 3 : 0 ) ) return lights;

		this._disposeKernels( false );

		const capacity = Math.min( 2 ** Math.ceil( Math.log2( count ) ), MAX_LIGHTS );

		return uniformArray( Array.from( { length: capacity * 3 }, () => new Vector4() ), 'vec4' ).setGroup( this._frameUniforms );

	}

	/**
	 * Copies the visible point, spot and rect area lights into the light uniforms, and the sun, see `sun`, into the
	 * sun uniforms, with its shadow map for `useShadowMap`.
	 *
	 * @private
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Scene} scene - The scene.
	 * @return {?DepthTexture} The shadow map of the sun that the passes read, or null.
	 */
	_updateLights( renderer, scene ) {

		const lights = this._sceneLights;
		const rectLights = this._sceneRectLights;
		let sun = this.sun ?? null;

		lights.length = 0;
		rectLights.length = 0;

		scene.traverseVisible( ( object ) => {

			if ( sun === null && this.sun === undefined && object.isDirectionalLight === true ) sun = object;
			if ( ( object.isPointLight === true || object.isSpotLight === true ) && lights.length < MAX_LIGHTS ) lights.push( object );
			if ( object.isRectAreaLight === true && rectLights.length < MAX_LIGHTS ) rectLights.push( object );

		} );

		this._lights = this._fitLights( this._lights, lights.length );
		this._rectLights = this._fitLights( this._rectLights, rectLights.length );

		// three vectors per light: its position and cut-off distance, its color times its intensity and its decay, and
		// the axis of a spot light and the cosine of its cone, scaled so that the dot product of the axis and the
		// direction from the light, minus the cosine, goes from 0 at the edge of the cone to 1 inside its penumbra

		for ( let i = 0; i < lights.length; i ++ ) {

			const light = lights[ i ];
			const array = this._lights.array;

			_position.setFromMatrixPosition( light.matrixWorld );

			array[ i * 3 ].set( _position.x, _position.y, _position.z, light.distance );
			array[ i * 3 + 1 ].set( light.color.r * light.intensity, light.color.g * light.intensity, light.color.b * light.intensity, light.decay );

			if ( light.isSpotLight === true ) {

				light.target.updateMatrixWorld();

				const coneCos = Math.cos( light.angle );
				const scale = 1 / Math.max( Math.cos( light.angle * ( 1 - light.penumbra ) ) - coneCos, 1e-4 );

				_direction.setFromMatrixPosition( light.target.matrixWorld ).sub( _position ).normalize().multiplyScalar( scale );
				array[ i * 3 + 2 ].set( _direction.x, _direction.y, _direction.z, coneCos * scale );

			} else {

				array[ i * 3 + 2 ].set( 0, 0, 0, - 1 );

			}

		}

		// three vectors per rect area light: its center, half width and half height, which it shines away from on the
		// side of its local -z, with its color times its intensity in their fourth components

		for ( let i = 0; i < rectLights.length; i ++ ) {

			const light = rectLights[ i ];
			const array = this._rectLights.array;
			const { r, g, b } = light.color;

			_rotation.extractRotation( light.matrixWorld );
			_position.setFromMatrixPosition( light.matrixWorld );
			array[ i * 3 ].set( _position.x, _position.y, _position.z, r * light.intensity );

			_direction.set( light.width * 0.5, 0, 0 ).applyMatrix4( _rotation );
			array[ i * 3 + 1 ].set( _direction.x, _direction.y, _direction.z, g * light.intensity );

			_direction.set( 0, light.height * 0.5, 0 ).applyMatrix4( _rotation );
			array[ i * 3 + 2 ].set( _direction.x, _direction.y, _direction.z, b * light.intensity );

		}

		this._lightCount.value = lights.length;
		this._rectLightCount.value = rectLights.length;

		if ( sun === null ) {

			this._sunColor.value.set( 0, 0, 0 );
			return null;

		}

		sun.updateMatrixWorld();
		sun.target.updateMatrixWorld();

		this._sunDirection.value.setFromMatrixPosition( sun.matrixWorld ).sub( _position.setFromMatrixPosition( sun.target.matrixWorld ) ).normalize();
		this._sunColor.value.set( sun.color.r, sun.color.g, sun.color.b ).multiplyScalar( sun.intensity );

		// the shadow map of the last render of the scene, see ShadowNode

		const shadow = sun.shadow;
		const camera = shadow.camera;
		const map = this.useShadowMap && sun.castShadow && renderer.shadowMap.enabled ? shadow.map?.depthTexture ?? null : null;

		if ( map === null || map.isArrayTexture === true || camera.isOrthographicCamera !== true ) return null;

		this._shadowMatrix.value.copy( shadow.matrix );
		this._shadowSize.value.set( map.image.width, map.image.height );
		this._shadowOffset.value = Math.max( ( camera.right - camera.left ) / map.image.width, ( camera.top - camera.bottom ) / map.image.height ) / camera.zoom;
		this._shadowSign.value = renderer.reversedDepthBuffer ? - 1 : 1;

		return map;

	}

	// --- shader helpers ---

	/**
	 * The world position of a screen coordinate and depth.
	 *
	 * @private
	 */
	_worldPosition( uv, depth ) {

		const view = getViewPosition( uv, depth, this._projectionInverse );

		return this._cameraWorld.mul( vec4( view, 1 ) ).xyz;

	}

	/**
	 * The normal of a pixel of the G-buffer, which is on the side of the visible face. Flipping it towards the camera
	 * instead would turn smooth normals that point a little away from it at grazing angles into the surface, whose
	 * pixels would then gather the light behind it.
	 *
	 * @private
	 */
	_facingNormal( normal ) {

		return normalize( normal );

	}

	/**
	 * The surface of a pixel of the G-buffer.
	 *
	 * @private
	 */
	_pixelSurface( pixel ) {

		const depth = this.getTextureNode( 'depth' ).load( pixel ).x.toVar();
		const uv = vec2( pixel ).add( 0.5 ).div( this._resolution.xy );
		const position = this._worldPosition( uv, depth ).toVar();
		const normal = this._facingNormal( this.getTextureNode( 'normal' ).load( pixel ).xyz ).toVar();

		return { valid: isBackgroundDepth( depth ).not(), position, normal };

	}

	/**
	 * The continuous level of detail of a position: the octaves of its Chebyshev distance to the camera over
	 * `levelDistance`.
	 *
	 * @private
	 */
	_levelIndex( position ) {

		const offset = abs( position.sub( this._cameraPosition ) ).toVar();

		return log2( max( offset.x, max( offset.y, offset.z ) ).div( this.levelDistance ).max( 1e-6 ) ).add( this._lodBias );

	}

	/**
	 * The level of detail of a position, or -1 beyond the last: `estimate_lod()` in chandra.
	 *
	 * @private
	 */
	_levelOf( position ) {

		const level = int( ceil( this._levelIndex( position ).max( 0 ) ) ).toVar();

		return select( level.greaterThanEqual( this.levels ), int( - 1 ), level );

	}

	/**
	 * The levels of detail of a position and their weights: near the boundary of the next level both, see
	 * `blendingRadius` (`iter_lods()` in chandra). The second weight is zero if there is one level. The first
	 * level is -1 beyond the last.
	 *
	 * @private
	 */
	_levelsOf( position ) {

		const index = this._levelIndex( position ).max( - 0.9 ).toVar();
		const lower = int( ceil( index ) ).toVar();
		const valid = lower.greaterThanEqual( 0 ).and( lower.lessThan( this.levels ) ).toVar();

		// the weight of the finer level falls from 1 to 0 over the last log2( blendingRadius ) of its octave of the
		// distance

		const finer = float( 1 ).sub( index.sub( float( lower ).sub( 1 ) ) ).div( this._blendingOctaves.max( 1e-3 ) ).clamp( 0, 1 ).toVar();

		return [
			{ level: lower, weight: select( valid, finer, float( 0 ) ) },
			{ level: lower.add( 1 ), weight: select( valid.and( lower.add( 1 ).lessThan( this.levels ) ), finer.oneMinus(), float( 0 ) ) }
		];

	}

	/**
	 * The level of detail of a position with the larger weight, or -1 beyond the last, which always has probes:
	 * the pixels count and trace their rays in its probes (`estimate_lod()` in chandra, whose finer level always
	 * has some weight).
	 *
	 * @private
	 */
	_primaryLevel( position ) {

		const [ first, second ] = this._levelsOf( position );

		return select( first.weight.add( second.weight ).greaterThan( 0 ), select( first.weight.greaterThanEqual( second.weight ), first.level, second.level ), int( - 1 ) );

	}

	/**
	 * The probe spacing of a cascade in a level of detail.
	 *
	 * @private
	 */
	_spacingOf( level, n ) {

		return exp2( float( level ).add( n ) ).mul( this.spacing );

	}

	/**
	 * The cell of a position in a cascade and level of detail.
	 *
	 * @private
	 */
	_cellOf( position, level, n ) {

		return ivec3( floor( position.div( this._spacingOf( level, n ) ) ) );

	}

	/**
	 * The cell of a surface in a cascade and level of detail, from a point in front of it, see `KEY_OFFSET`.
	 *
	 * @private
	 */
	_surfaceCell( position, normal, level, n ) {

		return this._cellOf( position.add( normal.mul( this._spacingOf( level, 0 ).mul( KEY_OFFSET ) ) ), level, n );

	}

	/**
	 * The orientation of a normal: its dominant axis times two, plus one for the negative side, see
	 * `orientations`.
	 *
	 * @private
	 */
	_groupOf( normal ) {

		if ( this.orientations === false ) return uint( 0 );

		const a = abs( normal ).toVar();
		const axis = select( a.x.greaterThanEqual( a.y ).and( a.x.greaterThanEqual( a.z ) ), uint( 0 ), select( a.y.greaterThanEqual( a.z ), uint( 1 ), uint( 2 ) ) ).toVar();
		const component = select( axis.equal( 0 ), normal.x, select( axis.equal( 1 ), normal.y, normal.z ) );

		return axis.mul( 2 ).add( select( component.lessThan( 0 ), uint( 1 ), uint( 0 ) ) );

	}

	/**
	 * The key of a cell in a level of detail: its coordinates modulo 512, which are unique within a level,
	 * and the level.
	 *
	 * @private
	 */
	_keyOf( cell, level ) {

		const c = uint( cell.x ).bitAnd( 511 ).bitOr( uint( cell.y ).bitAnd( 511 ).shiftLeft( 9 ) ).bitOr( uint( cell.z ).bitAnd( 511 ).shiftLeft( 18 ) );

		return c.bitOr( uint( level ).shiftLeft( 27 ) );

	}

	/**
	 * The cell and level of detail of a key in a cascade: the nearest cell to the camera with its coordinates
	 * modulo 512.
	 *
	 * @private
	 */
	_decodeKey( key, n ) {

		const level = int( key.shiftRight( 27 ) ).toVar();
		const wrapped = ivec3( int( key.bitAnd( 511 ) ), int( key.shiftRight( 9 ).bitAnd( 511 ) ), int( key.shiftRight( 18 ).bitAnd( 511 ) ) );
		const camera = this._cellOf( this._cameraPosition, level, n ).toVar();
		const delta = wrapped.sub( camera ).add( 256 ).bitAnd( ivec3( 511 ) ).sub( 256 );

		return { cell: camera.add( delta ), level };

	}

	/**
	 * A counter of the current or last frame.
	 *
	 * @private
	 */
	_counter( index, previous = false ) {

		const half = previous ? uint( 1 ).sub( this._parity ) : this._parity;

		return this._counters.element( half.mul( this._layout.counters ).add( index ) );

	}

	/**
	 * Whether a slot of a cascade holds a probe of this frame.
	 *
	 * @private
	 */
	_isAlive( n, slot ) {

		return this._alive.element( slot.add( this._layout.cascades[ n ].slotOffset ) ).equal( this._frameNode );

	}

	/**
	 * Inserts a key into the current table of a cascade and orientation.
	 *
	 * @private
	 */
	_insert( n, key, group ) {

		const cascade = this._layout.cascades[ n ];
		const base = this._parity.mul( this._layout.tables ).add( cascade.tableOffset ).add( uint( group ).mul( cascade.tableSize ) );

		this._insertInto( this._table, base, cascade.tableSize, key );

	}

	/**
	 * Inserts a key into a hash table at an offset: lock-free, an insertion that meets a larger key takes its
	 * slot and inserts that key further along.
	 *
	 * @private
	 */
	_insertInto( table, offset, size, key ) {

		const mask = size - 1;
		const base = offset.toVar();
		const item = key.toVar();
		const slot = mixKey( item ).bitAnd( mask ).toVar();

		Loop( MAX_PROBES, () => {

			const previous = atomicMin( table.element( base.add( slot ) ), item ).toVar();

			If( previous.equal( EMPTY ).or( previous.equal( item ) ), () => {

				Break();

			} );

			If( previous.greaterThan( item ), () => {

				item.assign( previous );

			} );

			slot.assign( slot.add( 1 ).bitAnd( mask ) );

		} );

	}

	/**
	 * Returns the slot of a key in the current or last table of a cascade and orientation, or `NONE`.
	 *
	 * @private
	 */
	_lookup( n, key, group, previous = false ) {

		const cascade = this._layout.cascades[ n ];
		const mask = cascade.tableSize - 1;

		return Fn( () => {

			const half = previous ? uint( 1 ).sub( this._parity ) : this._parity;
			const base = half.mul( this._layout.tables ).add( cascade.tableOffset ).add( uint( group ).mul( cascade.tableSize ) ).toVar();
			const slot = mixKey( key ).bitAnd( mask ).toVar();
			const probe = uint( NONE ).toVar();

			Loop( MAX_PROBES, () => {

				const entry = atomicLoad( this._table.element( base.add( slot ) ) ).toVar();

				If( entry.equal( key ), () => {

					probe.assign( this._slotOf.element( base.add( slot ) ) );
					Break();

				} );

				If( entry.equal( EMPTY ), () => {

					Break();

				} );

				slot.assign( slot.add( 1 ).bitAnd( mask ) );

			} );

			return probe;

		} )();

	}

	/**
	 * The bin of a direction in a cascade, by its equal-area coordinates (`SphericalEncoder` in chandra).
	 *
	 * @private
	 */
	_binOf( direction, n ) {

		const theta = this._layout.cascades[ n ].theta;
		const u = fract( atan( direction.y, direction.x ).div( 2 * Math.PI ) );
		const v = direction.z.mul( 0.5 ).add( 0.5 ).clamp( 0, 0.9999999 );
		const i = uint( u.mul( 2 * theta ) ).min( 2 * theta - 1 );
		const j = uint( v.mul( theta ) ).min( theta - 1 );

		return j.mul( 2 * theta ).add( i );

	}

	/**
	 * The average radiance over the cosine lobe of a normal at a position: the octahedral irradiance maps of the
	 * probes of the finest cascade around it, weighted by their trilinear weights and their ray counts, within each
	 * level of detail, then blended by the weights of the levels (`shade_optimized_32()` in chandra, which weights the
	 * levels by their ray counts too), and the weight of the levels with probes, 0 without any. The normal of the surface
	 * selects the probes, the shading normal the light.
	 *
	 * @private
	 */
	_gather( position, normal, shadingNormal = normal ) {

		// the texels of the shading normal in the octahedral maps

		const texel = octahedralEncode( shadingNormal ).mul( IRRADIANCE_SIZE ).sub( 0.5 ).toVar();
		const lowerTexel = ivec2( floor( texel ) ).toVar();
		const t = texel.sub( vec2( lowerTexel ) ).toVar();
		const texels = [];

		for ( let corner = 0; corner < 4; corner ++ ) {

			const index = octahedralTexel( lowerTexel.add( ivec2( corner & 1, corner >> 1 ) ) );
			const weight = ( corner & 1 ? t.x : t.x.oneMinus() ).mul( corner & 2 ? t.y : t.y.oneMinus() );

			texels.push( { index: index.toVar(), weight: weight.toVar() } );

		}

		const group = this._groupOf( normal ).toVar();
		const levels = this._levelsOf( position );
		const sums = levels.map( () => vec4( 0 ).toVar() );

		levels.forEach( ( { level, weight: levelWeight }, i ) => {

			If( levelWeight.greaterThan( 0 ), () => {

				const spacing = this._spacingOf( level, 0 ).toVar();
				const point = position.add( normal.mul( spacing.mul( KEY_OFFSET ) ) ).toVar();
				const grid = point.div( spacing ).sub( 0.5 ).toVar();
				const lower = ivec3( floor( grid ) ).toVar();
				const f = grid.sub( vec3( lower ) ).toVar();

				Loop( 8, ( { i: corner } ) => {

					const offset = ivec3( corner.bitAnd( 1 ), corner.shiftRight( 1 ).bitAnd( 1 ), corner.shiftRight( 2 ).bitAnd( 1 ) ).toVar();
					const slot = this._lookup( 0, this._keyOf( lower.add( offset ), level ), group ).toVar();

					If( slot.notEqual( NONE ), () => {

						const w = mix( f.oneMinus(), f, vec3( offset ) );
						const quality = this._confidence( 0, slot );
						const weight = w.x.mul( w.y ).mul( w.z ).mul( quality ).toVar();
						const base = slot.mul( IRRADIANCE_TEXELS ).toVar();

						for ( const { index, weight: texelWeight } of texels ) {

							sums[ i ].addAssign( this._readIrradiance( base.add( index ) ).mul( texelWeight.mul( weight ) ) );

						}

					} );

				} );

			} );

		} );

		// the probes of the finer level have about a quarter of the rays of the coarser ones, so weighting the levels
		// by their ray counts too would hand most of the weight to the coarser level

		const sum = vec4( 0 ).toVar();

		levels.forEach( ( { weight }, i ) => {

			If( sums[ i ].w.greaterThan( 0 ), () => {

				sum.addAssign( vec4( sums[ i ].rgb.div( sums[ i ].w ), 1 ).mul( weight ) );

			} );

		} );

		return vec4( sum.rgb.div( sum.w.max( 1e-5 ) ), sum.w );

	}

	/**
	 * The average radiance over the cosine lobe of a normal at a hit, from the merged radiance of the last frame
	 * of its secondary probe, two levels coarser (`sample_secondary()` in chandra).
	 *
	 * @private
	 */
	_sampleSecondary( position, normal ) {

		const sum = vec4( 0 ).toVar();
		const level = this._levelOf( position ).add( 2 ).toVar();

		If( level.greaterThanEqual( 2 ).and( level.lessThan( this.levels ) ), () => {

			const slot = this._lookup( 0, this._keyOf( this._surfaceCell( position, normal, level, 0 ), level ), this._groupOf( normal ) ).toVar();

			// a probe allocated this frame has no light yet; surviving probes still hold the last frame's
			// precomputed octahedral irradiance map until RC.Irradiance runs at the end of the frame

			If( slot.notEqual( NONE ).and( this._born.element( slot ).notEqual( this._frameNode ) ), () => {

				const texel = octahedralEncode( normal ).mul( IRRADIANCE_SIZE ).sub( 0.5 ).toVar();
				const lowerTexel = ivec2( floor( texel ) ).toVar();
				const t = texel.sub( vec2( lowerTexel ) ).toVar();
				const base = slot.mul( IRRADIANCE_TEXELS ).toVar();

				for ( let corner = 0; corner < 4; corner ++ ) {

					const index = octahedralTexel( lowerTexel.add( ivec2( corner & 1, corner >> 1 ) ) );
					const weight = ( corner & 1 ? t.x : t.x.oneMinus() ).mul( corner & 2 ? t.y : t.y.oneMinus() );

					sum.addAssign( this._readIrradiance( base.add( index ) ).mul( weight ) );

				}

			} );

		} );

		return sum.rgb.div( sum.w.max( 1e-5 ) );

	}

	// --- passes ---

	/**
	 * Creates the passes that do not depend on the resolution.
	 *
	 * @private
	 */
	_createKernels() {

		const layout = this._layout;
		const cascades = layout.cascades;
		const first = cascades[ 0 ];

		// clears the current table and node set and the counters of the frame

		const clear = Fn( () => {

			If( instanceIndex.lessThan( layout.tables ), () => {

				atomicStore( this._table.element( this._parity.mul( layout.tables ).add( instanceIndex ) ), uint( EMPTY ) );

			} );

			If( instanceIndex.lessThan( layout.counters ), () => {

				atomicStore( this._counter( instanceIndex ), uint( 0 ) );

			} );

		} )().compute( layout.tables ).setName( 'RC.Clear' );

		// the probes of the finest cascade of the last frame that still live, e.g. the secondary ones

		const keep = Fn( () => {

			const slot = instanceIndex;

			If( this._alive.element( slot ).equal( this._frameNode.sub( 1 ) ).and( atomicLoad( this._expiry.element( slot ) ).greaterThanEqual( this._frameNode ) ), () => {

				const key = this._key( slot ).toVar();

				this._insert( 0, this._keyOf( key.xyz, key.w.bitAnd( 15 ) ), uint( key.w.shiftRight( 4 ) ) );

			} );

		} )().compute( first.capacity ).setName( 'RC.Keep' );

		const assign = [], fill = [], free = [], countUp = [], offsets = [], accumulate = [], merge = [];

		for ( let n = 0; n < this.cascades; n ++ ) {

			assign.push( this._createAssign( n ) );
			fill.push( n > 0 ? this._createFill( n ) : null );
			free.push( this._createFree( n ) );
			countUp.push( n > 0 ? this._createCountUp( n ) : null );
			offsets.push( this._createOffsets( n ) );
			accumulate.push( this._createAccumulate( n ) );
			merge.push( this._createMerge( n ) );

		}

		// the octahedral irradiance maps of the probes of the finest cascade: per texel, the merged radiance of the
		// bins weighted by the cosine of the centroid of their light to the texel's direction, and the sum of the cosines
		// of the centers of the bins, so that uniform light keeps its value. One workgroup of IRRADIANCE_TEXELS (36)
		// threads processes one probe, cooperatively loading the 32 merged bins and their directions into shared memory
		// once instead of 36 times

		const irradiance = Fn( () => {

			const probeIdx = instanceIndex.div( IRRADIANCE_TEXELS ).toVar();
			const texel = invocationLocalIndex;
			const alive = ( this.useCompactProbes
				? probeIdx.lessThan( atomicLoad( this._counter( PROBES * this.cascades ) ) )
				: probeIdx.lessThan( first.capacity ).and( this._isAlive( 0, probeIdx ) ) ).toVar();
			const slot = ( this.useCompactProbes ? select( alive, this._aliveList.element( probeIdx ), uint( 0 ) ) : probeIdx ).toVar();

			const sharedMerged = workgroupArray( 'vec4', first.bins );
			const sharedCenters = workgroupArray( 'vec3', first.bins );
			const sharedCentroids = workgroupArray( 'vec3', first.bins );

			for ( let start = 0; start < first.bins; start += IRRADIANCE_TEXELS ) {

				const bin = texel.add( start ).toVar();

				If( alive.and( bin.lessThan( first.bins ) ), () => {

					const radiance = this._readMerged( slot.mul( first.bins ).add( bin ) ).toVar();

					sharedMerged.element( bin ).assign( radiance );
					sharedCenters.element( bin ).assign( binDirection( bin, first.theta ) );
					sharedCentroids.element( bin ).assign( binDirection( bin, first.theta, decodeCentroid( radiance.w ) ) );

				} );

			}

			workgroupBarrier();

			If( alive, () => {

				const direction = octahedralDecode( vec2( float( texel.mod( IRRADIANCE_SIZE ) ), float( texel.div( IRRADIANCE_SIZE ) ) ).add( 0.5 ).div( IRRADIANCE_SIZE ) ).toVar();
				const sum = vec4( 0 ).toVar();

				Loop( { start: 0, end: first.bins, type: 'uint', condition: '<', name: 'bin' }, ( { bin } ) => {

					const radiance = sharedMerged.element( bin ).toVar();

					If( radiance.w.greaterThan( 0 ), () => {

						sum.rgb.addAssign( radiance.rgb.mul( dot( direction, sharedCentroids.element( bin ) ).max( 0 ) ) );
						sum.w.addAssign( dot( direction, sharedCenters.element( bin ) ).max( 0 ) );

					} );

				} );

				this._writeIrradiance( slot.mul( IRRADIANCE_TEXELS ).add( texel ), sum );

			} );

		} )().compute( first.capacity * IRRADIANCE_TEXELS, [ IRRADIANCE_TEXELS ] ).setName( 'RC.Irradiance' );

		return { clear, keep, assign, fill, free, countUp, offsets, accumulate, merge, irradiance };

	}

	/**
	 * Creates the pass that gives the keys of the current table of a cascade their slots: the slot of the last
	 * frame for keys that were in its table, a free slot for new ones.
	 *
	 * @private
	 */
	_createAssign( n ) {

		const cascade = this._layout.cascades[ n ];
		const groups = this._layout.groups;

		return Fn( () => {

			const bucket = instanceIndex;
			const group = bucket.div( cascade.tableSize ).toVar();

			If( bucket.lessThan( cascade.tableSize * groups ), () => {

				const index = this._parity.mul( this._layout.tables ).add( cascade.tableOffset ).add( bucket ).toVar();
				const key = atomicLoad( this._table.element( index ) ).toVar();

				If( key.notEqual( EMPTY ), () => {

					const slot = this._lookup( n, key, group, true ).toVar();

					If( slot.equal( NONE ), () => {

						const allocation = atomicAdd( this._counter( ALLOCATED * this.cascades + n ), uint( 1 ) );

						If( allocation.lessThan( atomicLoad( this._counter( FREED * this.cascades + n, true ) ) ), () => {

							slot.assign( this._freeList.element( allocation.add( cascade.slotOffset ) ) );

							const global = slot.add( cascade.slotOffset );

							this._born.element( global ).assign( this._frameNode );
							this._setFloat( 'quality', global, 0 );
							atomicStore( this._expiry.element( global ), uint( 0 ) );

							if ( n === 0 ) atomicAdd( this._counter( 3 * this.cascades ), uint( 1 ) );

						} );

					} );

					If( slot.notEqual( NONE ), () => {

						const global = slot.add( cascade.slotOffset ).toVar();
						const decoded = this._decodeKey( key, n );

						this._slotOf.element( index ).assign( slot );
						this._setKey( global, ivec4( decoded.cell, decoded.level.bitOr( int( group ).shiftLeft( 4 ) ) ) );
						this._alive.element( global ).assign( this._frameNode );

						const activeIndex = atomicAdd( this._counter( PROBES * this.cascades + n ), uint( 1 ) );

						if ( this.useCompactProbes ) this._aliveList.element( activeIndex.add( cascade.slotOffset ) ).assign( slot );

					} ).Else( () => {

						this._slotOf.element( index ).assign( uint( NONE ) );

					} );

				} );

			} );

		} )().compute( cascade.tableSize * groups ).setName( 'RC.Assign' + n );

	}

	/**
	 * Creates the pass that inserts the probes of a cascade: the cells that hold the probes of the finer one.
	 *
	 * @private
	 */
	_createFill( n ) {

		const finer = this._layout.cascades[ n - 1 ];

		return Fn( () => {

			const slot = instanceIndex;

			If( this._isAlive( n - 1, slot ), () => {

				const key = this._key( slot.add( finer.slotOffset ) ).toVar();

				this._insert( n, this._keyOf( ivec3( floor( vec3( key.xyz ).mul( 0.5 ) ) ), key.w.bitAnd( 15 ) ), uint( key.w.shiftRight( 4 ) ) );

			} );

		} )().compute( finer.capacity ).setName( 'RC.Fill' + n );

	}

	/**
	 * Creates the pass that lists the slots of a cascade without a probe this frame, for the next frame, and
	 * resets the ray counts of the slots.
	 *
	 * @private
	 */
	_createFree( n ) {

		const cascade = this._layout.cascades[ n ];

		return Fn( () => {

			const slot = instanceIndex;
			const global = slot.add( cascade.slotOffset ).toVar();

			atomicStore( this._rayCount.element( global ), uint( 0 ) );

			if ( n === 0 ) atomicStore( this._rayIndex.element( slot ), uint( 0 ) );

			If( this._isAlive( n, slot ).not(), () => {

				const index = atomicAdd( this._counter( FREED * this.cascades + n ), uint( 1 ) );

				this._freeList.element( index.add( cascade.slotOffset ) ).assign( slot );

			} );

		} )().compute( cascade.capacity ).setName( 'RC.Free' + n );

	}

	/**
	 * Creates the pass that adds the rays of the probes of a cascade to the next coarser one.
	 *
	 * @private
	 */
	_createCountUp( n ) {

		const finer = this._layout.cascades[ n - 1 ];
		const cascade = this._layout.cascades[ n ];

		return Fn( () => {

			const slot = instanceIndex;

			If( this._isAlive( n - 1, slot ), () => {

				const global = slot.add( finer.slotOffset ).toVar();
				const rays = atomicLoad( this._rayCount.element( global ) ).toVar();

				If( rays.greaterThan( 0 ), () => {

					const key = this._key( global ).toVar();
					const parent = this._lookup( n, this._keyOf( ivec3( floor( vec3( key.xyz ).mul( 0.5 ) ) ), key.w.bitAnd( 15 ) ), uint( key.w.shiftRight( 4 ) ) ).toVar();

					If( parent.notEqual( NONE ), () => {

						atomicAdd( this._rayCount.element( parent.add( cascade.slotOffset ) ), rays );

					} );

				} );

			} );

		} )().compute( finer.capacity ).setName( 'RC.CountUp' + n );

	}

	/**
	 * Creates the pass that gives the probes of a cascade their contiguous ranges of the R2 sequence: the
	 * coarsest ones from a counter, the finer ones split the range of the coarser probe around them
	 * (`compute_ray_offset()` in chandra).
	 *
	 * @private
	 */
	_createOffsets( n ) {

		const cascades = this._layout.cascades;
		const last = n === this.cascades - 1;
		const cascade = last ? cascades[ n ] : cascades[ n + 1 ];

		return Fn( () => {

			const slot = instanceIndex;

			if ( last ) {

				If( this._isAlive( n, slot ), () => {

					const global = slot.add( cascade.slotOffset ).toVar();
					const rays = atomicLoad( this._rayCount.element( global ) );

					this._rayOffset.element( global ).assign( atomicAdd( this._counter( 3 * this.cascades + 1 ), rays ) );

				} );

			} else {

				const finer = cascades[ n ];

				If( this._isAlive( n + 1, slot ), () => {

					const global = slot.add( cascade.slotOffset ).toVar();
					const key = this._key( global ).toVar();
					const offset = this._rayOffset.element( global ).toVar();

					Loop( 8, ( { i } ) => {

						const corner = ivec3( i.bitAnd( 1 ), i.shiftRight( 1 ).bitAnd( 1 ), i.shiftRight( 2 ).bitAnd( 1 ) );
						const child = this._lookup( n, this._keyOf( key.xyz.mul( 2 ).add( corner ), key.w.bitAnd( 15 ) ), uint( key.w.shiftRight( 4 ) ) ).toVar();

						If( child.notEqual( NONE ), () => {

							const childGlobal = child.add( finer.slotOffset ).toVar();

							this._rayOffset.element( childGlobal ).assign( offset );
							offset.addAssign( atomicLoad( this._rayCount.element( childGlobal ) ) );

						} );

					} );

				} );

			}

		} )().compute( cascade.capacity ).setName( 'RC.Offsets' + n );

	}

	/**
	 * Creates the pass that adds the rays of a frame to the bins of a cascade, after decaying their sums, and
	 * updates the ray counts of the probes.
	 *
	 * @private
	 */
	_createAccumulate( n ) {

		const cascade = this._layout.cascades[ n ];

		// a group of up to 64 threads per slot, each with some of its bins, so that the threads of a slot without a
		// probe stop at once

		const lanes = lanesOf( cascade.bins );

		return Fn( () => {

			const probeIdx = instanceIndex.div( lanes ).toVar();
			const lane = instanceIndex.mod( lanes ).toVar();
			const alive = ( this.useCompactProbes
				? probeIdx.lessThan( atomicLoad( this._counter( PROBES * this.cascades + n ) ) )
				: this._isAlive( n, probeIdx ) ).toVar();

			If( alive, () => {

				const slot = ( this.useCompactProbes ? this._aliveList.element( probeIdx.add( cascade.slotOffset ) ) : probeIdx ).toVar();
				const global = slot.add( cascade.slotOffset ).toVar();
				const born = this._born.element( global ).equal( this._frameNode ).toVar();

				Loop( { start: uint( 0 ), end: uint( cascade.bins / lanes ), type: 'uint', condition: '<', name: 'j' }, ( { j } ) => {

					const bin = lane.add( j.mul( lanes ) ).toVar();
					const index = slot.mul( cascade.bins ).add( bin ).add( cascade.binOffset ).toVar();
					const base = index.mul( WORDS ).toVar();
					const fluence = vec4( 0 ).toVar();
					const weight = float( 0 ).toVar();
					const changed = born.toVar();

					// the decay of the last frame's sums, which chandra applies after the merge

					If( born.not(), () => {

						fluence.assign( this._fluence.element( index ) );
						weight.assign( this._float( 'weights', index ) );

						If( weight.greaterThan( this._minDirectionWeight ), () => {

							fluence.mulAssign( this._qualityDecay );
							weight.mulAssign( this._qualityDecay );
							changed.assign( true );

						} );

					} );

					const rays = atomicLoad( this._deposits.element( base.add( 4 ) ) ).min( MAX_RAYS ).toVar();

					If( rays.greaterThan( 0 ), () => {

						const word = ( k ) => float( atomicLoad( this._deposits.element( base.add( k ) ) ) );

						fluence.addAssign( vec4( vec3( word( 0 ), word( 1 ), word( 2 ) ).div( SCALE ), word( 3 ) ) );
						weight.addAssign( float( rays ) );
						changed.assign( true );

						for ( let k = 0; k < WORDS; k ++ ) atomicStore( this._deposits.element( base.add( k ) ), uint( 0 ) );

					} );

					If( changed, () => {

						this._fluence.element( index ).assign( fluence );
						this._setFloat( 'weights', index, weight );

					} );

				} );

				If( lane.equal( 0 ), () => {

					const quality = select( born, float( 0 ), this._float( 'quality', global ).mul( this._qualityDecay ) );

					this._setFloat( 'quality', global, quality.add( float( atomicLoad( this._deposited.element( global ) ) ) ) );
					atomicStore( this._deposited.element( global ), uint( 0 ) );

				} );

			} );

		} )().compute( cascade.capacity * lanes ).setName( 'RC.Accumulate' + n );

	}

	/**
	 * Creates the pass that merges a cascade with the next coarser one: the mean radiance of the interval of a
	 * bin, plus the light beyond it times its mean transmittance, interpolated from the 8 coarser probes around
	 * weighted by their ray counts. Bins without rays have no light. The coarser cascades store the mean of the
	 * bins with light within each bin of the next finer one (`merge_cache_raw()` in chandra). Unlike in chandra, the
	 * bins of the finest cascade also keep where in them the light of the next one comes from, since they are wide.
	 *
	 * @private
	 */
	_createMerge( n ) {

		const layout = this._layout;
		const cascade = layout.cascades[ n ];
		const coarser = layout.cascades[ n + 1 ] ?? null;
		const theta = cascade.theta;

		// a workgroup of up to 64 threads per slot, each with some of its outputs; the first 8 threads look up the
		// 8 coarser neighbor probes into shared memory once per probe instead of once per output thread

		const lanes = lanesOf( cascade.outputs );

		return Fn( () => {

			const probeIdx = instanceIndex.div( lanes ).toVar();
			const lane = invocationLocalIndex;
			const alive = ( this.useCompactProbes
				? probeIdx.lessThan( atomicLoad( this._counter( PROBES * this.cascades + n ) ) )
				: probeIdx.lessThan( cascade.capacity ).and( this._isAlive( n, probeIdx ) ) ).toVar();
			const slot = ( this.useCompactProbes ? select( alive, this._aliveList.element( probeIdx.add( cascade.slotOffset ) ), uint( 0 ) ) : probeIdx ).toVar();

			const sharedProbes = coarser !== null ? workgroupArray( 'uint', 8 ) : null;
			const sharedWeights = coarser !== null ? workgroupArray( 'float', 8 ) : null;

			if ( coarser !== null ) {

				If( alive.and( lane.lessThan( 8 ) ), () => {

					const key = this._key( slot.add( cascade.slotOffset ) ).toVar();

					// the coarser cells around this one lie a quarter and three quarters of a cell away

					const cell = key.xyz.toVar();
					const lower = cell.sub( 1 ).shiftRight( ivec3( 1 ) ).toVar();
					const lowerWeight = vec3( cell.bitAnd( ivec3( 1 ) ) ).mul( 0.5 ).add( 0.25 ).toVar();

					const cx = int( lane.bitAnd( 1 ) );
					const cy = int( lane.shiftRight( 1 ).bitAnd( 1 ) );
					const cz = int( lane.shiftRight( 2 ).bitAnd( 1 ) );
					const offset = ivec3( cx, cy, cz );
					const probe = this._lookup( n + 1, this._keyOf( lower.add( offset ), key.w.bitAnd( 15 ) ), uint( key.w.shiftRight( 4 ) ) ).toVar();

					const wx = select( cx.equal( 1 ), lowerWeight.x.oneMinus(), lowerWeight.x );
					const wy = select( cy.equal( 1 ), lowerWeight.y.oneMinus(), lowerWeight.y );
					const wz = select( cz.equal( 1 ), lowerWeight.z.oneMinus(), lowerWeight.z );
					const weight = wx.mul( wy ).mul( wz ).toVar();

					if ( this.useQualityWeight ) {

						If( probe.notEqual( NONE ), () => {

							weight.mulAssign( this._confidence( n + 1, probe.add( coarser.slotOffset ) ) );

						} );

					}

					sharedProbes.element( lane ).assign( probe );
					sharedWeights.element( lane ).assign( weight );

				} );

				workgroupBarrier();

			}

			If( alive, () => {

				const lightOf = ( bin ) => {

					const index = slot.mul( cascade.bins ).add( bin ).add( cascade.binOffset ).toVar();
					const weight = this._float( 'weights', index ).toVar();
					const fluence = this._fluence.element( index ).div( weight.max( 1e-4 ) ).toVar();
					const radiance = fluence.rgb.toVar();
					const centroid = vec2( 0.5 ).toVar();

					if ( coarser !== null ) {

						const sum = vec4( 0 ).toVar();
						const moment = vec3( 0 ).toVar();

						for ( let corner = 0; corner < 8; corner ++ ) {

							const probe = sharedProbes.element( corner ).toVar();

							If( probe.notEqual( NONE ), () => {

								const value = this._readMerged( probe.mul( coarser.outputs ).add( bin ).add( coarser.mergedOffset ) ).toVar();

								If( value.w.greaterThan( 0 ), () => {

									const light = vec4( value.rgb, 1 ).mul( sharedWeights.element( corner ) ).toVar();

									sum.addAssign( light );
									if ( n === 0 ) moment.addAssign( vec3( decodeCentroid( value.w ), 1 ).mul( light.x.add( light.y ).add( light.z ) ) );

								} );

							} );

						}

						const far = sum.rgb.div( sum.w.max( 1e-5 ) ).mul( fluence.a ).toVar();

						if ( n === 0 ) {

							// the light of the interval of the finest cascade comes from the center

							const near = radiance.dot( vec3( 1 ) ).toVar();
							const farther = far.dot( vec3( 1 ) ).toVar();

							centroid.assign( mix( centroid, moment.xy.div( moment.z.max( 1e-9 ) ), select( moment.z.greaterThan( 1e-9 ), farther.div( near.add( farther ).max( 1e-9 ) ), float( 0 ) ) ) );

						}

						radiance.addAssign( far );

					}

					return { radiance, centroid, valid: weight.greaterThanEqual( 1e-4 ) };

				};

				Loop( { start: uint( 0 ), end: uint( cascade.outputs / lanes ), type: 'uint', condition: '<', name: 'j' }, ( { j } ) => {

					const output = lane.add( j.mul( lanes ) ).toVar();
					const targetIndex = slot.mul( cascade.outputs ).add( output ).add( cascade.mergedOffset ).toVar();

					if ( n === 0 ) {

						const { radiance, centroid, valid } = lightOf( output );

						this._writeMerged( targetIndex, select( valid, vec4( radiance, encodeCentroid( centroid ) ), vec4( 0 ) ) );

					} else {

						const column = output.mod( theta ).mul( 2 ).toVar();
						const row = output.div( theta ).mul( 2 ).toVar();
						const sum = vec4( 0 ).toVar();
						const moment = vec3( 0 ).toVar();
						const filled = vec2( 0 ).toVar();

						for ( let child = 0; child < 4; child ++ ) {

							const bin = row.add( child >> 1 ).mul( 2 * theta ).add( column.add( child & 1 ) );
							const { radiance, valid } = lightOf( bin );

							If( valid, () => {

								sum.addAssign( vec4( radiance, 1 ) );

								if ( n === 1 ) {

									const center = vec2( ( child & 1 ) * 0.5 + 0.25, ( child >> 1 ) * 0.5 + 0.25 );

									moment.addAssign( vec3( center, 1 ).mul( radiance.dot( vec3( 1 ) ) ) );
									filled.addAssign( center );

								}

							} );

						}

						// relative to the center of the bins with rays, so that uniform light keeps its value at the horizon of a
						// surface too, where only some have any

						const centroid = n === 1 ? select( moment.z.greaterThan( 1e-9 ), moment.xy.div( moment.z.max( 1e-9 ) ).sub( filled.div( sum.w.max( 1 ) ) ).add( 0.5 ).clamp( 0, 1 ), vec2( 0.5 ) ) : vec2( 0.5 );

						this._writeMerged( targetIndex, select( sum.w.greaterThan( 0 ), vec4( sum.rgb.div( sum.w ), encodeCentroid( centroid ) ), vec4( 0 ) ) );

					}

				} );

			} );

		} )().compute( cascade.capacity * lanes, [ lanes ] ).setName( 'RC.Merge' + n );

	}

	/**
	 * Creates the passes that depend on the resolution: the probes of the pixels and of the hits, the rays of
	 * the probes, and the rays.
	 *
	 * @private
	 */
	_createFrameKernels() {

		const capacity = this._hitCapacity;
		const width = this._screenWidth, height = this._screenHeight;

		// per ray (dense, 16 B) or per pixel (scattered, 32 B): the hit position and normal

		this._hits = this.useDenseHits
			? storage( new StorageBufferAttribute( new Float32Array( capacity * 4 ), 4 ), 'vec4', capacity )
			: storage( new StorageBufferAttribute( new Float32Array( capacity * 8 ), 4 ), 'vec4', capacity * 2 );

		// the points of the grid on which the pixels gather the light, see update(): the cells, and the pixels at their
		// centers

		const shading = this._shading;

		const shadingPoint = ( index ) => {

			const columns = uint( shading.y );
			const cell = ivec2( int( index.mod( columns ) ), int( index.div( columns ) ) ).toVar();
			const pixel = ivec2( vec2( cell ).add( 0.5 ).mul( shading.x ) ).min( ivec2( int( width ).sub( 1 ), int( height ).sub( 1 ) ) ).toVar();

			return { cell, pixel };

		};

		// every point of the grid inserts the probes of its levels of detail, except those of the point to its left: a
		// probe covers many points, and only the first point of each run along a row inserting it halves the time of
		// the pass

		const gather = Fn( () => {

			If( float( instanceIndex ).lessThan( shading.z ), () => {

				const { cell, pixel } = shadingPoint( instanceIndex );
				const surface = this._pixelSurface( pixel );

				If( surface.valid, () => {

					const group = this._groupOf( surface.normal ).toVar();

					// the keys of the point to the left, NONE where it inserts none

					const left = this._pixelSurface( shadingPoint( instanceIndex.max( 1 ).sub( 1 ) ).pixel );
					const leftKeys = [ uint( NONE ).toVar(), uint( NONE ).toVar() ];

					If( left.valid.and( cell.x.greaterThan( 0 ) ).and( this._groupOf( left.normal ).equal( group ) ), () => {

						this._levelsOf( left.position ).forEach( ( { level, weight }, i ) => {

							If( weight.greaterThan( 0 ), () => {

								leftKeys[ i ].assign( this._keyOf( this._surfaceCell( left.position, left.normal, level, 0 ), level ) );

							} );

						} );

					} );

					for ( const { level, weight } of this._levelsOf( surface.position ) ) {

						const key = this._keyOf( this._surfaceCell( surface.position, surface.normal, level, 0 ), level ).toVar();

						If( weight.greaterThan( 0 ).and( key.notEqual( leftKeys[ 0 ] ) ).and( key.notEqual( leftKeys[ 1 ] ) ), () => {

							this._insert( 0, key, group );

						} );

					}

				} );

			} );

		} )().computeKernel().setName( 'RC.Gather' );

		// the light of the points of the grid, which the pixels interpolate, see getIrradianceNode(): w is the weight of
		// the levels of detail with probes, 0 without any or on the background

		const shade = Fn( () => {

			If( float( instanceIndex ).lessThan( shading.z ).and( shading.x.greaterThanEqual( 1.5 ) ), () => {

				const { cell, pixel } = shadingPoint( instanceIndex );
				const surface = this._pixelSurface( pixel );
				const light = vec4( 0 ).toVar();

				If( surface.valid, () => {

					light.assign( this._gather( surface.position, surface.normal ) );

				} );

				textureStore( this._shadeTexture, uvec2( cell ), light ).toWriteOnly();

			} );

		} )().computeKernel().setName( 'RC.Shade' );

		// a pixel of each cell of a grid traces a ray, see update(): a random one, shifted along the R2 sequence every
		// frame. Neighbouring threads trace from neighbouring cells, so that their rays start close together

		const tracedPixel = ( index, rays = this._rays, frame = this._frameNode ) => {

			const columns = uint( rays.y );
			const cell = vec2( float( index.mod( columns ) ), float( index.div( columns ) ) );
			const shift = vec2( float( frame.mul( R2[ 0 ] ) ), float( frame.mul( R2[ 1 ] ) ) ).mul( 2 ** - 32 );
			const offset = fract( vec2( hash( index ), hash( index.add( 0x5bd1e995 ) ) ).add( shift ) );
			const pixel = ivec2( cell.add( offset ).mul( rays.x ) ).toVar();

			return { pixel, valid: float( index ).lessThan( rays.z ).and( pixel.x.lessThan( int( width ) ) ).and( pixel.y.lessThan( int( height ) ) ) };

		};

		// the hits of the rays of the last frame, at the pixels that traced them: they insert their secondary probes,
		// two levels coarser, and trace their rays. The passes run over the rays rather than the pixels, of which only
		// some have a hit, so that the threads of a SIMD group all trace

		const secondaryHit = ( ray ) => {

			if ( this.useDenseHits ) {

				const inRange = ray.lessThan( uint( this._previousRays.z ) ).and( this._frameNode.greaterThan( 1 ) );
				const hit = this._hits.element( select( inRange, ray, uint( 0 ) ) ).toVar();
				const packed = floatBitsToUint( hit.w ).toVar();
				const valid = inRange.and( packed.notEqual( 0 ) );
				const normal = octahedralDecode( unpackUnorm2x16( packed ).sub( 0.005 ).div( 0.99 ) );
				const level = this._levelOf( hit.xyz ).add( 2 ).toVar();

				return { valid: valid.and( level.greaterThanEqual( 2 ) ).and( level.lessThan( this.levels ) ), position: hit.xyz, normal, level, index: ray };

			}

			const traced = tracedPixel( ray, this._previousRays, this._frameNode.sub( 1 ) );
			const index = uint( traced.pixel.y ).mul( width ).add( uint( traced.pixel.x ) ).toVar();
			const position = this._hits.element( index.mul( 2 ) ).toVar();
			const valid = traced.valid.and( floatBitsToUint( position.w ).equal( this._frameNode.sub( 1 ) ) ).and( this._frameNode.greaterThan( 1 ) );
			const level = this._levelOf( position.xyz ).add( 2 ).toVar();

			return { valid: valid.and( level.greaterThanEqual( 2 ) ).and( level.lessThan( this.levels ) ), position: position.xyz, normal: this._hits.element( index.mul( 2 ).add( 1 ) ).xyz, level, index };

		};

		const gatherSecondary = this.secondary ? Fn( () => {

			const hit = secondaryHit( instanceIndex );

			If( hit.valid, () => {

				this._insert( 0, this._keyOf( this._surfaceCell( hit.position, hit.normal, hit.level, 0 ), hit.level ), this._groupOf( hit.normal ) );

			} );

		} )().computeKernel().setName( 'RC.GatherSecondary' ) : null;

		// the rays of the probes of the finest cascade, from their pixels in their level of detail

		const count = Fn( () => {

			const { pixel, valid } = tracedPixel( instanceIndex );

			If( valid, () => {

				const surface = this._pixelSurface( pixel );
				const level = this._primaryLevel( surface.position ).toVar();

				If( surface.valid.and( level.greaterThanEqual( 0 ) ), () => {

					const slot = this._lookup( 0, this._keyOf( this._surfaceCell( surface.position, surface.normal, level, 0 ), level ), this._groupOf( surface.normal ) ).toVar();

					If( slot.notEqual( NONE ), () => {

						atomicAdd( this._rayCount.element( slot ), uint( 1 ) );

					} );

				} );

			} );

		} )().computeKernel().setName( 'RC.Count' );

		const trace = Fn( () => {

			const { pixel, valid } = tracedPixel( instanceIndex );

			if ( this.useDenseHits ) {

				If( instanceIndex.lessThan( uint( this._rays.z ) ), () => {

					this._hits.element( instanceIndex ).w.assign( 0 );

				} );

			}

			If( valid, () => {

				const surface = this._pixelSurface( pixel );
				const index = this.useDenseHits ? instanceIndex : uint( pixel.y ).mul( width ).add( uint( pixel.x ) ).toVar();

				// pixels without a ray this frame have no hit

				if ( ! this.useDenseHits ) this._hits.element( index.mul( 2 ) ).w.assign( 0 );

				If( surface.valid, () => {

					this._tracePrimary( surface, index );

				} );

			} );

		} )().computeKernel().setName( 'RC.Trace' );

		const traceSecondary = this.secondary ? Fn( () => {

			const hit = secondaryHit( instanceIndex );

			If( hit.valid, () => {

				this._traceSecondary( hit, hit.index );

			} );

		} )().computeKernel().setName( 'RC.TraceSecondary' ) : null;

		return { gather, shade, gatherSecondary, count, trace, traceSecondary };

	}

	/**
	 * Traces the ray of a pixel in the direction of its probe's R2 sequence, records its hit and deposits it into
	 * the cascades of the levels of detail of the pixel (`compute_rays()` in chandra).
	 *
	 * @private
	 */
	_tracePrimary( surface, index ) {

		const { position, normal } = surface;
		const level = this._primaryLevel( position ).toVar();

		If( level.greaterThanEqual( 0 ), () => {

			const direction = vec3( 0, 0, 1 ).toVar();
			const slot = this._lookup( 0, this._keyOf( this._surfaceCell( position, normal, level, 0 ), level ), this._groupOf( normal ) ).toVar();

			If( slot.notEqual( NONE ), () => {

				const sequence = this._rayOffset.element( slot ).add( atomicAdd( this._rayIndex.element( slot ), uint( 1 ) ) ).toVar();
				const r2 = vec2( float( sequence.mul( R2[ 0 ] ) ), float( sequence.mul( R2[ 1 ] ) ) ).mul( 2 ** - 32 );

				direction.assign( projectLine( fract( r2.add( this._jitter ) ) ) );

			} );

			direction.assign( select( dot( direction, normal ).lessThan( 0 ), direction.negate(), direction ) );

			const spacing = this._spacingOf( level, 0 );
			const origin = position.add( normal.mul( spacing.mul( 0.05 ) ) ).toVar();
			const { radiance, distance, point, hitNormal } = this._traceRay( origin, direction );

			If( distance.greaterThanEqual( 0 ), () => {

				if ( this.useDenseHits ) {

					const packed = packUnorm2x16( octahedralEncode( hitNormal ).mul( 0.99 ).add( 0.005 ) );
					this._hits.element( index ).assign( vec4( point, uintBitsToFloat( packed ) ) );

				} else {

					this._hits.element( index.mul( 2 ) ).assign( vec4( point, uintBitsToFloat( this._frameNode ) ) );
					this._hits.element( index.mul( 2 ).add( 1 ) ).assign( vec4( hitNormal, 0 ) );

				}

			} );

			for ( const { level: depositLevel, weight } of this._levelsOf( position ) ) {

				If( weight.greaterThan( 0 ), () => {

					this._depositRay( position, normal, depositLevel, direction, radiance, distance, this._maxLifetime );

				} );

			}

		} );

	}

	/**
	 * Traces a secondary ray from a hit of the last frame in a random direction and deposits it into the
	 * cascades of its secondary probe (`compute_secondary_rays()` in chandra).
	 *
	 * @private
	 */
	_traceSecondary( hit, index ) {

		const random = pcg3df( uvec3( index, this._frameNode, uint( 173 ) ) );
		const direction = projectLine( random.xy ).toVar();

		direction.assign( select( dot( direction, hit.normal ).lessThan( 0 ), direction.negate(), direction ) );

		const origin = hit.position.add( hit.normal.mul( this._spacingOf( hit.level.sub( 2 ), 0 ).mul( 0.05 ) ) ).toVar();
		const { radiance, distance } = this._traceRay( origin, direction );

		this._depositRay( hit.position, hit.normal, hit.level, direction, radiance, distance, this._secondaryLifetime );

	}

	/**
	 * Traces a ray: the radiance of its hit, or of the sky, the hit distance, or -1, and the position and normal
	 * of the hit.
	 *
	 * @private
	 */
	_traceRay( origin, direction ) {

		const hit = this._trace( origin, direction ).toVar();
		const radiance = vec3( 0 ).toVar();
		const distance = float( - 1 ).toVar();
		const point = vec3( 0 ).toVar();
		const hitNormal = vec3( 0 ).toVar();

		If( hit.z.notEqual( 0 ), () => {

			distance.assign( hit.w );
			point.assign( origin.add( direction.mul( distance ) ) );
			hitNormal.assign( this._faceNormal( hit, direction ) );
			radiance.assign( this._hitRadiance( hit, point, hitNormal, distance ) );

		} ).Else( () => {

			if ( this._skyTarget !== null ) {

				radiance.assign( texture( this._skyTarget.texture ).sample( equirectUV( direction ) ).level( 0 ).rgb );

			} else {

				radiance.assign( this.skyColor );

			}

		} );

		radiance.assign( radiance.min( this._maxRadiance ) );

		return { radiance, distance, point, hitNormal };

	}

	/**
	 * The radiance that leaves a hit towards the ray: its emission, and its albedo times the light of the
	 * sun, of the point, spot and rect area lights and of its secondary probe (`get_emission()` in chandra).
	 *
	 * @private
	 */
	_hitRadiance( hit, point, normal, distance ) {

		const { facing, albedo, emission } = this._hitMaterial( hit );

		const radiance = vec3( 0 ).toVar();

		If( facing.greaterThan( 0 ).and( albedo.dot( vec3( 1 ) ).greaterThan( 0 ) ), () => {

			const cosine = dot( normal, this._sunDirection ).toVar();

			If( cosine.greaterThan( 0 ).and( this._sunColor.dot( vec3( 1 ) ).greaterThan( 0 ) ), () => {

				radiance.addAssign( this._sunColor.mul( cosine.mul( this._sunVisibility( point, normal, distance ) ) ).div( Math.PI ) );

			} );

			if ( this.secondary ) radiance.addAssign( this._sampleSecondary( point, normal ) );
			if ( this._lights !== null || this._rectLights !== null ) radiance.addAssign( this._lightRadiance( point, normal, distance, radiance ) );

		} );

		return emission.add( albedo.mul( radiance ) ).mul( facing );

	}

	/**
	 * The light of the point, spot and rect area lights at a hit, as the radiance that a white diffuse surface
	 * reflects, with the falloff and the form factors of three.js: one light picked in proportion to its light there
	 * by weighted reservoir sampling, whose shadow ray, to a random point of a rect area light, occludes it, over the
	 * probability of the pick.
	 *
	 * @private
	 * @param {Node<vec3>} point - The hit.
	 * @param {Node<vec3>} normal - The normal of the hit.
	 * @param {Node<float>} distance - The distance of the hit from the origin of its ray.
	 * @param {Node<vec3>} other - The rest of the light of the hit, see `LIGHT_SHARE`.
	 * @return {Node<vec3>} The light.
	 */
	_lightRadiance( point, normal, distance, other ) {

		const total = float( 0 ).toVar();
		const picked = vec4( 0 ).toVar();
		const toLight = vec4( 0 ).toVar();
		const seed = floatBitsToUint( point.x ).add( floatBitsToUint( point.y ).mul( 7919 ) ).add( floatBitsToUint( point.z ).mul( 104729 ) ).add( this._frameNode.mul( 31337 ) ).toVar();

		// every light with a weight replaces the pick so far with the probability of its share of the weights. The
		// test includes equality as hash() can round up to 1, which would leave the first light unpicked: a shadow
		// ray without a direction and a light of NaN

		const consider = ( index, light, target ) => {

			const weight = light.dot( vec3( 1 ) ).toVar();

			If( weight.greaterThan( 0 ), () => {

				total.addAssign( weight );

				If( hash( seed.add( index ) ).mul( total ).lessThanEqual( weight ), () => {

					const vector = target().sub( point ).toVar();

					picked.assign( vec4( light, weight ) );
					toLight.assign( vec4( vector.normalize(), vector.length() ) );

				} );

			} );

		};

		if ( this._lights !== null ) {

			const lights = this._lights;

			Loop( { start: uint( 0 ), end: this._lightCount, type: 'uint', condition: '<' }, ( { i } ) => {

				const position = lights.element( i.mul( 3 ) );
				const color = lights.element( i.mul( 3 ).add( 1 ) );
				const cone = lights.element( i.mul( 3 ).add( 2 ) );

				const vector = position.xyz.sub( point ).toVar();
				const lightDistance = vector.length().toVar();
				const direction = vector.div( lightDistance.max( 1e-6 ) ).toVar();
				const attenuation = getDistanceAttenuation( { lightDistance, cutoffDistance: position.w, decayExponent: color.w } );
				const spot = smoothstep( 0, 1, dot( direction.negate(), cone.xyz ).sub( cone.w ) );

				consider( i, color.rgb.mul( attenuation.mul( spot ).mul( dot( normal, direction ).max( 0 ) ).div( Math.PI ) ), () => position.xyz );

			} );

		}

		if ( this._rectLights !== null ) {

			const lights = this._rectLights;
			const random = vec2( hash( seed.bitXor( uint( 0x5bd1e995 ) ) ), hash( seed.bitXor( uint( 0x1b873593 ) ) ) ).mul( 2 ).sub( 1 ).toVar();

			// any direction but the normal sets up the frame of the form factor

			const frame = select( abs( normal.y ).lessThan( 0.9 ), vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) );

			Loop( { start: uint( 0 ), end: this._rectLightCount, type: 'uint', condition: '<' }, ( { i } ) => {

				const center = lights.element( i.mul( 3 ) );
				const halfWidth = lights.element( i.mul( 3 ).add( 1 ) );
				const halfHeight = lights.element( i.mul( 3 ).add( 2 ) );

				const p0 = center.xyz.add( halfWidth.xyz ).sub( halfHeight.xyz );
				const p1 = center.xyz.sub( halfWidth.xyz ).sub( halfHeight.xyz );
				const p2 = center.xyz.sub( halfWidth.xyz ).add( halfHeight.xyz );
				const p3 = center.xyz.add( halfWidth.xyz ).add( halfHeight.xyz );
				const formFactor = LTC_Evaluate( { N: normal, V: frame, P: point, mInv: mat3( 1, 0, 0, 0, 1, 0, 0, 0, 1 ), p0, p1, p2, p3 } ).x;

				consider( i.add( MAX_LIGHTS ), vec3( center.w, halfWidth.w, halfHeight.w ).mul( formFactor ), () => center.xyz.add( halfWidth.xyz.mul( random.x ) ).add( halfHeight.xyz.mul( random.y ) ) );

			} );

		}

		// Russian roulette: lights that add less than LIGHT_SHARE of the light of the hit trace their shadow ray with
		// the probability of their share over it, and their light is divided by it, which keeps its mean

		const radiance = vec3( 0 ).toVar();
		const probability = total.div( total.add( other.dot( vec3( 1 ) ) ).mul( LIGHT_SHARE ) ).min( 1 ).toVar();

		If( total.greaterThan( 0 ).and( hash( seed.add( 2 * MAX_LIGHTS ) ).lessThan( probability ) ), () => {

			const origin = point.add( normal.mul( distance.mul( 1e-3 ).add( 1e-3 ) ) );
			const visibility = this._visibility( origin, toLight.xyz, toLight.w.mul( 0.99 ) );

			radiance.assign( picked.rgb.mul( total.div( picked.w.mul( probability ) ).mul( visibility ) ) );

		} );

		return radiance;

	}

	/**
	 * The visibility of the sun from a hit: from the shadow map of the sun where it covers the hit, else by a
	 * shadow ray.
	 *
	 * @private
	 */
	_sunVisibility( point, normal, distance ) {

		const trace = () => this._visibility( point.add( normal.mul( distance.mul( 1e-3 ).add( 1e-3 ) ) ), this._sunDirection, float( 0 ) );

		if ( this._shadowTexture === null ) return trace();

		// the hit moves off the surface by a texel, which matches the shadow rays within their noise without a
		// depth bias, then the shadow map is filtered bilinearly by hand, since compute shaders cannot compare
		// depths with a sampler

		const map = texture( this._shadowTexture );
		const coord = this._shadowMatrix.mul( vec4( point.add( normal.mul( this._shadowOffset ) ), 1 ) ).toVar();
		const visibility = float( 1 ).toVar();

		If( coord.x.greaterThanEqual( 0 ).and( coord.x.lessThanEqual( 1 ) ).and( coord.y.greaterThanEqual( 0 ) ).and( coord.y.lessThanEqual( 1 ) ).and( coord.z.greaterThanEqual( 0 ) ).and( coord.z.lessThanEqual( 1 ) ), () => {

			const texel = vec2( coord.x, coord.y.oneMinus() ).mul( this._shadowSize ).sub( 0.5 ).toVar();
			const corner = ivec2( floor( texel ) ).toVar();
			const last = ivec2( this._shadowSize ).sub( 1 ).toVar();
			const weight = fract( texel ).toVar();

			const lit = ( x, y ) => select( map.load( clamp( corner.add( ivec2( x, y ) ), ivec2( 0 ), last ) ).x.sub( coord.z ).mul( this._shadowSign ).greaterThanEqual( 0 ), float( 1 ), float( 0 ) );

			visibility.assign( mix( mix( lit( 0, 0 ), lit( 1, 0 ), weight.x ), mix( lit( 0, 1 ), lit( 1, 1 ), weight.x ), weight.y ) );

		} ).Else( () => {

			visibility.assign( trace() );

		} );

		return visibility;

	}

	/**
	 * Deposits a ray into the probes of a surface in a level of detail: its radiance into the cascade whose
	 * interval holds the hit, the last one for rays that leave the scene, and its transmittance into the cascades
	 * below (`compute_deposit_ray()` and `deposit_split()` in chandra). The probe of the finest cascade lives for
	 * `lifetime` frames on.
	 *
	 * @private
	 */
	_depositRay( position, normal, level, direction, radiance, distance, lifetime ) {

		const group = this._groupOf( normal ).toVar();
		const keyed = position.add( normal.mul( this._spacingOf( level, 0 ).mul( KEY_OFFSET ) ) ).toVar();
		const length = this._spacingOf( level, 0 ).mul( this.intervalScale );
		const index = log2( distance.div( length ).max( 1e-6 ) ).div( Math.log2( this.lengthScale ) );
		const cascade = select( distance.lessThan( 0 ), int( this.cascades - 1 ), int( ceil( index.max( 0 ) ) ).min( this.cascades - 1 ) ).toVar();

		for ( let n = 0; n < this.cascades; n ++ ) {

			If( cascade.greaterThanEqual( n ), () => {

				const slot = this._lookup( n, this._keyOf( this._cellOf( keyed, level, n ), level ), group ).toVar();

				if ( n === 0 ) {

					If( slot.notEqual( NONE ), () => {

						atomicMax( this._expiry.element( slot ), this._frameNode.add( lifetime ).sub( 1 ) );

					} );

				}

				If( cascade.equal( n ), () => {

					this._deposit( slot, n, direction, radiance, false );

				} ).Else( () => {

					this._deposit( slot, n, direction, null, true );

				} );

			} );

		}

	}

	/**
	 * Adds a ray to a bin of a probe: its radiance, or that it passed the interval, and counts it for the probe.
	 *
	 * @private
	 */
	_deposit( slot, n, direction, radiance, passed ) {

		const cascade = this._layout.cascades[ n ];

		If( slot.notEqual( NONE ), () => {

			const base = slot.mul( cascade.bins ).add( this._binOf( direction, n ) ).add( cascade.binOffset ).mul( WORDS ).toVar();

			atomicAdd( this._deposited.element( slot.add( cascade.slotOffset ) ), uint( 1 ) );

			const rays = atomicAdd( this._deposits.element( base.add( 4 ) ), uint( 1 ) );

			If( rays.lessThan( MAX_RAYS ), () => {

				if ( radiance !== null ) {

					const value = radiance.max( 0 ).mul( SCALE ).add( 0.5 ).toVar();

					for ( let channel = 0; channel < 3; channel ++ ) {

						const component = uint( value[ 'xyz'[ channel ] ] ).toVar();

						If( component.greaterThan( 0 ), () => {

							atomicAdd( this._deposits.element( base.add( channel ) ), component );

						} );

					}

				}

				if ( passed ) atomicAdd( this._deposits.element( base.add( 3 ) ), uint( 1 ) );

			} );

		} );

	}

}

/**
 * The most threads of a workgroup, up to 64, that share some items evenly.
 *
 * @private
 * @param {number} count - The items.
 * @return {number} The threads.
 */
function lanesOf( count ) {

	let lanes = Math.min( count, 64 );

	while ( count % lanes !== 0 ) lanes --;

	return lanes;

}

/**
 * Whether a material shows its color without any light.
 *
 * @private
 * @param {Material} material - The material.
 * @return {boolean} Whether it is unlit.
 */
function isUnlit( material ) {

	return material.isMeshBasicMaterial === true || material.isMeshBasicNodeMaterial === true;

}

/**
 * Writes the entry of a material in the scene buffer: its diffuse color and whether its front side is visible,
 * then its emitted radiance and whether its back side is visible. Unlit surfaces emit their color, metals have no
 * diffuse color, which the triangles tell with a `metalnessMap`, see `_averageTextures()`.
 *
 * @private
 * @param {Material} material - The material.
 * @param {Float32Array} target - The 8 floats of the entry.
 * @return {Float32Array} The entry.
 */
function materialEntry( material, target ) {

	const unlit = isUnlit( material );
	const color = unlit ? undefined : material.color;
	const emissive = unlit ? material.color : material.emissive;
	const diffuse = material.metalnessMap ? 1 : 1 - ( material.metalness ?? 0 );
	const emission = unlit ? 1 : material.emissiveIntensity ?? 1;

	target[ 0 ] = color !== undefined ? color.r * diffuse : 0;
	target[ 1 ] = color !== undefined ? color.g * diffuse : 0;
	target[ 2 ] = color !== undefined ? color.b * diffuse : 0;
	target[ 3 ] = material.side !== BackSide ? 1 : 0;
	target[ 4 ] = emissive !== undefined ? emissive.r * emission : 0;
	target[ 5 ] = emissive !== undefined ? emissive.g * emission : 0;
	target[ 6 ] = emissive !== undefined ? emissive.b * emission : 0;
	target[ 7 ] = material.side !== FrontSide ? 1 : 0;

	return target;

}

/**
 * The name of the attribute with the coordinates of a texture.
 *
 * @private
 * @param {Texture} texture - The texture.
 * @return {string} The name.
 */
function uvName( texture ) {

	return texture.channel > 0 ? `uv${ texture.channel }` : 'uv';

}

/**
 * The textures of a material that light bounces off or that emit it, and what their means depend on, or null if it
 * has none that the geometry has the attributes for.
 *
 * @private
 * @param {Material} material - The material.
 * @param {BufferGeometry} geometry - The geometry.
 * @return {?Object} The textures.
 */
function surfaceTextures( material, geometry ) {

	const available = ( value ) => value?.isTexture === true && geometry.hasAttribute( uvName( value ) ) ? value : null;

	const unlit = isUnlit( material );
	const map = available( material.map );
	const metalnessMap = unlit ? null : available( material.metalnessMap );
	const emissiveMap = unlit ? null : available( material.emissiveMap );
	const vertexColors = material.vertexColors === true && geometry.hasAttribute( 'color' );
	const metalness = material.metalnessMap && ! unlit ? material.metalness ?? 1 : 0;

	if ( map === null && metalnessMap === null && emissiveMap === null && vertexColors === false && metalness === 0 ) return null;

	return { map, metalnessMap, emissiveMap, vertexColors, metalness, unlit, cutout: map !== null && ( material.alphaTest > 0 || material.transparent === true ) };

}

/**
 * The names of the attributes that the textures and the vertex colors of a material read.
 *
 * @private
 * @param {Material} material - The material.
 * @return {Set<string>} The names.
 */
function surfaceAttributes( material ) {

	const names = new Set();

	for ( const value of [ material.map, material.metalnessMap, material.emissiveMap ] ) if ( value?.isTexture === true ) names.add( uvName( value ) );
	if ( material.vertexColors === true ) names.add( 'color' );

	return names;

}

/**
 * The components of an attribute as floats, one for the missing ones.
 *
 * @private
 * @param {BufferAttribute} attribute - The attribute.
 * @param {number} size - The components per vertex.
 * @return {Float32Array} The floats.
 */
function floatsOf( attribute, size ) {

	if ( attribute.isInterleavedBufferAttribute !== true && attribute.array instanceof Float32Array && attribute.itemSize === size ) return attribute.array;

	const array = new Float32Array( attribute.count * size ).fill( 1 );

	for ( let i = 0; i < attribute.count; i ++ ) for ( let k = 0; k < Math.min( size, attribute.itemSize ); k ++ ) array[ i * size + k ] = attribute.getComponent( i, k );

	return array;

}

/**
 * The finalizer of MurmurHash3, which spreads the keys of neighboring cells over a table.
 *
 * @private
 */
function mixKey( key ) {

	const h = uint( key ).toVar();
	h.assign( h.bitXor( h.shiftRight( uint( 16 ) ) ).mul( 0x85ebca6b ) );
	h.assign( h.bitXor( h.shiftRight( uint( 13 ) ) ).mul( 0xc2b2ae35 ) );

	return h.bitXor( h.shiftRight( uint( 16 ) ) );

}

/**
 * The PCG3D hash of three integers on the CPU, see `pcg3df()`.
 *
 * @private
 */
function pcg3d( x, y, z ) {

	x = ( Math.imul( x, 1664525 ) + 1013904223 ) >>> 0;
	y = ( Math.imul( y, 1664525 ) + 1013904223 ) >>> 0;
	z = ( Math.imul( z, 1664525 ) + 1013904223 ) >>> 0;

	x = ( x + Math.imul( y, z ) ) >>> 0;
	y = ( y + Math.imul( z, x ) ) >>> 0;
	z = ( z + Math.imul( x, y ) ) >>> 0;

	x = ( x ^ ( x >>> 16 ) ) >>> 0;
	y = ( y ^ ( y >>> 16 ) ) >>> 0;
	z = ( z ^ ( z >>> 16 ) ) >>> 0;

	x = ( x + Math.imul( y, z ) ) >>> 0;
	y = ( y + Math.imul( z, x ) ) >>> 0;
	z = ( z + Math.imul( x, y ) ) >>> 0;

	return [ x, y, z ];

}

/**
 * The PCG3D hash of three integers as floats in [0, 1].
 *
 * @private
 */
function pcg3df( value ) {

	const v = value.mul( 1664525 ).add( 1013904223 ).toVar();

	v.x.addAssign( v.y.mul( v.z ) );
	v.y.addAssign( v.z.mul( v.x ) );
	v.z.addAssign( v.x.mul( v.y ) );

	v.bitXorAssign( v.shiftRight( uvec3( 16 ) ) );

	v.x.addAssign( v.y.mul( v.z ) );
	v.y.addAssign( v.z.mul( v.x ) );
	v.z.addAssign( v.x.mul( v.y ) );

	return vec3( v ).div( 0xffffffff );

}

/**
 * A uniformly distributed line through the origin of a point in [0, 1]^2, as a direction of the upper half
 * of the sphere along y (`project_line()` in chandra).
 *
 * @private
 */
function projectLine( point ) {

	const phi = point.x.mul( Math.PI ).toVar();
	const z = point.y.mul( 2 ).sub( 1 ).toVar();
	const r = sqrt( z.mul( z ).oneMinus().max( 0 ) );

	return vec3( r.mul( cos( phi ) ), r.mul( sin( phi ) ), z );

}

/**
 * The direction of a point of a bin, by default its center, of a cascade with `theta` bins along the polar axis.
 *
 * @private
 */
function binDirection( bin, theta, point = vec2( 0.5 ) ) {

	const u = float( bin.mod( 2 * theta ) ).add( point.x ).div( 2 * theta );
	const z = float( bin.div( 2 * theta ) ).add( point.y ).div( theta ).mul( 2 ).sub( 1 ).toVar();
	const r = sqrt( z.mul( z ).oneMinus().max( 0 ) );
	const phi = u.mul( 2 * Math.PI ).toVar();

	return vec3( r.mul( cos( phi ) ), r.mul( sin( phi ) ), z );

}

/**
 * Encodes the centroid of the light of a bin, a point in [0, 1]^2, as an integer from 1 to 65279, which holds the center
 * exactly. 0 stands for a bin without light.
 *
 * @private
 */
function encodeCentroid( point ) {

	const p = floor( point.mul( 254 ).add( 0.5 ) ).toVar();

	return p.x.add( p.y.mul( 256 ) ).add( 1 );

}

/**
 * Decodes the centroid of the light of a bin.
 *
 * @private
 */
function decodeCentroid( value ) {

	const v = uint( value ).toVar();

	return vec2( float( v.bitAnd( uint( 255 ) ) ).sub( 1 ).div( 254 ), float( v.shiftRight( uint( 8 ) ) ).div( 254 ) );

}

/**
 * The vertex normal of a fragment on the side of the visible face, the flat normal of the triangle towards the camera:
 * the back faces of double sided materials and normals against the winding are flipped, but not smooth normals that
 * point a little away from the camera at grazing angles. Zero normals, which normalize to NaN, take the flat normal.
 *
 * @private
 */
function visibleNormal() {

	const flat = cross( positionWorld.dFdx(), positionWorld.dFdy() );
	const facing = select( dot( flat, cameraPosition.sub( positionWorld ) ).lessThan( 0 ), flat.negate(), flat );
	const oriented = select( dot( normalWorldGeometry, facing ).lessThan( 0 ), normalWorldGeometry.negate(), normalWorldGeometry );

	return select( dot( normalWorldGeometry, normalWorldGeometry ).greaterThan( 0.25 ), oriented, normalize( facing ) );

}

/**
 * The octahedral coordinates of a direction in [0, 1]^2.
 *
 * @private
 */
function octahedralEncode( direction ) {

	const n = direction.div( abs( direction.x ).add( abs( direction.y ) ).add( abs( direction.z ) ) ).toVar();
	const signs = step( vec2( 0 ), n.xy ).mul( 2 ).sub( 1 );
	const folded = select( n.z.greaterThanEqual( 0 ), n.xy, abs( n.yx ).oneMinus().mul( signs ) );

	return folded.mul( 0.5 ).add( 0.5 );

}

/**
 * The direction of octahedral coordinates in [0, 1]^2.
 *
 * @private
 */
function octahedralDecode( coordinates ) {

	const v = coordinates.mul( 2 ).sub( 1 ).toVar();
	const f = abs( v.x ).add( abs( v.y ) ).oneMinus().toVar();
	const signs = step( vec2( 0 ), v ).mul( 2 ).sub( 1 );
	const n = select( f.greaterThanEqual( 0 ), v, abs( v.yx ).oneMinus().mul( signs ) );

	return normalize( vec3( n, f ) );

}

/**
 * The index of a texel of an octahedral map, with the texels beyond its edges mirrored across them as the
 * octahedron folds.
 *
 * @private
 */
function octahedralTexel( texel ) {

	const last = IRRADIANCE_SIZE - 1;
	const x = texel.x.toVar(), y = texel.y.toVar();
	const outsideX = x.lessThan( 0 ).or( x.greaterThan( last ) ).toVar();
	const outsideY = y.lessThan( 0 ).or( y.greaterThan( last ) ).toVar();

	If( outsideX.and( outsideY ), () => {

		// the opposite corner

		x.assign( select( x.lessThan( 0 ), int( last ), int( 0 ) ) );
		y.assign( select( y.lessThan( 0 ), int( last ), int( 0 ) ) );

	} ).ElseIf( outsideY, () => {

		x.assign( int( last ).sub( x ) );
		y.assign( y.clamp( 0, last ) );

	} ).ElseIf( outsideX, () => {

		y.assign( int( last ).sub( y ) );
		x.assign( x.clamp( 0, last ) );

	} );

	return uint( y.mul( IRRADIANCE_SIZE ).add( x ) );

}

export { RealtimeRadianceCascades };
