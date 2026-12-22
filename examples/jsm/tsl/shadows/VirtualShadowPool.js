import { AlwaysDepth, ArrayCamera, BufferGeometry, Camera, DepthTexture, Float32BufferAttribute, FloatType, Matrix4, Mesh, NodeMaterial, DataArrayTexture, NearestFilter, LinearFilter, QuadMesh, RedIntegerFormat, RGBAIntegerFormat, UnsignedIntType, RendererUtils, RenderTarget, Sphere, Vector2, Vector4, warnOnce } from 'three/webgpu';
import { cameraIndex, cameraProjectionMatrix, dot, float, Fn, If, ivec2, positionGeometry, positionView, projectionDepth, renderGroup, screenCoordinate, uvec4, textureLoad, textureSize, uint, uniform, uniformArray, unpackRGBToNormal, vec2, vec4 } from 'three/tsl';

const { resetRendererAndSceneState, restoreRendererAndSceneState } = RendererUtils;

const PAGE_SIZE = 128; // texels of an atlas tile, including the border
const PAGE_BORDER = 4; // lets the filters read across the edge of a page
const PAGE_CONTENT = PAGE_SIZE - 2 * PAGE_BORDER;
const LEVEL_PAGES = 128; // pages along one axis of a level
const LEVEL_SLOTS = LEVEL_PAGES * LEVEL_PAGES;
const LEVEL_WORDS = LEVEL_SLOTS / 32;

// The marked pixels cycle through the cells of an 8 x 8 grid.
const MARK_STRIDE = 8;
const MARK_LIFETIME = 32; // cover a full TAAU jitter cycle when marking every frame

// Pages with moving casters keep the depth of the static casters, so only the moving ones are redrawn.
const STATIC_PAGES_PER_AXIS = 16;
const MOVING_FRAMES = 30; // frames without movement until a caster is static

// the casters that are drawn into a page
const ALL_CASTERS = 0;
const STATIC_CASTERS = 1;
const MOVING_CASTERS = 2;

const _drawingBufferSize = /*@__PURE__*/ new Vector2();

// the pages always store the projected depth, also with a logarithmic depth buffer

const _pageDepth = /*@__PURE__*/ Fn( () => {

	const position = cameraProjectionMatrix.mul( vec4( positionView, 1 ) ).toConst();

	return position.z.div( position.w );

} )();

const compareLastUsed = ( a, b ) => b.lastUsed - a.lastUsed || b.index - a.index;

let _rendererState, _markState;

/**
 * The memory of virtual shadow maps: one depth atlas with pages of 128 x 128 texels that is shared by all lights,
 * and the page table that maps the virtual pages of the lights to it.
 *
 * A fragment pass marks the pages that are visible in a pre-pass and face the light. New pages and pages whose shadow casters
 * have moved are rendered, all other pages are reused. Casters are treated as static until they move, pages with
 * moving casters only redraw those. The marks are read back, so new pages arrive a few frames
 * later and coarser pages are sampled until then.
 *
 * See {@link VirtualShadowNode} for the usage.
 *
 * ```js
 * const prePass = pass( scene, camera );
 * prePass.transparent = false;
 * prePass.lighting = new THREE.Lighting();
 * prePass.lighting.enabled = false; // the shadows are updated after the pre-pass
 * prePass.setMRT( mrt( { output: packNormalToRGB( negateOnBackSide( normalViewGeometry ) ) } ) );
 *
 * const pool = new VirtualShadowPool( prePass );
 * ```
 *
 * @three_import import { VirtualShadowPool } from 'three/addons/tsl/shadows/VirtualShadowPool.js';
 */
class VirtualShadowPool {

