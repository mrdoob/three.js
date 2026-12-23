import { AddEquation, BufferGeometry, CustomBlending, Float32BufferAttribute, Group, HalfFloatType, LightingModel, MathUtils, Matrix4, Mesh, NoBlending, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, PassNode, PerspectiveCamera, PlaneGeometry, RenderTarget, RendererUtils, Scene, Sphere, Vector2, Vector3, Vector4 } from 'three/webgpu';
import { Discard, Fn, If, Loop, OnBeforeFrameUpdate, cameraFar, cameraNear, cameraPosition, cameraProjectionMatrix, cameraProjectionMatrixInverse, cameraViewMatrix, cameraWorldMatrix, depthToViewZ, diffuseColor, dot, exp, float, floor, hash, instanceIndex, isolate, lightingContext, materialEnvIntensity, max, min, mix, normalize, pmremTexture, positionGeometry, positionWorld, renderGroup, saturate, screenUV, select, smoothstep, storage, texture, uniform, uniformArray, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';

const _vTile = /*@__PURE__*/ varyingProperty( 'vec2', 'vTile' ); // uv inside of the tile
const _vCorner = /*@__PURE__*/ varyingProperty( 'vec2', 'vCorner' ); // position inside of the point, the unit circle is its outline
const _vPoint = /*@__PURE__*/ varyingProperty( 'vec4', 'vPoint' ); // x: radius, y: optical depth, z: age, w: stretch
const _vSlice = /*@__PURE__*/ varyingProperty( 'vec3', 'vSlice' ); // x: view distance, y: slice relative to the first copy, z: copy
const _vSeed = /*@__PURE__*/ varyingProperty( 'vec3', 'vSeed' );
const _vValue = /*@__PURE__*/ varyingProperty( 'float', 'vValue' );
const _vPlanes = /*@__PURE__*/ varyingProperty( 'vec4', 'vPlanes' );

const _outside = /*@__PURE__*/ vec4( 2, 2, 0, 1 );

const _center = /*@__PURE__*/ new Vector3();
const _viewCenter = /*@__PURE__*/ new Vector3();
const _toCenter = /*@__PURE__*/ new Vector3();
const _position = /*@__PURE__*/ new Vector3();
const _lightPosition = /*@__PURE__*/ new Vector3();
const _size = /*@__PURE__*/ new Vector2();
const _rect = /*@__PURE__*/ new Vector4();
const _selectedLights = [];
const _computeNodes = [];

const _lightCamera = /*@__PURE__*/ new PerspectiveCamera();

const REACH = 1.6; // extent of the points relative to the radius of the bounds
const REGION_MARGIN = 0.25; // part of the volume next to the screen, it shadows the lights that are not on the screen
const LOD_NEAR = 3; // distance of the camera, relative to the radius of the bounds, where the quality starts to drop
const LOD_FAR = 4.6; // and where it is the lowest
const LOD_SLICES = 8; // lowest number of slices
const LOD_RESOLUTION = 0.7; // lowest resolution of a slice
const MAX_TEXELS = 384; // resolution of the slices across the bounds
const MAX_TILE_SIZE = 1024;
const MAX_ATLAS_SIZE = 8192;
const COLUMNS = 6; // of the slices of a volume

const LIGHT_ATLAS_SIZE = 2048;
const LIGHT_GRID = 4; // columns and rows of the volumes, with more volumes they get smaller
const LIGHT_PLANES = 16; // of a volume, in 2 x 2 tiles with four planes each
const MAX_SHADOWS = 32; // volumes that shadow the scene

const SLICE_STEPS = 4; // steps between two slices
const MIN_TRANSMITTANCE = 0.005; // what is behind is not visible
const OCCLUSION_STEPS = 7; // steps towards a point light
const OCCLUSION_MIN = 0.06; // irradiance, relative to the brightest light, where a light starts to be shadowed
const OCCLUSION_MAX = 0.12; // and where it is fully shadowed
const LOCAL_DEPTH = 0.13; // estimated way of the light through the volume, relative to the density around the position

const MAX_DELTA = 1 / 30; // longest time step in seconds
const START_TIME = 4; // seconds that are always simulated, so the particles can develop before they are seen

/**
 * A render pass for all {@link VolumetricParticles} of a scene, like smoke and fire. They are only visible in this pass.
 *
 * ```js
 * const scenePass = pass( scene, camera );
 *
 * const smokePass = volumetricParticlesPass( scene, camera );
 * smokePass.depthNode = scenePass.getTextureNode( 'depth' );
 * smokePass.setResolutionScale( 0.5 );
 *
 * renderPipeline.outputNode = scenePass.mul( smokePass.a.oneMinus() ).add( smokePass );
 * ```
 *
 * The color is premultiplied, the alpha is how much of the scene is hidden.
 *
 * The particles are simulated once per frame. They are lit by the lights and the environment of the scene. If the pass
 * has layers, see {@link PassNode#setLayers}, only the particles and the lights on these layers are used. For every volume,
 * the brightest `SpotLight` or `DirectionalLight` is shadowed by the whole volume, the next four lights only by the part of
 * the volume around them. All other lights are not shadowed by the volume.
 *
 * There is no voxel grid and the particles do not need to be sorted:
 *
 * 1. Every particle is rendered as a point with 3D noise attached to it. The points are added up in an atlas of slices,
 * which divide the depth range of each volume as seen from the camera.
 * 2. What is lit is also added up from the point of view of the main light in a few planes that hold the accumulated
 * optical depth. For the other lights, it is accumulated by marching from the slices towards the light. This is the
 * self-shadowing of the volume.
 * 3. A single quad per volume marches through the slices from front to back, carves the billows out of the smooth
 * density with 3D noise and lights them.
 *
 * The volumes share the simulation and the render passes of all these steps.
 *
 * @augments PassNode
 * @three_import import {  } from 'three/addons/tsl/display/VolumetricParticlesPassNode.js';
 */
class VolumetricParticlesPassNode extends PassNode {

	static get type() {

		return 'VolumetricParticlesPassNode';

	}

	/**
	 * Constructs a new volumetric particles pass node.
	 *
	 * @param {Scene} scene - The scene with the particles.
	 * @param {Camera} camera - The camera to render the scene with.
	 */
	constructor( scene, camera ) {

		super( PassNode.COLOR, scene, camera, { depthBuffer: false, samples: 0 } );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isVolumetricParticlesPassNode = true;

		this.name = 'Volumetric Particles';

		/**
		 * The depth of the scene that hides the volumes. It must be set before the pass is rendered for the first time.
		 *
		 * @type {?TextureNode}
		 * @default null
		 */
		this.depthNode = null;

		/**
		 * The number of slices every volume is divided into, the resolution along the view direction. It is reduced
		 * for volumes in the distance.
		 *
		 * @type {number}
		 * @default 24
		 */
		this.slices = 24;

		/**
		 * Whether the particles are simulated automatically. If set to `false`, {@link VolumetricParticlesPassNode#simulate}
		 * must be called.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.autoUpdate = true;

		this._frameId = - 1;
		this._isCompiling = false;
		this._turns = 0; // the volumes update their shadows in turns
		this._rendererState = {};

		// what was found in the scene

		this._particles = new Map(); // the simulation of every object
		this._volumes = []; // the visible ones
		this._lights = [];

		// the volumes share the render targets, each one has its own part of them

		this._sliceTarget = createAtlas( 'slices' );
		this._occlusionTarget = createAtlas( 'occlusion' ); // the same layout with a quarter of the resolution
		this._lightTarget = createAtlas( 'light' );
		this._lightTarget.setSize( LIGHT_ATLAS_SIZE, LIGHT_ATLAS_SIZE ); // does not change as the bindings of static objects are not updated

		this._sliceScene = createScene( 'Slices' );
		this._occlusionScene = createScene( 'Occlusion' );
		this._lightScene = createScene( 'Light' );
		this._quads = new Group(); // only part of the scene while it is rendered by this pass

		this._sliceTexture = texture( this._sliceTarget.texture );
		this._occlusionTexture = texture( this._occlusionTarget.texture );

		this._lightTexture = texture( this._lightTarget.texture );
		this._lightGrid = uniform( LIGHT_GRID ).setGroup( renderGroup ); // columns and rows

		this._quadGeometry = new PlaneGeometry( 2, 2 );
		this._sliceGeometry = createPointGeometry( 2 );
		this._lightGeometry = createPointGeometry( LIGHT_PLANES / 4 );

		// shadows of the volumes on the scene, they are part of the render group so they are also updated for static objects

		this._castsShadow = false;
		this._shadowCount = uniform( 0, 'int' ).setGroup( renderGroup );
		this._shadowMatrices = uniformArray( Array.from( { length: MAX_SHADOWS }, () => new Matrix4() ) ).setGroup( renderGroup );
		this._shadowTiles = uniformArray( Array.from( { length: MAX_SHADOWS }, () => new Vector4() ) ).setGroup( renderGroup );

		this._renderVolume = ( object, currentScene, ...parameters ) => {

			// a nested render, e.g. of the environment, is not limited to the volumes

			if ( currentScene !== scene || object.parent === this._quads ) this._renderer.renderObject( object, currentScene, ...parameters );

		};

		this._renderer = null;

	}

	/**
	 * Returns the amount of light in the range `[0, 1]` that reaches a point through the volumes. It can be used to cast
	 * their shadow onto the scene, the light should be the brightest `SpotLight` or `DirectionalLight` of the volumes:
	 *
	 * ```js
	 * spotLight.colorNode = Fn( () => smokePass.getTransmittance() );
	 * ```
	 *
	 * @param {?Node<vec3>} [position=null] - The position in world space. By default, it is the position that is lit.
	 * @return {Node<float>} The transmittance.
	 */
	getTransmittance( position = null ) {

		this._castsShadow = true;

		return Fn( ( { material, context } ) => {

			if ( material.isVolumeMaterial === true ) return float( 1 ); // the volumes only shadow themselves

			OnBeforeFrameUpdate( ( frame ) => this._update( frame ) );

			const point = vec3( position || context.positionWorld || positionWorld ).toVar();
			const opticalDepth = float( 0 ).toVar();

			Loop( { start: 0, end: this._shadowCount, type: 'int', name: 'shadow' }, ( { shadow } ) => {

				opticalDepth.addAssign( this._getLightDepth( point, this._shadowMatrices.element( shadow ), this._shadowTiles.element( shadow ) ) );

			} );

			return exp( opticalDepth.negate() );

		} )();

	}

	/**
	 * Simulates all visible particles. This is only required if {@link VolumetricParticlesPassNode#autoUpdate} is `false`,
	 * or to develop the particles in several steps before they are seen for the first time.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {number} delta - The time step in seconds.
	 */
	simulate( renderer, delta ) {

		this._updateVolumes();
		this._simulate( renderer, delta );

	}

	/**
	 * Precompiles the pass, including the simulation.
	 *
	 * @async
	 * @param {Renderer} renderer - The renderer.
	 * @param {Renderer~CompileOptions} [options] - The compile options.
	 * @return {Promise} A Promise that resolves when the compile has been finished.
	 */
	async compileAsync( renderer, options ) {

		this._updateVolumes();

		if ( this._volumes.length === 0 ) return;

		const { scene, camera } = this;

		const currentRenderTarget = renderer.getRenderTarget();
		const currentMask = camera.layers.mask;

		// particles with the same material share the simulation shader, so it is only compiled once

		const computeNodes = new Map();

		for ( const volume of this._volumes ) {

			for ( const source of volume.sources ) computeNodes.set( source.material, source.computeNode );

		}

		const promises = [ renderer.compileComputeAsync( [ ...computeNodes.values() ], options ) ];

		for ( const [ target, targetScene ] of [[ this._lightTarget, this._lightScene ], [ this._sliceTarget, this._sliceScene ], [ this._occlusionTarget, this._occlusionScene ]] ) {

			renderer.setRenderTarget( target );
			promises.push( renderer.compileAsync( targetScene, camera, null, options ) );

		}

		if ( this._layers !== null ) camera.layers.mask = this._layers.mask;

		this._setupRenderTarget( renderer );

		renderer.setRenderTarget( this.renderTarget );
		promises.push( renderer.compileAsync( this._quads, camera, scene, options ) );

		renderer.setRenderTarget( currentRenderTarget );
		camera.layers.mask = currentMask;

		this._isCompiling = true;

		await Promise.all( promises );

		this._isCompiling = false;

	}

	setup( builder ) {

		// the pass with the depth is updated before this one

		if ( this.depthNode !== null ) {

			builder.addStack();
			this.depthNode.build( builder );
			builder.removeStack();

		}

		return super.setup( builder );

	}

	/**
	 * Renders the volumes once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		this._update( frame );

		const { renderer } = frame;
		const { scene } = this;

		renderer.getDrawingBufferSize( _size );

		this.setSize( _size.width, _size.height );

		this._renderer = renderer;

		RendererUtils.resetRendererState( renderer, this._rendererState );

		renderer.setClearColor( 0x000000, 0 );

		this._renderSlices( renderer );

		// the lights, shadows and the environment belong to the scene, so the volumes are rendered as a part of it

		const { background, backgroundNode } = scene;

		scene.background = null;
		scene.backgroundNode = null;
		scene.add( this._quads );

		renderer.setRenderObjectFunction( this._renderVolume );

		super.updateBefore( frame );

		scene.remove( this._quads );
		scene.background = background;
		scene.backgroundNode = backgroundNode;

		RendererUtils.restoreRendererState( renderer, this._rendererState );

	}

	/**
	 * Frees internal resources. Should be called when the node is no longer in use.
	 */
	dispose() {

		super.dispose();

		for ( const particles of this._particles.values() ) particles.dispose();

		this._sliceTarget.dispose();
		this._occlusionTarget.dispose();
		this._lightTarget.dispose();

		this._quadGeometry.dispose();
		this._sliceGeometry.dispose();
		this._lightGeometry.dispose();

	}

	/**
	 * Updates the simulation and the shadows. This happens before the scene is rendered if it is shadowed by the volumes.
	 *
	 * @private
	 * @param {NodeFrame} frame - The current node frame.
	 */
	_update( { renderer, frameId, deltaTime } ) {

		if ( this._frameId === frameId || this._isCompiling ) return; // the scene can be compiled at the same time

		this._frameId = frameId;

		this._updateVolumes();

		if ( this.autoUpdate ) this._simulate( renderer, Math.min( deltaTime, MAX_DELTA ), frameId );

		RendererUtils.resetRendererState( renderer, this._rendererState );

		this._renderLight( renderer );

		RendererUtils.restoreRendererState( renderer, this._rendererState );

	}

	/**
	 * Finds the particles and the lights of the scene and updates the volumes.
	 *
	 * @private
	 */
	_updateVolumes() {

		const { scene, camera } = this;

		if ( scene.matrixWorldAutoUpdate === true ) scene.updateMatrixWorld();
		if ( camera.parent === null && camera.matrixWorldAutoUpdate === true ) camera.updateMatrixWorld();

		for ( const volume of this._volumes ) volume.hide();

		this._volumes.length = 0;
		this._lights.length = 0;

		this._project( scene, true, null );

		for ( const volume of this._volumes ) volume.update( camera, this._lights );

	}

	/**
	 * Collects the particles and the lights. Particles that are a child of other ones belong to the same volume. They are
	 * also collected if they are not visible, so the shaders of the volume do not change.
	 *
	 * @private
	 * @param {Object3D} object - The object to start from.
	 * @param {boolean} visible - Whether the parent is visible.
	 * @param {?Particles} root - The particles the object is a child of.
	 */
	_project( object, visible, root ) {

		visible = visible && object.visible;

		if ( visible === false && root === null ) return;

		const layers = this._layers || this.camera.layers;

		let newRoot = null;

		if ( object.isVolumetricParticles === true ) {

			if ( root !== null || object.layers.test( layers ) ) {

				const particles = this._getParticles( object );
				particles.visible = visible;

				if ( root === null ) {

					newRoot = root = particles;
					root.sources.length = 0;

				}

				root.sources.push( particles );

			}

		} else if ( object.isLight === true && visible && object.layers.test( layers ) ) {

			this._lights.push( object );

		}

		for ( const child of object.children ) this._project( child, visible, root );

		if ( newRoot !== null ) this._volumes.push( newRoot.getVolume( this ) );

	}

	/**
	 * Returns the simulation of an object.
	 *
	 * @private
	 * @param {VolumetricParticles} object - The object.
	 * @return {Particles} The simulation.
	 */
	_getParticles( object ) {

		let particles = this._particles.get( object );

		if ( particles !== undefined && ( particles.material !== object.material || particles.version !== object.material.version ) ) {

			particles.dispose();
			particles = undefined;

		}

		if ( particles === undefined ) {

			particles = new Particles( object, () => this._particles.delete( object ) );

			this._particles.set( object, particles );

		}

		return particles;

	}

	/**
	 * Simulates the particles in a single compute pass. The ones that are not seen are paused.
	 *
	 * @private
	 * @param {Renderer} renderer - The renderer.
	 * @param {number} delta - The time step in seconds.
	 * @param {number} [frameId] - The current frame. Several passes can render the same particles, but simulate them only once.
	 */
	_simulate( renderer, delta, frameId ) {

		if ( delta <= 0 ) return;

		_computeNodes.length = 0;

		for ( const volume of this._volumes ) {

			const isUsed = volume.inView || ( this._castsShadow && volume.mainLight !== null );

			for ( const source of volume.sources ) {

				const { object } = source;

				if ( source.visible === false || ( isUsed === false && object._time >= START_TIME ) ) continue;
				if ( frameId !== undefined && object._frameId === frameId ) continue;

				object._frameId = frameId;

				source.step( delta );

				_computeNodes.push( source.computeNode );

			}

		}

		if ( _computeNodes.length > 0 ) renderer.compute( _computeNodes );

	}

	/**
	 * Renders the points into the planes seen from the main light of every volume. The shadows inside of the volumes are
	 * soft and change slowly, so they are reused in every other frame.
	 *
	 * @private
	 * @param {Renderer} renderer - The renderer.
	 */
	_renderLight( renderer ) {

		const volumes = this._volumes;
		const grid = Math.max( Math.ceil( Math.sqrt( volumes.length ) ), LIGHT_GRID );
		const isResized = grid !== this._lightGrid.value;

		this._lightGrid.value = grid;

		let needsRender = false;
		let shadowCount = 0;

		for ( let i = 0; i < volumes.length; i ++ ) {

			const volume = volumes[ i ];
			const tile = volume.lightTile.value;

			// every volume has its own part of the atlas

			const x = i % grid;
			const y = Math.floor( i / grid );

			if ( isResized || tile.x !== x || tile.y !== y ) volume.hasLight = false;

			tile.x = x;
			tile.y = y;

			if ( volume.turn === - 1 ) volume.turn = this._turns ++;

			volume.isTurn = volume.turn ++ % 2 === 0;

			const isLit = volume.mainLight !== null && ( this._castsShadow || ( volume.litMaterial !== null && volume.inView ) );
			const isRendered = isLit && ( volume.isTurn || volume.hasLight === false );

			volume.updateLightPoints( isRendered );
			volume.hasLight = isLit;

			if ( isRendered ) needsRender = true;

			if ( isLit && this._castsShadow && shadowCount < MAX_SHADOWS ) {

				this._shadowMatrices.array[ shadowCount ].copy( volume.lightMatrix.value );
				this._shadowTiles.array[ shadowCount ].copy( tile );

				shadowCount ++;

			}

		}

		this._shadowCount.value = shadowCount;

		if ( needsRender === false ) return;

		renderer.autoClear = false; // the other tiles are kept
		renderer.setRenderTarget( this._lightTarget );
		renderer.render( this._lightScene, this.camera );

	}

	/**
	 * Renders the points into the slices seen from the camera, and the density between them and the lights.
	 *
	 * @private
	 * @param {Renderer} renderer - The renderer.
	 */
	_renderSlices( renderer ) {

		const volumes = this._volumes.filter( ( volume ) => volume.inView );

		if ( volumes.length === 0 ) return;

		// the resolution is only reduced if the volumes do not fit into the largest texture

		let scale = 1;

		while ( this._updateAtlas( volumes, scale ) === false ) scale *= 0.8;

		renderer.setRenderTarget( this._sliceTarget );
		renderer.render( this._sliceScene, this.camera );

		let needsRender = false;

		for ( const volume of volumes ) {

			// the occlusion moves along with the region, unless the region is cut off by the screen

			const isLit = volume.litMaterial !== null && volume.occlusionLights.some( ( light ) => light !== null );
			const isRendered = isLit && ( volume.isTurn || volume.hasOcclusion === false || isRegionClipped( volume.region.value ) );

			volume.occlusionQuad.visible = isRendered;
			volume.hasOcclusion = isLit;

			if ( isRendered ) needsRender = true;

		}

		if ( needsRender === false ) return;

		renderer.autoClear = false;
		renderer.setRenderTarget( this._occlusionTarget );
		renderer.render( this._occlusionScene, this.camera );
		renderer.autoClear = true;

	}

	/**
	 * Arranges the slices of the volumes in the atlas.
	 *
	 * @private
	 * @param {Array<Volume>} volumes - The volumes on the screen.
	 * @param {number} scale - The scale of the resolution.
	 * @return {boolean} Whether the volumes fit into the atlas.
	 */
	_updateAtlas( volumes, scale ) {

		let area = 0;
		let width = 0;

		for ( const volume of volumes ) {

			const size = volume.updateSize( this.renderTarget, this.camera, scale );

			area += size.x * size.y;
			width = Math.max( width, size.x );

		}

		// rows of volumes, the highest ones first

		volumes.sort( ( a, b ) => b.size.y - a.size.y );

		width = getSize( Math.max( width, Math.sqrt( area ) ), this._sliceTarget.width, 256 );

		let x = 0, y = 0, rowHeight = 0;

		for ( const { size, offset } of volumes ) {

			if ( x + size.x > width ) {

				x = 0;
				y += rowHeight;
				rowHeight = 0;

			}

			offset.set( x, y );

			x += size.x;
			rowHeight = Math.max( rowHeight, size.y );

		}

		const height = getSize( y + rowHeight, this._sliceTarget.height, 256 );

		if ( Math.max( width, height ) > MAX_ATLAS_SIZE ) return false;

		this._sliceTarget.setSize( width, height );
		this._occlusionTarget.setSize( width / 4, height / 4 );

		for ( const volume of volumes ) {

			const { size, offset } = volume;

			_rect.set( offset.x / width, offset.y / height, size.x / width, size.y / height );

			if ( _rect.equals( volume.sliceRect.value ) ) continue;

			volume.sliceRect.value.copy( _rect );
			volume.hasOcclusion = false; // it was somewhere else

		}

		return true;

	}

	/**
	 * Returns the optical depth between the main light of a volume and a point.
	 *
	 * @private
	 * @param {Node<vec3>} position - The position in world space.
	 * @param {Node<mat4>} lightMatrix - The view projection matrix of the light.
	 * @param {Node<vec4>} lightTile - The tile of the volume and the range of the planes.
	 * @return {Node<float>} The optical depth.
	 */
	_getLightDepth( position, lightMatrix, lightTile ) {

		return Fn( () => {

			const clip = lightMatrix.mul( vec4( position, 1 ) ).toVar();
			const lightDistance = clip.w;
			const uv = clip.xy.div( lightDistance ).mul( vec2( 0.5, - 0.5 ) ).add( 0.5 ).toVar();

			const edge = max( uv.x.sub( 0.5 ).abs(), uv.y.sub( 0.5 ).abs() ).toVar();
			const opticalDepth = float( 0 ).toVar();

			If( lightDistance.greaterThan( 0 ).and( edge.lessThan( 0.5 ) ), () => {

				const halfTexel = this._lightGrid.div( LIGHT_ATLAS_SIZE );
				const tileUV = uv.clamp( halfTexel, halfTexel.oneMinus() ).toVar();

				const plane = saturate( lightDistance.sub( lightTile.z ).div( lightTile.w.sub( lightTile.z ) ) ).mul( LIGHT_PLANES ).toVar();

				// linear interpolation between the two nearest planes, which are in the same or in adjacent
				// tiles. Nothing is in front of the plane 0

				const firstTile = floor( plane.sub( 1 ).div( 4 ) ).clamp( 0, LIGHT_PLANES / 4 - 2 ).toVar();

				const samplePlanes = ( index ) => {

					const atlas = vec2( index.mod( 2 ), floor( index.add( 0.5 ).div( 2 ) ) ).add( tileUV ).div( 2 ).add( lightTile.xy ).div( this._lightGrid );
					const weights = saturate( plane.sub( index.mul( 4 ) ).sub( vec4( 1, 2, 3, 4 ) ).abs().oneMinus() );

					return dot( this._lightTexture.sample( atlas ).level( 0 ), weights );

				};

				opticalDepth.assign( samplePlanes( firstTile ).add( samplePlanes( firstTile.add( 1 ) ) ).mul( smoothstep( 0.5, 0.46, edge ) ) );

			} );

			return opticalDepth;

		} )();

	}

}

/**
 * The simulation of an object.
 *
 * @private
 */
class Particles {

	/**
	 * Constructs a new simulation.
	 *
	 * @param {VolumetricParticles} object - The object.
	 * @param {Function} onDispose - Called when the simulation is disposed.
	 */
	constructor( object, onDispose ) {

		const { material, maxCount } = object;

		this.object = object;
		this.material = material;
		this.version = material.version;
		this.maxCount = maxCount;

		this.visible = true;

		this.sources = []; // the particles that are rendered in the same volume, including this one
		this.volume = null;

		// time step

		this.delta = uniform( 0 );
		this.matrix = uniform( new Matrix4() );
		this.previousMatrix = uniform( new Matrix4() );
		this.origin = uniform( new Vector3() );
		this.emitStart = uniform( 0, 'uint' ); // of the particles that are born in this step
		this.emitCount = uniform( 0, 'uint' );
		this.ringSize = uniform( getCount( object ), 'uint' ); // of the particles that are emitted one after another, then the first one is used again
		this.randomSeed = uniform( 0, 'uint' );

		this._hasPreviousMatrix = false;

		if ( object._usedCount === 0 ) object._usedCount = getCount( object );

		// particles

		const { attributes } = object.geometry;

		this.positionBuffer = storage( attributes.position, 'vec4' ).setName( 'particlePosition' );
		this.velocityBuffer = storage( attributes.velocity, 'vec4' ).setName( 'particleVelocity' );
		this.dataBuffer = storage( attributes.data, 'vec4' ).setName( 'particleData' );

		const positionAttribute = this.positionBuffer.toAttribute();
		const velocityAttribute = this.velocityBuffer.toAttribute();

		this.nodes = {
			position: positionAttribute.xyz,
			velocity: velocityAttribute.xyz,
			age: positionAttribute.w,
			life: velocityAttribute.w,
			data: this.dataBuffer.toAttribute(),
			seed: hash( instanceIndex )
		};

		this.computeNode = Fn( () => setupSimulation( material, this ) )().compute( maxCount ).setName( 'Volumetric Particles' );

		this.dispose = () => {

			object.removeEventListener( 'dispose', this.dispose );

			this.computeNode.dispose();

			if ( this.volume !== null ) this.volume.dispose();

			onDispose();

		};

		object.addEventListener( 'dispose', this.dispose );

	}

	/**
	 * Prepares a time step.
	 *
	 * @param {number} delta - The time step in seconds.
	 */
	step( delta ) {

		const { object } = this;
		const { matrixWorld } = object;

		this.previousMatrix.value.copy( this._hasPreviousMatrix ? this.matrix.value : matrixWorld );
		this.matrix.value.copy( matrixWorld );
		this.origin.value.setFromMatrixPosition( matrixWorld );
		this.delta.value = delta;

		this._hasPreviousMatrix = true;

		object._time += delta;
		object._pending += object.emitRate * delta;

		const emitted = Math.floor( object._pending );

		object._pending -= emitted;

		const count = getCount( object );
		const ringSize = this.ringSize.value;

		let emitStart = ( this.emitStart.value + this.emitCount.value ) % ringSize;

		if ( count > ringSize ) emitStart = ringSize; // use the new ones first, the other ones can be alive
		else if ( emitStart >= count ) emitStart = 0;

		this.emitStart.value = emitStart;
		this.emitCount.value = Math.min( emitted, count );

		// with a lower count, the other particles are still used until as many new ones have been emitted

		object._replacedCount = count < ringSize ? 0 : object._replacedCount + emitted;

		if ( count > object._usedCount || object._replacedCount >= count ) object._usedCount = count;

		this.ringSize.value = count;
		this.computeNode.count = object._usedCount;

		this.randomSeed.value = Math.floor( Math.random() * 0x7fffffff );

	}

	/**
	 * Returns the volume of the particles. It is created again if other particles belong to it.
	 *
	 * @param {VolumetricParticlesPassNode} pass - The pass.
	 * @return {Volume} The volume.
	 */
	getVolume( pass ) {

		const { sources } = this;

		if ( this.volume !== null && ( this.volume.sources.length !== sources.length || sources.some( ( source, i ) => source !== this.volume.sources[ i ] ) ) ) {

			this.volume.dispose();
			this.volume = null;

		}

		if ( this.volume === null ) this.volume = new Volume( pass, this.object, [ ...sources ] );

		return this.volume;

	}

}

/**
 * The particles that are rendered together.
 *
 * @private
 */
class Volume {

	/**
	 * Constructs a new volume.
	 *
	 * @param {VolumetricParticlesPassNode} pass - The pass.
	 * @param {VolumetricParticles} object - The object that defines the bounds.
	 * @param {Array<Particles>} sources - The particles.
	 */
	constructor( pass, object, sources ) {

		this.pass = pass;
		this.object = object;
		this.sources = sources;

		this.bounds = new Sphere(); // in world space
		this.inView = false;
		this.viewDistance = 0; // of the center

		// a volume can have one material that is lit and one that only emits light

		this.litMaterial = null;
		this.unlitMaterial = null;

		for ( const { material } of sources ) {

			if ( material.lights ) this.litMaterial = this.litMaterial || material;
			else this.unlitMaterial = this.unlitMaterial || material;

		}

		// slices

		this.slices = uniform( pass.slices ); // fewer in the distance
		this.rows = uniform( 1 );
		this.tileSize = uniform( new Vector2( 1, 1 ) );
		this.sliceRect = uniform( new Vector4( 0, 0, 1, 1 ) ); // part of the atlas that belongs to the volume, xy: offset, zw: size
		this.region = uniform( new Vector4( 0, 0, 1, 1 ) ); // part of the screen that is covered by the volume, xy: offset, zw: size
		this.near = uniform( 0 );
		this.far = uniform( 1 );
		this.center = uniform( new Vector3() );
		this.reach = uniform( 1 ); // distance from the center where the points have disappeared

		this.size = new Vector2(); // in the atlas
		this.offset = new Vector2();

		// main light

		this.mainLight = null;
		this.lightMatrix = uniform( new Matrix4() );
		this.lightPosition = uniform( new Vector3() );
		this.lightDirection = uniform( new Vector3() );
		this.lightFocalLength = uniform( 1 );
		this.lightTile = uniform( new Vector4( 0, 0, 0, 1 ) ); // xy: tile of the atlas, z: near, w: far

		// other lights, every one has a channel of the occlusion

		this.occlusionLights = [ null, null, null, null ];
		this.occlusionPositions = this.occlusionLights.map( () => uniform( new Vector4() ) ); // w: weight of the shadow, 0 if it is not used

		this.lightShadows = new Map(); // which shadow belongs to a light

		// the shadows are reused in every other frame

		this.turn = - 1;
		this.isTurn = false;
		this.hasLight = false;
		this.hasOcclusion = false;

		// objects of the pass

		const { _sliceScene: sliceScene, _lightScene: lightScene, _occlusionScene: occlusionScene, _quads: quads } = pass;

		this.slicePoints = sources.map( ( source ) => addPoints( sliceScene, pass._sliceGeometry, source, createPointMaterial(
			() => setupSliceVertex( source.material, source.nodes, this ),
			() => setupSliceFragment( source.material, this )
		) ) );

		this.lightPoints = sources.map( ( source ) => addPoints( lightScene, pass._lightGeometry, source, createPointMaterial(
			() => setupLightVertex( source.material, source.nodes, this ),
			() => setupLightFragment( source.material )
		) ) );

		this.lightClear = addMesh( lightScene, pass._quadGeometry, createQuadMaterial( () => getLightPosition( this, getQuadUV() ), () => vec4( 0 ) ) );

		this.occlusionQuad = addMesh( occlusionScene, pass._quadGeometry, createQuadMaterial( () => getAtlasPosition( this.sliceRect, getQuadUV() ), () => setupOcclusion( this.litMaterial, this ) ) );

		this.quad = addMesh( quads, pass._quadGeometry, new VolumeMaterial( this ) );

	}

	/**
	 * Hides the volume in all scenes of the pass.
	 */
	hide() {

		for ( const mesh of [ ...this.slicePoints, ...this.lightPoints, this.lightClear, this.occlusionQuad, this.quad ] ) mesh.visible = false;

	}

	/**
	 * Updates the bounds and the lights.
	 *
	 * @param {Camera} camera - The camera.
	 * @param {Array<Light>} lights - The lights of the scene.
	 */
	update( camera, lights ) {

		const { object, bounds, litMaterial } = this;

		bounds.copy( object.bounds ).applyMatrix4( object.matrixWorld );

		this.center.value.copy( bounds.center );
		this.reach.value = bounds.radius * REACH;

		// the slices only cover the part of the screen where the volume is

		const viewCenter = _viewCenter.copy( bounds.center ).applyMatrix4( camera.matrixWorldInverse );

		this.inView = updateRegion( this.region.value, viewCenter, this.reach.value, camera );
		this.viewDistance = - viewCenter.z;

		this.near.value = Math.max( this.viewDistance - bounds.radius, 0.1 );
		this.far.value = Math.max( this.viewDistance + bounds.radius, this.near.value + 0.1 );

		if ( this.inView === false ) this.hasOcclusion = false;

		for ( let i = 0; i < this.sources.length; i ++ ) {

			const { visible, object } = this.sources[ i ];

			this.slicePoints[ i ].visible = this.inView && visible;
			this.slicePoints[ i ].count = object._usedCount;

		}

		this.quad.visible = this.inView;
		this.quad.position.copy( bounds.center ); // only to sort the volumes
		this.quad.renderOrder = object.renderOrder;
		this.quad.receiveShadow = object.receiveShadow;

		this.updateLights( litMaterial !== null && litMaterial.lightsNode !== null ? litMaterial.lightsNode.getLights() : lights );

	}

	/**
	 * Updates the size of the slices.
	 *
	 * @param {RenderTarget} renderTarget - The render target of the pass.
	 * @param {Camera} camera - The camera.
	 * @param {number} resolutionScale - The scale of the resolution.
	 * @return {Vector2} The size of all slices in the atlas.
	 */
	updateSize( renderTarget, camera, resolutionScale ) {

		const { pass, bounds, viewDistance } = this;
		const region = this.region.value;
		const tileSize = this.tileSize.value;

		// the points cover more of the slices the closer the camera is, so the size of a texel in the
		// world is limited. This keeps the costs constant when the volume covers the whole screen

		const distance = Math.max( viewDistance, bounds.radius * 0.5 );
		const texels = bounds.radius * camera.projectionMatrix.elements[ 5 ] / distance * renderTarget.height * resolutionScale;
		const lod = MathUtils.smoothstep( distance / bounds.radius, LOD_NEAR, LOD_FAR );
		const scale = resolutionScale * Math.min( MAX_TEXELS / texels, 1 ) * MathUtils.lerp( 1, LOD_RESOLUTION, lod );

		const width = Math.min( getSize( region.z * renderTarget.width * scale, tileSize.x, 64 ), MAX_TILE_SIZE );
		const height = Math.min( getSize( region.w * renderTarget.height * scale, tileSize.y, 64 ), MAX_TILE_SIZE );

		const slices = Math.round( MathUtils.lerp( pass.slices, Math.min( LOD_SLICES, pass.slices ), lod ) );

		// the occlusion can only be reused if it still fits to the slices

		if ( width !== tileSize.x || height !== tileSize.y || slices !== this.slices.value ) this.hasOcclusion = false;

		tileSize.set( width, height );

		this.slices.value = slices;
		this.rows.value = Math.ceil( slices / COLUMNS );

		return this.size.set( width * COLUMNS, height * this.rows.value );

	}

	/**
	 * Updates the points that are rendered into the planes seen from the main light.
	 *
	 * @param {boolean} isRendered - Whether the planes are rendered.
	 */
	updateLightPoints( isRendered ) {

		this.lightClear.visible = isRendered;

		for ( let i = 0; i < this.sources.length; i ++ ) {

			const { visible, material, object } = this.sources[ i ];

			this.lightPoints[ i ].visible = isRendered && visible && material.lights;
			this.lightPoints[ i ].count = object._usedCount;

		}

	}

	/**
	 * Selects the lights that are shadowed by the volume. The brightest spot or directional light is shadowed by the
	 * whole volume, the next ones by the part of the volume around the slices. Weak lights are not shadowed.
	 *
	 * @param {Array<Light>} lights - The lights of the scene.
	 */
	updateLights( lights ) {

		const { bounds, occlusionLights } = this;
		const { center, radius } = bounds;

		let mainLight = null;

		_selectedLights.length = 0;

		for ( const light of lights ) {

			if ( ( light.isPointLight || light.isSpotLight || light.isDirectionalLight ) && getIrradiance( light, bounds ) > 0 ) _selectedLights.push( light );

		}

		_selectedLights.sort( ( a, b ) => getIrradiance( b, bounds ) - getIrradiance( a, bounds ) );

		const maxIrradiance = _selectedLights.length > 0 ? getIrradiance( _selectedLights[ 0 ], bounds ) : 0;

		const mainIndex = _selectedLights.findIndex( ( light ) => light.isPointLight !== true );

		if ( mainIndex !== - 1 ) mainLight = _selectedLights.splice( mainIndex, 1 )[ 0 ];

		// the shadows of weak lights are not visible

		const weakIndex = _selectedLights.findIndex( ( light ) => getIrradiance( light, bounds ) <= maxIrradiance * OCCLUSION_MIN );

		if ( weakIndex !== - 1 ) _selectedLights.length = weakIndex;

		// the lights that already have a channel of the occlusion keep it

		_selectedLights.length = Math.min( _selectedLights.length, occlusionLights.length );

		for ( let i = 0; i < occlusionLights.length; i ++ ) {

			if ( _selectedLights.includes( occlusionLights[ i ] ) === false ) occlusionLights[ i ] = null;

		}

		for ( const light of _selectedLights ) {

			if ( occlusionLights.includes( light ) === false ) {

				occlusionLights[ occlusionLights.indexOf( null ) ] = light;

				this.hasOcclusion = false;

			}

		}

		occlusionLights.forEach( ( light, i ) => {

			const occlusionLight = this.occlusionPositions[ i ].value.set( 0, 0, 0, 0 );

			if ( light === null ) return;

			if ( light.isDirectionalLight === true ) getLightDirection( light, _lightPosition ).multiplyScalar( - radius * 100 ).add( center );
			else _lightPosition.setFromMatrixPosition( light.matrixWorld );

			const { x, y, z } = _lightPosition; // changed by `getIrradiance()`

			occlusionLight.set( x, y, z, MathUtils.smoothstep( getIrradiance( light, bounds ) / maxIrradiance, OCCLUSION_MIN, OCCLUSION_MAX ) );

		} );

		// main light

		if ( mainLight !== this.mainLight ) {

			this.mainLight = mainLight;
			this.hasLight = false;

		}

		for ( const [ light, lightShadow ] of this.lightShadows ) this.updateLightShadow( light, lightShadow );

		if ( mainLight === null ) return;

		const lightPosition = this.lightPosition.value;

		// a directional light is far away, so it has nearly parallel rays

		if ( mainLight.isDirectionalLight === true ) getLightDirection( mainLight, lightPosition ).multiplyScalar( - radius * 100 ).add( center );
		else lightPosition.setFromMatrixPosition( mainLight.matrixWorld );

		const lightDistance = Math.max( lightPosition.distanceTo( center ), radius * 1.05 );

		_lightCamera.position.copy( lightPosition );
		_lightCamera.fov = Math.asin( radius / lightDistance ) * 360 / Math.PI;
		_lightCamera.near = 0.1;
		_lightCamera.far = lightDistance + radius;
		_lightCamera.lookAt( center );
		_lightCamera.updateMatrixWorld();
		_lightCamera.updateProjectionMatrix();

		this.lightMatrix.value.multiplyMatrices( _lightCamera.projectionMatrix, _lightCamera.matrixWorldInverse );
		this.lightFocalLength.value = _lightCamera.projectionMatrix.elements[ 5 ];
		this.lightTile.value.z = lightDistance - radius;
		this.lightTile.value.w = lightDistance + radius;

		_lightCamera.getWorldDirection( this.lightDirection.value );

	}

	/**
	 * Returns which shadow of the volume belongs to a light.
	 *
	 * @param {Light} light - The light.
	 * @return {{isMain: UniformNode<float>, channels: UniformNode<vec4>, estimate: UniformNode<float>}} Whether it is the main light, its
	 * channel of the occlusion and how much of its shadow is only estimated.
	 */
	getLightShadow( light ) {

		let lightShadow = this.lightShadows.get( light );

		if ( lightShadow === undefined ) {

			lightShadow = { isMain: uniform( 0 ), channels: uniform( new Vector4() ), estimate: uniform( 1 ) };

			this.lightShadows.set( light, lightShadow );

			this.updateLightShadow( light, lightShadow );

		}

		return lightShadow;

	}

	/**
	 * Updates which shadow of the volume belongs to a light.
	 *
	 * @param {Light} light - The light.
	 * @param {{isMain: UniformNode<float>, channels: UniformNode<vec4>, estimate: UniformNode<float>}} lightShadow - The shadow.
	 */
	updateLightShadow( light, { isMain, channels, estimate } ) {

		const channel = this.occlusionLights.indexOf( light );

		isMain.value = light === this.mainLight ? 1 : 0;
		channels.value.set( 0, 0, 0, 0 );
		estimate.value = 1;

		if ( channel !== - 1 ) {

			channels.value.setComponent( channel, 1 );
			estimate.value = 1 - this.occlusionPositions[ channel ].value.w;

		}

	}

	/**
	 * Frees internal resources.
	 */
	dispose() {

		for ( const mesh of [ ...this.slicePoints, ...this.lightPoints, this.lightClear, this.occlusionQuad, this.quad ] ) {

			mesh.removeFromParent();
			mesh.material.dispose();

		}

	}

}

/**
 * Evaluates the lights of the scene at every step of the raymarching.
 *
 * @private
 * @augments LightingModel
 */
class VolumeLightingModel extends LightingModel {

	/**
	 * Constructs a new lighting model.
	 *
	 * @param {Volume} volume - The volume.
	 */
	constructor( volume ) {

		super();

		this.volume = volume;

		this._lightsNode = null;
		this._color = null;
		this._inputs = null; // of the current step
		this._light = null;

	}

	start( builder ) {

		this._lightsNode = builder.lightsNode;

		const color = setupRaymarch( this.volume, builder ).toVar();

		diffuseColor.a.assign( color.a );

		this._color = color;

	}

	finish( { context } ) {

		context.outgoingLight.assign( this._color.rgb );

	}

	/**
	 * Returns the light that is scattered towards the camera at a position of the volume.
	 *
	 * @param {Object} inputs - The inputs, see {@link VolumetricParticlesMaterial#setupDirectLight}.
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {Node<vec3>} The light.
	 */
	getLight( inputs, builder ) {

		const { context } = builder;
		const { position, normal } = inputs;

		context.positionWorld = position;
		context.shadowPositionWorld = position;
		context.positionView = cameraViewMatrix.mul( vec4( position, 1 ) ).xyz.toVar();
		context.setupNormal = () => normal.transformDirection( cameraViewMatrix );
		context.irradiance.assign( vec3( 0 ) );

		this._inputs = inputs;
		this._light = vec3( 0 ).toVar();

		// the body of the loop is built later, when the builder already has the lights of the scene again

		const currentLightsNode = builder.lightsNode;

		builder.lightsNode = this._lightsNode;

		super.start( builder );

		builder.lightsNode = currentLightsNode;

		return this._light;

	}

	direct( { lightNode, lightColor, lightDirection } ) {

		const { volume, _inputs: inputs } = this;
		const { litMaterial } = volume;

		const light = lightNode.light || null;
		const color = vec3( lightColor ).toVar();

		If( max( color.r, color.g, color.b ).greaterThan( 1e-4 ), () => {

			// the shadow of the volume, other lights than the main light only have a channel of the occlusion. It is
			// estimated for weak lights

			const lightDepth = float( 0 ).toVar();

			if ( light !== null ) {

				const { isMain, channels, estimate } = volume.getLightShadow( light );

				lightDepth.assign( dot( inputs.occlusion, channels ).add( inputs.localDepth.mul( estimate ) ) );

				if ( light.isPointLight !== true ) {

					If( isMain.greaterThan( 0 ), () => {

						lightDepth.assign( volume.pass._getLightDepth( inputs.position, volume.lightMatrix, volume.lightTile ) );

					} );

				}

			}

			this._light.addAssign( litMaterial.setupDirectLight( { ...inputs, light, lightDepth, lightColor: color, lightDirection: lightDirection.transformDirection( cameraWorldMatrix ).toVar() } ) );

		} );

	}

	indirect( { context } ) {

		this._light.addAssign( context.irradiance.mul( this._inputs.localShadow ).div( Math.PI ) );

	}

}

/**
 * Renders the slices of a volume with a quad that covers it on the screen.
 *
 * @private
 * @augments NodeMaterial
 */
class VolumeMaterial extends NodeMaterial {

	static get type() {

		return 'VolumeMaterial';

	}

	/**
	 * Constructs a new volume material.
	 *
	 * @param {Volume} volume - The volume.
	 */
	constructor( volume ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isVolumeMaterial = true;

		this.volume = volume;
		this.regionNode = volume.region; // a material with a node is updated in every frame

		this.lights = true;
		this.lightsNode = volume.litMaterial !== null ? volume.litMaterial.lightsNode : null;
		this.envMap = null; // use the environment of the scene, including its rotation
		this.fog = false; // the quad is not where the volume is

		this.transparent = true;
		this.depthTest = false;
		this.depthWrite = false;
		this.blending = CustomBlending;
		this.blendSrc = OneFactor;
		this.blendDst = OneMinusSrcAlphaFactor;

	}

	setup( builder ) {

		builder.objectSpecific = true; // the shader belongs to the volume

		super.setup( builder );

	}

	setupVertex( builder ) {

		super.setupVertex( builder );

		const uv = this.regionNode.xy.add( getQuadUV().mul( this.regionNode.zw ) );

		return vec4( uv.mul( vec2( 2, - 2 ) ).add( vec2( - 1, 1 ) ), 0, 1 );

	}

	setupDiffuseColor() {} // the raymarch returns the final color

	setupLighting( builder ) {

		return lightingContext( this.lightsNode || builder.lightsNode, new VolumeLightingModel( this.volume ), [] );

	}

}

/**
 * Setups the compute shader that emits and simulates the particles.
 *
 * @private
 * @param {VolumetricParticlesMaterial} material - The material of the particles.
 * @param {Particles} particles - The buffers and the uniforms of the simulation.
 */
function setupSimulation( material, { positionBuffer, velocityBuffer, dataBuffer, ringSize, emitStart, emitCount, randomSeed, delta, matrix, previousMatrix, origin } ) {

	const positionElement = positionBuffer.element( instanceIndex );
	const velocityElement = velocityBuffer.element( instanceIndex );
	const dataElement = dataBuffer.element( instanceIndex );

	const position = positionElement.xyz.toVar();
	const velocity = velocityElement.xyz.toVar();
	const age = positionElement.w.toVar();
	const life = velocityElement.w.toVar();
	const data = dataElement.toVar();

	// order of the particle in the ring, relative to the first one emitted in this step

	const order = instanceIndex.add( ringSize ).sub( emitStart ).mod( ringSize ).toConst();

	If( instanceIndex.lessThan( ringSize ).and( order.lessThan( emitCount ) ), () => {

		let calls = 0;

		const random = () => hash( instanceIndex.mul( 1973 ).add( randomSeed ).add( ( ++ calls ) * 92821 ) );

		position.assign( vec3( 0 ) );
		velocity.assign( vec3( 0 ) );
		life.assign( 1 );
		data.assign( vec4( 0 ) );

		material.setupEmit( { position, velocity, life, data, random } );

		// spread the births over the time step so the emission does not depend on the frame rate

		const birth = float( order ).add( 1 ).div( float( emitCount ) ).toConst();
		const elapsed = birth.oneMinus().mul( delta ).toConst();

		velocity.assign( matrix.mul( vec4( velocity, 0 ) ).xyz );
		position.assign( mix( previousMatrix.mul( vec4( position, 1 ) ).xyz, matrix.mul( vec4( position, 1 ) ).xyz, birth ) );
		position.addAssign( velocity.mul( elapsed ) );
		age.assign( elapsed.div( life ) );

	} ).ElseIf( age.lessThan( 1 ), () => {

		material.setupUpdate( { position, velocity, age, life, data, delta, origin } );

		position.addAssign( velocity.mul( delta ) );
		age.addAssign( delta.div( life ) );

	} );

	positionElement.assign( vec4( position, age ) );
	velocityElement.assign( vec4( velocity, life ) );
	dataElement.assign( data );

}

/**
 * Setups the vertex stage of the points that are added up in the slices seen from the camera.
 *
 * @private
 * @param {VolumetricParticlesMaterial} material - The material of the particles.
 * @param {Object} particle - The nodes of the particle.
 * @param {Volume} volume - The volume.
 * @return {Node<vec4>} The position in the atlas of the slices.
 */
function setupSliceVertex( material, particle, volume ) {

	const grid = vec2( COLUMNS, volume.rows );

	const age = particle.age;
	const seed = particle.seed.toVar();
	const copy = positionGeometry.z;

	const position = material.setupParticlePosition( particle ).toVar();
	const viewPosition = cameraViewMatrix.mul( vec4( position, 1 ) ).xyz.toVar();
	const viewDistance = viewPosition.z.negate().toVar();

	const radius = float( material.setupRadius( particle ) ).toVar();

	// points that are too close to the camera fade out

	const opticalDepth = float( material.setupDensity( particle ) ).mul( radius ).mul( 2 ).mul( smoothstep( 0.12, 0.55, viewDistance ) ).toVar();

	// and so do the ones that leave the volume

	opticalDepth.mulAssign( smoothstep( volume.reach, volume.reach.mul( 0.7 ), position.sub( volume.center ).length().add( radius ) ) );

	const result = _outside.toVar();

	_vTile.assign( vec2( 0 ) );
	_vCorner.assign( vec2( 0 ) );
	_vPoint.assign( vec4( 0 ) );
	_vSlice.assign( vec3( 0 ) );
	_vSeed.assign( vec3( 0 ) );
	_vValue.assign( 0 );

	If( age.lessThan( 1 ).and( viewDistance.greaterThan( 0.12 ) ).and( opticalDepth.greaterThan( 1e-5 ) ), () => {

		// the points rotate slowly or are stretched along their motion

		const angle = seed.mul( Math.PI * 2 ).add( age.mul( seed.sub( 0.5 ) ).mul( 2.4 ) );
		const axis = vec2( angle.sin(), angle.cos() ).toVar();
		const stretch = float( 1 ).toVar();

		if ( material.stretch > 0 ) {

			const viewVelocity = cameraViewMatrix.mul( vec4( particle.velocity, 0 ) ).xy.toVar();
			const speed = viewVelocity.length().toVar();

			axis.assign( select( speed.greaterThan( 0.05 ), viewVelocity.div( max( speed, 1e-3 ) ), axis ) );
			const amount = uniform( material.stretch ).onRenderUpdate( () => material.stretch );

			stretch.assign( min( speed.mul( amount ).add( 1 ), 3 ) );

		}

		// a bit larger than the point as the noise moves its outline

		const corner = positionGeometry.xy.mul( 1.28 ).toVar();
		const offset = axis.mul( corner.y ).mul( stretch ).add( vec2( axis.y, axis.x.negate() ).mul( corner.x ) ).mul( radius );

		const clip = cameraProjectionMatrix.mul( vec4( viewPosition.xy.add( offset ), viewPosition.z, 1 ) ).toVar();
		const tile = getRegionUV( volume, clip.xy.div( clip.w ).mul( vec2( 0.5, - 0.5 ) ).add( 0.5 ) ).toVar();

		// every point is shared between the two nearest slices

		const slice = viewDistance.sub( volume.near ).div( volume.far.sub( volume.near ) ).mul( volume.slices ).sub( 0.5 ).toVar();
		const firstSlice = floor( slice.sub( 0.25 ) ).clamp( 0, volume.slices.sub( 2 ) ).toVar();

		result.assign( getAtlasPosition( volume.sliceRect, getTileUV( tile, firstSlice.add( copy ), grid ) ) );

		_vTile.assign( tile );
		_vCorner.assign( corner );
		_vPoint.assign( vec4( radius, opticalDepth, age, stretch ) );
		_vSlice.assign( vec3( viewDistance, slice.sub( firstSlice ), copy ) );
		_vSeed.assign( vec3( seed, hash( seed.mul( 5417 ).add( 3 ) ), hash( seed.mul( 7643 ).add( 7 ) ) ) );

		_vValue.assign( material.setupValue( particle ) );

	} );

	return result;

}

/**
 * Setups the fragment stage of the points that are added up in the slices seen from the camera.
 *
 * The result holds the density of what is lit, this density weighted by the value of the particles, and the
 * same for what is not lit.
 *
 * @private
 * @param {VolumetricParticlesMaterial} material - The material of the particles.
 * @param {Volume} volume - The volume.
 * @return {Node<vec4>} The densities.
 */
function setupSliceFragment( material, volume ) {

	discardOutsideTile();

	const radius = _vPoint.x;

	const { density, value, height, lump } = material.setupPoint( { corner: _vCorner, radius, age: _vPoint.z, seed: _vSeed, stretch: _vPoint.w } );

	const amount = density.mul( _vPoint.y ).toVar();

	If( amount.lessThan( 1e-4 ), () => {

		Discard();

	} );

	// every pixel of the point has its own depth

	const range = volume.far.sub( volume.near );
	const relief = height.mul( 0.55 ).add( lump.sub( 0.35 ).mul( 1.1 ) ).mul( radius ).toVar();
	const blend = saturate( _vSlice.y.sub( relief.div( range ).mul( volume.slices ) ) );

	amount.mulAssign( mix( blend.oneMinus(), blend, _vSlice.z ) );

	const weighted = amount.mul( value !== null ? _vValue.mul( value ) : _vValue );

	return material.lights ? vec4( amount, weighted, 0, 0 ) : vec4( 0, 0, amount, weighted );

}

/**
 * Setups the vertex stage of the points that are added up in the planes seen from the main light.
 *
 * @private
 * @param {VolumetricParticlesMaterial} material - The material of the particles.
 * @param {Object} particle - The nodes of the particle.
 * @param {Volume} volume - The volume.
 * @return {Node<vec4>} The position in the atlas of the planes.
 */
function setupLightVertex( material, particle, volume ) {

	const copy = positionGeometry.z;
	const radius = float( material.setupRadius( particle ) ).toVar();
	const position = material.setupParticlePosition( particle ).toVar();
	const toPoint = position.sub( volume.lightPosition ).toVar();
	const lightDistance = dot( toPoint, volume.lightDirection ).toVar();

	const result = _outside.toVar();

	_vTile.assign( vec2( 0 ) );
	_vCorner.assign( vec2( 0 ) );
	_vPlanes.assign( vec4( 0 ) );

	If( particle.age.lessThan( 1 ).and( lightDistance.greaterThan( 0.1 ) ), () => {

		// the projection of the light is symmetric, so the point can be expanded in clip space

		const clip = volume.lightMatrix.mul( vec4( position, 1 ) ).toVar();
		const tile = clip.xy.add( positionGeometry.xy.mul( radius ).mul( volume.lightFocalLength ) ).div( clip.w ).mul( vec2( 0.5, - 0.5 ) ).add( 0.5 ).toVar();

		result.assign( getLightPosition( volume, getTileUV( tile, copy, vec2( 2 ) ) ) );

		// a plane receives the part of the point that is in front of it

		const planes = vec4( 1, 2, 3, 4 ).add( copy.mul( 4 ) ).div( LIGHT_PLANES );
		const planeDistances = mix( volume.lightTile.z, volume.lightTile.w, planes );
		const coverage = saturate( planeDistances.sub( lightDistance ).add( radius ).div( radius.mul( 2 ) ) );

		_vTile.assign( tile );
		_vCorner.assign( positionGeometry.xy );
		_vPlanes.assign( coverage.mul( material.setupDensity( particle ) ).mul( radius ).mul( 2 ) );

	} );

	return result;

}

/**
 * Setups the fragment stage of the points that are added up in the planes seen from the main light.
 *
 * @private
 * @param {VolumetricParticlesMaterial} material - The material of the particles.
 * @return {Node<vec4>} The optical depth in front of four planes.
 */
function setupLightFragment( material ) {

	const density = uniform( material.density ).onRenderUpdate( () => material.density );
	const shadowIntensity = uniform( material.shadowIntensity ).onRenderUpdate( () => material.shadowIntensity );

	discardOutsideTile();

	const falloff = saturate( dot( _vCorner, _vCorner ).oneMinus() );

	return _vPlanes.mul( falloff.mul( falloff ).mul( 0.62 ).mul( density ).mul( shadowIntensity ) );

}

/**
 * Setups the optical depth between the slices and up to four lights. Every channel belongs to a light.
 *
 * @private
 * @param {?VolumetricParticlesMaterial} material - The material that is lit.
 * @param {Volume} volume - The volume.
 * @return {Node<vec4>} The optical depths.
 */
function setupOcclusion( material, volume ) {

	if ( material === null ) return vec4( 0 );

	const density = uniform( material.density ).onRenderUpdate( () => material.density );
	const shadowIntensity = uniform( material.shadowIntensity ).onRenderUpdate( () => material.shadowIntensity );

	const grid = vec2( COLUMNS, volume.rows );

	const atlas = varying( getQuadUV() ).mul( grid ).toVar();
	const tile = floor( atlas );

	const halfTexel = vec2( 0.5 ).div( volume.tileSize ).toVar();
	const range = volume.far.sub( volume.near ).toVar();

	const viewDistance = mix( volume.near, volume.far, tile.y.mul( COLUMNS ).add( tile.x ).add( 0.5 ).div( volume.slices ) );
	const viewPosition = getViewRay( volume.region.xy.add( atlas.sub( tile ).mul( volume.region.zw ) ) ).mul( viewDistance ).toVar();

	const result = vec4( 0 ).toVar();

	volume.occlusionPositions.forEach( ( light, i ) => {

		const toLight = cameraViewMatrix.mul( vec4( light.xyz, 1 ) ).xyz.sub( viewPosition ).toVar();
		const stepLength = min( toLight.length(), 1.8 ).div( OCCLUSION_STEPS ).toVar();
		const stepVector = normalize( toLight ).mul( stepLength ).toVar();

		const opticalDepth = float( 0 ).toVar();

		Loop( { start: 0, end: light.w.greaterThan( 0 ).select( OCCLUSION_STEPS, 0 ).toInt() }, ( { i: step } ) => {

			const samplePosition = viewPosition.add( stepVector.mul( float( step ).add( 0.5 ) ) ).toVar();
			const clip = cameraProjectionMatrix.mul( vec4( samplePosition, 1 ) ).toVar();
			const uv = getRegionUV( volume, clip.xy.div( clip.w ).mul( vec2( 0.5, - 0.5 ) ).add( 0.5 ) ).toVar();

			const slice = samplePosition.z.negate().sub( volume.near ).div( range ).mul( volume.slices ).sub( 0.5 ).toVar();
			const firstSlice = floor( slice ).clamp( 0, volume.slices.sub( 2 ) ).toVar();

			If( uv.sub( 0.5 ).abs().lessThan( vec2( 0.5 ) ).all().and( slice.greaterThan( - 1 ) ).and( slice.lessThan( volume.slices ) ), () => {

				const opticalDepthOfSlice = mix(
					sampleTile( volume, volume.pass._sliceTexture, firstSlice, uv, halfTexel ).x,
					sampleTile( volume, volume.pass._sliceTexture, firstSlice.add( 1 ), uv, halfTexel ).x,
					saturate( slice.sub( firstSlice ) )
				);

				opticalDepth.addAssign( getSliceDensity( volume, opticalDepthOfSlice ) );

			} );

		} );

		result[ 'xyzw'[ i ] ].assign( opticalDepth.mul( stepLength ).mul( density ).mul( shadowIntensity ).mul( light.w ) );

	} );

	return result;

}

/**
 * Setups the raymarching through the slices, from front to back.
 *
 * @private
 * @param {Volume} volume - The volume.
 * @param {NodeBuilder} builder - The current node builder.
 * @return {Node<vec4>} The premultiplied color.
 */
function setupRaymarch( volume, builder ) {

	const { camera } = builder;
	const { slices, litMaterial, unlitMaterial } = volume;
	const { depthNode, _sliceTexture: sliceTexture, _occlusionTexture: occlusionTexture } = volume.pass;

	// direction with a view distance of 1

	const ray = cameraWorldMatrix.mul( vec4( getViewRay( screenUV ), 0 ) ).xyz.toVar();
	const rayDirection = normalize( ray ).toVar();

	const sceneDistance = depthNode !== null ? depthToViewZ( depthNode.sample( screenUV ), cameraNear, cameraFar, camera ).negate().toVar() : cameraFar;

	const halfTexel = vec2( 0.5 ).div( volume.tileSize ).toVar();
	const focalLength = vec2( cameraProjectionMatrix.element( 0 ).x, cameraProjectionMatrix.element( 1 ).y.negate() ).toVar();

	const regionUV = getRegionUV( volume, screenUV ).toVar();

	const sampleSlice = ( index, uv = regionUV ) => sampleTile( volume, sliceTexture, index, uv, halfTexel );
	const sampleOcclusion = ( index ) => sampleTile( volume, occlusionTexture, index, regionUV, halfTexel.mul( 4 ) );

	const getEnvironmentLight = createEnvironmentLight( builder, rayDirection );

	const color = vec3( 0 ).toVar();
	const transmittance = float( 1 ).toVar();

	const sliceThickness = volume.far.sub( volume.near ).div( slices ).toVar();
	const stepLength = sliceThickness.div( SLICE_STEPS ).toVar();

	const near = sampleSlice( float( 0 ) ).toVar();

	Loop( slices.toInt().sub( 1 ), ( { i } ) => {

		const index = float( i ).toVar();
		const far = sampleSlice( index.add( 1 ) ).toVar();

		If( near.x.add( near.z ).add( far.x ).add( far.z ).greaterThan( 4e-3 ).and( transmittance.greaterThan( MIN_TRANSMITTANCE ) ), () => {

			const sliceDistance = mix( volume.near, volume.far, index.add( 1 ).div( slices ) ).toVar();

			// the density falls off towards the outside, which gives the volume a normal

			let baseNormal, occlusion;

			if ( litMaterial !== null ) {

				const offset = focalLength.mul( 0.05 ).div( sliceDistance ).div( volume.region.zw ).toVar();
				const center = getSliceDensity( volume, near.x.add( far.x ).mul( 0.5 ) ).toVar();
				const right = getSliceDensity( volume, sampleSlice( index, regionUV.add( vec2( offset.x, 0 ) ) ).x.add( sampleSlice( index.add( 1 ), regionUV.add( vec2( offset.x, 0 ) ) ).x ).mul( 0.5 ) );
				const top = getSliceDensity( volume, sampleSlice( index, regionUV.add( vec2( 0, offset.y ) ) ).x.add( sampleSlice( index.add( 1 ), regionUV.add( vec2( 0, offset.y ) ) ).x ).mul( 0.5 ) );
				const front = getSliceDensity( volume, far.x ).sub( getSliceDensity( volume, near.x ) ).mul( float( 0.1 ).div( sliceThickness ) );

				baseNormal = cameraWorldMatrix.mul( vec4( center.sub( right ).mul( 2 ), center.sub( top ).mul( 2 ), front, 0 ) ).xyz.div( center.add( 0.3 ) ).toVar();
				occlusion = mix( sampleOcclusion( index ), sampleOcclusion( index.add( 1 ) ), 0.5 ).toVar();

			}

			// what is not lit, its shape is the same between two slices as it would average out otherwise

			const unlitShape = float( 0 ).toVar();
			const unlitEmission = vec3( 0 ).toVar();

			if ( unlitMaterial !== null ) {

				If( near.z.add( far.z ).greaterThan( 1e-3 ), () => {

					const position = cameraPosition.add( ray.mul( sliceDistance ) ).toVar();
					const density = getSliceDensity( volume, near.z.add( far.z ).mul( 0.5 ) );
					const value = saturate( near.w.add( far.w ).div( near.z.add( far.z ) ) ).toVar();

					const look = unlitMaterial.setupShape( { position, density, value } );
					const emission = unlitMaterial.setupEmission( { position, density, value: look.value } );

					unlitShape.assign( look.shape.mul( uniform( unlitMaterial.density ).onRenderUpdate( () => unlitMaterial.density ) ) );

					if ( emission !== null ) unlitEmission.assign( emission );

				} );

			}

			Loop( { start: 0, end: SLICE_STEPS, name: 'j' }, ( { j } ) => {

				const step = float( j ).add( 0.5 ).div( SLICE_STEPS ).toVar();
				const data = mix( near, far, step ).toVar();

				const viewDistance = mix( volume.near, volume.far, index.add( 0.5 ).add( step ).div( slices ) ).toVar();
				const position = cameraPosition.add( ray.mul( viewDistance ) ).toVar();

				// fade out in front of the scene instead of being cut by it

				const visibility = saturate( sceneDistance.sub( viewDistance ).div( 0.1 ) ).toVar();

				const unlit = data.z.div( SLICE_STEPS ).mul( unlitShape ).mul( visibility ).toVar();

				const lit = float( 0 ).toVar();
				const litRadiance = vec3( 0 ).toVar();

				if ( litMaterial !== null ) {

					const density = getSliceDensity( volume, data.x ).toVar();

					If( density.greaterThan( 0.02 ), () => {

						const value = data.y.div( max( data.x, 1e-4 ) ).toVar();
						const look = litMaterial.setupShape( { position, density, value } );

						const opacityScale = uniform( litMaterial.density ).onRenderUpdate( () => litMaterial.density );

						lit.assign( density.mul( look.shape ).mul( opacityScale ).mul( stepLength ).mul( visibility ) );

						If( lit.greaterThan( 1e-4 ), () => {

							// small details change the normal and shadow the volume

							const detailNormal = look.getRelief !== null ? baseNormal.add( look.getRelief() ) : baseNormal;

							const normal = normalize( detailNormal.sub( rayDirection.mul( 0.05 ) ) ).toVar();
							const ridge = ( look.ridge || float( 0 ) ).toVar();
							const localShadow = exp( density.mul( - 0.12 ).sub( ridge.mul( 0.8 ) ) ).toVar();
							const localDepth = density.mul( opacityScale ).mul( uniform( litMaterial.shadowIntensity ).onRenderUpdate( () => litMaterial.shadowIntensity ) ).mul( LOCAL_DEPTH ).toVar();

							const light = builder.context.lightingModel.getLight( { position, rayDirection, normal, density: density.mul( 0.3 ), ridge, localShadow, localDepth, occlusion }, builder );

							if ( getEnvironmentLight !== null ) light.addAssign( getEnvironmentLight( normal, density.mul( 0.3 ), localShadow ) );

							const inputs = { position, density, value: look.value };
							const emission = litMaterial.setupEmission( inputs );

							litRadiance.assign( light.mul( litMaterial.setupColor( inputs ) ) );

							if ( emission !== null ) litRadiance.addAssign( emission );

						} );

					} );

				}

				// composite front to back

				const extinction = lit.add( unlit ).add( 1e-5 ).toVar();
				const opacity = exp( extinction.negate() ).oneMinus().toVar();
				const radiance = litRadiance.mul( lit ).add( unlitEmission.mul( unlit ) ).div( extinction );

				color.addAssign( radiance.mul( opacity ).mul( transmittance ) );
				transmittance.mulAssign( opacity.oneMinus() );

			} );

		} );

		near.assign( far );

	} );

	// the rays end before the volume is fully opaque, the rest is spread so there is no visible edge

	const opacity = saturate( transmittance.oneMinus().div( 1 - MIN_TRANSMITTANCE ) ).toVar();

	return vec4( color.mul( opacity.div( max( transmittance.oneMinus(), 1e-5 ) ) ), opacity );

}

/**
 * Creates a function that returns the light of the environment scattered towards the camera.
 *
 * @private
 * @param {NodeBuilder} builder - The current node builder.
 * @param {Node<vec3>} rayDirection - The normalized view direction.
 * @return {?Function} The function or `null` if the scene has no environment.
 */
function createEnvironmentLight( builder, rayDirection ) {

	let environmentNode = builder.environmentNode;

	if ( ! environmentNode ) return null;

	if ( environmentNode.isTextureNode ) environmentNode = pmremTexture( environmentNode.value );

	const getRadiance = ( direction, roughness ) => isolate( environmentNode.context( {
		getUV: () => direction,
		getTextureLevel: () => float( roughness )
	} ) ).rgb.mul( materialEnvIntensity );

	// diffuse light from the six main directions, they are constant and only computed per vertex

	const sides = [ 1, - 1 ].map( ( sign ) => [ vec3( sign, 0, 0 ), vec3( 0, sign, 0 ), vec3( 0, 0, sign ) ].map( ( axis ) => varying( getRadiance( axis, 1 ) ) ) );

	// light that comes from behind

	const behind = getRadiance( rayDirection, 0.5 ).toVar();

	return ( normal, smoke, occlusion ) => {

		const weights = normal.mul( normal ).toVar();
		const positive = normal.greaterThan( vec3( 0 ) ).toVar();

		const diffuse = select( positive.x, sides[ 0 ][ 0 ], sides[ 1 ][ 0 ] ).mul( weights.x )
			.add( select( positive.y, sides[ 0 ][ 1 ], sides[ 1 ][ 1 ] ).mul( weights.y ) )
			.add( select( positive.z, sides[ 0 ][ 2 ], sides[ 1 ][ 2 ] ).mul( weights.z ) );

		// thin smoke transmits the light from behind, dense smoke only reflects the one around it

		return mix( diffuse.mul( mix( 0.55, 1, occlusion ) ), behind, exp( smoke.mul( - 0.7 ) ).mul( 0.6 ) );

	};

}

/**
 * Discards the fragments that would end up in a neighbor tile.
 *
 * @private
 */
function discardOutsideTile() {

	If( _vTile.lessThan( vec2( 0 ) ).any().or( _vTile.greaterThan( vec2( 1 ) ).any() ), () => {

		Discard();

	} );

}

/**
 * Returns the uv of the quads, the origin is at the top left.
 *
 * @private
 * @return {Node<vec2>} The uv.
 */
function getQuadUV() {

	return positionGeometry.xy.mul( vec2( 0.5, - 0.5 ) ).add( 0.5 );

}

/**
 * Converts the uv of a tile into the uv of all tiles.
 *
 * @private
 * @param {Node<vec2>} uv - The uv inside of the tile.
 * @param {Node<float>} index - The index of the tile.
 * @param {Node<vec2>} grid - The number of columns and rows.
 * @return {Node<vec2>} The uv.
 */
function getTileUV( uv, index, grid ) {

	return vec2( index.mod( grid.x ), floor( index.add( 0.5 ).div( grid.x ) ) ).add( uv ).div( grid );

}

/**
 * Converts a uv inside of a part of an atlas into the clip space position of the atlas.
 *
 * @private
 * @param {Node<vec4>} rect - The part of the atlas, xy: offset, zw: size.
 * @param {Node<vec2>} uv - The uv.
 * @return {Node<vec4>} The clip space position.
 */
function getAtlasPosition( rect, uv ) {

	const atlas = rect.xy.add( uv.mul( rect.zw ) ).toVar();

	return vec4( atlas.x.mul( 2 ).sub( 1 ), atlas.y.mul( - 2 ).add( 1 ), 0, 1 );

}

/**
 * Converts a uv inside of the light planes of a volume into the clip space position of the atlas.
 *
 * @private
 * @param {Volume} volume - The volume.
 * @param {Node<vec2>} uv - The uv.
 * @return {Node<vec4>} The clip space position.
 */
function getLightPosition( volume, uv ) {

	const grid = volume.pass._lightGrid;

	return getAtlasPosition( vec4( volume.lightTile.xy, 1, 1 ).div( grid ).toVar(), uv );

}

/**
 * Samples the slice of a volume.
 *
 * @private
 * @param {Volume} volume - The volume.
 * @param {TextureNode} atlas - The atlas.
 * @param {Node<float>} index - The index of the slice.
 * @param {Node<vec2>} uv - The uv inside of the tile.
 * @param {Node<vec2>} halfTexel - The size of half a texel in the tile.
 * @return {Node<vec4>} The sample.
 */
function sampleTile( volume, atlas, index, uv, halfTexel ) {

	const tileUV = getTileUV( uv.clamp( halfTexel, halfTexel.oneMinus() ), index, vec2( COLUMNS, volume.rows ) );

	return atlas.sample( volume.sliceRect.xy.add( tileUV.mul( volume.sliceRect.zw ) ) ).level( 0 );

}

/**
 * Converts the optical depth of the volume in a slice into its density per world unit.
 *
 * @private
 * @param {Volume} volume - The volume.
 * @param {Node<float>} opticalDepth - The optical depth.
 * @return {Node<float>} The density.
 */
function getSliceDensity( volume, opticalDepth ) {

	const density = max( opticalDepth.sub( 1e-3 ), 0 ).mul( volume.slices ).div( volume.far.sub( volume.near ) ).toVar();

	// many points in the same place would hide every detail, so the density is compressed

	return density.div( density.mul( 0.2 ).add( 1 ) );

}

/**
 * Converts a screen uv to the uv inside of the part of the screen that is covered by the volume.
 *
 * @private
 * @param {Volume} volume - The volume.
 * @param {Node<vec2>} uv - The screen uv.
 * @return {Node<vec2>} The uv in the region.
 */
function getRegionUV( volume, uv ) {

	return uv.sub( volume.region.xy ).div( volume.region.zw );

}

/**
 * Returns the direction of the ray through a pixel in view space with a view distance of 1.
 *
 * @private
 * @param {Node<vec2>} uv - The screen uv.
 * @return {Node<vec3>} The direction.
 */
function getViewRay( uv ) {

	const target = cameraProjectionMatrixInverse.mul( vec4( uv.mul( vec2( 2, - 2 ) ).add( vec2( - 1, 1 ) ), 0.5, 1 ) ).toVar();

	return target.xyz.div( target.z.negate() );

}

/**
 * Creates a render target that is shared by the volumes.
 *
 * @private
 * @param {string} name - The name.
 * @return {RenderTarget} The render target.
 */
function createAtlas( name ) {

	const renderTarget = new RenderTarget( 1, 1, { type: HalfFloatType, depthBuffer: false } );
	renderTarget.texture.name = `VolumetricParticles.${ name }`;

	return renderTarget;

}

/**
 * Creates a scene that is only rendered by the pass.
 *
 * @private
 * @param {string} name - The name.
 * @return {Scene} The scene.
 */
function createScene( name ) {

	const scene = new Scene();
	scene.name = `Volumetric Particles / ${ name }`;

	return scene;

}

/**
 * Creates a material for points that are added up in a render target.
 *
 * @private
 * @param {Function} setupVertex - Returns the position.
 * @param {Function} setupFragment - Returns the color.
 * @return {NodeMaterial} The material.
 */
function createPointMaterial( setupVertex, setupFragment ) {

	const material = createQuadMaterial( setupVertex, setupFragment );
	material.transparent = true;
	material.blending = CustomBlending;
	material.blendEquation = AddEquation;
	material.blendSrc = OneFactor;
	material.blendDst = OneFactor;

	return material;

}

/**
 * Creates a material that overwrites a part of a render target.
 *
 * @private
 * @param {Function} setupVertex - Returns the position.
 * @param {Function} setupFragment - Returns the color.
 * @return {NodeMaterial} The material.
 */
function createQuadMaterial( setupVertex, setupFragment ) {

	const material = new NodeMaterial();
	material.depthTest = false;
	material.depthWrite = false;
	material.blending = NoBlending;
	material.vertexNode = Fn( setupVertex )();
	material.fragmentNode = Fn( setupFragment )();

	return material;

}

/**
 * Adds a mesh to a scene of the pass.
 *
 * @private
 * @param {Object3D} parent - The scene.
 * @param {BufferGeometry} geometry - The geometry.
 * @param {NodeMaterial} material - The material.
 * @return {Mesh} The mesh.
 */
function addMesh( parent, geometry, material ) {

	const mesh = new Mesh( geometry, material );
	mesh.frustumCulled = false;
	mesh.layers.enableAll(); // the camera can be limited to a layer

	parent.add( mesh );

	return mesh;

}

/**
 * Adds the points of the particles to a scene of the pass.
 *
 * @private
 * @param {Object3D} parent - The scene.
 * @param {BufferGeometry} geometry - The geometry of a point.
 * @param {Particles} particles - The particles.
 * @param {NodeMaterial} material - The material.
 * @return {Mesh} The points.
 */
function addPoints( parent, geometry, particles, material ) {

	const mesh = addMesh( parent, geometry, material );
	mesh.count = particles.maxCount;

	return mesh;

}

/**
 * Creates copies of a quad. The z coordinate is the index of the copy.
 *
 * @private
 * @param {number} copies - The number of copies.
 * @return {BufferGeometry} The geometry.
 */
function createPointGeometry( copies ) {

	const positions = [];
	const indices = [];

	for ( let i = 0; i < copies; i ++ ) {

		const offset = i * 4;

		positions.push( - 1, - 1, i, 1, - 1, i, 1, 1, i, - 1, 1, i );
		indices.push( offset, offset + 1, offset + 2, offset, offset + 2, offset + 3 );

	}

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );
	geometry.setIndex( indices );

	return geometry;

}

/**
 * Computes the part of the screen that is covered by a sphere.
 *
 * @private
 * @param {Vector4} region - The offset and the size of the region in screen uv, it is empty if the sphere is not visible.
 * @param {Vector3} center - The center of the sphere in view space.
 * @param {number} radius - The radius of the sphere.
 * @param {PerspectiveCamera} camera - The camera.
 * @return {boolean} Whether the sphere is visible.
 */
function updateRegion( region, center, radius, camera ) {

	const { elements } = camera.projectionMatrix;

	const limit = 1 + REGION_MARGIN; // in normalized device coordinates

	let left = - limit, right = limit, bottom = - limit, top = limit;

	if ( - center.z > radius + camera.near ) {

		// the two planes through the camera that touch the sphere, for each axis

		const halfX = Math.asin( radius / Math.hypot( center.x, center.z ) ), angleX = Math.atan2( center.x, - center.z );
		const halfY = Math.asin( radius / Math.hypot( center.y, center.z ) ), angleY = Math.atan2( center.y, - center.z );

		left = Math.max( Math.tan( angleX - halfX ) * elements[ 0 ] - elements[ 8 ], left );
		right = Math.min( Math.tan( angleX + halfX ) * elements[ 0 ] - elements[ 8 ], right );
		bottom = Math.max( Math.tan( angleY - halfY ) * elements[ 5 ] - elements[ 9 ], bottom );
		top = Math.min( Math.tan( angleY + halfY ) * elements[ 5 ] - elements[ 9 ], top );

	}

	if ( center.z > radius || left >= 1 || right <= - 1 || bottom >= 1 || top <= - 1 ) {

		region.set( 0, 0, 0, 0 );

		return false;

	}

	region.set( left * 0.5 + 0.5, 0.5 - top * 0.5, ( right - left ) * 0.5, ( top - bottom ) * 0.5 );

	return true;

}

/**
 * Returns the number of particles that can be alive at the same time.
 *
 * @private
 * @param {VolumetricParticles} object - The particles.
 * @return {number} The number of particles.
 */
function getCount( { count, maxCount } ) {

	return MathUtils.clamp( Math.ceil( count ), 1, maxCount );

}

/**
 * Returns the direction of a light that has a target.
 *
 * @private
 * @param {Light} light - The light.
 * @param {Vector3} target - The vector the result is written to.
 * @return {Vector3} The normalized direction.
 */
function getLightDirection( light, target ) {

	light.target.updateWorldMatrix( true, false );

	return target.setFromMatrixPosition( light.target.matrixWorld ).sub( _position.setFromMatrixPosition( light.matrixWorld ) ).normalize();

}

/**
 * Returns how much light reaches the volume, to compare the lights with each other.
 *
 * @private
 * @param {Light} light - The light.
 * @param {Sphere} bounds - The bounds of the volume in world space.
 * @return {number} The irradiance.
 */
function getIrradiance( light, bounds ) {

	const irradiance = Math.max( light.color.r, light.color.g, light.color.b ) * light.intensity;

	if ( light.isDirectionalLight === true ) return irradiance;

	const position = _lightPosition.setFromMatrixPosition( light.matrixWorld );

	if ( light.isSpotLight === true ) {

		light.target.updateWorldMatrix( true, false );

		_center.setFromMatrixPosition( light.target.matrixWorld ).sub( position );

		if ( isInCone( bounds, position, _center, light.angle ) === false ) return 0;

	}

	const distance = position.distanceTo( bounds.center );

	if ( light.distance > 0 && distance > light.distance + bounds.radius ) return 0;

	return irradiance / Math.max( distance * distance, 0.01 );

}

/**
 * Returns whether a sphere touches the cone of a light.
 *
 * @private
 * @param {Sphere} sphere - The sphere.
 * @param {Vector3} position - The position of the light.
 * @param {Vector3} direction - The direction of the light.
 * @param {number} angle - The angle of the cone.
 * @return {boolean} Whether the sphere touches the cone.
 */
function isInCone( { center, radius }, position, direction, angle ) {

	const distance = _toCenter.subVectors( center, position ).length();

	return distance <= radius || _toCenter.angleTo( direction ) - Math.asin( radius / distance ) < angle;

}

/**
 * Returns whether a part of the volume is outside of the region.
 *
 * @private
 * @param {Vector4} region - The region.
 * @return {boolean} Whether the region is cut off.
 */
function isRegionClipped( { x, y, z, w } ) {

	const min = - REGION_MARGIN / 2 + 1e-4;
	const max = 1 + REGION_MARGIN / 2 - 1e-4;

	return x < min || y < min || x + z > max || y + w > max;

}

/**
 * Returns the size of a texture or a part of it. It changes in steps, so the textures are not allocated again whenever the
 * camera moves.
 *
 * @private
 * @param {number} size - The ideal size.
 * @param {number} currentSize - The current size.
 * @param {number} step - The size of a step.
 * @return {number} The size, a multiple of the step.
 */
function getSize( size, currentSize, step ) {

	const newSize = Math.ceil( size / step ) * step;

	return newSize > currentSize || newSize < currentSize * 0.7 ? newSize : currentSize;

}

export default VolumetricParticlesPassNode;

/**
 * TSL function for creating a volumetric particles pass node.
 *
 * @tsl
 * @function
 * @param {Scene} scene - The scene with the particles.
 * @param {Camera} camera - The camera to render the scene with.
 * @return {VolumetricParticlesPassNode}
 */
export const volumetricParticlesPass = ( scene, camera ) => new VolumetricParticlesPassNode( scene, camera );
