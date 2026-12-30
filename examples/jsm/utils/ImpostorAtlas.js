import {
	Box3,
	DataTexture,
	DoubleSide,
	HalfFloatType,
	LinearFilter,
	LinearMipmapLinearFilter,
	MathUtils,
	Matrix4,
	Mesh,
	MeshStandardNodeMaterial,
	NearestFilter,
	NodeMaterial,
	NoColorSpace,
	OrthographicCamera,
	QuadMesh,
	RenderTarget,
	Scene,
	Sphere,
	SRGBColorSpace,
	UnsignedByteType,
	Vector2,
	Vector3,
	Vector4
} from 'three/webgpu';

import {
	Fn, If, atan, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dFdx, dFdy, diffuseColor, float, floor, fract, int,
	ivec2, length, max, min, mix, mod, modelWorldMatrixInverse, mrt, normalLocal, normalWorld, normalize, positionPrevious, screenCoordinate, select,
	smoothstep, step, texture, textureLoad, transformNormalToView, uniform, uniformArray, varyingProperty, vec2, vec3, vec4, vertexIndex
} from 'three/tsl';

import { impostorBlendLinear } from '../tsl/utils/ImpostorUtils.js';

// the texels around the silhouettes are filled with the nearest colors up to this distance, so the mipmaps don't
// blend the background into the edges

const FILL_RADII = [ 1, 2, 4, 8 ];

const _box = /*@__PURE__*/ new Box3();
const _inverse = /*@__PURE__*/ new Matrix4();
const _vector = /*@__PURE__*/ new Vector3();
const _clearColor = /*@__PURE__*/ new Vector4();

// the vertices of the card, two triangles: x from -1 to 1, y from 0 to 1

const CARD_VERTICES = 6;

// the atlases before the bake: nothing is seen

const _emptyTexture = /*@__PURE__*/ new DataTexture( new Uint8Array( 4 ), 1, 1 );
_emptyTexture.needsUpdate = true;

// the varyings of the card: the views nearest to the camera ( x: the view, y: its blend with the next view, z: the row,
// w: the height on the card ) and the coordinate on the card

const _vTile = /*@__PURE__*/ varyingProperty( 'vec4', 'vImpostorTile' );
const _vQuad = /*@__PURE__*/ varyingProperty( 'vec2', 'vImpostorUv' );

/**
 * The views of an object baked into atlases, drawn by impostors: `azimuths` views around the y axis of the object for
 * each elevation, one column per azimuth and one row per elevation. Each atlas is one output of the bake, written in one
 * render with MRT through the materials of the object, so alpha tests and custom nodes are evaluated as in the regular
 * draws:
 *
 * - `albedo`: the diffuse color of the material, the coverage of the views in alpha,
 * - `normal`: the shading normal in the space of the object, encoded in `[ 0, 1 ]`,
 * - custom outputs, for example occlusion terms of the material, see {@link ImpostorAtlas#outputs}.
 *
 * The views are multisampled, the texels around the silhouettes are filled with the nearest colors and the atlases
 * have mipmaps.
 *
 * The atlas is shared: by the {@link Impostor} meshes drawing it, alone or as levels of LOD objects, and by the meshlet
 * drawing pipelines, which draw it in place of meshes once they are small on the screen, see
 * `MeshletDrawingPipeline.setImpostor()`. It is baked before it is drawn while {@link ImpostorAtlas#needsUpdate} is
 * set, the first time and after a change of the object, or by {@link ImpostorAtlas#bake}. Its material reads the views with {@link ImpostorAtlas#sample}, which blends the views
 * nearest to the camera with {@link ImpostorAtlas#impostorBlendNode}, on a card that turns about the y axis of the object toward
 * the camera and tilts with the elevation of the view.
 *
 * The layout of the views ( {@link ImpostorAtlas#azimuths}, {@link ImpostorAtlas#elevations},
 * {@link ImpostorAtlas#maxElevation} ) and {@link ImpostorAtlas#impostorBlendNode} are set before the atlas is used, the
 * other options before a bake.
 *
 * ```js
 * const atlas = new ImpostorAtlas( tree );
 * atlas.tileWidth = 256;
 *
 * lod.addLevel( new Impostor( atlas ), 150 );
 *
 * renderer.drawingPipeline.setImpostor( tree, atlas );
 * ```
 *
 * This class is experimental and its interface might change.
 *
 * @three_import import { ImpostorAtlas } from 'three/addons/utils/ImpostorAtlas.js';
 */
