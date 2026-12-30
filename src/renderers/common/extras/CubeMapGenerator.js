import NodeMaterial from '../../../materials/nodes/NodeMaterial.js';
import { equirectUV } from '../../../nodes/utils/EquirectUV.js';
import { positionWorldDirection } from '../../../nodes/accessors/Position.js';
import { texture } from '../../../nodes/accessors/TextureNode.js';
import { cubeTexture } from '../../../nodes/accessors/CubeTextureNode.js';
import { Fn, vec4 } from '../../../nodes/tsl/TSLBase.js';

import { Mesh } from '../../../objects/Mesh.js';
import { BoxGeometry } from '../../../geometries/BoxGeometry.js';
import { CubeCamera } from '../../../cameras/CubeCamera.js';
import CubeRenderTarget from '../CubeRenderTarget.js';
import {
	CubeReflectionMapping,
	CubeRefractionMapping,
	LinearMipmapLinearFilter,
	NoBlending,
	HalfFloatType,
	BackSide,
	LinearSRGBColorSpace
} from '../../../constants.js';

// maps materials to their uniforms dictionary

const _uniformsMap = new WeakMap();

/**
 * Renders node materials into the faces of cube render targets and copies
 * equirectangular or cube textures into them. Used by {@link PMREMGenerator}
 * and {@link BackgroundBlurGenerator}.
 *
 * @private
 */
class CubeMapGenerator {

	/**
	 * Constructs a new cube map generator.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {string} name - A prefix for the names of the two copy materials.
	 */
	constructor( renderer, name ) {

		this._renderer = renderer;
		this._name = name;

		this._cubeCamera = new CubeCamera( 1, 10, null );
		this._boxMesh = new Mesh( new BoxGeometry( 5, 5, 5 ), null );

		this._cubemapMaterial = null;
		this._equirectMaterial = null;

	}

	/**
	 * Copies an equirectangular or cube texture into the first mip level of a cube render target.
	 *
	 * @param {Texture} texture - The equirectangular or cube texture.
	 * @param {CubeRenderTarget} renderTarget - The render target.
	 * @return {CubeRenderTarget} The render target.
	 */
	fromTexture( texture, renderTarget ) {

		let material;

		if ( texture.mapping === CubeReflectionMapping || texture.mapping === CubeRefractionMapping ) {

			if ( this._cubemapMaterial === null ) {

				this._cubemapMaterial = _getCubemapMaterial( this._name );

			}

			material = this._cubemapMaterial;

		} else {

			if ( this._equirectMaterial === null ) {

				this._equirectMaterial = _getEquirectMaterial( this._name );

			}

			material = this._equirectMaterial;

		}

		_uniformsMap.get( material ).envMap.value = texture;

		this.render( renderTarget, 0, material );

		return renderTarget;

	}

	/**
	 * Renders the box mesh with the given material into all six faces of a cube render target.
	 *
	 * @param {CubeRenderTarget} target - The render target.
	 * @param {number} lod - The mip level to render into.
	 * @param {NodeMaterial} material - The material.
	 */
	render( target, lod, material ) {

		const boxMesh = this._boxMesh;
		const cubeCamera = this._cubeCamera;

		boxMesh.material = material;

		cubeCamera.renderTarget = target;
		cubeCamera.activeMipmapLevel = lod;
		cubeCamera.update( this._renderer, boxMesh );

	}

	/**
	 * Pre-compiles the shader that copies cube textures.
	 *
	 * @return {Promise} A Promise that resolves when the shader has been compiled.
	 */
	async compileCubemapShader() {

		if ( this._cubemapMaterial === null ) {

			this._cubemapMaterial = _getCubemapMaterial( this._name );
			await this._compileMaterial( this._cubemapMaterial );

		}

	}

	/**
	 * Pre-compiles the shader that copies equirectangular textures.
	 *
	 * @return {Promise} A Promise that resolves when the shader has been compiled.
	 */
	async compileEquirectangularShader() {

		if ( this._equirectMaterial === null ) {

			this._equirectMaterial = _getEquirectMaterial( this._name );
			await this._compileMaterial( this._equirectMaterial );

		}

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		if ( this._cubemapMaterial !== null ) this._cubemapMaterial.dispose();
		if ( this._equirectMaterial !== null ) this._equirectMaterial.dispose();

		this._boxMesh.geometry.dispose();

	}

	async _compileMaterial( material ) {

		this._boxMesh.material = material;
		await this._renderer.compile( this._boxMesh, this._cubeCamera.children[ 0 ] );

	}

}

/**
 * Creates a half float cube render target for environment maps.
 *
 * @private
 * @param {number} size - The face size.
 * @param {boolean} generateMipmaps - Whether mipmaps are generated when the target is rendered to.
 * @param {boolean} depthBuffer - Whether the target has a depth buffer.
 * @return {CubeRenderTarget} The render target.
 */
export function createCubeRenderTarget( size, generateMipmaps, depthBuffer ) {

	return new CubeRenderTarget( size, {
		minFilter: LinearMipmapLinearFilter,
		generateMipmaps: generateMipmaps,
		type: HalfFloatType,
		colorSpace: LinearSRGBColorSpace,
		depthBuffer: depthBuffer
	} );

}

/**
 * Creates a material for {@link CubeMapGenerator#render}. Its fragment node can
 * read the direction of the texel from `positionWorldDirection`.
 *
 * @private
 * @param {string} name - The name of the material.
 * @param {Object<string,Node>} uniforms - The uniforms, returned again by {@link getUniforms}.
 * @param {Node} fragmentNode - The fragment node.
 * @return {NodeMaterial} The material.
 */
export function createCubeMaterial( name, uniforms, fragmentNode ) {

	const material = new NodeMaterial();
	material.name = name;
	material.fragmentNode = fragmentNode;
	material.side = BackSide;
	material.blending = NoBlending;
	material.depthTest = false;
	material.depthWrite = false;

	_uniformsMap.set( material, uniforms );

	return material;

}

/**
 * Returns the uniforms a material was created with.
 *
 * @private
 * @param {NodeMaterial} material - A material created by {@link createCubeMaterial}.
 * @return {Object<string,Node>} The uniforms.
 */
export function getUniforms( material ) {

	return _uniformsMap.get( material );

}

function _getCubemapMaterial( name ) {

	const uniforms = {
		envMap: cubeTexture()
	};

	return createCubeMaterial( name + ' / Cube Map', uniforms, uniforms.envMap.sample( positionWorldDirection ).level( 0 ) );

}

function _getEquirectMaterial( name ) {

	const uniforms = {
		envMap: texture()
	};

	const fragmentNode = Fn( () => {

		// Average four subpixel samples to preserve small, bright features.
		const direction = positionWorldDirection;
		const dx = direction.dFdx().mul( 0.25 ).toConst();
		const dy = direction.dFdy().mul( 0.25 ).toConst();

		const color = uniforms.envMap.sample( equirectUV( direction.sub( dx ).sub( dy ).normalize() ) ).level( 0 ).rgb
			.add( uniforms.envMap.sample( equirectUV( direction.add( dx ).sub( dy ).normalize() ) ).level( 0 ).rgb )
			.add( uniforms.envMap.sample( equirectUV( direction.sub( dx ).add( dy ).normalize() ) ).level( 0 ).rgb )
			.add( uniforms.envMap.sample( equirectUV( direction.add( dx ).add( dy ).normalize() ) ).level( 0 ).rgb );

		return vec4( color.mul( 0.25 ), 1.0 );

	} )();

	return createCubeMaterial( name + ' / Equirect', uniforms, fragmentNode );

}

export default CubeMapGenerator;
