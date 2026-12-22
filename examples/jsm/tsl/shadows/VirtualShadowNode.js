import { BasicShadowMap, GreaterEqualCompare, LessEqualCompare, Matrix4, NearestFilter, Node, PCFShadowMap, ShadowBaseNode, TextureNode, Vector3, Vector4 } from 'three/webgpu';
import { BasicShadowFilter, Break, dot, float, Fn, If, int, ivec2, lightTargetDirection, lightViewPosition, Loop, mix, negateOnBackSide, normalWorldGeometry, PCFShadowFilter, positionView, property, reference, renderGroup, shadowPositionWorld, texture, textureLoad, uint, uniform, uniformArray, vec2, vec3, vec4 } from 'three/tsl';
import { LEVEL_PAGES, LEVEL_SLOTS, PAGE_BORDER, PAGE_CONTENT, PAGE_SIZE } from './VirtualShadowPool.js';

const SPOT_LEVELS = Math.log2( LEVEL_PAGES ) + 1;
const LEVEL_SIZE = LEVEL_PAGES * PAGE_CONTENT; // texels along one axis of a level

// frames without movement until a light is back at full resolution
const SETTLE_FRAMES = 8;

const _center = /*@__PURE__*/ new Vector3();
const _cropMatrix = /*@__PURE__*/ new Matrix4();
const _bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };

// the page coordinate of a tangent of a sphere

function projectTangent( position, z, radius, side, scale ) {

	const limit = Math.PI / 2 - 1e-3;
	const distance = Math.hypot( position, z );
	const angle = distance > radius ? Math.atan2( position, - z ) + side * Math.asin( radius / distance ) : side * limit;

	return ( 0.5 + 0.5 * scale * Math.tan( Math.max( - limit, Math.min( limit, angle ) ) ) ) * LEVEL_PAGES;

}

/**
 * The depth of a virtual shadow map. Shadow filters use it like the depth texture of a regular shadow map.
 *
 * @private
 * @augments TextureNode
 */
class VirtualDepthTextureNode extends TextureNode {

	static get type() {

		return 'VirtualDepthTextureNode';

	}

	constructor( shadowNode = null ) {

		super( shadowNode !== null ? shadowNode.pool.renderTarget.depthTexture : undefined );

		this.shadowNode = shadowNode;

	}

	setup( { renderer } ) {

		const { shadowNode, uvNode, compareNode } = this;

		const { depthTexture } = shadowNode.pool.renderTarget;

		depthTexture.compareFunction = renderer.reversedDepthBuffer ? GreaterEqualCompare : LessEqualCompare;

		if ( renderer.backend.isWebGLBackend ) {

			// a depth texture is either compared or read with WebGL, the filters need both

			depthTexture.compareFunction = null;
			depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

		}

		// texel coordinates if there is no sampler

		const uv = this.sampler ? uvNode : vec2( uvNode ).add( 0.5 ).div( shadowNode.mapSizeNode );

		if ( compareNode === null ) return shadowNode.loadDepth( uv );

		return shadowNode.compareDepth( uv, compareNode, renderer.shadowMap.type === PCFShadowMap );

	}

	generate( builder, output ) {

		return Node.prototype.generate.call( this, builder, output );

	}

	clone() {

		const node = super.clone();
		node.shadowNode = this.shadowNode;

		return node;

	}

}

/**
 * A shadow node that gives a directional or spot light a virtual shadow map with 16K x 16K texels per level.
 * The resolution follows the screen, so there is about one shadow texel per pixel.
 *
 * Directional lights use a clipmap centered on the camera, spot lights a mip chain. The shadow is filtered by
 * `light.shadow.filterNode`, or according to `renderer.shadowMap.type` by default. `VSMShadowMap` is not
 * supported and falls back to `PCFShadowMap`.
 *
 * Moving the light redraws all of its pages. The depth range of a directional light is defined by its position
 * and `light.shadow.camera.near` and `far`, so do not move it with the camera.
 *
 * ```js
 * const pool = new VirtualShadowPool( prePass );
 *
 * directionalLight.shadow.shadowNode = new VirtualShadowNode( directionalLight, pool );
 * spotLight.shadow.shadowNode = new VirtualShadowNode( spotLight, pool );
 * ```
 *
 * References:
 * - {@link https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-shadow-maps-in-unreal-engine}.
 *
 * @augments ShadowBaseNode
 * @three_import import { VirtualShadowNode } from 'three/addons/tsl/shadows/VirtualShadowNode.js';
 */