class ImpostorAtlas {

	/**
	 * Constructs a new impostor atlas of an object. Its views are baked by {@link ImpostorAtlas#bake}, or before it is
	 * drawn the first time.
	 *
	 * @param {Object3D} object - The object: its meshes in the space of the object. Instanced meshes are baked as one instance.
	 */
	constructor( object ) {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isImpostorAtlas = true;

		/**
		 * The object baked into the views.
		 *
		 * @type {Object3D}
		 */
		this.object = object;

		/**
		 * The number of views around the y axis of the object. Set before the impostor is used.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.azimuths = 8;

		/**
		 * The number of rows of views, evenly spaced from the horizon to {@link ImpostorAtlas#maxElevation}. Set before the
		 * impostor is used.
		 *
		 * @type {number}
		 * @default 3
		 */
		this.elevations = 3;

		/**
		 * The elevation of the highest row of views in radians. Set before the impostor is used.
		 *
		 * @type {number}
		 * @default 0.8
		 */
		this.maxElevation = 0.8;

		/**
		 * The TSL function that blends the views nearest to the camera into the value of an output, see
		 * {@link ImpostorAtlas#sample}: `impostorBlendLinear()` or `impostorBlendDither()` of
		 * {@link module:ImpostorUtils}, or a custom function with their inputs, which reads the views with
		 * {@link ImpostorAtlas#sampleRow}. Set before the impostor is used.
		 *
		 * @type {Function}
		 * @default impostorBlendLinear
		 */
		this.impostorBlendNode = impostorBlendLinear;

		/**
		 * The width of a view in texels, the height follows the aspect of the object.
		 *
		 * @type {number}
		 * @default 128
		 */
		this.tileWidth = 128;

		/**
		 * The samples of the multisampled views.
		 *
		 * @type {number}
		 * @default 4
		 */
		this.samples = 4;

		/**
		 * Custom outputs, evaluated in the materials of the object.
		 *
		 * @type {Object<string, Node<vec4>>}
		 */
		this.outputs = {};

		/**
		 * Whether the views are baked again before the atlas is drawn next, by the {@link Impostor} meshes and the meshlet
		 * drawing pipelines drawing it. Set it after a change of the object or of the options of the bake, reset by
		 * {@link ImpostorAtlas#bake}.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.needsUpdate = true;

		/**
		 * The UUID of the atlas.
		 *
		 * @type {string}
		 * @readonly
		 */
		this.uuid = MathUtils.generateUUID();

		/**
		 * The atlases of the outputs of the bake, `null` until the views are baked.
		 *
		 * @type {?Object<string, Texture>}
		 * @readonly
		 */
		this.textures = null;

		/**
		 * The center of the views in the space of the object. Updated by {@link ImpostorAtlas#bake}.
		 *
		 * @type {Vector3}
		 * @readonly
		 */
		this.center = new Vector3();

		/**
		 * The half width of the views, the distance of the object to the y axis through the center. Updated by
		 * {@link ImpostorAtlas#bake}.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.halfWidth = 0;

		/**
		 * The half height of the views of each elevation. Updated by {@link ImpostorAtlas#bake}.
		 *
		 * @type {Array<number>}
		 * @readonly
		 */
		this.halfHeights = [];

		/**
		 * The size of a view in texels. Updated by {@link ImpostorAtlas#bake}.
		 *
		 * @type {Vector2}
		 * @readonly
		 */
		this.tileSize = new Vector2();

		/**
		 * The bounding sphere of the views in the space of the object. Updated by {@link ImpostorAtlas#bake}.
		 *
		 * @type {Sphere}
		 * @readonly
		 */
		this.boundingSphere = new Sphere();

		/**
		 * The radius in pixels of the bounding sphere on the screen below which objects are drawn as impostors.
		 *
		 * @type {number}
		 * @default 24
		 */
		this.screenRadius = 24;

		/**
		 * The radius in shadow map texels of the bounding sphere below which shadow casters are drawn as impostors.
		 *
		 * @type {number}
		 * @default 12
		 */
		this.shadowScreenRadius = 12;

		/**
		 * The alpha test of the default material.
		 *
		 * @type {number}
		 * @default 0.5
		 */
		this.alphaTest = 0.5;

		this._atlases = null;
		this._maps = {};
		this._card = null;
		this._frame = null;
		this._material = null;

		// the cards are culled by the bounds of the object until the views are baked

		new Box3().setFromObject( object ).getBoundingSphere( this.boundingSphere );

	}

