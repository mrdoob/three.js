import { FloatType, LinearFilter, RenderTarget, Vector2, NodeMaterial, RendererUtils, QuadMesh, Node, NodeUpdateType, HalfFloatType, RGBFormat, warnOnce } from 'three/webgpu';
import { Fn, uv, uniform, convertToTexture, vec2, vec4, passTexture, premultiplyAlpha, unpremultiplyAlpha, context, texture } from 'three/tsl';

const _quadMesh = /*@__PURE__*/ new QuadMesh();

// A fixed function name lets the horizontal and vertical passes share a pipeline.
const _samplePairLayout = {
	name: 'gaussianBlurPair',
	type: 'vec4',
	inputs: [
		{ name: 'center', type: 'vec2' },
		{ name: 'uvStep', type: 'vec2' },
		{ name: 'offset', type: 'float' },
		{ name: 'weight', type: 'float' }
	]
};

let _rendererState;

/**
 * Post processing node for creating a gaussian blur effect.
 *
 * @augments Node
 * @three_import import { gaussianBlur, premultipliedGaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
 */
class GaussianBlurNode extends Node {

	static get type() {

		return 'GaussianBlurNode';

	}

	/**
	 * Constructs a new gaussian blur node.
	 *
	 * @param {TextureNode} textureNode - The texture node that represents the input of the effect.
	 * @param {Node<vec2|float>} directionNode - Defines the direction and radius of the blur.
	 * @param {number} sigma - Controls the kernel of the blur filter. Higher values mean a wider blur radius.
	 * @param {Object} [options={}] - Additional options for the gaussian blur effect.
	 * @param {boolean} [options.premultipliedAlpha=false] - Whether to use premultiplied alpha for the blur effect.
	 * @param {number} [options.resolutionScale=1] - The resolution of the effect. 0.5 means half the resolution of the texture node.
	 */
	constructor( textureNode, directionNode = null, sigma = 4, options = {} ) {

		super( 'vec4' );

		/**
		 * The texture node that represents the input of the effect.
		 *
		 * @type {TextureNode}
		 */
		this.textureNode = textureNode;

		/**
		 * Defines the direction and radius of the blur.
		 *
		 * @type {Node<vec2|float>}
		 */
		this.directionNode = directionNode;

		/**
		 * Controls the kernel of the blur filter. Higher values mean a wider blur radius.
		 *
		 * @type {number}
		 */
		this.sigma = sigma;

		/**
		 * The horizontal texel step.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._horizontalStep = uniform( new Vector2() );

		/**
		 * The vertical texel step.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._verticalStep = uniform( new Vector2() );

		/**
		 * The render target used for the horizontal pass.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._horizontalRT = new RenderTarget( 1, 1, { depthBuffer: false } );
		this._horizontalRT.texture.name = 'Gaussian Blur / Horizontal';

		/**
		 * The render target used for the vertical pass.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._verticalRT = new RenderTarget( 1, 1, { depthBuffer: false } );
		this._verticalRT.texture.name = 'Gaussian Blur / Vertical';

		/**
		 * The result of the effect is represented as a separate texture node.
		 *
		 * @private
		 * @type {PassTextureNode}
		 */
		this._textureNode = passTexture( this, this._verticalRT.texture );
		this._textureNode.uvNode = textureNode.uvNode;

		/**
		 * The material for the blur pass.
		 *
		 * @private
		 * @type {?NodeMaterial}
		 */
		this._hMaterial = null;

		/**
		 * The material for the vertical pass.
		 *
		 * @private
		 * @type {?NodeMaterial}
		 */
		this._vMaterial = null;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders
		 * its effect once per frame in `updateBefore()`.
		 *
		 * @type {string}
		 * @default 'frame'
		 */
		this.updateBeforeType = NodeUpdateType.FRAME;

		/**
		 * The resolution scale.
		 *
		 * @type {number}
		 * @default (1)
		 */
		this.resolutionScale = options.resolutionScale || 1;

		/**
		 * Whether the effect should use premultiplied alpha or not. Set this to `true`
		 * if you are going to blur texture input with transparency.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.premultipliedAlpha = options.premultipliedAlpha || false;

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @default true
		 * @readonly
		 */
		this.isGaussianBlurNode = true;

	}

	/**
	 * Sets the size of the effect.
	 *
	 * @param {number} width - The width of the effect.
	 * @param {number} height - The height of the effect.
	 */
	setSize( width, height ) {

		width = Math.max( Math.round( width * this.resolutionScale ), 1 );
		height = Math.max( Math.round( height * this.resolutionScale ), 1 );

		this._horizontalStep.value.set( 1 / width, 0 );
		this._verticalStep.value.set( 0, 1 / height );
		this._horizontalRT.setSize( width, height );
		this._verticalRT.setSize( width, height );

	}