class VirtualShadowNode extends ShadowBaseNode {

	static get type() {

		return 'VirtualShadowNode';

	}

	/**
	 * Constructs a new virtual shadow node.
	 *
	 * @param {DirectionalLight|SpotLight} light - The shadow casting light.
	 * @param {VirtualShadowPool} pool - The pool that stores the pages of the light.
	 * @param {Object} [options] - The configuration.
	 * @param {number} [options.texelSize=0.001] - The texel size of the finest level of a directional light in world units.
	 * @param {number} [options.levels=9] - The number of levels of a directional light. Each level covers twice the extent of the previous one.
	 * @param {number} [options.movingBias=2] - Added to the level while the light moves, since all of its pages are redrawn.
	 */
	constructor( light, pool, { texelSize = 0.001, levels = 9, movingBias = 2 } = {} ) {

		super( light );

		/**
		 * The pool that stores the pages of the light.
		 *
		 * @type {VirtualShadowPool}
		 */
		this.pool = pool;

		/**
		 * The texel size of the finest level of a directional light in world units.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.texelSize = texelSize;

		/**
		 * The number of levels.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.levels = light.isSpotLight ? SPOT_LEVELS : levels;

		/**
		 * Added to the level while the light moves.
		 *
		 * @type {number}
		 */
		this.movingBias = movingBias;

		/**
		 * The first page of each level.
		 *
		 * @type {Array<{x: number, y: number}>}
		 */
		this.origins = [];

		/**
		 * The pages of the atlas that are used by the light.
		 *
		 * @type {Set<VirtualShadowPool~Page>}
		 */
		this.pages = new Set();

		/**
		 * The index of the first level in the page table, or `-1` if the light is not part of the pool.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.baseLevel = pool.add( this );

		// xy: the first page relative to the shadow coordinates, zw: the slot of the first page

		const windows = [];

		for ( let i = 0; i < this.levels; i ++ ) {

			this.origins.push( { x: 0, y: 0 } );
			windows.push( new Vector4( 0, 0, 0, 0 ) );

		}

		/**
		 * Whether the light has moved in the last update.
		 *
		 * @type {boolean}
		 * @readonly
		 */
		this.hasMoved = false;

		/**
		 * Whether the origin of a level has changed in the last update.
		 *
		 * @type {boolean}
		 * @readonly
		 */
		this.hasScrolled = false;

		/**
		 * The layers of the shadow casters: the ones of the shadow camera, or the ones of the camera if they are not set.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.layersMask = 0;

		this._windows = windows;
		this._projection = new Float64Array( 20 );
		this._stillFrames = 0;

		const createUniforms = () => ( {
			baseLevel: uniform( this.baseLevel, 'int' ),
			matrix: uniform( this.shadow.matrix ),
			windows: uniformArray( windows, 'ivec4' ),
			bias: uniform( 0 ),
			texelScale: uniform( texelSize ), // texel size of the finest level, for spot lights at a distance of one
			visible: uniform( 1, 'uint' ),
			light: uniform( new Vector4() ) // position, or direction if w is 0
		} );

		// the marks are created between two renders, so they do not share the uniforms

		this._markUniforms = createUniforms();
		this._uniforms = createUniforms();

		for ( const name in this._uniforms ) this._uniforms[ name ].setGroup( renderGroup );

		// the level of the fragment, the filter starts its lookups with it

		this._level = property( 'int' );


		// the page that was read last, neighboring samples reuse it

		this._pageEntry = property( 'uint' );
		this._pageLevel = property( 'int' );
		this._pagePosition = property( 'vec2' );

		this._depthTexture = new VirtualDepthTextureNode( this );

		/**
		 * The size of the shadow map at the level of the fragment.
		 *
		 * @type {Node<vec2>}
		 */
		this.mapSizeNode = vec2( float( this._getCount( this._level ) ).mul( PAGE_CONTENT ) );

	}

	// CPU

