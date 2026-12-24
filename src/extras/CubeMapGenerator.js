import {
	CubeReflectionMapping,
	CubeRefractionMapping,
	LinearMipmapLinearFilter,
	NoBlending,
	HalfFloatType,
	BackSide,
	LinearSRGBColorSpace
} from '../constants.js';

import { Mesh } from '../objects/Mesh.js';
import { BoxGeometry } from '../geometries/BoxGeometry.js';
import { CubeCamera } from '../cameras/CubeCamera.js';
import { ShaderMaterial } from '../materials/ShaderMaterial.js';
import { ShaderChunk } from '../renderers/shaders/ShaderChunk.js';
import { WebGLCubeRenderTarget } from '../renderers/WebGLCubeRenderTarget.js';

/**
 * Renders shader materials into the faces of cube render targets and copies
 * equirectangular or cube textures into them. Used by {@link PMREMGenerator}
 * and {@link BackgroundBlurGenerator}.
 *
 * @private
 */
class CubeMapGenerator {

	/**
	 * Constructs a new cube map generator.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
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
	 * @param {WebGLCubeRenderTarget} renderTarget - The render target.
	 * @return {WebGLCubeRenderTarget} The render target.
	 */
	fromTexture( texture, renderTarget ) {

		let material;

		if ( texture.mapping === CubeReflectionMapping || texture.mapping === CubeRefractionMapping ) {

			if ( this._cubemapMaterial === null ) {

				this._cubemapMaterial = _getCubemapMaterial( this._name );

			}

			material = this._cubemapMaterial;
			material.uniforms.flipEnvMap.value = ( texture.isRenderTargetTexture === false ) ? - 1 : 1;

		} else {

			if ( this._equirectMaterial === null ) {

				this._equirectMaterial = _getEquirectMaterial( this._name );

			}

			material = this._equirectMaterial;

		}

		material.uniforms.envMap.value = texture;

		this.render( renderTarget, 0, material );

		return renderTarget;

	}

	/**
	 * Renders the box mesh with the given material into all six faces of a cube render target.
	 *
	 * @param {WebGLCubeRenderTarget} target - The render target.
	 * @param {number} lod - The mip level to render into.
	 * @param {ShaderMaterial} material - The material.
	 */
	render( target, lod, material ) {

		const boxMesh = this._boxMesh;
		const cubeCamera = this._cubeCamera;

		boxMesh.material = material;

		cubeCamera.renderTarget = target;
		cubeCamera.activeMipmapLevel = lod;

		// WebGLRenderer uses the target viewport without scaling it to the active mip.

		const size = target.width >> lod;

		target.viewport.set( 0, 0, size, size );

		cubeCamera.update( this._renderer, boxMesh );

		target.viewport.set( 0, 0, target.width, target.height );

	}

	/**
	 * Pre-compiles the shader that copies cube textures.
	 */
	compileCubemapShader() {

		if ( this._cubemapMaterial === null ) {

			this._cubemapMaterial = _getCubemapMaterial( this._name );
			this._compileMaterial( this._cubemapMaterial );

		}

	}

	/**
	 * Pre-compiles the shader that copies equirectangular textures.
	 */
	compileEquirectangularShader() {

		if ( this._equirectMaterial === null ) {

			this._equirectMaterial = _getEquirectMaterial( this._name );
			this._compileMaterial( this._equirectMaterial );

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

	_compileMaterial( material ) {

		this._boxMesh.material = material;
		this._renderer.compile( this._boxMesh, this._cubeCamera.children[ 0 ] );

	}

}

/**
 * Creates a half float cube render target for environment maps.
 *
 * @private
 * @param {number} size - The face size.
 * @param {boolean} generateMipmaps - Whether mipmaps are generated when the target is rendered to.
 * @param {boolean} depthBuffer - Whether the target has a depth buffer.
 * @return {WebGLCubeRenderTarget} The render target.
 */
function createCubeRenderTarget( size, generateMipmaps, depthBuffer ) {

	return new WebGLCubeRenderTarget( size, {
		minFilter: LinearMipmapLinearFilter,
		generateMipmaps: generateMipmaps,
		type: HalfFloatType,
		colorSpace: LinearSRGBColorSpace,
		depthBuffer: depthBuffer
	} );

}

/**
 * Creates a material for {@link CubeMapGenerator#render}. Its fragment shader
 * receives the direction of the texel in the `vWorldDirection` varying.
 *
 * @private
 * @param {string} name - The name of the material.
 * @param {Object} uniforms - The uniforms.
 * @param {string} fragmentShader - The fragment shader.
 * @return {ShaderMaterial} The material.
 */
function createCubeMaterial( name, uniforms, fragmentShader ) {

	return new ShaderMaterial( {

		name: name,

		uniforms: uniforms,

		vertexShader: ShaderChunk.cube_vert,
		fragmentShader: fragmentShader,

		side: BackSide,
		blending: NoBlending,
		depthTest: false,
		depthWrite: false

	} );

}

function _getEquirectMaterial( name ) {

	return createCubeMaterial( name + 'EquirectangularToCubemap', {
		'envMap': { value: null }
	}, /* glsl */`

		varying vec3 vWorldDirection;

		uniform sampler2D envMap;

		#include <common>

		void main() {

			// Average four subpixel samples to preserve small, bright features.
			vec3 direction = normalize( vWorldDirection );
			vec3 dx = dFdx( direction ) * 0.25;
			vec3 dy = dFdy( direction ) * 0.25;

			vec3 color = textureLod( envMap, equirectUv( normalize( direction - dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx - dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction - dx + dy ) ), 0.0 ).rgb;
			color += textureLod( envMap, equirectUv( normalize( direction + dx + dy ) ), 0.0 ).rgb;
			gl_FragColor = vec4( color * 0.25, 1.0 );

		}
	` );

}

function _getCubemapMaterial( name ) {

	return createCubeMaterial( name + 'CubemapToCubemap', {
		'envMap': { value: null },
		'flipEnvMap': { value: - 1 }
	}, /* glsl */`

		varying vec3 vWorldDirection;

		uniform samplerCube envMap;
		uniform float flipEnvMap;

		void main() {

			gl_FragColor = vec4( textureLod( envMap, vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ), 0.0 ).rgb, 1.0 );

		}
	` );

}

export { CubeMapGenerator, createCubeRenderTarget, createCubeMaterial };
