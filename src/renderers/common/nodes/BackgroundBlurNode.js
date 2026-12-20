import Node from '../../../nodes/core/Node.js';
import { cubeTexture } from '../../../nodes/accessors/CubeTextureNode.js';
import { cubeTextureBicubic } from '../../../nodes/utils/CubeTextureBicubic.js';
import { NodeUpdateType } from '../../../nodes/core/constants.js';
import { nodeObject } from '../../../nodes/tsl/TSLBase.js';
import { CubeTexture } from '../../../textures/CubeTexture.js';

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
	 * @param {BackgroundBlurGenerator} generator - The generator that bakes the blur. It belongs to the renderer.
	 */
	constructor( generator ) {

		super( 'vec3' );

		/**
		 * The generator that bakes the blur.
		 *
		 * @type {BackgroundBlurGenerator}
		 */
		this.generator = generator;

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.RENDER`.
		 *
		 * @type {string}
		 * @default 'render'
		 */
		this.updateBeforeType = NodeUpdateType.RENDER;

		// A placeholder until the first bake. Like the bakes, it is sampled as a render target texture.

		const defaultTexture = new CubeTexture();
		defaultTexture.isRenderTargetTexture = true;

		this._defaultTexture = defaultTexture;
		this._cubeTextureNode = cubeTexture( defaultTexture, null, 0 );

		// The current bake and what it has been made from.

		this._renderTarget = null;
		this._texture = null;
		this._version = 0;
		this._blurriness = 0;

		this._onTextureDispose = () => {

			this.generator.release( this._texture );

			this._texture.removeEventListener( 'dispose', this._onTextureDispose );
			this._texture = null;

			this._renderTarget.dispose();
			this._renderTarget = null;

			this._cubeTextureNode.value = this._defaultTexture;

		};

	}

	updateBefore( { renderer, scene } ) {

		// do not bake the blur during precompilation

		if ( renderer._precompilationState !== null ) return false;

		const texture = scene.background;
		const blurriness = scene.backgroundBlurriness;

		if ( this._texture !== texture || this._version !== texture.pmremVersion || this._blurriness !== blurriness ) {

			const image = texture.image;
			const isReady = image && ( texture.isCubeTexture === true ? ( image.length === 6 && image.includes( undefined ) === false ) : image.height > 0 );

			if ( ! isReady ) return false;

			this._renderTarget = this.generator.fromTexture( texture, blurriness, this._renderTarget );

			if ( this._texture !== texture ) {

				if ( this._texture !== null ) this._texture.removeEventListener( 'dispose', this._onTextureDispose );

				texture.addEventListener( 'dispose', this._onTextureDispose );
				this._texture = texture;

			}

			this._version = texture.pmremVersion;
			this._blurriness = blurriness;

			this._cubeTextureNode.value = this._renderTarget.texture;

		}

	}

	setup( builder ) {

		this.updateBefore( builder );

		// The background provides the direction.

		return cubeTextureBicubic( this._cubeTextureNode, builder.context.getUV( this._cubeTextureNode, builder ) );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		if ( this._texture !== null ) {

			this.generator.release( this._texture );

			this._texture.removeEventListener( 'dispose', this._onTextureDispose );
			this._texture = null;

		}

		if ( this._renderTarget !== null ) {

			this._renderTarget.dispose();
			this._renderTarget = null;

		}

		this._cubeTextureNode.value = this._defaultTexture;

		super.dispose();

	}

}

export default BackgroundBlurNode;

export const backgroundBlur = ( generator ) => nodeObject( new BackgroundBlurNode( generator ) );