	/**
	 * Updates the shadow camera and the levels, and sets `hasMoved` and `hasScrolled`.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @param {Camera} camera - The camera.
	 */
	updateProjection( renderer, camera ) {

		const { light, shadow, levels, origins } = this;
		const shadowCamera = shadow.camera;

		shadowCamera.coordinateSystem = renderer.coordinateSystem;
		shadowCamera._reversedDepth = renderer.reversedDepthBuffer;

		shadow.updateMatrices( light );

		// light movement

		const shadowMask = shadowCamera.layers.mask;
		this.layersMask = ( shadowMask & 0xFFFFFFFE ) === 0 ? camera.layers.mask : shadowMask;

		const matrix = shadowCamera.matrixWorld.elements;

		this.hasMoved = false;

		for ( let i = 0; i < 16; i ++ ) this._compare( i, matrix[ i ] );

		this._compare( 16, shadowCamera.near );
		this._compare( 17, shadowCamera.far );
		if ( light.isSpotLight ) this._compare( 18, shadowCamera.projectionMatrix.elements[ 0 ] );
		this._compare( 19, this.layersMask );

		this._stillFrames = this.hasMoved ? 0 : this._stillFrames + 1;

		// level origins

		this.hasScrolled = false;

		if ( light.isDirectionalLight ) {

			_center.setFromMatrixPosition( camera.matrixWorld ).applyMatrix4( shadowCamera.matrixWorldInverse );

			for ( let level = 0; level < levels; level ++ ) {

				const pageSize = this.texelSize * PAGE_CONTENT * 2 ** level;
				const x = Math.floor( _center.x / pageSize ) - LEVEL_PAGES / 2;
				const y = Math.floor( - _center.y / pageSize ) - LEVEL_PAGES / 2;

				if ( origins[ level ].x !== x || origins[ level ].y !== y ) this.hasScrolled = true;

				origins[ level ].x = x;
				origins[ level ].y = y;

			}

			if ( this.hasScrolled ) this._updateWindows();

		}

		if ( this.hasMoved || this.hasScrolled ) {

			shadowCamera.updateProjectionMatrix();
			shadow.updateMatrices( light );

		}

		//

		const isSettling = this._stillFrames < SETTLE_FRAMES && this.pool.frame > SETTLE_FRAMES;

		this._updateUniforms( this._markUniforms, isSettling );
		this._updateUniforms( this._uniforms, isSettling );

	}

	_updateUniforms( uniforms, isSettling ) {

		const { light } = this;
		const shadowCamera = this.shadow.camera;

		uniforms.baseLevel.value = this.baseLevel;
		uniforms.bias.value = this.pool.resolutionBias + this.pool.stats.bias + ( isSettling ? this.movingBias : 0 );
		uniforms.visible.value = light.visible && light.castShadow ? 1 : 0;
		uniforms.light.value.fromArray( shadowCamera.matrixWorld.elements, light.isSpotLight ? 12 : 8 );

		if ( light.isSpotLight ) uniforms.texelScale.value = 2 / ( shadowCamera.projectionMatrix.elements[ 0 ] * LEVEL_SIZE );

	}

	// Stores a value that defines the projection of the light.

	_compare( index, value ) {

		if ( this._projection[ index ] !== value ) this.hasMoved = true;

		this._projection[ index ] = value;

	}

	// The shadow camera covers the coarsest level.

	_updateWindows() {

		const { levels, origins } = this;
		const { camera } = this.shadow;

		const origin = origins[ levels - 1 ];
		const pageSize = this.texelSize * PAGE_CONTENT * 2 ** ( levels - 1 );

		camera.left = origin.x * pageSize;
		camera.right = ( origin.x + LEVEL_PAGES ) * pageSize;
		camera.top = - origin.y * pageSize;
		camera.bottom = - ( origin.y + LEVEL_PAGES ) * pageSize;

		for ( let level = 0; level < levels; level ++ ) {

			const { x, y } = origins[ level ];
			const scale = 2 ** ( levels - 1 - level );

			this._windows[ level ].set( x - origin.x * scale, y - origin.y * scale, x & ( LEVEL_PAGES - 1 ), y & ( LEVEL_PAGES - 1 ) );

		}

	}

	// The number of pages along one axis of the shadow map.