	/**
	 * Returns the elevation of each row of views in radians, from the horizon to the highest one.
	 *
	 * @private
	 * @return {Array<number>} The elevations.
	 */
	_getElevations() {

		const rows = Math.max( 1, this.elevations );

		return Array.from( { length: rows }, ( value, i ) => rows > 1 ? i / ( rows - 1 ) * this.maxElevation : 0 );

	}

	/**
	 * Returns the frame of the views as uniforms, updated by the bake: materials built before a bake follow it. The
	 * number of rows is fixed when the frame is created.
	 *
	 * @private
	 * @return {Object} The uniforms.
	 */
	_getFrame() {

		if ( this._frame === null ) {

			const rows = Math.max( 1, this.elevations );

			this._frame = {
				center: uniform( this.center ),
				halfWidth: uniform( this.halfWidth ),
				halfHeights: uniformArray( this.halfHeights.length === rows ? this.halfHeights.slice() : new Array( rows ).fill( 0 ), 'float' ),
				anchors: uniformArray( this.halfHeights.length === rows ? this._getRowAnchors() : new Array( rows ).fill( 0 ), 'float' ),
				tileSize: uniform( this.tileSize )
			};

		}

		return this._frame;

	}

	/**
	 * The material of the impostor, a standard material showing the baked albedo and normals by default, alpha-tested
	 * with alpha to coverage. Custom materials read the atlases with {@link ImpostorAtlas#sample}, before or after the
	 * bake. Alpha-tested materials discard the background of the views.
	 *
	 * @type {Material}
	 */
	get material() {

		if ( this._material === null ) this.material = this._createMaterial();

		return this._material;

	}

	set material( value ) {

		// a node material without a position node gets the one of the card, which faces the camera and the light: its
		// shadow is cast by its front, not by the side opposite to the material. A material already used is built again

		if ( value !== null && value.isNodeMaterial === true && ( value.positionNode === null || value.positionNode === undefined ) ) {

			value.positionNode = this._getCardNodes().positionNode;
			value.needsUpdate = true;

		}

		if ( value !== null && value.shadowSide === null ) {

			value.shadowSide = DoubleSide;
			value.needsUpdate = true;

		}

		this._material = value;

	}