	/**
	 * This method is used to render the effect once per frame.
	 *
	 * @param {NodeFrame} frame - The current node frame.
	 */
	updateBefore( frame ) {

		const { renderer } = frame;

		_rendererState = RendererUtils.resetRendererState( renderer, _rendererState );

		//

		const map = this.textureNode.value;

		_quadMesh.material = this._hMaterial;

		this.setSize( map.image.width, map.image.height );

		this._updateTextureType();

		// horizontal

		renderer.setRenderTarget( this._horizontalRT );

		_quadMesh.name = 'Gaussian Blur / Horizontal';
		_quadMesh.render( renderer );

		// vertical

		_quadMesh.material = this._vMaterial;

		renderer.setRenderTarget( this._verticalRT );

		_quadMesh.name = 'Gaussian Blur / Vertical';
		_quadMesh.render( renderer );

		// restore

		RendererUtils.restoreRendererState( renderer, _rendererState );

	}

	/**
	 * Returns the result of the effect as a texture node.
	 *
	 * @return {PassTextureNode} A texture node that represents the result of the effect.
	 */
	getTextureNode() {

		return this._textureNode;

	}

	/**
	 * This method is used to setup the effect's TSL code.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {PassTextureNode}
	 */
	setup( builder ) {

		const properties = builder.getNodeProperties( this );
		properties.textureNode = this.textureNode;

		return this._textureNode;

	}

	/**
	 * Sets up the internal materials of the effect.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	setupPipeline( builder ) {

		this._updateTextureType();

		//

		const uvNode = uv();
		const directionNode = vec2( this.directionNode || 1 );

		const blur = Fn( ( [ textureNode, passDirection ], builder ) => {

			let sampleTexture, output;

			if ( this.premultipliedAlpha ) {

				// https://lisyarus.github.io/blog/posts/blur-coefficients-generator.html

				sampleTexture = ( uv ) => premultiplyAlpha( textureNode.sample( uv ) );
				output = ( color ) => unpremultiplyAlpha( color );

			} else {

				sampleTexture = ( uv ) => textureNode.sample( uv );
				output = ( color ) => color;

			}

			const kernelSize = 3 + ( 2 * this.sigma );
			const gaussianCoefficients = this._getCoefficients( kernelSize );

			const uvStep = directionNode.mul( passDirection );

			const diffuseSum = vec4( sampleTexture( uvNode ).mul( gaussianCoefficients[ 0 ] ) ).toVar();

			const merge = this._canMergeTaps( textureNode.value );
			const taps = this._getTaps( gaussianCoefficients, merge );

			// Keep textureLoad inline so its texture dimensions are in scope.
			const layout = taps.length > 1 && ! builder.isUnfilterable?.( textureNode.value ) ? _samplePairLayout : null;

			const samplePair = Fn( ( [ center, uvStep, offset, weight ] ) => {

				const uvOffset = uvStep.mul( offset );
				const sample1 = sampleTexture( center.add( uvOffset ) );
				const sample2 = sampleTexture( center.sub( uvOffset ) );

				return sample1.add( sample2 ).mul( weight );

			}, layout );

			for ( const { offset, weight } of taps ) {

				diffuseSum.addAssign( samplePair( uvNode, uvStep, offset, weight ) );

			}

			return output( diffuseSum );

		} );

		//

		const hTextureNode = this.textureNode;

		this._hMaterial = this._hMaterial || ( new NodeMaterial() );
		this._hMaterial.contextNode = context( builder.getSharedContext() );
		this._hMaterial.fragmentNode = blur( hTextureNode, this._horizontalStep );
		this._hMaterial.name = 'Gaussian_blur_horizontal';
		this._hMaterial.needsUpdate = true;

		const vTextureNode = texture( this._horizontalRT.texture, uv() );

		this._vMaterial = this._vMaterial || new NodeMaterial();
		this._vMaterial.fragmentNode = blur( vTextureNode, this._verticalStep );
		this._vMaterial.name = 'Gaussian_blur_vertical';
		this._vMaterial.needsUpdate = true;

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the effect is no longer required.
	 */
	dispose() {

		this._horizontalRT.dispose();
		this._verticalRT.dispose();

		if ( this._hMaterial !== null ) {

			this._hMaterial.dispose();
			this._vMaterial.dispose();

			this._hMaterial = null;
			this._vMaterial = null;

		}

		super.dispose();

	}