	_getPageCount( level ) {

		return this.light.isSpotLight ? LEVEL_PAGES / 2 ** level : LEVEL_PAGES * 2 ** ( this.levels - 1 - level );

	}

	/**
	 * Returns `true` if the level contains the given page.
	 *
	 * @param {number} level - The level.
	 * @param {number} x - The horizontal position of the page.
	 * @param {number} y - The vertical position of the page.
	 * @return {boolean} Whether the level contains the page.
	 */
	hasPage( level, x, y ) {

		const origin = this.origins[ level ];
		const size = this.light.isSpotLight ? this._getPageCount( level ) : LEVEL_PAGES;

		return x >= origin.x && x < origin.x + size && y >= origin.y && y < origin.y + size;

	}

	/**
	 * Returns the index of a page in the page table. The pages of a level wrap around, so they keep their slot
	 * when the level scrolls.
	 *
	 * @param {number} level - The level.
	 * @param {number} x - The horizontal position of the page.
	 * @param {number} y - The vertical position of the page.
	 * @return {number} The index.
	 */
	getSlot( level, x, y ) {

		const mask = LEVEL_PAGES - 1;

		return ( this.baseLevel + level ) * LEVEL_SLOTS + ( y & mask ) * LEVEL_PAGES + ( x & mask );

	}

	/**
	 * Returns the range of pages in the finest level that is covered by the given sphere.
	 *
	 * @param {Sphere} sphere - The sphere in world space.
	 * @return {{minX: number, maxX: number, minY: number, maxY: number}} The bounds. The object is reused.
	 */
	getPageBounds( sphere ) {

		const { camera } = this.shadow;
		const { x, y, z } = _center.copy( sphere.center ).applyMatrix4( camera.matrixWorldInverse );
		const radius = sphere.radius;

		if ( this.light.isSpotLight ) {

			const elements = camera.projectionMatrix.elements;

			_bounds.minX = projectTangent( x, z, radius, - 1, elements[ 0 ] );
			_bounds.maxX = projectTangent( x, z, radius, 1, elements[ 0 ] );
			_bounds.minY = projectTangent( - y, z, radius, - 1, elements[ 5 ] );
			_bounds.maxY = projectTangent( - y, z, radius, 1, elements[ 5 ] );

		} else {

			const pageSize = this.texelSize * PAGE_CONTENT;

			_bounds.minX = ( x - radius ) / pageSize;
			_bounds.maxX = ( x + radius ) / pageSize;
			_bounds.minY = ( - y - radius ) / pageSize;
			_bounds.maxY = ( - y + radius ) / pageSize;

		}

		return _bounds;

	}

	/**
	 * Computes the projection matrix that renders a single page.
	 *
	 * @param {VirtualShadowPool~Page} page - The page.
	 * @param {Matrix4} target - The target matrix.
	 * @return {Matrix4} The projection matrix.
	 */
	getPageProjection( { level, x, y }, target ) {

		const origin = this.origins[ this.levels - 1 ];
		const scale = 2 ** ( this.levels - 1 - level );
		const count = this._getPageCount( level );

		const offsetX = count - 1 - 2 * ( x - origin.x * scale );
		const offsetY = count - 1 - 2 * ( y - origin.y * scale );

		const scaleBorder = PAGE_CONTENT / PAGE_SIZE;

		_cropMatrix.set(
			count * scaleBorder, 0, 0, offsetX * scaleBorder,
			0, count * scaleBorder, 0, - offsetY * scaleBorder,
			0, 0, 1, 0,
			0, 0, 0, 1
		);

		return target.multiplyMatrices( _cropMatrix, this.shadow.camera.projectionMatrix );

	}

	// TSL

	_project( position, { matrix } ) {

		const coord = matrix.mul( vec4( position, 1 ) ).toConst();
		const ndc = coord.xyz.div( coord.w );

		return vec4( ndc.x, ndc.y.oneMinus(), ndc.z, coord.w ).toConst();

	}

	// The texel size of a level in world units.

	_getTexelSize( shadowCoord, level, { texelScale } ) {

		const size = float( level ).exp2().mul( texelScale );

		return this.light.isSpotLight ? size.mul( shadowCoord.w ) : size;

	}

	// The level with about one texel per pixel.

