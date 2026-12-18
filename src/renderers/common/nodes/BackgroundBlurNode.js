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
 * Represents the blurred background of a scene: an angular Gaussian blur of
 * `Scene.background` that is baked again whenever the texture or
 * `Scene.backgroundBlurriness` changes.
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
	 * @param {Scene} scene - The scene whose background is blurred.
	 */
	constructor( scene ) {

		super( 'vec3' );

		/**
		 * The scene whose background is blurred.
		 *
		 * @type {Scene}
		 */
		this.scene = scene;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.RENDER`.
		 *
		 * @type {string}
		 * @default 'render'
		 */
		this.updateBeforeType = NodeUpdateType.RENDER;

		// A placeholder until the first bake. Like the bakes, it is sampled as a render target texture.

		const image = { width: 1, height: 1 };
		const defaultTexture = new CubeTexture( [ image, image, image, image, image, image ] );
		defaultTexture.isRenderTargetTexture = true;

		this._defaultTexture = defaultTexture;
		this._cubeTextureNode = cubeTexture( defaultTexture, null, 0 );

		// The current bake and what it has been made from.

		this._generator = null;
		this._renderTarget = null;
		this._texture = null;
		this._version = 0;
		this._blurriness = 0;

		this._onTextureDispose = () => {

			this._generator.release( this._texture );

			this._texture.removeEventListener( 'dispose', this._onTextureDispose );
			this._texture = null;

			this._renderTarget.dispose();
			this._renderTarget = null;

			this._cubeTextureNode.value = this._defaultTexture;

		};

	}

	updateBefore( { renderer } ) {

		const texture = this.scene.background;
		const blurriness = this.scene.backgroundBlurriness;

		if ( this._texture !== texture || this._version !== texture.pmremVersion || this._blurriness !== blurriness ) {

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

			this._generator = generator;
			this._renderTarget = generator.fromTexture( texture, blurriness, this._renderTarget );
			this._texture = texture;
			this._version = texture.pmremVersion;
			this._blurriness = blurriness;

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

export const backgroundBlur = ( scene ) => nodeObject( new BackgroundBlurNode( scene ) );