	/**
	 * Constructs a new pool.
	 *
	 * @param {PassNode} prePass - A pre-pass without multisampling and lighting that stores the packed view space normals of the geometry in its output.
	 * @param {Object} [options] - The configuration.
	 * @param {number} [options.pagesPerAxis=32] - The number of pages along one axis of the atlas. The atlas has 128 texels per page and is reduced to the maximum texture size of the device.
	 * @param {number} [options.maxLevels=64] - The maximum number of levels of all lights. Directional lights use 9 levels by default, spot lights 8.
	 * @param {number} [options.maxPagesPerFrame=128] - The maximum number of pages that are rendered per frame.
	 */
	constructor( prePass, { pagesPerAxis = 32, maxLevels = 64, maxPagesPerFrame = 128 } = {} ) {

		/**
		 * The pre-pass with the depth and the normals of the visible surfaces.
		 *
		 * @type {PassNode}
		 */
		this.prePass = prePass;

		/**
		 * The number of pages along one axis of the atlas.
		 *
		 * @type {number}
		 */
		this.pagesPerAxis = pagesPerAxis;

		/**
		 * The number of pages of the atlas that are in use at most.
		 *
		 * @type {number}
		 */
		this.capacity = pagesPerAxis * pagesPerAxis;

		/**
		 * Added to the level of all lights. Each step halves the resolution.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.resolutionBias = 0;

		/**
		 * Whether the visible pages are determined every frame. If `false`, the current pages are kept.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.autoMark = true;

		/**
		 * Whether pages are reused across frames. If `false`, all pages in use are rendered every frame.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.cache = true;

		/**
		 * The number of pages of the last update: visible, rendered, reused and allocated ones. `bias` is the
		 * resolution bias that makes the visible pages fit into the atlas.
		 *
		 * @type {{requested: number, rendered: number, cached: number, allocated: number, bias: number}}
		 */
		this.stats = { requested: 0, rendered: 0, cached: 0, allocated: 0, bias: 0 };

		/**
		 * The pages of the atlas.
		 *
		 * @type {Array<VirtualShadowPool~Page>}
		 */
		this.pages = [];

		for ( let i = 0; i < this.capacity; i ++ ) {

			this.pages.push( { index: i, shadowNode: null, level: 0, x: 0, y: 0, slot: 0, lastUsed: - 1, lastRequested: - 1, valid: false, dirty: false, dirtyFrame: 0, movingFrame: - 1, staticIndex: - 1, isStaticValid: false } );

		}

		/**
		 * The number of page updates.
		 *
		 * @type {number}
		 */
		this.frame = 0;

		const size = pagesPerAxis * PAGE_SIZE;

		/**
		 * The render target of the atlas.
		 *
		 * @type {RenderTarget}
		 */
		this.renderTarget = new RenderTarget( size, size, { count: 0 } );
		this.renderTarget.depthTexture = new DepthTexture( size, size, FloatType );
		this.renderTarget.depthTexture.name = 'Virtual Shadow / Pages';
		this.renderTarget.depthTexture.minFilter = this.renderTarget.depthTexture.magFilter = LinearFilter;

		const staticSize = STATIC_PAGES_PER_AXIS * PAGE_SIZE;

		this._staticTarget = new RenderTarget( staticSize, staticSize, { count: 0 } );
		this._staticTarget.depthTexture = new DepthTexture( staticSize, staticSize, FloatType );
		this._staticTarget.depthTexture.name = 'Virtual Shadow / Static Pages';
		this._staticPages = new Array( STATIC_PAGES_PER_AXIS * STATIC_PAGES_PER_AXIS ).fill( null );

		/**
		 * The page table. An entry holds the tile coordinates (2 x 8 bits) and, in the sign bit, whether the page
		 * can be sampled.
		 *
		 * @type {StorageBufferAttribute}
		 */
		this.table = new DataArrayTexture( new Uint32Array( maxLevels * LEVEL_SLOTS ), LEVEL_PAGES, LEVEL_PAGES, maxLevels );
		this.table.format = RedIntegerFormat;
		this.table.type = UnsignedIntType;
		this.table.needsUpdate = true;

		/**
		 * The dot product with a world position is the size of a pixel at the position in world units.
		 *
		 * @type {UniformNode<vec4>}
		 */
		this.pixelPlane = uniform( new Vector4() ).setGroup( renderGroup );

		this._slotToPage = new Int16Array( maxLevels * LEVEL_SLOTS ).fill( - 1 );
		this._shadowNodes = [];

		// the owner of each level, and the owner and origin when the pages were last marked

		this._levels = [];

		for ( let i = 0; i < maxLevels; i ++ ) this._levels.push( { shadowNode: null, markedNode: null, x: 0, y: 0 } );

		this._frameId = - 1;

		// marking

		this._marks = new Uint32Array( maxLevels * LEVEL_WORDS );
		this._feedback = new RenderTarget( 1, 1, { format: RGBAIntegerFormat, type: UnsignedIntType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false } );
		this._feedbackMesh = null;
		this._markTime = uniform( 0, 'uint' );
		this._readbackPending = false;
		this._readbackReady = false;
		this._markNodes = null;
		this._markCount = 0;
		this._lastBiasChange = 0;
		this._freePages = [];
		this._hasFreePages = false;
		this._dispatchSize = [ 1, 1, 1 ];

		this._onReadback = ( slots ) => {

			this._marks.fill( 0 );

			for ( let i = 0; i < slots.length; i ++ ) {

				const slot = slots[ i ] - 1;

				if ( slot >= 0 ) this._marks[ slot >>> 5 ] |= 1 << ( slot & 31 );

			}

			this._readbackPending = false;
			this._readbackReady = true;

		};

		this._clipToWorld = uniform( new Matrix4() );
		this._viewToWorld = uniform( new Matrix4() );
		this._cameraNear = uniform( 0 );
		this._cameraFar = uniform( 0 );
		this._markOffset = uniform( new Vector2() );

		// rendering

		this._casters = new Map();
		this._casterTime = 0;
		this._updateCaster = this._onUpdateCaster.bind( this );
		this._removeCaster = this._onRemoveCaster.bind( this );
		this._renderQueue = [];
		this._staticQueue = [];
		this._casterTypes = new Uint8Array( maxPagesPerFrame );
		this._layerMasks = new Int32Array( maxPagesPerFrame );
		this._shadowRenderObjectFunction = null;
		this._renderObjectFunction = this._renderObject.bind( this );
		this._compareQueue = this._compareRenderOrder.bind( this );
		this._cameraCount = 0;

		const cameras = [];
		const sources = []; // xy: the origin of the page in the static pages, z: whether it is used

		for ( let i = 0; i < maxPagesPerFrame; i ++ ) {

			const camera = new Camera();
			camera.viewport = new Vector4( 0, 0, PAGE_SIZE, PAGE_SIZE );
			cameras.push( camera );
			sources.push( new Vector4() );

		}

		this._camera = new ArrayCamera( cameras );
		this._camera.perCameraFrustumCulled = true; // the pages do not overlap
		this._sources = uniformArray( sources, 'ivec4' );

		// a triangle that covers the viewport of each page

		const geometry = new BufferGeometry().setAttribute( 'position', new Float32BufferAttribute( [ - 1, - 1, 0, 3, - 1, 0, - 1, 3, 0 ], 3 ) );

		const createMesh = ( name, depthNode ) => {

			const material = new NodeMaterial();
			material.name = name;
			material.depthFunc = AlwaysDepth;
			material.vertexNode = vec4( positionGeometry.xy, 0, 1 );
			material.depthNode = depthNode;

			const mesh = new Mesh( geometry, material );
			mesh.frustumCulled = false;
			mesh.layers.enableAll();

			return mesh;

		};

		const farDepth = Fn( ( { renderer } ) => float( renderer.reversedDepthBuffer ? 0 : 1 ) )();

		// the index must be used, the backend expects it when rendering with an array camera

		this._clearMesh = createMesh( 'Virtual Shadow / Clear', farDepth.add( float( cameraIndex ).mul( 0 ) ) );

		this._copyMesh = createMesh( 'Virtual Shadow / Copy', Fn( () => {

			const source = this._sources.element( cameraIndex ).toConst();
			const depth = farDepth.toVar();

			If( source.z.notEqual( 0 ), () => {

				const texel = ivec2( screenCoordinate.xy ).bitAnd( ivec2( PAGE_SIZE - 1 ) );
				depth.assign( textureLoad( this._staticTarget.depthTexture, source.xy.add( texel ) ).r );

			} );

			return depth;

		} )() );

	}