	_getLevel( shadowCoord, pixelSize, uniforms ) {

		const ratio = pixelSize.div( this._getTexelSize( shadowCoord, 0, uniforms ) ).max( 1e-6 );

		return int( ratio.log2().add( uniforms.bias ).add( 0.5 ).floor().clamp( 0, this.levels - 1 ) );

	}

	// The number of pages along one axis of the shadow map.

	_getCount( level ) {

		return this.light.isSpotLight ? int( LEVEL_PAGES ).shiftRight( level ) : int( LEVEL_PAGES ).shiftLeft( int( this.levels - 1 ).sub( level ) );

	}

	// The position in pages, the slot in the page table and whether the page is part of the level.

	_getPage( uv, level, { windows, baseLevel } ) {

		const isSpotLight = this.light.isSpotLight;

		const count = this._getCount( level );
		const position = uv.mul( float( count ) ).toConst();
		const base = level.add( baseLevel ).mul( LEVEL_SLOTS );

		const window = windows.element( level ).toConst();
		const page = ivec2( position.floor() ).sub( window.xy ).toConst();
		const size = isSpotLight ? count : int( LEVEL_PAGES );
		const isInside = page.x.greaterThanEqual( 0 ).and( page.y.greaterThanEqual( 0 ) ).and( page.x.lessThan( size ) ).and( page.y.lessThan( size ) );

		const slot = page.add( window.zw ).bitAnd( ivec2( LEVEL_PAGES - 1 ) ).toConst();

		return { position, layer: level.add( baseLevel ), coord: slot, slot: base.add( slot.y.mul( LEVEL_PAGES ) ).add( slot.x ), isInside };

	}

	/**
	 * Finds the finest page that can be sampled, starting with the given level.
	 *
	 * @param {Node<vec2>} uv - The shadow coordinates.
	 * @param {Node<int>} level - The first level.
	 * @return {{entry: Node<uint>, level: Node<int>, position: Node<vec2>}} The page table entry, which is `0` if there is no page, the level and the position in pages.
	 */
	lookup( uv, level ) {

		const entry = uint( 0 ).toVar();
		const entryLevel = int( this.levels - 1 ).toVar();
		const position = vec3( 0 ).toVar();

		Loop( { start: level, end: int( this.levels ), type: 'int', condition: '<', name: 'level' }, ( { level } ) => {

			const page = this._getPage( uv, level, this._uniforms );

			If( page.isInside, () => {

				entry.assign( textureLoad( this.pool.table, page.coord ).depth( page.layer ).r );

			} );

			If( entry.notEqual( 0 ), () => {

				entryLevel.assign( level );
				position.assign( vec3( page.position, 0 ) );
				Break();

			} );

		} );

		return { entry, level: entryLevel, position: position.xy };

	}

	/**
	 * Returns the shadow coordinates and the requested level of a world position.
	 *
	 * @param {Node<vec3>} position - The world position.
	 * @return {{shadowCoord: Node<vec4>, level: Node<int>, pixelSize: Node<float>, texelSize: Node<float>}} The coordinates, the level, and the size of a pixel and a texel in world units.
	 */
	locate( position ) {

		const uniforms = this._uniforms;
		const pixelSize = dot( this.pool.pixelPlane, vec4( position, 1 ) ).toConst();
		const shadowCoord = this._project( position, uniforms );
		const level = this._getLevel( shadowCoord, pixelSize, uniforms ).toConst();

		return { shadowCoord, level, pixelSize, getTexelSize: ( level ) => this._getTexelSize( shadowCoord, level, uniforms ) };

	}

	/**
	 * Reads the depth of a single texel.
	 *
	 * @param {Node<vec2>} uv - The shadow coordinates.
	 * @return {Node<float>} The depth.
	 */
	loadDepth( uv ) {

		return Fn( ( { renderer } ) => {

			const texel = ivec2( this._getAtlasTexel( uv ).floor() ).toConst();
			const depth = float( renderer.reversedDepthBuffer ? 0 : 1 ).toVar();

			If( this._pageEntry.notEqual( 0 ), () => {

				depth.assign( textureLoad( this.pool.renderTarget.depthTexture, texel ).r );

			} );

			return depth;

		} )();

	}

	// The position in the atlas. Looks up another page if the position is outside of the current one and its border.

