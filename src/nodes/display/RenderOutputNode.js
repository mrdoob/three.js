import Node from '../core/Node.js';
import { addMethodChaining, nodeObject, vec4 } from '../tsl/TSLCore.js';
import { premultiplyAlpha, unpremultiplyAlpha } from './PremultiplyAlphaFunctions.js';
import { dither } from './DitherFunctions.js';

import { NoColorSpace, NoToneMapping } from '../../constants.js';
import { min } from '../math/MathNode.js';
import { ColorManagement } from '../../math/ColorManagement.js';

/**
 * Normally, tone mapping and color conversion happens automatically just
 * before outputting a pixel to the default (screen) framebuffer. In certain
 * post processing setups this is too late because some effects such as FXAA
 * require e.g. sRGB input. For such scenarios, `RenderOutputNode` can be used
 * to apply tone mapping and color space conversion at an arbitrary point
 * in the effect chain.
 *
 * When applying tone mapping and color space conversion manually with this node,
 * you have to set {@link RenderPipeline#outputColorTransform} to `false`.
 *
 * ```js
 * const postProcessing = new RenderPipeline( renderer );
 * postProcessing.outputColorTransform = false;
 *
 * const scenePass = pass( scene, camera );
 * const outputPass = renderOutput( scenePass );
 *
 * postProcessing.outputNode = outputPass;
 * ```
 *
 * @augments Node
 */
class RenderOutputNode extends Node {

	static get type() {

		return 'RenderOutputNode';

	}

	/**
	 * Constructs a new render output node.
	 *
	 * @param {Node} colorNode - The color node to process.
	 * @param {?number} toneMapping - The tone mapping type.
	 * @param {?string} outputColorSpace - The output color space.
	 * @param {?boolean} [dithering=null] - Whether to apply dithering or not.
	 */
	constructor( colorNode, toneMapping, outputColorSpace, dithering = null ) {

		super( 'vec4' );

		/**
		 * The color node to process.
		 *
		 * @type {Node}
		 */
		this.colorNode = colorNode;

		/**
		 * The tone mapping type.
		 *
		 * @private
		 * @type {?number}
		 */
		this._toneMapping = toneMapping;

		/**
		 * The output color space.
		 *
		 * @type {?string}
		 */
		this.outputColorSpace = outputColorSpace;

		/**
		 * Whether to apply dithering or not.
		 *
		 * @type {?boolean}
		 * @default null
		 */
		this.dithering = dithering;

		/**
		 * Whether the color node uses premultiplied alpha. The output
		 * uses the same alpha mode.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.premultipliedAlpha = true;

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isRenderOutputNode = true;

	}

	/**
	 * Sets the tone mapping type.
	 *
	 * @param {number} value - The tone mapping type.
	 * @return {RenderOutputNode} A reference to this node.
	 */
	setToneMapping( value ) {

		this._toneMapping = value;

		return this;

	}

	/**
	 * Gets the tone mapping type.
	 *
	 * @returns {number} The tone mapping type.
	 */
	getToneMapping() {

		return this._toneMapping;

	}

	setup( { context } ) {

		let outputNode = this.colorNode || context.color;

		// clamp alpha
		outputNode = vec4( outputNode.rgb, outputNode.a.clamp( 0.0, 1.0 ) );

		// unpremultiply
		if ( this.premultipliedAlpha === true ) {

			outputNode = unpremultiplyAlpha( outputNode );

		}

		// tone mapping
		const toneMapping = ( this._toneMapping !== null ? this._toneMapping : context.toneMapping ) || NoToneMapping;

		const outputColorSpace = ( this.outputColorSpace !== null ? this.outputColorSpace : context.outputColorSpace ) || NoColorSpace;

		const dithering = ( this.dithering !== null ? this.dithering : context.dithering ) || false;

		if ( toneMapping !== NoToneMapping ) {

			outputNode = outputNode.toneMapping( toneMapping );

		}

		// working to output color space
		if ( outputColorSpace !== NoColorSpace && outputColorSpace !== ColorManagement.workingColorSpace ) {

			outputNode = outputNode.workingToColorSpace( outputColorSpace );

		}

		// premultiply in output color space
		if ( this.premultipliedAlpha === true ) {

			outputNode = premultiplyAlpha( outputNode );

		}

		if ( dithering === true ) {

			outputNode = dither( outputNode );

			if ( this.premultipliedAlpha === true ) {

				// dithering can push RGB above alpha, which is invalid for premultiplied output, see #35742

				outputNode = vec4( min( outputNode.rgb, outputNode.a ), outputNode.a );

			}

		}

		return outputNode;

	}

}

export default RenderOutputNode;

/**
 * TSL function for creating a render output node.
 *
 * @tsl
 * @function
 * @param {Node} color - The color node to process.
 * @param {?number} [toneMapping=null] - The tone mapping type.
 * @param {?string} [outputColorSpace=null] - The output color space.
 * @param {?boolean} [dithering=null] - Whether to apply dithering or not.
 * @returns {RenderOutputNode}
 */
export const renderOutput = ( color, toneMapping = null, outputColorSpace = null, dithering = null ) => new RenderOutputNode( nodeObject( color ), toneMapping, outputColorSpace, dithering );

addMethodChaining( 'renderOutput', renderOutput );
