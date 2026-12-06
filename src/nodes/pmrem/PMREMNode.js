import Node from '../core/Node.js';
import { cubeTexture } from '../accessors/CubeTextureNode.js';
import { roughnessToMip } from './PMREMUtils.js';
import { uniform } from '../core/UniformNode.js';
import { NodeUpdateType } from '../core/constants.js';
import { nodeProxy } from '../tsl/TSLBase.js';

import { CubeTexture } from '../../textures/CubeTexture.js';
import PMREMGenerator from '../../renderers/common/extras/PMREMGenerator.js';
import { materialEnvRotation } from '../accessors/MaterialProperties.js';

const _cache = new WeakMap();

/**
 * Generates a PMREM from the given texture.
 *
 * @private
 * @param {Texture} texture - The texture to create the PMREM for.
 * @param {Renderer} renderer - The renderer.
 * @param {PMREMGenerator} generator - The PMREM generator.
 * @return {?Texture} The PMREM.
 */
function _getPMREMFromTexture( texture, renderer, generator ) {

	const cache = _getCache( renderer );

	let renderTarget = cache.get( texture );

	const pmremVersion = renderTarget !== undefined ? renderTarget.texture.pmremVersion : - 1;

	if ( pmremVersion !== texture.pmremVersion ) {

		const image = texture.image;

		if ( texture.isCubeTexture ) {

			if ( isCubeMapReady( image ) ) {

				renderTarget = generator.fromCubemap( texture, renderTarget );

			} else {

				return null;

			}


		} else {

			if ( isEquirectangularMapReady( image ) ) {

				renderTarget = generator.fromEquirectangular( texture, renderTarget );

			} else {

				return null;

			}

		}

		renderTarget.texture.pmremVersion = texture.pmremVersion;

		// add dispose event listener for new PMREMs

		if ( cache.has( texture ) === false ) {

			// the render target of a render target texture is disposed instead of the texture

			const sourceTarget = texture.renderTarget;

			// the listener stays on the texture of the application after the renderer is disposed, it must not keep the generator and with it the renderer alive

			const generatorRef = new WeakRef( generator );

			const onDispose = () => {

				texture.removeEventListener( 'dispose', onDispose );

				if ( sourceTarget !== null ) sourceTarget.removeEventListener( 'dispose', onDispose );

				const pmrem = cache.get( texture );

				if ( pmrem !== undefined ) {

					pmrem.texture.pmremVersion = - 1;
					pmrem.dispose();
					cache.delete( texture );

				}

				// the generator keeps a source render target (and materials) that are only needed for the conversion

				generatorRef.deref()?.dispose();

			};

			texture.addEventListener( 'dispose', onDispose );

			if ( sourceTarget !== null ) sourceTarget.addEventListener( 'dispose', onDispose );

		}

		//

		cache.set( texture, renderTarget );

	}

	return renderTarget.texture;

}

/**
 * Returns a cache that stores generated PMREMs for the respective textures.
 * A cache must be maintained per renderer since PMREMs are render target textures
 * which can't be shared across render contexts.
 *
 * @private
 * @param {Renderer} renderer - The renderer.
 * @return {WeakMap<Texture, CubeRenderTarget>} The PMREM cache.
 */
function _getCache( renderer ) {

	let rendererCache = _cache.get( renderer );

	if ( rendererCache === undefined ) {

		rendererCache = new WeakMap();
		_cache.set( renderer, rendererCache );

	}

	return rendererCache;

}

/**
 * This node represents a PMREM which is a special type of preprocessed
 * environment map intended for PBR materials.
 *
 * ```js
 * const material = new MeshStandardNodeMaterial();
 * material.envNode = pmremTexture( envMap );
 * ```
 *
 * @augments Node
 */
class PMREMNode extends Node {

	static get type() {

		return 'PMREMNode';

	}

	/**
	 * Constructs a new PMREM node.
	 *
	 * @param {Texture} value - The input texture.
	 * @param {Node<vec3>} [uvNode=null] - The world space sampling direction.
	 * @param {Node<float>} [levelNode=null] - The roughness in the `[0, 1]` range, converted to a mip level internally.
	 */
	constructor( value, uvNode = null, levelNode = null ) {

		super( 'vec3' );

		/**
		 * Reference to the input texture.
		 *
		 * @private
		 * @type {Texture}
		 */
		this._value = value;

		/**
		 * Reference to the generated PMREM.
		 *
		 * @private
		 * @type {Texture | null}
		 * @default null
		 */
		this._pmrem = null;

		/**
		 * The world space sampling direction.
		 *
		 * @type {Node<vec3>}
		 */
		this.uvNode = uvNode;

		/**
		 * The roughness in the `[0, 1]` range, converted to a mip level internally.
		 *
		 * @type {Node<float>}
		 */
		this.levelNode = levelNode;

		/**
		 * Reference to a PMREM generator that every renderer uses. If it is `null`,
		 * every renderer uses a generator of its own, see `_generators`.
		 *
		 * @private
		 * @type {?PMREMGenerator}
		 * @default null
		 */
		this._generator = null;

		/**
		 * The PMREM generators of the renderers that use this node. A generator
		 * keeps its renderer alive, so the renderer is the key of a weak map, not
		 * a node of the application that keeps the first renderer it has seen.
		 *
		 * @private
		 * @type {WeakMap<Renderer, PMREMGenerator>}
		 */
		this._generators = new WeakMap();

		/**
		 * Weak references to the generators in `_generators` to dispose them with the node.
		 *
		 * @private
		 * @type {Array<WeakRef<PMREMGenerator>>}
		 */
		this._generatorReferences = [];

		const defaultTexture = new CubeTexture();
		defaultTexture.isRenderTargetTexture = true;

		/**
		 * The texture node holding the generated PMREM.
		 *
		 * @private
		 * @type {CubeTextureNode}
		 */
		this._texture = cubeTexture( defaultTexture );

		/**
		 * A uniform representing the last mip level of the PMREM.
		 *
		 * @private
		 * @type {UniformNode<float>}
		 */
		this._maxLod = uniform( 0 );

		/**
		 * A uniform representing the width of the sharpest mip level of the PMREM.
		 *
		 * @private
		 * @type {UniformNode<float>}
		 */
		this._size = uniform( 0 );

		/**
		 * The `updateBeforeType` is set to `NodeUpdateType.RENDER`.
		 *
		 * @type {string}
		 * @default 'render'
		 */
		this.updateBeforeType = NodeUpdateType.RENDER;

	}