	_getAtlasTexel( uv ) {

		const getLocal = () => uv.mul( float( this._getCount( this._pageLevel ) ) ).sub( this._pagePosition ).mul( PAGE_CONTENT );
		const local = getLocal().toVar();
		const center = local.sub( PAGE_CONTENT / 2 ).abs().toConst();

		If( center.x.max( center.y ).greaterThan( PAGE_CONTENT / 2 + PAGE_BORDER - 0.5 ), () => {

			const { entry, level, position } = this.lookup( uv, this._level );

			this._pageEntry.assign( entry );
			this._pageLevel.assign( level );
			this._pagePosition.assign( position.floor() );
			local.assign( position.fract().mul( PAGE_CONTENT ) );

		} );

		const entry = this._pageEntry;
		const tile = vec2( float( entry.bitAnd( 0xff ) ), float( entry.shiftRight( 8 ).bitAnd( 0xff ) ) );

		return tile.mul( PAGE_SIZE ).add( PAGE_BORDER ).add( local );

	}

	/**
	 * Compares a depth with a 2 x 2 bilinear filter, like a comparison sampler.
	 *
	 * @param {Node<vec2>} uv - The shadow coordinates.
	 * @param {Node<float>} reference - The depth to compare.
	 * @return {Node<float>} The visibility.
	 */
	compareDepth( uv, reference, isBilinear ) {

		return Fn( ( { renderer } ) => {

			const { depthTexture } = this.pool.renderTarget;
			const texel = this._getAtlasTexel( uv ).toConst();
			const visibility = float( 1 ).toVar();

			If( this._pageEntry.notEqual( 0 ), () => {

				if ( renderer.backend.isWebGLBackend ) {

					const compare = ( position ) => {

						const depth = textureLoad( depthTexture, ivec2( position ) ).r;

						return float( renderer.reversedDepthBuffer ? reference.greaterThanEqual( depth ) : reference.lessThanEqual( depth ) );

					};

					if ( isBilinear ) {

						const corner = texel.sub( 0.5 ).floor().toConst();
						const weight = texel.sub( 0.5 ).fract().toConst();

						visibility.assign( mix(
							mix( compare( corner ), compare( corner.add( vec2( 1, 0 ) ) ), weight.x ),
							mix( compare( corner.add( vec2( 0, 1 ) ) ), compare( corner.add( 1 ) ), weight.x ),
							weight.y
						) );

					} else {

						visibility.assign( compare( texel.floor() ) );

					}

				} else {

					const position = isBilinear ? texel : texel.floor().add( 0.5 );

					visibility.assign( texture( depthTexture, position.div( this.pool.pagesPerAxis * PAGE_SIZE ) ).compare( reference ) );

				}

			} );

			return visibility;

		} )();

	}

	/**
	 * Whether the shadow coordinates are inside the shadow camera.
	 *
	 * @param {Node<vec4>} shadowCoord - The shadow coordinates.
	 * @return {Node<bool>} Whether the coordinates are covered.
	 */
	isCovered( shadowCoord ) {

		return shadowCoord.x.greaterThanEqual( 0 ).and( shadowCoord.x.lessThanEqual( 1 ) )
			.and( shadowCoord.y.greaterThanEqual( 0 ) ).and( shadowCoord.y.lessThanEqual( 1 ) )
			.and( shadowCoord.z.greaterThanEqual( 0 ) ).and( shadowCoord.z.lessThanEqual( 1 ) )
			.and( shadowCoord.w.greaterThan( 0 ) );

	}

	// Surfaces that face away from the light are in shadow without a lookup.

	_isFacing( position, normal, { light } ) {

		return normal.dot( light.xyz.sub( position.mul( light.w ) ) ).greaterThan( 0 );

	}