	/**
	 * Reduces the atlas to the maximum texture size of the device. Called by the shadow nodes before the pool is used.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 */
	setup( renderer ) {

		const { device, gl } = renderer.backend;
		const maxSize = device ? device.limits.maxTextureDimension2D : gl.getParameter( gl.MAX_TEXTURE_SIZE );
		const pagesPerAxis = Math.floor( maxSize / PAGE_SIZE );

		if ( this.pagesPerAxis <= pagesPerAxis ) return;

		this.pagesPerAxis = pagesPerAxis;
		this.pages.length = pagesPerAxis * pagesPerAxis;
		this.capacity = Math.min( this.capacity, this.pages.length );
		this.renderTarget.setSize( pagesPerAxis * PAGE_SIZE, pagesPerAxis * PAGE_SIZE );

	}

	/**
	 * Adds a light to the pool.
	 *
	 * @param {VirtualShadowNode} shadowNode - The shadow node of the light.
	 * @return {number} The index of the first level of the light, or `-1` if there are not enough levels left.
	 */
	add( shadowNode ) {

		const levels = this._levels;

		// the first gap that is large enough

		let base = 0;

		for ( let i = 0; i < levels.length && i - base < shadowNode.levels; i ++ ) {

			if ( levels[ i ].shadowNode !== null ) base = i + 1;

		}

		if ( base + shadowNode.levels > levels.length ) {

			warnOnce( 'VirtualShadowPool: Too many lights, increase `maxLevels`.' );

			return - 1;

		}

		for ( let i = 0; i < shadowNode.levels; i ++ ) levels[ base + i ].shadowNode = shadowNode;

		this._shadowNodes.push( shadowNode );
		this._disposeMarkNodes();

		return base;

	}

	/**
	 * Removes a light from the pool and frees its pages and levels.
	 *
	 * @param {VirtualShadowNode} shadowNode - The shadow node of the light.
	 */
	remove( shadowNode ) {

		for ( const page of shadowNode.pages ) this._free( page );

		for ( const entry of this._levels ) {

			if ( entry.shadowNode === shadowNode ) entry.shadowNode = entry.markedNode = null;

		}

		this._shadowNodes.splice( this._shadowNodes.indexOf( shadowNode ), 1 );
		this._disposeMarkNodes();

	}

	/**
	 * Marks the pages that are covered by the given sphere as outdated. Moved objects are detected automatically,
	 * as well as changes of their geometry, instances and material version. This is only required for other changes
	 * like animated vertex nodes or the visibility of batched instances.
	 *
	 * @param {Sphere} sphere - The bounding sphere in world space.
	 */
	invalidate( sphere ) {

		this._invalidate( sphere, true );

	}

