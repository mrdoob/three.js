import Node from '../../../nodes/core/Node.js';
import { cubeTexture } from '../../../nodes/accessors/CubeTextureNode.js';
import { positionWorldDirection } from '../../../nodes/accessors/Position.js';
import { cubeTextureBicubic } from '../../../nodes/utils/CubeTextureBicubic.js';
import { NodeUpdateType } from '../../../nodes/core/constants.js';
import { nodeObject } from '../../../nodes/tsl/TSLBase.js';
import { CubeTexture } from '../../../textures/CubeTexture.js';
import BackgroundBlurGenerator from '../extras/BackgroundBlurGenerator.js';

const _generators = new WeakMap();

/**
 * Represents the blurred background of a scene: an angular Gaussian blur of an
 * environment map that is baked again whenever the texture or the amount changes.
 *
 * @private
 * @augments Node
 */
class BackgroundBlurNode extends Node {

	static get type() {

		return 'BackgroundBlurNode';

	}

	/**
	 * Constructs a new background blur node.
	 *
	 * @param {Texture} sourceTexture - The equirectangular or cube texture to blur.
	 */
	constructor( sourceTexture ) {

		super( 'vec3' );

		/**
		 * The equirectangular or cube texture to blur.
		 *
		 * @type {Texture}
		 */
		this.sourceTexture = sourceTexture;

		/**
		 * The blur amount in the `[0, 1]` range, see `Scene.backgroundBlurriness`.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.amount = 0;

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isBackgroundBlurNode = true;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.RENDER`.
		 *
		 * @type {string}
		 * @default 'render'
		 */
		this.updateBeforeType = NodeUpdateType.RENDER;

		// A placeholder until the first bake.

		const image = { width: 1, height: 1 };
		const defaultTexture = new CubeTexture( [ image, image, image, image, image, image ] );
		defaultTexture.isRenderTargetTexture = true;

		this._defaultTexture = defaultTexture;
		this._cubeTextureNode = cubeTexture( defaultTexture, null, 0 );

		// The current bake and what it has been made from.

		this._renderTarget = null;
		this._texture = null;
		this._version = 0;
		this._amount = 0;

		this._onTextureDispose = () => {

			this._texture.removeEventListener( 'dispose', this._onTextureDispose );
			this._texture = null;

			this._renderTarget.dispose();
			this._renderTarget = null;

			this._cubeTextureNode.value = this._defaultTexture;

		};

	}

	updateBefore( { renderer } ) {

		const texture = this.sourceTexture;
		const amount = this.amount;

		if ( this._texture !== texture || this._version !== texture.pmremVersion || this._amount !== amount ) {

			const image = texture.image;
			const isReady = image && ( texture.isCubeTexture === true ? ( image.length === 6 && image.includes( undefined ) === false ) : image.height > 0 );

			if ( ! isReady ) return;

			let generator = _generators.get( renderer );

			if ( generator === undefined ) {

				generator = new BackgroundBlurGenerator( renderer );
				_generators.set( renderer, generator );

			}

			if ( this._texture !== texture ) {

				if ( this._texture !== null ) this._texture.removeEventListener( 'dispose', this._onTextureDispose );

				texture.addEventListener( 'dispose', this._onTextureDispose );

			}

			// One ninth of blurriness is a sigma of 0.9 degrees, and every further ninth doubles it.
			const t = amount * 9 - 1;
			const sigma = ( t < 0 ? Math.max( t + 1, 0 ) : Math.pow( 2, t ) ) / 64;

			this._renderTarget = generator.fromTexture( texture, sigma, this._renderTarget );
			this._texture = texture;
			this._version = texture.pmremVersion;
			this._amount = amount;

			this._cubeTextureNode.value = this._renderTarget.texture;

		}

	}

	setup( builder ) {

		this.updateBefore( builder );

		const uvNode = builder.context.getUV ? builder.context.getUV( this._cubeTextureNode, builder ) : positionWorldDirection;

		return cubeTextureBicubic( this._cubeTextureNode, uvNode );

	}

	dispose() {

		if ( this._texture !== null ) this._onTextureDispose();

		this._defaultTexture.dispose();

		super.dispose();

	}

}

export default BackgroundBlurNode;

export const backgroundBlur = ( texture ) => nodeObject( new BackgroundBlurNode( texture ) );