	/**
	 * Marks the page of a world position. Called when building the compute shader of the pool.
	 *
	 * @param {Node<vec3>} position - The world position.
	 * @param {Node<vec3>} normal - The world normal.
	 * @param {Node<float>} pixelSize - The size of a pixel at the position in world units.
	 * @param {Function} mark - Marks the given slot.
	 */
	setupMark( position, normal, pixelSize, mark ) {

		const uniforms = this._markUniforms;
		const shadowCoord = this._project( position, uniforms );

		If( this.isCovered( shadowCoord ).and( uniforms.visible.equal( 1 ) ).and( this._isFacing( position, normal, uniforms ) ), () => {

			const level = this._getLevel( shadowCoord, pixelSize, uniforms ).toConst();

			Loop( { start: level, end: int( this.levels ), type: 'int', condition: '<', name: 'level' }, ( { level } ) => {

				const page = this._getPage( shadowCoord.xy, level, uniforms );

				If( page.isInside, () => {

					mark( page.slot );
					Break();

				} );

			} );

		} );

	}

	setup( builder ) {

		if ( builder.renderer.shadowMap.enabled === false ) return;

		// the node is used again after it was disposed, e.g. if the light casts shadows again

		if ( this.baseLevel === - 1 ) this.baseLevel = this.pool.add( this );
		if ( this.baseLevel === - 1 ) return float( 1 );

		return Fn( () => {

			this.setupShadowPosition( builder );

			const node = this._setupShadow( builder );
			const { receivedShadowNode } = builder.material;

			return receivedShadowNode ? receivedShadowNode( node ) : node;

		} )();

	}

	_setupShadow( { renderer, context } ) {

		const { light, shadow } = this;

		const bias = reference( 'bias', 'float', shadow ).setGroup( renderGroup );
		const normalBias = reference( 'normalBias', 'float', shadow ).setGroup( renderGroup );
		const intensity = reference( 'intensity', 'float', shadow ).setGroup( renderGroup );

		// Reject receivers before searching the page table for a resident level.

		const normal = negateOnBackSide( normalWorldGeometry ).toConst();
		const facing = this._isFacing( shadowPositionWorld, normal, this._uniforms ).toConst();
		const visibility = facing.select( 1, 0 ).toVar();
		let sampleShadow = facing;

		if ( light.isSpotLight ) {

			// Match SpotLightNode even when the material overrides the shadow position.

			const lightVector = lightViewPosition( light ).sub( context.positionView || positionView ).toConst();
			const distance = reference( 'distance', 'float', light ).setGroup( renderGroup );
			const inRange = distance.lessThanEqual( 0 ).or( lightVector.length().lessThan( distance ) );

			sampleShadow = facing.and( inRange );

			if ( ! light.iesMap ) {

				const angle = reference( 'angle', 'float', light ).setGroup( renderGroup );
				const angleCos = lightVector.normalize().dot( lightTargetDirection( light ) );

				sampleShadow = sampleShadow.and( angleCos.greaterThanEqual( angle.cos() ) );

			}

		}

		If( sampleShadow, () => {

			const receiver = this.locate( shadowPositionWorld );
			this._level.assign( this.lookup( receiver.shadowCoord.xy, receiver.level ).level );

			const offset = normal.mul( receiver.getTexelSize( this._level ).add( normalBias ) );
			const coord = this._project( shadowPositionWorld.add( offset ), this._uniforms );

			If( this.isCovered( coord ), () => {

				const { entry, level, position } = this.lookup( coord.xy, this._level );
				this._level.assign( level );
				this._pageEntry.assign( entry );
				this._pageLevel.assign( level );
				this._pagePosition.assign( position.floor() );

				const shadowCoord = vec3( coord.xy, renderer.reversedDepthBuffer ? coord.z.sub( bias ) : coord.z.add( bias ) ).toConst();
				const filterNode = shadow.filterNode || ( renderer.shadowMap.type === BasicShadowMap ? BasicShadowFilter : PCFShadowFilter );

				visibility.assign( filterNode( { depthTexture: this._depthTexture, shadowCoord, shadow, depthLayer: 0, mapSize: this.mapSizeNode } ) );

			} );

		} );

		return mix( 1, visibility, intensity );

	}

	updateShadow( frame ) {

		if ( this.baseLevel === - 1 ) this.baseLevel = this.pool.add( this );

		this.pool.update( frame, this );

	}

	/**
	 * Removes the light from the pool.
	 */
	dispose() {

		if ( this.baseLevel !== - 1 ) {

			this.pool.remove( this );
			this.baseLevel = - 1;

		}

		this.disposeShadowMaterial();

		super.dispose();

	}

}

export { VirtualShadowNode };