	_invalidate( sphere, isStatic ) {

		for ( const shadowNode of this._shadowNodes ) {

			const { minX, maxX, minY, maxY } = shadowNode.getPageBounds( sphere );

			for ( const page of shadowNode.pages ) {

				const size = 2 ** page.level;

				if ( page.x * size <= maxX && ( page.x + 1 ) * size >= minX && page.y * size <= maxY && ( page.y + 1 ) * size >= minY ) {

					if ( page.dirty === false ) page.dirtyFrame = this.frame;

					page.dirty = true;

					if ( isStatic ) page.isStaticValid = false;
					else page.movingFrame = this.frame;

				}

			}

		}

	}

	/**
	 * Updates the pages. It is called by all shadow nodes of the pool but only runs once per frame.
	 *
	 * @param {NodeFrame} frame - A reference to the current node frame.
	 * @param {VirtualShadowNode} shadowNode - The calling shadow node.
	 */
	update( frame, shadowNode ) {

		if ( this._frameId === frame.frameId ) return;

		const { renderer, scene } = frame;
		const { camera } = this.prePass;

		this._frameId = frame.frameId;
		this.frame ++;

		this._updateCamera( renderer, camera );

		for ( const shadowNode of this._shadowNodes ) this._updateShadowNode( shadowNode, renderer, camera );

		this._updateCasters( scene );

		if ( this._readbackReady ) this._allocate();

		this._mark( frame );

		this._render( renderer, scene, shadowNode );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		this.renderTarget.dispose();
		this._staticTarget.dispose();
		this._clearMesh.geometry.dispose();
		this._clearMesh.material.dispose();
		this._copyMesh.material.dispose();
		this.table.dispose();
		this._feedback.dispose();
		this._disposeMarkNodes();

	}

	_disposeMarkNodes() {

		if ( this._feedbackMesh !== null ) this._feedbackMesh.material.dispose();

		this._feedbackMesh = null;

	}

	_updateCamera( renderer, camera ) {

		const projection = camera.projectionMatrix.elements;
		const view = camera.matrixWorldInverse.elements;

		// clip space w of a world position, scaled to the height of an output pixel since the pass can be upscaled

		const renderTarget = renderer.getRenderTarget();
		const outputHeight = renderer.getDrawingBufferSize( _drawingBufferSize ).height;
		const height = renderTarget !== null ? Math.max( renderTarget.height, outputHeight ) : outputHeight;
		const z = projection[ 11 ];

		this.pixelPlane.value
			.set( view[ 2 ] * z, view[ 6 ] * z, view[ 10 ] * z, view[ 14 ] * z + projection[ 15 ] )
			.multiplyScalar( 2 / ( projection[ 5 ] * height ) );

		this._clipToWorld.value.multiplyMatrices( camera.matrixWorld, camera.projectionMatrixInverse );
		this._viewToWorld.value.copy( camera.matrixWorld );
		this._cameraNear.value = camera.near;
		this._cameraFar.value = camera.far;

	}

	_updateShadowNode( shadowNode, renderer, camera ) {

		shadowNode.updateProjection( renderer, camera );

		const { hasMoved, hasScrolled } = shadowNode;

		if ( hasMoved === false && hasScrolled === false ) return;

		for ( const page of shadowNode.pages ) {

			if ( shadowNode.hasPage( page.level, page.x, page.y ) === false ) {

				this._free( page );

			} else if ( hasMoved ) {

				page.valid = false;
				page.dirty = true;
				this._freeStatic( page );
				this._updateEntry( page );

			}

		}

	}

	_updateCasters( scene ) {

		this._casterTime ++;

		scene.traverseVisible( this._updateCaster );
		this._casters.forEach( this._removeCaster );

	}