	/**
	 * Returns the nodes of the card: its position in the space of the object, turned toward the camera ( or facing the
	 * light in orthographic projections like shadow maps ), and the direction to the camera. The card assigns the
	 * varyings read by {@link ImpostorAtlas#sample}. The meshlet drawing pipelines draw the card with the model matrices of
	 * each instance.
	 *
	 * @private
	 * @return {{positionNode: Node<vec3>, forward: Node<vec3>}} The nodes of the card.
	 */
	_getCardNodes() {

		if ( this._card !== null ) return this._card;

		const { center, halfWidth, halfHeights, anchors } = this._getFrame();
		const azimuths = this.azimuths;
		const elevations = this._getElevations();
		const rows = elevations.length;
		const firstElevation = elevations[ 0 ];
		const rowScale = rows > 1 ? ( rows - 1 ) / ( elevations[ rows - 1 ] - elevations[ 0 ] ) : 0;

		// the direction to the camera in the space of the object, the view direction of orthographic cameras like the
		// cameras of shadow passes

		const perspective = cameraProjectionMatrix.element( 3 ).w.lessThan( 0.5 );
		const viewBackward = vec3( cameraViewMatrix.element( 0 ).z, cameraViewMatrix.element( 1 ).z, cameraViewMatrix.element( 2 ).z );
		const toCamera = select( perspective, modelWorldMatrixInverse.mul( vec4( cameraPosition, 1.0 ) ).xyz.sub( center ), modelWorldMatrixInverse.mul( vec4( viewBackward, 0.0 ) ).xyz );
		const forward = normalize( toCamera );

		const positionNode = Fn( ( builder ) => {

			// the corners of the two triangles of the card: x from -1 to 1, y from 0 to 1

			const corner = vertexIndex.mod( CARD_VERTICES );
			const x = select( corner.equal( 1 ).or( corner.equal( 2 ) ).or( corner.equal( 4 ) ), float( 1 ), float( - 1 ) );
			const y = select( corner.equal( 2 ).or( corner.equal( 4 ) ).or( corner.equal( 5 ) ), float( 1 ), float( 0 ) );

			const flat = max( length( toCamera.xz ), 1e-6 ).toVar();
			const right = vec3( toCamera.z, 0, toCamera.x.negate() ).div( flat );
			const up = cross( forward, right );

			// the views baked around the y axis and the rows of their elevations

			const turn = atan( toCamera.x, toCamera.z ).mul( azimuths / ( 2 * Math.PI ) ).add( azimuths ).toVar();
			const row = clamp( atan( toCamera.y, flat ).sub( firstElevation ).mul( rowScale ), 0.0, rows - 1 ).toVar();
			const rowA = int( floor( row ) );
			const rowB = min( rowA.add( 1 ), int( rows - 1 ) );

			// the views of the two rows keep their size in the world and are moved to the anchor of the impostor seen from
			// the camera ( see _getRowAnchors() ): a view stretched to the height between the rows would move the foot of a
			// tree up or down by the difference of their heights. The card covers the views of both rows

			const anchor = center.y.mul( flat ).div( max( length( toCamera ), 1e-6 ) );
			const shiftA = anchors.element( rowA ).sub( anchor ), shiftB = anchors.element( rowB ).sub( anchor );
			const bottom = min( shiftA.sub( halfHeights.element( rowA ) ), shiftB.sub( halfHeights.element( rowB ) ) );
			const top = max( shiftA.add( halfHeights.element( rowA ) ), shiftB.add( halfHeights.element( rowB ) ) );
			const height = mix( bottom, top, y );

			_vTile.assign( vec4( mod( floor( turn ), azimuths ), fract( turn ), row, height.add( anchor ) ) );
			_vQuad.assign( vec2( x.mul( 0.5 ).add( 0.5 ), y ) );

			// the card seen by the camera stands in front of the object, half its width toward the camera, scaled about the
			// camera so it covers the same pixels: through the middle of the object, the bottom of the views, the front of
			// the foot, would be under the ground and hidden by it. In orthographic projections like the shadow maps the
			// card stands behind the object, half its width away from the light, so the two cards don't cross and the card
			// seen by the camera isn't shadowed by its own impostor. Its foot stays at the foot of the object: pushed back
			// there, it would be under the ground in front of it, which would hide the shadow of the trunk from the light

			const point = center.add( right.mul( x.mul( halfWidth ) ) ).add( up.mul( height ) ).toVar();
			const eye = center.add( toCamera );
			const scale = max( float( 1 ).sub( halfWidth.div( max( length( toCamera ), 1e-6 ) ) ), 0.5 );
			const position = select( perspective, eye.add( point.sub( eye ).mul( scale ) ), point.sub( forward.mul( halfWidth.mul( smoothstep( 0, center.y.mul( 1.2 ), point.y ) ) ) ) ).toVar();

			// the card faces the camera

			normalLocal.assign( forward );

			// the velocity of the point of the card in the world: the card has no positions of its own, the previous
			// position would be the origin of the object, and temporal effects would reproject far off

			if ( builder.needsPreviousData() ) positionPrevious.assign( position );

			return position;

		} )();

		this._card = { positionNode, forward };

		return this._card;

	}

	/**
	 * Returns the anchor of each row of views: the height of the center above the anchor of the impostor seen at the
	 * elevation of the row, the anchor being the point of the y axis through the center at the origin of the object, like
	 * the foot of a tree. The views of the rows are drawn at the height they would have in the world, moved so the anchor
	 * stays where it is seen from the camera: stretching them to the height of an elevation between the rows would move
	 * the foot of a tree by the difference of the heights.
	 *
	 * @private
	 * @return {Array<number>} The anchors of the rows.
	 */
	_getRowAnchors() {

		return this._getElevations().map( ( elevation ) => this.center.y * Math.cos( elevation ) );

	}

	/**
	 * Returns the value of an output of the bake for the current fragment of the impostor: the views nearest to the
	 * camera, blended by {@link ImpostorAtlas#impostorBlendNode}. The `albedo` output returns the blended coverage in its
	 * alpha. Only valid in the materials of impostors.
	 *
	 * @param {string} [name='albedo'] - The name of the output.
	 * @return {Node<vec4>} The value.
	 */
	sample( name = 'albedo' ) {

		return this.impostorBlendNode( { atlas: this, name, row: _vTile.z, blend: _vTile.y } );

	}