	/**
	 * Updates the texture type of the internal render targets.
	 *
	 * @private
	 */
	_updateTextureType() {

		const map = this.textureNode.value;
		const textureType = ( map.format === RGBFormat ) ? HalfFloatType : map.type;

		this._horizontalRT.texture.type = textureType;
		this._verticalRT.texture.type = textureType;

	}

	/**
	 * Computes gaussian coefficients depending on the given kernel radius.
	 *
	 * @private
	 * @param {number} kernelRadius - The kernel radius.
	 * @return {Array<number>}
	 */
	_getCoefficients( kernelRadius ) {

		const coefficients = [];
		const sigma = kernelRadius / 3;

		let sum = 1;
		coefficients.push( 1 );

		for ( let i = 1; i < kernelRadius; i ++ ) {

			const w = Math.exp( - 0.5 * i * i / ( sigma * sigma ) );
			coefficients.push( w );
			sum += 2 * w;

		}

		return coefficients.map( c => c / sum );

	}

	/**
	 * Returns whether adjacent taps can be merged into one bilinear fetch when sampling
	 * the given texture. Only possible for taps one texel apart and not with premultiplied
	 * alpha since lerp runs before multiply.
	 *
	 * @private
	 * @param {Texture} texture - The texture to sample.
	 * @return {boolean}
	 */
	_canMergeTaps( texture ) {

		const isTexelStep = ( this.directionNode === null || this.directionNode === 1 ) && this.resolutionScale === 1;

		return isTexelStep && this.premultipliedAlpha === false && texture.magFilter === LinearFilter && texture.type !== FloatType;

	}

	/**
	 * Computes the offsets and weights of the taps on one side of the kernel.
	 *
	 * @private
	 * @param {Array<number>} coefficients - The gaussian coefficients.
	 * @param {boolean} merge - Whether to merge adjacent taps or not.
	 * @return {Array<Object>}
	 */
	_getTaps( coefficients, merge ) {

		const taps = [];

		for ( let i = 1; i < coefficients.length; i ++ ) {

			let offset = i;
			let weight = coefficients[ i ];

			if ( merge === true && i + 1 < coefficients.length ) {

				const next = coefficients[ ++ i ];

				weight += next;
				offset += next / weight;

			}

			taps.push( { offset, weight } );

		}

		return taps;

	}

	/**
	 * The resolution scale.
	 *
	 * @deprecated
	 * @type {Vector2}
	 * @default {(1,1)}
	 */
	get resolution() {

		warnOnce( 'THREE.GaussianBlurNode: The "resolution" property has been renamed to "resolutionScale" and is now of type `number`.' ); // @deprecated r180

		return new Vector2( this.resolutionScale, this.resolutionScale );

	}

	set resolution( value ) {

		warnOnce( 'THREE.GaussianBlurNode: The "resolution" property has been renamed to "resolutionScale" and is now of type `number`.' ); // @deprecated r180

		this.resolutionScale = value.x;

	}

}

export default GaussianBlurNode;

/**
 * TSL function for creating a gaussian blur node for post processing.
 *
 * @tsl
 * @function
 * @param {Node<vec4>} node - The node that represents the input of the effect.
 * @param {Node<vec2|float>} directionNode - Defines the direction and radius of the blur.
 * @param {number} sigma - Controls the kernel of the blur filter. Higher values mean a wider blur radius.
 * @param {Object} [options={}] - Additional options for the gaussian blur effect.
 * @param {boolean} [options.premultipliedAlpha=false] - Whether to use premultiplied alpha for the blur effect.
 * @param {number} [options.resolutionScale=1] - The resolution of the effect. 0.5 means half the resolution of the texture node.
 * @returns {GaussianBlurNode}
 */
export const gaussianBlur = ( node, directionNode, sigma, options = {} ) => new GaussianBlurNode( convertToTexture( node ), directionNode, sigma, options );

/**
 * TSL function for creating a gaussian blur node for post processing with enabled premultiplied alpha.
 *
 * @tsl
 * @function
 * @deprecated since r180. Use `gaussianBlur()` with `premultipliedAlpha: true` option instead.
 * @param {Node<vec4>} node - The node that represents the input of the effect.
 * @param {Node<vec2|float>} directionNode - Defines the direction and radius of the blur.
 * @param {number} sigma - Controls the kernel of the blur filter. Higher values mean a wider blur radius.
 * @returns {GaussianBlurNode}
 */
export function premultipliedGaussianBlur( node, directionNode, sigma ) {

	warnOnce( 'THREE.TSL: "premultipliedGaussianBlur()" is deprecated. Use "gaussianBlur()" with "premultipliedAlpha: true" option instead.' ); // @deprecated r180

	return gaussianBlur( node, directionNode, sigma, { premultipliedAlpha: true } );

}