	_onUpdateCaster( object ) {

		const { geometry, material } = object;

		if ( object.castShadow !== true || geometry === undefined || material.visible === false ) return;

		let caster = this._casters.get( object );

		if ( caster === undefined ) {

			caster = { matrix: new Matrix4(), sphere: new Sphere(), geometry: null, version: - 1, material: null, materialVersion: - 1, instanceVersion: - 1, instanceCount: - 1, time: 0, isMoving: false, movingFrame: 0 };
			this._casters.set( object, caster );

		}

		caster.time = this._casterTime;

		const isDeforming = object.isSkinnedMesh === true || object.morphTargetInfluences !== undefined;
		const version = geometry.attributes.position.version;

		let instanceVersion = 0;
		let instanceCount = 0;

		if ( object.isInstancedMesh ) {

			instanceVersion = object.instanceMatrix.version;
			instanceCount = object.count;

		} else if ( object.isBatchedMesh ) {

			instanceVersion = object._matricesTexture.version;
			instanceCount = object.instanceCount;

		}

		const isNew = caster.geometry === null;
		const haveInstancesChanged = isNew === false && ( caster.instanceVersion !== instanceVersion || caster.instanceCount !== instanceCount );

		if ( isNew || isDeforming || haveInstancesChanged || caster.geometry !== geometry || caster.version !== version || caster.material !== material || caster.materialVersion !== material.version || caster.matrix.equals( object.matrixWorld ) === false ) {

			// redraw both the old and the new location

			if ( isNew === false ) {

				this._invalidate( caster.sphere, caster.isMoving === false );

				caster.isMoving = true;
				caster.movingFrame = this.frame;

			}

			caster.matrix.copy( object.matrixWorld );
			caster.geometry = geometry;
			caster.version = version;
			caster.material = material;
			caster.materialVersion = material.version;
			caster.instanceVersion = instanceVersion;
			caster.instanceCount = instanceCount;

			const target = object.boundingSphere !== undefined ? object : geometry;
			if ( target.boundingSphere === null || haveInstancesChanged ) target.computeBoundingSphere();

			caster.sphere.copy( target.boundingSphere ).applyMatrix4( object.matrixWorld );

			this._invalidate( caster.sphere, caster.isMoving === false );

		} else if ( caster.isMoving && this.frame - caster.movingFrame > MOVING_FRAMES ) {

			caster.isMoving = false;
			this._invalidate( caster.sphere, true );

		}

	}

	_onRemoveCaster( caster, object ) {

		if ( caster.time === this._casterTime ) return;

		this._invalidate( caster.sphere, caster.isMoving === false );
		this._casters.delete( object );

	}

	// Marks the visible pages of every 64th pixel and requests the result.

	_mark( frame ) {

		if ( this._readbackPending || this.autoMark === false ) return;

		if ( this._feedbackMesh === null ) this._feedbackMesh = new QuadMesh( this._createMarkMaterial() );

		// the pre-pass is only required in frames that mark pages

		const { renderer } = frame;

		frame.updateBeforeNode( this.prePass );

		const { width, height } = this.prePass.renderTarget;

		const cell = ( this._markCount * 7 ) % ( MARK_STRIDE * MARK_STRIDE );
		this._markOffset.value.set( cell % MARK_STRIDE, Math.floor( cell / MARK_STRIDE ) );

		this._markTime.value = this._markCount;

		const feedback = this._feedback;
		feedback.setSize( Math.ceil( width / MARK_STRIDE ), Math.ceil( height / MARK_STRIDE ) );

		_markState = RendererUtils.resetRendererState( renderer, _markState );
		renderer.setRenderTarget( feedback );
		renderer.autoClear = false;
		this._feedbackMesh.render( renderer );
		RendererUtils.restoreRendererState( renderer, _markState );

		// the levels can scroll until the result arrives

		const levels = this._levels;

		for ( let i = 0; i < levels.length; i ++ ) {

			const entry = levels[ i ];
			const { shadowNode } = entry;

			entry.markedNode = shadowNode;

			if ( shadowNode === null ) continue;

			const { x, y } = shadowNode.origins[ i - shadowNode.baseLevel ];

			entry.x = x;
			entry.y = y;

		}

		this._readbackPending = true;

		renderer.readRenderTargetPixelsAsync( feedback, 0, 0, feedback.width, feedback.height ).then( this._onReadback );

	}

	_createMarkMaterial() {

		const material = new NodeMaterial();
		material.name = 'Virtual Shadow / Mark Pages';

		// each pixel requests the pages of up to four lights

		material.fragmentNode = Fn( ( { renderer } ) => {

			const result = uvec4( 0 ).toVar();
			const cell = screenCoordinate.xy.floor().toConst();
			const depthNode = this.prePass.getTextureNode( 'depth' );
			const size = vec2( textureSize( depthNode ) ).toConst();
			const pixel = cell.mul( MARK_STRIDE ).add( this._markOffset ).toConst();
			const depth = depthNode.load( ivec2( pixel ) ).r.toConst();

			const isBackground = renderer.reversedDepthBuffer ? depth.lessThanEqual( 0 ) : depth.greaterThanEqual( 1 );

			If( pixel.x.lessThan( size.x ).and( pixel.y.lessThan( size.y ) ).and( isBackground.not() ), () => {

				let clipDepth = this.prePass.camera.isPerspectiveCamera ? projectionDepth( depth, this._cameraNear, this._cameraFar ) : depth;
				if ( renderer.backend.isWebGLBackend && ! renderer.reversedDepthBuffer ) clipDepth = clipDepth.mul( 2 ).sub( 1 );
				const uv = pixel.add( 0.5 ).div( size );
				const position = this._clipToWorld.mul( vec4( uv.x.mul( 2 ).sub( 1 ), uv.y.mul( - 2 ).add( 1 ), clipDepth, 1 ) ).toConst();
				const worldPosition = position.xyz.div( position.w ).toConst();
				const pixelSize = dot( this.pixelPlane, vec4( worldPosition, 1 ) ).toConst();

				const viewNormal = unpackRGBToNormal( this.prePass.getTextureNode().load( ivec2( pixel ) ).xyz );
				const normal = this._viewToWorld.mul( vec4( viewNormal, 0 ) ).xyz.toConst();

				const count = this._shadowNodes.length;
				const first = uint( cell.x ).add( uint( cell.y ).mul( 2 ) ).add( this._markTime ).mod( uint( count ) ).toConst();

				this._shadowNodes.forEach( ( shadowNode, i ) => {

					const channel = first.add( uint( i ) ).mod( uint( count ) ).toConst();

					If( channel.lessThan( uint( 4 ) ), () => {

						shadowNode.setupMark( worldPosition, normal, pixelSize, ( slot ) => {

							result.element( channel ).assign( uint( slot ).add( 1 ) );

						} );

					} );

				} );

			} );

			return result;

		} )();

		return material;

	}