	set value( value ) {

		this._value = value;
		this._pmrem = null;

	}

	/**
	 * The node's texture value.
	 *
	 * @type {Texture}
	 */
	get value() {

		return this._value;

	}

	/**
	 * Uses the given PMREM texture to update internal values.
	 *
	 * @param {Texture} texture - The PMREM texture.
	 */
	updateFromTexture( texture ) {

		const mipmaps = texture.isCompressedCubeTexture ? texture.image[ 0 ].mipmaps : texture.mipmaps;

		this._texture.value = texture;
		this._maxLod.value = mipmaps.length - 1;
		this._size.value = mipmaps[ 0 ].width;

	}

	/**
	 * Returns the PMREM generator for the given renderer. A generator renders with
	 * the renderer it was created for, so the renderers do not share one.
	 *
	 * @private
	 * @param {Renderer} renderer - The renderer.
	 * @return {PMREMGenerator} The PMREM generator.
	 */
	_getGenerator( renderer ) {

		if ( this._generator !== null ) return this._generator;

		let generator = this._generators.get( renderer );

		if ( generator === undefined ) {

			generator = new PMREMGenerator( renderer );

			this._generators.set( renderer, generator );

			// forget the generators of the renderers that have been garbage collected

			this._generatorReferences = this._generatorReferences.filter( ( reference ) => reference.deref() !== undefined );
			this._generatorReferences.push( new WeakRef( generator ) );

		}

		return generator;

	}

	updateBefore( frame ) {

		const renderer = frame.renderer;
		const texture = this._value;

		// a PMREM belongs to the renderer that has created it, a shared node uses the one of the renderer that updates it

		const pmrem = texture.isPMREMTexture === true ? texture : _getPMREMFromTexture( texture, renderer, this._getGenerator( renderer ) );

		if ( pmrem !== null && pmrem !== this._pmrem ) {

			this._pmrem = pmrem;

			this.updateFromTexture( pmrem );

		}

	}

	setup( builder ) {

		this.updateBefore( builder );

		//

		let uvNode = this.uvNode;

		if ( uvNode === null && builder.context.getUV ) {

			uvNode = builder.context.getUV( this, builder );

		}

		//

		let levelNode = this.levelNode;

		if ( levelNode === null && builder.context.getTextureLevel ) {

			levelNode = builder.context.getTextureLevel( this );

		}

		//

		return this._texture.sample( materialEnvRotation.mul( uvNode ) ).level( roughnessToMip( levelNode, this._maxLod ) ).rgb;

	}

	dispose() {

		super.dispose();

		if ( this._generator !== null ) this._generator.dispose();

		for ( const reference of this._generatorReferences ) {

			const generator = reference.deref();

			if ( generator !== undefined ) generator.dispose();

		}

	}

}

export default PMREMNode;

/**
 * Returns `true` if the given cube map image has been fully loaded.
 *
 * @private
 * @param {?Array<(Image|Object)>} [image] - The cube map image.
 * @return {boolean} Whether the given cube map is ready or not.
 */
function isCubeMapReady( image ) {

	if ( image === null || image === undefined ) return false;

	let count = 0;
	const length = 6;

	for ( let i = 0; i < length; i ++ ) {

		if ( image[ i ] !== undefined ) count ++;

	}

	return count === length;


}

/**
 * Returns `true` if the given equirectangular image has been fully loaded.
 *
 * @private
 * @param {(Image|Object)} image - The equirectangular image.
 * @return {boolean} Whether the given cube map is ready or not.
 */
function isEquirectangularMapReady( image ) {

	if ( image === null || image === undefined ) return false;

	return image.height > 0;

}

/**
 * TSL function for creating a PMREM node.
 *
 * @tsl
 * @function
 * @param {Texture} value - The input texture.
 * @param {?Node<vec3>} [uvNode=null] - The world space sampling direction.
 * @param {?Node<float>} [levelNode=null] - The roughness in the `[0, 1]` range, converted to a mip level internally.
 * @returns {PMREMNode}
 */
export const pmremTexture = /*@__PURE__*/ nodeProxy( PMREMNode ).setParameterLength( 1, 3 );
