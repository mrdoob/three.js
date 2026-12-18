import { CubeReflectionMapping, CubeRefractionMapping, LinearFilter } from '../constants.js';
import { floorPowerOfTwo } from '../math/MathUtils.js';
import { CubeMapGenerator, createCubeRenderTarget, createCubeMaterial } from './CubeMapGenerator.js';

// The largest face size of a blurred environment.
const MAX_SIZE = 256;

// The face sizes the environment is captured at, depending on its resolution.
const MIN_SOURCE_SIZE = 256;
const MAX_SOURCE_SIZE = 512;

/**
 * Blurs an environment map with an angular Gaussian. The result is a cube render
 * target sized to the blur, between 16 and 256 pixels, that is meant to be read
 * with a cubic filter.
 *
 * The renderer uses it for `Scene.backgroundBlurriness`.
 *
 * @private
 */
class BackgroundBlurGenerator {

	/**
	 * Constructs a new background blur generator.
	 *
	 * @param {WebGLRenderer} renderer - The renderer.
	 */
	constructor( renderer ) {

		this._cubeMapGenerator = new CubeMapGenerator( renderer, 'BackgroundBlur' );

		this._sourceTarget = null;
		this._sourceTexture = null;
		this._sourceVersion = 0;

		this._blurMaterial = null;

	}

	/**
	 * Blurs an equirectangular or cube texture.
	 *
	 * @param {Texture} texture - The equirectangular or cube texture.
	 * @param {number} blurriness - The blur amount in the `[0, 1]` range, see `Scene.backgroundBlurriness`.
	 * @param {?WebGLCubeRenderTarget} [renderTarget=null] - A previous result to reuse. It is replaced when the blur needs another size.
	 * @return {WebGLCubeRenderTarget} The blurred environment.
	 */
	fromTexture( texture, blurriness, renderTarget = null ) {

		// One ninth of blurriness is a sigma of 0.9 degrees, and every further ninth doubles it.
		const t = blurriness * 9 - 1;
		const sigma = ( t < 0 ? Math.max( t + 1, 0 ) : Math.pow( 2, t ) ) / 64;

		// The result shrinks as the blur widens, so that sigma measures 1.5 to 3 of its texels.
		const size = Math.min( Math.max( floorPowerOfTwo( 6 / sigma ), 16 ), MAX_SIZE );

		// The source is read at twice the resolution of the result, and no finer than the smallest capture.
		const sourceSize = Math.min( 2 * size, MIN_SOURCE_SIZE );
		const spacing = 2 / sourceSize;
		const texel = 2 / size;

		// Remove the variance added by source interpolation and cubic reconstruction.
		const bakeSigma = Math.max( Math.sqrt( Math.max( sigma * sigma - texel * texel / 3 - spacing * spacing / 6, 0 ) ), 0.25 * texel );

		if ( renderTarget !== null && renderTarget.width !== size ) {

			renderTarget.dispose();
			renderTarget = null;

		}

		if ( renderTarget === null ) {

			renderTarget = createCubeRenderTarget( size, false, false );
			renderTarget.texture.minFilter = LinearFilter;

		}

		const sourceTarget = this._getSourceTarget( texture );

		if ( this._blurMaterial === null ) {

			this._blurMaterial = _getBlurMaterial();

		}

		const uniforms = this._blurMaterial.uniforms;

		uniforms.envMap.value = sourceTarget.texture;
		uniforms.sigma.value = bakeSigma;
		uniforms.level.value = Math.log2( sourceTarget.width / sourceSize );
		uniforms.sourceSize.value = sourceSize;
		uniforms.radius.value = size > 16 ? Math.ceil( 4 * bakeSigma / spacing ) : 0; // four sigma, or zero for the wide blur

		this._cubeMapGenerator.render( renderTarget, 0, this._blurMaterial );

		return renderTarget;

	}