	/**
	 * Returns the two views of a row nearest to the azimuth of the camera, for the current fragment of the impostor:
	 * the values of an output and the coverage of the views. They are blended by the blend functions, see
	 * {@link ImpostorAtlas#impostorBlendNode}. Only valid in the materials of impostors.
	 *
	 * @param {string} name - The name of the output.
	 * @param {Node<float>} row - The row of views.
	 * @return {{valueA: Node<vec4>, valueB: Node<vec4>, alphaA: Node<float>, alphaB: Node<float>}} The two views.
	 */
	sampleRow( name, row ) {

		const rows = this._getElevations().length;
		const grid = vec2( this.azimuths, rows );

		row = min( row, rows - 1 );

		// the index of the view, rounded: the interpolation of the varying can return 6.9999 for 7, and the next view
		// would be the eighth column, past the views, instead of the first

		const view = floor( _vTile.x.add( 0.5 ) );

		// the height in the view of the row: the height on the quad above the anchor, at the size of the view in the
		// world ( see _getRowAnchors() ). The views are stored from the top, the first row of texels of a view is its top,
		// the quad covers the views of two rows and outside of a view nothing is seen

		const { halfHeights, anchors, tileSize } = this._getFrame();

		const halfHeight = halfHeights.element( int( row ) );
		const height = _vTile.w.sub( anchors.element( int( row ) ) );
		const y = float( 0.5 ).sub( height.div( halfHeight.mul( 2 ) ) );
		const inside = step( 0, y ).mul( step( y, 1 ) );

		// the texels at the borders of a view, half a texel inside

		const border = vec2( 0.5 ).div( tileSize );
		const inView = clamp( vec2( _vQuad.x, y ), border, vec2( 1 ).sub( border ) );
		const uvA = vec2( view, row ).add( inView ).div( grid );
		const uvB = vec2( mod( view.add( 1 ), this.azimuths ), row ).add( inView ).div( grid );

		// the derivatives in the view, the views change between neighbor fragments

		const toView = vec2( 1, float( - 0.5 ).div( halfHeight ) ).div( grid );
		const gx = vec2( dFdx( _vQuad.x ), dFdx( _vTile.w ) ).mul( toView );
		const gy = vec2( dFdy( _vQuad.x ), dFdy( _vTile.w ) ).mul( toView );

		const albedoMap = this._getMap( 'albedo' );
		const map = this._getMap( name );

		const albedoA = albedoMap.sample( uvA ).grad( gx, gy );
		const albedoB = albedoMap.sample( uvB ).grad( gx, gy );

		return {
			valueA: map === albedoMap ? albedoA : map.sample( uvA ).grad( gx, gy ),
			valueB: map === albedoMap ? albedoB : map.sample( uvB ).grad( gx, gy ),
			alphaA: albedoA.a.mul( inside ),
			alphaB: albedoB.a.mul( inside )
		};

	}

	/**
	 * Returns the texture node of an atlas, which follows the bakes.
	 *
	 * @private
	 * @param {string} name - The name of the output.
	 * @return {TextureNode} The texture node.
	 */
	_getMap( name ) {

		if ( this._maps[ name ] === undefined ) this._maps[ name ] = texture( this.textures !== null && this.textures[ name ] ? this.textures[ name ] : _emptyTexture );

		return this._maps[ name ];

	}

	/**
	 * Creates the default material of the impostor: a standard material with the baked albedo, coverage and normals.
	 *
	 * @private
	 * @return {MeshStandardNodeMaterial} The material.
	 */
	_createMaterial() {

		const material = new MeshStandardNodeMaterial( { roughness: 1, metalness: 0 } );
		material.colorNode = this.sample( 'albedo' );
		material.normalNode = transformNormalToView( normalize( this.sample( 'normal' ).xyz.mul( 2 ).sub( 1 ) ) );
		material.alphaTest = this.alphaTest;

		// with MSAA, the edges of the views are antialiased instead of cut by the alpha test
		material.alphaToCoverage = true;

		return material;

	}