	// Assigns atlas pages to the marked pages and to all coarser pages at the same location.

	_allocate() {

		const words = this._marks;
		const time = ++ this._markCount;

		let isFull = false;

		for ( let i = 0; i < this._levels.length; i ++ ) {

			const { markedNode: shadowNode, x: originX, y: originY } = this._levels[ i ];

			if ( shadowNode === null ) continue;

			const level = i - shadowNode.baseLevel;

			for ( let j = 0; j < LEVEL_WORDS; j ++ ) {

				let bits = words[ i * LEVEL_WORDS + j ];

				while ( bits !== 0 ) {

					const bit = 31 - Math.clz32( bits );
					bits = ( bits ^ ( 1 << bit ) ) >>> 0;

					// the slots wrap around, recover the page from the origin of the level

					const slot = j * 32 + bit;
					const x = originX + ( ( slot - originX ) & ( LEVEL_PAGES - 1 ) );
					const y = originY + ( ( ( slot >> 7 ) - originY ) & ( LEVEL_PAGES - 1 ) );

					if ( this._request( shadowNode, level, x, y, time ) === false ) isFull = true;

				}

			}

		}

		this._readbackReady = false;
		this._hasFreePages = false;

		// lower the resolution if the visible pages do not fit, and raise it again if there is enough room

		if ( time - this._lastBiasChange > MARK_LIFETIME ) {

			const { stats } = this;

			let inUse = 0;

			for ( const page of this.pages ) if ( this._isInUse( page ) ) inUse ++;

			if ( isFull ) {

				stats.bias += 0.5;
				this._lastBiasChange = time;

			} else if ( stats.bias > 0 && inUse < this.capacity * 0.4 ) {

				stats.bias -= 0.5;
				this._lastBiasChange = time;

			}

		}

	}

	_request( shadowNode, level, x, y, time ) {

		let hasPages = true;

		for ( let i = level; i < shadowNode.levels; i ++, x >>= 1, y >>= 1 ) {

			if ( shadowNode.hasPage( i, x, y ) === false ) continue;

			const slot = shadowNode.getSlot( i, x, y );
			const index = this._slotToPage[ slot ];

			const page = index !== - 1 ? this.pages[ index ] : this._acquire( shadowNode, i, x, y, slot );

			if ( page === null ) {

				hasPages = false;
				continue;

			}

			if ( i === level ) page.lastRequested = time;

			if ( page.lastUsed === time ) break; // the coarser pages are up to date as well

			page.lastUsed = time;

		}

		return hasPages;

	}

	_isInUse( page ) {

		return page.shadowNode !== null && this._markCount - page.lastUsed < MARK_LIFETIME;

	}

	_acquire( shadowNode, level, x, y, slot ) {

		// free pages first, then the least recently used ones

		const freePages = this._freePages;

		if ( this._hasFreePages === false ) {

			freePages.length = 0;

			for ( const page of this.pages ) {

				if ( page.index < this.capacity && this._isInUse( page ) === false ) freePages.push( page );

			}

			freePages.sort( compareLastUsed );
			this._hasFreePages = true;

		}

		if ( freePages.length === 0 ) return null;

		const page = freePages.pop();

		if ( page.shadowNode !== null ) this._free( page );

		page.shadowNode = shadowNode;
		page.level = level;
		page.x = x;
		page.y = y;
		page.slot = slot;
		page.dirty = true;

		this._slotToPage[ slot ] = page.index;
		shadowNode.pages.add( page );

		return page;

	}

	// Reserves memory for the static casters of a page, or takes it from the page without movement for the longest time.

	_acquireStatic( page ) {

		const pages = this._staticPages;

		let index = 0;

		for ( let i = 0; i < pages.length; i ++ ) {

			if ( pages[ i ] === null ) {

				index = i;
				break;

			}

			if ( pages[ i ].movingFrame < pages[ index ].movingFrame ) index = i;

		}

		if ( pages[ index ] !== null ) {

			if ( pages[ index ].dirty ) return; // waits for its update as well

			this._freeStatic( pages[ index ] );

		}

		pages[ index ] = page;
		page.staticIndex = index;

	}