	/**
	 * Forgets the capture of a texture, so that it is captured again the next
	 * time it is blurred. Must be called when the texture is disposed.
	 *
	 * @param {Texture} texture - The disposed texture.
	 */
	release( texture ) {

		if ( this._sourceTexture === texture ) this._sourceTexture = null;

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. The blurred
	 * environments it returned belong to the caller and are not disposed.
	 */
	dispose() {

		if ( this._sourceTarget !== null ) this._sourceTarget.dispose();
		if ( this._blurMaterial !== null ) this._blurMaterial.dispose();

		this._cubeMapGenerator.dispose();

		this._sourceTexture = null;

	}

	/**
	 * Returns the mipmapped cube map the blur reads from, capturing the texture
	 * into it when it is not the one captured last.
	 *
	 * @private
	 * @param {Texture} texture - The equirectangular or cube texture.
	 * @return {WebGLCubeRenderTarget} The source.
	 */
	_getSourceTarget( texture ) {

		if ( this._sourceTexture !== texture || this._sourceVersion !== texture.pmremVersion ) {

			// Capture at the size where the copy reads every texel, and let the mipmaps average them:
			// the four samples it takes per texel resolve an equirectangular map of twice the size.
			// Equirectangular maps wider than 4096 pixels and cube faces above 1024 are read in part.

			const image = texture.image;
			const isCubeMap = texture.mapping === CubeReflectionMapping || texture.mapping === CubeRefractionMapping;
			const detail = isCubeMap ? ( image[ 0 ].width || image[ 0 ].image.width ) : image.width / 8;
			const size = Math.min( Math.max( floorPowerOfTwo( detail ), MIN_SOURCE_SIZE ), MAX_SOURCE_SIZE );

			if ( this._sourceTarget !== null && this._sourceTarget.width !== size ) {

				this._sourceTarget.dispose();
				this._sourceTarget = null;

			}

			if ( this._sourceTarget === null ) {

				this._sourceTarget = createCubeRenderTarget( size, true, false );

			}

			this._cubeMapGenerator.fromTexture( texture, this._sourceTarget );

			this._sourceTexture = texture;
			this._sourceVersion = texture.pmremVersion;

		}

		return this._sourceTarget;

	}

}

function _getBlurMaterial() {

	return createCubeMaterial( 'BackgroundBlur', {
		'envMap': { value: null },
		'sigma': { value: 0 },
		'level': { value: 0 },
		'sourceSize': { value: 0 },
		'radius': { value: 0 }
	}, /* glsl */`

		#include <common>

		uniform samplerCube envMap;
		uniform float sigma;
		uniform float level;
		uniform int sourceSize;
		uniform int radius;

		varying vec3 vWorldDirection;

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		vec3 sampleSource( vec3 tap ) {

			vec3 a = abs( tap );

			float m = max( a.x, max( a.y, a.z ) );

			return textureLod( envMap, tap, m < 1.0 ? level - 2.0 * log2( m ) : level ).rgb;

		}

		void main() {

			vec3 direction = normalize( vWorldDirection );
			float spacing = 2.0 / float( sourceSize );
			float falloff = - 0.5 / ( sigma * sigma );
			vec3 color = vec3( 0.0 );
			float weightSum = 0.0;

			if ( radius > 0 ) {

				vec3 up = abs( direction.z ) < 0.999 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 1.0, 0.0, 0.0 );
				vec3 tangent = normalize( cross( up, direction ) );
				vec3 bitangent = cross( direction, tangent );

				// Weight tangent-plane taps by angular Gaussian and solid angle.
				// Uniform bounds prevent loop unrolling.
				int radius2 = radius * radius;

				for ( int i = - radius; i <= radius; i ++ ) {

					int jMax = int( sqrt( float( radius2 - i * i ) + 0.5 ) );

					for ( int j = 0; j <= jMax; j ++ ) {

						vec2 offset = vec2( float( i ), float( j ) ) * spacing;
						float r2 = dot( offset, offset );
						float theta = atan( sqrt( r2 ) );
						float weight = exp( falloff * theta * theta ) * inversesqrt( ( 1.0 + r2 ) * ( 1.0 + r2 ) * ( 1.0 + r2 ) );

						color += weight * sampleSource( direction + offset.x * tangent + offset.y * bitangent );
						weightSum += weight;

						// Mirrored taps share Gaussian and solid angle weights.
						if ( j > 0 ) {

							color += weight * sampleSource( direction + offset.x * tangent - offset.y * bitangent );
							weightSum += weight;

						}

					}

				}

			} else {

				// Wide blurs pair every texel of the source with its antipode.
				for ( int axis = 0; axis < 3; axis ++ ) {

					for ( int y = 0; y < sourceSize; y ++ ) {

						for ( int x = 0; x < sourceSize; x ++ ) {

							vec2 st = ( vec2( float( x ), float( y ) ) + 0.5 ) * spacing - 1.0;

							vec3 d = axis == 0 ? vec3( 1.0, st ) : axis == 1 ? vec3( st.x, 1.0, st.y ) : vec3( st, 1.0 );
							float r2 = dot( d, d );
							float solidAngle = inversesqrt( r2 * r2 * r2 );
							float theta = acos( clamp( dot( direction, d * inversesqrt( r2 ) ), - 1.0, 1.0 ) );
							float weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, d, level ).rgb;
							weightSum += weight;

							theta = PI - theta;
							weight = exp( falloff * theta * theta ) * solidAngle;

							color += weight * textureLod( envMap, - d, level ).rgb;
							weightSum += weight;

						}

					}

				}

			}

			gl_FragColor = vec4( color / weightSum, 1.0 );

		}
	` );

}

export { BackgroundBlurGenerator };
