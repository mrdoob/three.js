import { DataTexture, FloatType, MathUtils, RedFormat, Node, NodeUpdateType } from 'three/webgpu';
import { Fn, If, float, vec2, vec4, uv, cos, sin, floor, rand, select, texture, uniform, screenCoordinate, convertToTexture } from 'three/tsl';

/**
 * Post processing node for creating a digital glitch effect.
 *
 * @augments Node
 * @three_import import { glitch } from 'three/addons/tsl/display/GlitchNode.js';
 */
class GlitchNode extends Node {

	static get type() {

		return 'GlitchNode';

	}

	/**
	 * Constructs a new glitch node.
	 *
	 * @param {TextureNode} textureNode - The texture node that represents the input of the effect.
	 * @param {number} [dtSize=64] - The size of the displacement texture for digital glitch squares.
	 */
	constructor( textureNode, dtSize = 64 ) {

		super( 'vec4' );

		/**
		 * The texture node that represents the input of the effect.
		 *
		 * @type {TextureNode}
		 */
		this.textureNode = textureNode;

		/**
		 * Whether to noticeably increase the effect intensity or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.goWild = false;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node
		 * picks new random values once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		// internals

		this._heightMap = this._generateHeightmap( dtSize );

		this._bypass = uniform( 0 );
		this._amount = uniform( 0.08 );
		this._angle = uniform( 0.02 );
		this._seed = uniform( 0.02 );
		this._seedX = uniform( 0.02 );
		this._seedY = uniform( 0.02 );
		this._distortionX = uniform( 0.5 );
		this._distortionY = uniform( 0.6 );
		this._colS = uniform( 0.05 );

		this._curF = 0;
		this._randX = 0;

		this._generateTrigger();

	}

	/**
	 * Picks the random values of the current frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( /* frame */ ) {

		this._seed.value = Math.random();
		this._bypass.value = 0;

		if ( this._curF % this._randX === 0 || this.goWild === true ) {

			this._amount.value = Math.random() / 30;
			this._angle.value = MathUtils.randFloat( - Math.PI, Math.PI );
			this._seedX.value = MathUtils.randFloat( - 1, 1 );
			this._seedY.value = MathUtils.randFloat( - 1, 1 );
			this._distortionX.value = MathUtils.randFloat( 0, 1 );
			this._distortionY.value = MathUtils.randFloat( 0, 1 );
			this._curF = 0;
			this._generateTrigger();

		} else if ( this._curF % this._randX < this._randX / 5 ) {

			this._amount.value = Math.random() / 90;
			this._angle.value = MathUtils.randFloat( - Math.PI, Math.PI );
			this._distortionX.value = MathUtils.randFloat( 0, 1 );
			this._distortionY.value = MathUtils.randFloat( 0, 1 );
			this._seedX.value = MathUtils.randFloat( - 0.3, 0.3 );
			this._seedY.value = MathUtils.randFloat( - 0.3, 0.3 );

		} else if ( this.goWild === false ) {

			this._bypass.value = 1;

		}

		this._curF ++;

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {ShaderCallNodeInternal}
	 */
	setup( /* builder */ ) {

		const { textureNode } = this;

		const uvNode = textureNode.uvNode || uv();

		const sampleTexture = ( uv ) => textureNode.sample( uv );

		const seed = this._seed;
		const seedX = this._seedX;
		const seedY = this._seedY;
		const distortionX = this._distortionX;
		const distortionY = this._distortionY;
		const colS = this._colS;
		const amount = this._amount;

		// based on staffantans glitch shader for unity https://github.com/staffantan/unityglitch

		const glitchEffect = Fn( () => {

			const p = uvNode.toVar();

			const xs = floor( screenCoordinate.x.div( 0.5 ) );
			const ys = floor( screenCoordinate.y.div( 0.5 ) );

			const disp = texture( this._heightMap, p.mul( seed ).mul( seed ) ).r;

			If( p.y.lessThan( distortionX.add( colS ) ).and( p.y.greaterThan( distortionX.sub( colS.mul( seed ) ) ) ), () => {

				p.y.assign( select( seedX.greaterThan( 0 ), float( 1 ).sub( p.y.add( distortionY ) ), distortionY ) );

			} );

			If( p.x.lessThan( distortionY.add( colS ) ).and( p.x.greaterThan( distortionY.sub( colS.mul( seed ) ) ) ), () => {

				p.x.assign( select( seedY.greaterThan( 0 ), distortionX, float( 1 ).sub( p.x.add( distortionX ) ) ) );

			} );

			p.x.addAssign( disp.mul( seedX ).mul( seed.div( 5 ) ) );
			p.y.addAssign( disp.mul( seedY ).mul( seed.div( 5 ) ) );

			// base from RGB shift shader

			const offset = vec2( cos( this._angle ), sin( this._angle ) ).mul( amount );
			const cr = sampleTexture( p.add( offset ) );
			const cga = sampleTexture( p );
			const cb = sampleTexture( p.sub( offset ) );

			// add noise

			const snow = amount.mul( 200 ).mul( rand( vec2( xs.mul( seed ), ys.mul( seed ).mul( 50 ) ) ).mul( 0.2 ) );

			return vec4( cr.r, cga.g, cb.b, cga.a ).add( snow );

		} );

		return select( this._bypass.equal( 1 ), sampleTexture( uvNode ), glitchEffect() );

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		this._heightMap.dispose();

		super.dispose();

	}

	_generateTrigger() {

		this._randX = MathUtils.randInt( 120, 240 );

	}

	_generateHeightmap( dtSize ) {

		const length = dtSize * dtSize;
		const data = new Float32Array( length );

		for ( let i = 0; i < length; i ++ ) {

			data[ i ] = MathUtils.randFloat( 0, 1 );

		}

		const heightMap = new DataTexture( data, dtSize, dtSize, RedFormat, FloatType );
		heightMap.needsUpdate = true;
		return heightMap;

	}

}

export default GlitchNode;

/**
 * TSL function for creating a digital glitch effect for post processing.
 *
 * ```js
 * const glitchPass = glitch( scenePassColor );
 * renderPipeline.outputNode = glitchPass;
 * ```
 *
 * @tsl
 * @function
 * @param {Node<vec4>} node - The node that represents the input of the effect.
 * @param {number} [dtSize=64] - The size of the displacement texture for digital glitch squares.
 * @returns {GlitchNode}
 */
export const glitch = ( node, dtSize ) => new GlitchNode( convertToTexture( node ), dtSize );