	_freeStatic( page ) {

		if ( page.staticIndex !== - 1 ) this._staticPages[ page.staticIndex ] = null;

		page.staticIndex = - 1;
		page.isStaticValid = false;

	}

	_free( page ) {

		this._freeStatic( page );

		page.valid = false;
		this._updateEntry( page );
		this._slotToPage[ page.slot ] = - 1;

		page.shadowNode.pages.delete( page );
		page.shadowNode = null;
		page.dirty = false;
		page.lastUsed = - 1;
		page.lastRequested = - 1;
		page.movingFrame = - 1;

	}

	_updateEntry( page ) {

		const { table, pagesPerAxis } = this;

		const x = page.index % pagesPerAxis;
		const y = Math.floor( page.index / pagesPerAxis );
		const entry = page.valid ? ( x | ( y << 8 ) | ( 1 << 31 ) ) >>> 0 : 0;

		if ( table.image.data[ page.slot ] === entry ) return;

		table.image.data[ page.slot ] = entry;
		table.addLayerUpdate( Math.floor( page.slot / LEVEL_SLOTS ) );
		table.needsUpdate = true;

	}

	_render( renderer, scene, shadowNode ) {

		const { stats, pages } = this;
		const queue = this._renderQueue;
		const { cameras } = this._camera;

		queue.length = 0;
		stats.requested = 0;
		stats.allocated = 0;

		for ( const page of pages ) {

			if ( page.shadowNode === null ) continue;

			const isInUse = this._isInUse( page );

			// an outdated page that is not visible is dropped so it does not show up later

			if ( page.index >= this.capacity || ( page.dirty && isInUse === false ) ) {

				this._free( page );
				continue;

			}

			stats.allocated ++;

			if ( this._isRequested( page ) ) stats.requested ++;
			if ( page.dirty || ( this.cache === false && isInUse ) ) queue.push( page );

		}

		queue.sort( this._compareQueue );

		if ( this.cache ) queue.length = Math.min( queue.length, cameras.length );

		if ( queue.length > 0 ) {

			_rendererState = resetRendererAndSceneState( renderer, scene, _rendererState );

			const currentMatrixWorldAutoUpdate = scene.matrixWorldAutoUpdate;
			const currentSceneName = scene.name;

			const shadowMaterial = shadowNode.getShadowMaterial();

			this._shadowRenderObjectFunction = shadowNode.getShadowRenderObjectFunction( renderer );

			scene.matrixWorldAutoUpdate = false;
			scene.name = 'Virtual Shadow Pages';
			renderer.autoClear = false;

			if ( renderer.logarithmicDepthBuffer ) shadowMaterial.depthNode = _pageDepth;

			this._updateStaticQueue();

			this._renderPages( renderer, scene, shadowMaterial, true );
			this._renderPages( renderer, scene, shadowMaterial, false );

			shadowMaterial.depthNode = null;

			scene.matrixWorldAutoUpdate = currentMatrixWorldAutoUpdate;
			scene.name = currentSceneName;

			restoreRendererAndSceneState( renderer, scene, _rendererState );

			for ( const page of queue ) {

				page.valid = true;
				page.dirty = false;
				this._updateEntry( page );

			}

		}

		stats.rendered = queue.length;
		stats.cached = stats.requested;

		for ( const page of queue ) if ( this._isRequested( page ) ) stats.cached --;

	}

	// Missing pages from coarse to fine, then visible outdated pages, then the rest.

	_compareRenderOrder( a, b ) {

		if ( a.valid !== b.valid ) return a.valid ? 1 : - 1;
		if ( a.valid === false ) return b.level - a.level;

		return this._isRequested( b ) - this._isRequested( a ) || a.dirtyFrame - b.dirtyFrame;

	}

	_renderPages( renderer, scene, shadowMaterial, isStatic ) {

		const queue = isStatic ? this._staticQueue : this._renderQueue;
		const count = this._camera.cameras.length;

		renderer.setRenderTarget( isStatic ? this._staticTarget : this.renderTarget );

		for ( let i = 0; i < queue.length; i += count ) {

			this._updateCameras( renderer, queue, i, isStatic );

			scene.overrideMaterial = null;
			renderer.setRenderObjectFunction( null );
			renderer.render( isStatic ? this._clearMesh : this._copyMesh, this._camera );

			scene.overrideMaterial = shadowMaterial;
			renderer.setRenderObjectFunction( this._renderObjectFunction );
			renderer.render( scene, this._camera );

		}

	}

	// Collects the pages whose static casters must be rendered.

	_updateStaticQueue() {

		const queue = this._staticQueue;

		queue.length = 0;

		for ( const page of this._renderQueue ) {

			// a new page draws all casters at once, the static ones are only worth storing if the page is redrawn

			if ( this._isMoving( page ) === false ) continue;

			if ( page.staticIndex === - 1 ) this._acquireStatic( page );
			if ( page.staticIndex !== - 1 && page.isStaticValid === false ) queue.push( page );

		}

		for ( const page of queue ) page.isStaticValid = true;

	}

