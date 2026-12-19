import { Color, DataTexture, Matrix4, NearestFilter, Vector2 } from 'three/webgpu';
import { clamp, float, Fn, If, ivec2, mix, screenCoordinate, screenSize, smoothstep, texture, textureLoad, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { LEVEL_PAGES, LEVEL_SLOTS } from './VirtualShadowPool.js';

const MODES = [ 'none', 'state', 'level', 'density', 'borders', 'lights' ];

const FRESH = /*@__PURE__*/ vec3( 1, 0.12, 0.08 );
const CACHED = /*@__PURE__*/ vec3( 0.1, 0.8, 0.25 );
const FALLBACK = /*@__PURE__*/ vec3( 0.15, 0.4, 1 );

const _color = /*@__PURE__*/ new Color();

const hue = ( value ) => value.add( vec3( 0, 0.333, 0.667 ) ).mul( Math.PI * 2 ).cos().mul( 0.5 ).add( 0.5 );

/**
 * Visualizes the pages of a {@link VirtualShadowPool} on top of the scene.
 *
 * @three_import import { VirtualShadowHelper } from 'three/addons/tsl/shadows/VirtualShadowHelper.js';
 */
class VirtualShadowHelper {

	/**
	 * Constructs a new helper.
	 *
	 * @param {VirtualShadowPool} pool - The pool to visualize.
	 * @param {Array<VirtualShadowNode>} shadowNodes - The shadow nodes of the pool.
	 * @param {Camera} camera - The camera of the scene pass.
	 */
	constructor( pool, shadowNodes, camera ) {

		this.pool = pool;
		this.shadowNodes = shadowNodes;
		this.camera = camera;

		/**
		 * The light that is visualized.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.light = 0;

		/**
		 * The level of the page table view.
		 *
		 * @type {number}
		 * @default 3
		 */
		this.level = 3;

		/**
		 * Whether the atlas is shown. The tiles are colored by light, finer levels are brighter. Tiles that were
		 * rendered in this frame are white.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.showPool = false;

		/**
		 * Whether the page table of the current light and level is shown.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.showTable = false;

		this._mode = uniform( 0, 'int' );
		this._light = uniform( 0, 'int' );
		this._baseLevel = uniform( 0, 'int' );
		this._origin = uniform( new Vector2() );
		this._showPool = uniform( 0, 'int' );
		this._showTable = uniform( 0, 'int' );
		this._frame = uniform( 0, 'uint' );
		this._clipToWorld = uniform( new Matrix4() );

		this._tiles = new DataTexture( new Uint8Array( pool.pages.length * 4 ), pool.pagesPerAxis, pool.pagesPerAxis );
		this._tiles.minFilter = this._tiles.magFilter = NearestFilter;

	}

	/**
	 * The overlay: `'none'`, `'state'` (green: reused, red: rendered in this frame, blue: coarser page),
	 * `'level'`, `'density'` (texels per pixel, green is 1), `'borders'` or `'lights'`.
	 *
	 * @type {string}
	 * @default 'none'
	 */
	get mode() {

		return MODES[ this._mode.value ];

	}

	set mode( value ) {

		this._mode.value = MODES.indexOf( value );

	}

	/**
	 * Updates the helper. Call it before rendering the pipeline.
	 */
	update() {

		const { pool, shadowNodes } = this;

		const shadowNode = shadowNodes[ this.light ];
		const level = Math.min( this.level, shadowNode.levels - 1 );

		this._light.value = this.light;
		this._baseLevel.value = shadowNode.baseLevel + level;
		this._origin.value.copy( shadowNode.origins[ level ] );
		this._showPool.value = this.showPool ? 1 : 0;
		this._showTable.value = this.showTable ? 1 : 0;

		if ( this.showPool === false ) return;

		const data = this._tiles.image.data;

		for ( const { index, shadowNode, level, renderFrame } of pool.pages ) {

			if ( shadowNode === null ) _color.setRGB( 0.02, 0.02, 0.02 );
			else if ( renderFrame === pool.frame ) _color.setRGB( 1, 1, 1 );
			else _color.setHSL( shadowNodes.indexOf( shadowNode ) / shadowNodes.length, 0.8, 0.65 - 0.5 * level / shadowNode.levels );

			data[ index * 4 ] = _color.r * 255;
			data[ index * 4 + 1 ] = _color.g * 255;
			data[ index * 4 + 2 ] = _color.b * 255;

		}

		this._tiles.needsUpdate = true;

	}

	/**
	 * Returns a node that adds the visualization to the given color.
	 *
	 * @param {Node<vec4>} colorNode - The color of the scene.
	 * @param {TextureNode} depthNode - The depth of the scene.
	 * @return {Node<vec4>} The output color.
	 */
	getNode( colorNode, depthNode ) {

		const { pool, camera } = this;

		this._frame.onRenderUpdate( () => pool.frame & 0xfff );
		this._clipToWorld.onRenderUpdate( ( frame, self ) => self.value.multiplyMatrices( camera.matrixWorld, camera.projectionMatrixInverse ) );

		const isFresh = ( entry ) => entry.shiftRight( 16 ).bitAnd( 0xfff ).equal( this._frame );

		return Fn( ( { renderer } ) => {

			const color = vec4( colorNode ).toVar();
			const uv = screenCoordinate.xy.div( screenSize ).toConst();
			const depth = depthNode.sample( uv ).r.toConst();

			If( this._mode.notEqual( 0 ).and( renderer.reversedDepthBuffer ? depth.greaterThan( 0 ) : depth.lessThan( 1 ) ), () => {

				const clip = this._clipToWorld.mul( vec4( uv.x.mul( 2 ).sub( 1 ), uv.y.mul( - 2 ).add( 1 ), depth, 1 ) ).toConst();
				const position = clip.xyz.div( clip.w ).toConst();
				const luminance = color.rgb.dot( vec3( 0.2126, 0.7152, 0.0722 ) );
				const shade = luminance.div( luminance.add( 0.4 ) ).mul( 0.8 ).add( 0.2 ).toConst();

				const owners = vec3( 0 ).toVar();

				this.shadowNodes.forEach( ( shadowNode, index ) => {

					const { shadowCoord, level, pixelSize, getTexelSize } = shadowNode.locate( position );

					If( shadowNode.isCovered( shadowCoord ), () => {

						_color.setHSL( index / this.shadowNodes.length, 0.8, 0.5 );
						owners.addAssign( vec3( _color.r, _color.g, _color.b ) );

						If( this._light.equal( index ).and( this._mode.notEqual( 5 ) ), () => {

							const page = shadowNode.lookup( shadowCoord.xy, level );

							const state = page.level.greaterThan( level ).select( FALLBACK, isFresh( page.entry ).select( FRESH, CACHED ) );
							const ramp = hue( float( page.level ).mul( 0.11 ) );

							const density = pixelSize.div( getTexelSize( page.level ) ).log2().toConst();
							const heat = mix( mix( vec3( 0.1, 0.9, 0.2 ), vec3( 0.1, 0.2, 1 ), clamp( density.negate().sub( 0.25 ).div( 2 ) ) ), vec3( 1, 0.1, 0.05 ), clamp( density.sub( 0.25 ).div( 2 ) ) );

							const edge = page.position.fract().sub( 0.5 ).abs().toConst();
							const line = smoothstep( 0.47, 0.485, edge.x.max( edge.y ) );

							const overlay = this._mode.equal( 1 ).select( state, this._mode.equal( 2 ).select( ramp, heat ) );

							color.rgb.assign( this._mode.equal( 4 ).select( mix( color.rgb, ramp, line.mul( 0.85 ) ), overlay.mul( shade ) ) );

							If( page.entry.equal( 0 ), () => {

								color.rgb.assign( vec3( shade.mul( 0.4 ) ) );

							} );

						} );

					} ).ElseIf( this._light.equal( index ).and( this._mode.notEqual( 5 ) ), () => {

						color.rgb.mulAssign( 0.4 );

					} );

				} );

				If( this._mode.equal( 5 ), () => {

					color.rgb.assign( owners.div( owners.x.max( owners.y ).max( owners.z ).max( 1e-3 ) ).mul( shade ) );

				} );

			} );

			// insets at the bottom

			const size = screenSize.y.mul( 0.4 ).toConst();
			const inset = ( index ) => screenCoordinate.xy.sub( vec2( size.add( 16 ).mul( index ).add( 16 ), screenSize.y.sub( size ).sub( 16 ) ) ).div( size ).toConst();
			const isInside = ( coord ) => coord.x.greaterThanEqual( 0 ).and( coord.x.lessThan( 1 ) ).and( coord.y.greaterThanEqual( 0 ) ).and( coord.y.lessThan( 1 ) );

			const poolCoord = inset( 0 );
			const tableCoord = inset( this._showPool );

			If( this._showPool.equal( 1 ).and( isInside( poolCoord ) ), () => {

				// darken the tiles by the depth they store

				const texel = ivec2( poolCoord.mul( vec2( pool.renderTarget.width, pool.renderTarget.height ) ) );
				const stored = textureLoad( pool.renderTarget.depthTexture, texel ).r;
				const isEmpty = renderer.reversedDepthBuffer ? stored.equal( 0 ) : stored.equal( 1 );

				color.rgb.assign( texture( this._tiles, poolCoord ).rgb.mul( isEmpty.select( 0.45, 1 ) ) );

			} );

			If( this._showTable.equal( 1 ).and( isInside( tableCoord ) ), () => {

				const page = ivec2( tableCoord.mul( LEVEL_PAGES ) ).add( ivec2( this._origin ) ).bitAnd( ivec2( LEVEL_PAGES - 1 ) ).toConst();
				const entry = pool.tableNode.element( this._baseLevel.mul( LEVEL_SLOTS ).add( page.y.mul( LEVEL_PAGES ) ).add( page.x ) ).toConst();

				color.rgb.assign( entry.equal( uint( 0 ) ).select( vec3( 0.02 ), isFresh( entry ).select( FRESH, CACHED ) ) );

			} );

			return color;

		} )();

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		this._tiles.dispose();

	}

}

export { VirtualShadowHelper };
