import { Color, DataTexture, Matrix4, NearestFilter, Vector2 } from 'three/webgpu';
import { clamp, float, Fn, If, int, ivec2, mix, screenCoordinate, screenSize, smoothstep, texture, textureLoad, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { LEVEL_PAGES, LEVEL_SLOTS } from '../tsl/shadows/VirtualShadowPool.js';

const MODES = [ 'none', 'state', 'level', 'density', 'borders', 'lights', 'updates' ];

const FADE_STEP = Math.ceil( 255 / 6 );
const FRESH = vec3( 1, 0.12, 0.08 );
const CACHED = vec3( 0.1, 0.8, 0.25 );
const FALLBACK = vec3( 0.15, 0.4, 1 );

const _color = new Color();

const hue = ( value ) => value.add( vec3( 0, 0.333, 0.667 ) ).mul( Math.PI * 2 ).cos().mul( 0.5 ).add( 0.5 );

/**
 * Visualizes virtual shadow map pages over the rendered scene. Use the node
 * returned by {@link VirtualShadowMapHelper#getNode} as the pipeline output
 * and call {@link VirtualShadowMapHelper#update} before rendering each frame.
 *
 * @three_import import { VirtualShadowMapHelper } from 'three/addons/helpers/VirtualShadowMapHelper.js';
 */
class VirtualShadowMapHelper {

	/**
	 * @param {VirtualShadowPool} pool - The shared shadow page pool.
	 * @param {Array<VirtualShadowNode>} shadowNodes - The shadows to inspect, in light order.
	 * @param {Camera} camera - The camera used to render the depth texture.
	 */
	constructor( pool, shadowNodes, camera ) {

		this.pool = pool;
		this.shadowNodes = shadowNodes;
		this.camera = camera;


		/**
		 * Index of the shadow node to inspect.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.light = 0;

		/**
		 * Clipmap level shown in the page table.
		 *
		 * @type {number}
		 * @default 3
		 */
		this.level = 3;

		/**
		 * Whether to display the physical page pool.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.showPool = false;

		/**
		 * Whether to display the selected page table.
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
		this._clipToWorld = uniform( new Matrix4() );

		this._tiles = new DataTexture( new Uint8Array( pool.pages.length * 4 ), pool.pagesPerAxis, pool.pagesPerAxis );
		this._tiles.minFilter = this._tiles.magFilter = NearestFilter;

	}

	/**
	 * The overlay mode. The 'updates' view outlines pages, shades fine to coarse
	 * levels from blue to purple and briefly highlights redrawn pages in gold.
	 *
	 * @type {'none'|'state'|'level'|'density'|'borders'|'lights'|'updates'}
	 * @default 'none'
	 */
	get mode() {

		return MODES[ this._mode.value ];

	}

	set mode( value ) {

		this._mode.value = MODES.indexOf( value );

	}

	/**
	 * Updates the selected light, page table and pool visualization.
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

		if ( this.showPool === false && this.showTable === false && this.mode !== 'state' && this.mode !== 'updates' ) return;

		// Alpha fades over six frames. Only the most recent redraw has full alpha.

		const data = this._tiles.image.data;

		for ( const { index, shadowNode, level, renderFrame } of pool.pages ) {

			if ( shadowNode === null ) _color.setRGB( 0.02, 0.02, 0.02 );
			else if ( renderFrame === pool.frame ) _color.setRGB( 1, 1, 1 );
			else _color.setHSL( shadowNodes.indexOf( shadowNode ) / shadowNodes.length, 0.8, 0.65 - 0.5 * level / shadowNode.levels );

			data[ index * 4 ] = _color.r * 255;
			data[ index * 4 + 1 ] = _color.g * 255;
			data[ index * 4 + 2 ] = _color.b * 255;
			data[ index * 4 + 3 ] = shadowNode !== null && renderFrame >= 0 ? Math.max( 0, 255 - ( pool.frame - renderFrame ) * FADE_STEP ) : 0;

		}

		this._tiles.needsUpdate = true;

	}

	/**
	 * Composites the debug overlays over the scene color.
	 *
	 * @param {Node} colorNode - The scene color.
	 * @param {TextureNode} depthNode - The scene depth.
	 * @return {Node<vec4>} The composited color.
	 */
	getNode( colorNode, depthNode ) {

		const { pool, camera } = this;

		this._clipToWorld.onRenderUpdate( ( frame, self ) => self.value.multiplyMatrices( camera.matrixWorld, camera.projectionMatrixInverse ) );

		const freshness = ( entry ) => textureLoad( this._tiles, ivec2( int( entry.bitAnd( 0xff ) ), int( entry.shiftRight( 8 ).bitAnd( 0xff ) ) ) ).a;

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

							const recent = freshness( page.entry ).toConst();
							const state = page.level.greaterThan( level ).select( FALLBACK, recent.equal( 1 ).select( FRESH, CACHED ) );
							const ramp = hue( float( page.level ).mul( 0.11 ) );

							const density = pixelSize.div( getTexelSize( page.level ) ).log2().toConst();
							const heat = mix( mix( vec3( 0.1, 0.9, 0.2 ), vec3( 0.1, 0.2, 1 ), clamp( density.negate().sub( 0.25 ).div( 2 ) ) ), vec3( 1, 0.1, 0.05 ), clamp( density.sub( 0.25 ).div( 2 ) ) );

							const edge = page.position.fract().sub( 0.5 ).abs().toConst();
							const line = smoothstep( 0.47, 0.485, edge.x.max( edge.y ) );

							const detail = mix( vec3( 0.01, 0.53, 1 ), vec3( 0.52, 0.04, 0.94 ), clamp( float( page.level ).div( Math.max( 1, shadowNode.levels - 1 ) ) ) );
							const updates = mix( mix( detail, vec3( 1, 0.58, 0.02 ), recent ), vec3( 0.03 ), line.mul( 0.65 ) );
							const overlay = this._mode.equal( 6 ).select( updates, this._mode.equal( 1 ).select( state, this._mode.equal( 2 ).select( ramp, heat ) ) );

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

				color.rgb.assign( entry.equal( uint( 0 ) ).select( vec3( 0.02 ), freshness( entry ).equal( 1 ).select( FRESH, CACHED ) ) );

			} );

			return color;

		} )();

	}

	/**
	 * Frees the texture used to visualize the pool.
	 */
	dispose() {

		this._tiles.dispose();

	}

}

export { VirtualShadowMapHelper };