	_isMoving( page ) {

		return this.cache && page.valid && page.movingFrame >= page.dirtyFrame;

	}

	// Draws an object into the pages that require its type of caster.

	_renderObject( object, scene, camera, geometry, material, group, lightsNode, clippingContext, passId ) {

		const caster = this._casters.get( object );

		if ( caster === undefined ) return;

		const { cameras } = this._camera;
		const excludedType = caster.isMoving ? STATIC_CASTERS : MOVING_CASTERS;

		let isVisible = false;

		for ( let i = 0; i < this._cameraCount; i ++ ) {

			const isIncluded = this._casterTypes[ i ] !== excludedType;

			// the backend skips the cameras that do not share a layer with the object

			cameras[ i ].layers.mask = isIncluded ? this._layerMasks[ i ] : 0;
			isVisible = isVisible || isIncluded;

		}

		if ( isVisible ) this._shadowRenderObjectFunction( object, scene, camera, geometry, material, group, lightsNode, clippingContext, passId );

	}

	_isRequested( page ) {

		return page.lastRequested !== - 1 && this._markCount - page.lastRequested < MARK_LIFETIME;

	}

	_updateCameras( renderer, queue, offset, isStatic ) {

		const { cameras } = this._camera;
		const { coordinateSystem, reversedDepthBuffer } = renderer;

		this._cameraCount = Math.min( cameras.length, queue.length - offset );
		this._camera.layers.mask = 0;

		for ( let i = 0; i < cameras.length; i ++ ) {

			const pageCamera = cameras[ i ];
			const isUsed = i < this._cameraCount;

			pageCamera.coordinateSystem = coordinateSystem;
			pageCamera._reversedDepth = reversedDepthBuffer;

			// unused cameras repeat the first page but do not draw

			const page = queue[ isUsed ? offset + i : offset ];
			const shadowCamera = page.shadowNode.shadow.camera;

			const { layersMask } = page.shadowNode;

			this._layerMasks[ i ] = layersMask;
			this._camera.layers.mask |= layersMask;

			pageCamera.layers.mask = isUsed ? layersMask : 0;
			pageCamera.matrixWorld.copy( shadowCamera.matrixWorld );
			pageCamera.matrixWorldInverse.copy( shadowCamera.matrixWorldInverse );
			page.shadowNode.getPageProjection( page, pageCamera.projectionMatrix );
			pageCamera.projectionMatrixInverse.copy( pageCamera.projectionMatrix ).invert();

			const staticX = ( page.staticIndex % STATIC_PAGES_PER_AXIS ) * PAGE_SIZE;
			const staticY = Math.floor( page.staticIndex / STATIC_PAGES_PER_AXIS ) * PAGE_SIZE;

			pageCamera.viewport.x = isStatic ? staticX : ( page.index % this.pagesPerAxis ) * PAGE_SIZE;
			pageCamera.viewport.y = isStatic ? staticY : Math.floor( page.index / this.pagesPerAxis ) * PAGE_SIZE;

			const isCopied = isStatic === false && page.isStaticValid && this._isMoving( page );

			this._sources.array[ i ].set( staticX, staticY, isCopied ? 1 : 0, 0 );
			this._casterTypes[ i ] = isStatic ? STATIC_CASTERS : ( isCopied ? MOVING_CASTERS : ALL_CASTERS );

		}

		this._camera.coordinateSystem = coordinateSystem;
		this._camera._reversedDepth = reversedDepthBuffer;

	}

}

/**
 * A page of the atlas.
 *
 * @typedef {Object} VirtualShadowPool~Page
 * @property {number} index - The index of the page in the atlas.
 * @property {?VirtualShadowNode} shadowNode - The shadow node that uses the page, or `null` if the page is free.
 * @property {number} level - The level of the page.
 * @property {number} x - The horizontal position of the page in its level.
 * @property {number} y - The vertical position of the page in its level.
 * @property {number} slot - The index of the entry in the page table.
 * @property {number} lastUsed - When the page or a finer page at its location was last visible.
 * @property {number} lastRequested - When the page was last visible.
 * @property {boolean} valid - Whether the page can be sampled.
 * @property {boolean} dirty - Whether the page must be rendered.
 * @property {number} dirtyFrame - The frame in which the page became outdated.
 * @property {number} movingFrame - The frame in which a moving caster last changed the page.
 * @property {number} staticIndex - The index of the stored depth of the static casters, or `-1`.
 * @property {boolean} isStaticValid - Whether the stored depth of the static casters is up to date.
 **/

export { VirtualShadowPool, PAGE_SIZE, PAGE_BORDER, PAGE_CONTENT, LEVEL_PAGES, LEVEL_SLOTS };