	/**
	 * Bakes the views of the object and resets {@link ImpostorAtlas#needsUpdate}. It can be baked again, after a change
	 * of the object or of the options: the atlases are replaced, the materials sampling them follow.
	 *
	 * @param {WebGPURenderer} renderer - The renderer.
	 * @return {ImpostorAtlas} A reference to this atlas.
	 */
	bake( renderer ) {

		// the bake issues GPU work immediately, so the renderer must be ready
		if ( renderer.initialized === false ) {

			throw new Error( 'THREE.ImpostorAtlas: .bake() called before the renderer is initialized. Use "await renderer.init();" first.' );

		}

		const { object, azimuths, tileWidth, samples, outputs } = this;
		const elevations = this._getElevations();

		object.updateWorldMatrix( true, true );
		_inverse.copy( object.matrixWorld ).invert();

		// the meshes in the space of the object

		const scene = new Scene();

		object.traverse( ( child ) => {

			if ( child.isMesh !== true || child.visible === false ) return;

			const mesh = new Mesh( child.geometry, child.material );
			mesh.matrixAutoUpdate = false;
			mesh.matrix.multiplyMatrices( _inverse, child.matrixWorld );
			mesh.frustumCulled = false;

			scene.add( mesh );

		} );

		scene.updateMatrixWorld( true );

		// the frame of the views: the vertical axis through the center of the bounds, the largest distance of the vertices
		// to the axis and the half heights of the views at each elevation

		_box.makeEmpty();

		for ( const mesh of scene.children ) {

			const position = mesh.geometry.attributes.position;

			for ( let i = 0; i < position.count; i ++ ) _box.expandByPoint( _vector.fromBufferAttribute( position, i ).applyMatrix4( mesh.matrix ) );

		}

		const center = _box.getCenter( this.center );
		const halfY = ( _box.max.y - _box.min.y ) / 2;

		let radius = 0;

		for ( const mesh of scene.children ) {

			const position = mesh.geometry.attributes.position;

			for ( let i = 0; i < position.count; i ++ ) {

				_vector.fromBufferAttribute( position, i ).applyMatrix4( mesh.matrix );

				radius = Math.max( radius, Math.hypot( _vector.x - center.x, _vector.z - center.z ) );

			}

		}

		const halfWidth = radius * 1.02 + 1e-4;
		const halfHeights = elevations.map( ( elevation ) => ( halfY * Math.cos( elevation ) + radius * Math.sin( elevation ) ) * 1.02 + 1e-4 );

		// the views keep the aspect of the tallest view

		const tileHeight = Math.max( 4, Math.round( tileWidth * Math.max( ...halfHeights ) / halfWidth ) );
		const rows = elevations.length;
		const width = azimuths * tileWidth;
		const height = rows * tileHeight;

		// the views, multisampled, then the filled atlases with mipmaps

		const names = [ 'albedo', 'normal', ...Object.keys( outputs ) ];

		const views = new RenderTarget( width, height, { count: names.length, samples, type: HalfFloatType, depthBuffer: true, minFilter: NearestFilter, magFilter: NearestFilter } );

		names.forEach( ( name, i ) => views.textures[ i ].name = name );

		const atlases = names.map( ( name ) => {

			const target = new RenderTarget( width, height, { type: UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter } );

			target.texture.name = name;
			target.texture.colorSpace = name === 'albedo' ? SRGBColorSpace : NoColorSpace;
			target.texture.anisotropy = 4;

			return target;

		} );

		// the bake can run in another render call, like a shadow pass drawing the impostor the first time: its state is
		// saved and restored, and its custom render object function is not used by the views

		const previous = {
			target: renderer.getRenderTarget(),
			mrt: renderer.getMRT(),
			autoClear: renderer.autoClear,
			clearColor: renderer.getClearColor( _clearColor ).clone(),
			clearAlpha: renderer.getClearAlpha(),
			renderObjectFunction: renderer.getRenderObjectFunction()
		};

		renderer.setRenderObjectFunction( null );
		renderer.autoClear = false;
		renderer.setClearColor( 0x000000, 0 );

		// the outputs: written fragments are covered, the normals in the space of the object, which is the world space of the bake

		renderer.setMRT( mrt( {
			albedo: vec4( diffuseColor.rgb, 1 ),
			normal: vec4( normalWorld.mul( 0.5 ).add( 0.5 ), 1 ),
			...outputs
		} ) );

		renderer.setRenderTarget( views );
		renderer.clear();

		views.scissorTest = true;

		const distance = Math.hypot( halfWidth, halfY ) * 2 + 1;
		const camera = new OrthographicCamera( - halfWidth, halfWidth, 1, - 1, distance * 0.25, distance * 2 );

		for ( let row = 0; row < rows; row ++ ) {

			const elevation = elevations[ row ];

			camera.top = halfHeights[ row ];
			camera.bottom = - halfHeights[ row ];
			camera.updateProjectionMatrix();

			for ( let view = 0; view < azimuths; view ++ ) {

				const azimuth = view / azimuths * Math.PI * 2;

				camera.position.set( Math.sin( azimuth ) * Math.cos( elevation ), Math.sin( elevation ), Math.cos( azimuth ) * Math.cos( elevation ) ).multiplyScalar( distance ).add( center );
				camera.lookAt( center );
				camera.updateMatrixWorld();

				views.viewport.set( view * tileWidth, row * tileHeight, tileWidth, tileHeight );
				views.scissor.copy( views.viewport );

				renderer.render( scene, camera );

			}

		}

		renderer.setMRT( null );

		// the coverage of the multisampled views is resolved into the alpha of the albedo, the outputs are divided by it

		const quad = new QuadMesh();
		const albedoView = views.textures[ 0 ];
		const tile = vec2( tileWidth, tileHeight );

		for ( let i = 0; i < names.length; i ++ ) {

			const source = views.textures[ i ];

			quad.material = new NodeMaterial();
			quad.material.fragmentNode = Fn( () => {

				const pixel = floor( screenCoordinate.xy );
				const coverage = textureLoad( albedoView, ivec2( pixel ) ).a;
				const value = textureLoad( source, ivec2( pixel ) ).div( max( coverage, 1e-4 ) ).toVar();

				If( coverage.lessThan( 0.02 ), () => {

					// the empty texels take the nearest covered texels of the same view

					const low = floor( pixel.div( tile ) ).mul( tile );
					const high = low.add( tile ).sub( 1 );
					const sum = vec4( 0 ).toVar();
					const weight = float( 0 ).toVar();

					for ( const radius of FILL_RADII ) {

						If( weight.equal( 0 ), () => {

							for ( let y = - 1; y <= 1; y ++ ) {

								for ( let x = - 1; x <= 1; x ++ ) {

									const neighbor = ivec2( clamp( pixel.add( vec2( x * radius, y * radius ) ), low, high ) );
									const neighborCoverage = textureLoad( albedoView, neighbor ).a;
									const w = step( 0.02, neighborCoverage );

									sum.addAssign( textureLoad( source, neighbor ).div( max( neighborCoverage, 1e-4 ) ).mul( w ) );
									weight.addAssign( w );

								}

							}

						} );

					}

					value.assign( sum.div( max( weight, 1 ) ) );

				} );

				// the albedo keeps the coverage

				return i === 0 ? vec4( value.rgb, coverage ) : value;

			} )();

			renderer.setRenderTarget( atlases[ i ] );
			quad.render( renderer );
			quad.material.dispose();

		}

		renderer.setRenderTarget( previous.target );
		renderer.setMRT( previous.mrt );
		renderer.setClearColor( previous.clearColor, previous.clearAlpha );
		renderer.setRenderObjectFunction( previous.renderObjectFunction );
		renderer.autoClear = previous.autoClear;

		views.dispose();

		const textures = {};

		names.forEach( ( name, i ) => textures[ name ] = atlases[ i ].texture );

		// the frame of the views; the uniforms of materials already sampling the views follow it

		if ( this._atlases !== null ) for ( const target of this._atlases ) target.dispose();

		this._atlases = atlases;
		this.textures = textures;
		this.halfWidth = halfWidth;
		this.halfHeights = halfHeights;
		this.tileSize.set( tileWidth, tileHeight );
		this.boundingSphere.set( center, Math.hypot( halfWidth, Math.max( ...halfHeights ) ) );

		const frame = this._getFrame();

		frame.halfWidth.value = halfWidth;
		frame.halfHeights.array = halfHeights.slice();
		frame.anchors.array = this._getRowAnchors();

		for ( const map in this._maps ) this._maps[ map ].value = textures[ map ] || _emptyTexture;

		this.needsUpdate = false;

		return this;

	}

	/**
	 * Frees the GPU-related resources of the atlas: its textures and material.
	 */
	dispose() {

		if ( this._atlases !== null ) for ( const target of this._atlases ) target.dispose();

		if ( this._material !== null ) this._material.dispose();

		this._atlases = null;
		this.textures = null;
		this.needsUpdate = true;

	}

}

export { ImpostorAtlas };
