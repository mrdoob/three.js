import { positionWorldDirection } from '../../../nodes/accessors/Position.js';
import { uniform } from '../../../nodes/core/UniformNode.js';
import { cubeTexture } from '../../../nodes/accessors/CubeTextureNode.js';
import { Fn, If, float, int, vec2, vec3, vec4 } from '../../../nodes/tsl/TSLBase.js';
import { abs, acos, atan, clamp, cross, dot, exp, inverseSqrt, log2, max, normalize, sqrt } from '../../../nodes/math/MathNode.js';
import { select } from '../../../nodes/math/ConditionalNode.js';
import { Loop } from '../../../nodes/utils/LoopNode.js';

import { floorPowerOfTwo } from '../../../math/MathUtils.js';
import CubeMapGenerator, { createCubeRenderTarget, createCubeMaterial, getUniforms } from './CubeMapGenerator.js';
import { CubeReflectionMapping, CubeRefractionMapping, LinearFilter } from '../../../constants.js';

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
	 * @param {Renderer} renderer - The renderer.
	 */
	constructor( renderer ) {

		this._renderer = renderer;

		this._cubeMapGenerator = new CubeMapGenerator( renderer, 'Background Blur' );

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
	 * @param {?CubeRenderTarget} [renderTarget=null] - A previous result to reuse. It is replaced when the blur needs another size.
	 * @return {CubeRenderTarget} The blurred environment.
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

		// The blur can run while a render with multiple render targets is in progress.

		const renderer = this._renderer;
		const currentMRT = renderer.getMRT();

		renderer.setMRT( null );

		const sourceTarget = this._getSourceTarget( texture );

		if ( this._blurMaterial === null ) {

			this._blurMaterial = _getBlurMaterial();

		}

		const uniforms = getUniforms( this._blurMaterial );

		uniforms.envMap.value = sourceTarget.texture;
		uniforms.falloff.value = - 0.5 / ( bakeSigma * bakeSigma );
		uniforms.level.value = Math.log2( sourceTarget.width / sourceSize );
		uniforms.sourceSize.value = sourceSize;
		uniforms.radius.value = size > 16 ? Math.ceil( 4 * bakeSigma / spacing ) : 0; // four sigma, or zero for the wide blur

		this._cubeMapGenerator.render( renderTarget, 0, this._blurMaterial );

		renderer.setMRT( currentMRT );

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
	 * @return {CubeRenderTarget} The source.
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

	const uniforms = {
		envMap: cubeTexture(),
		falloff: uniform( 0 ),
		level: uniform( 0 ),
		sourceSize: uniform( 0, 'int' ),
		radius: uniform( 0, 'int' )
	};

	const fragmentNode = Fn( () => {

		const { envMap, falloff, level, sourceSize, radius } = uniforms;
		const direction = positionWorldDirection;
		const spacing = float( 2.0 ).div( float( sourceSize ) ).toVar();
		const color = vec3( 0.0 ).toVar();
		const weightSum = float( 0.0 ).toVar();

		// The texels of a cube map get smaller towards the edges of a face.
		// Taps read a coarser level there, so that they do not skip texels.
		const sampleSource = ( tap ) => {

			const a = abs( tap ).toVar();
			const m = max( max( a.x, a.y ), a.z ).toVar();
			const lod = select( m.lessThan( 1.0 ), level.sub( log2( m ).mul( 2.0 ) ), level );

			return envMap.sample( tap ).level( lod ).rgb;

		};

		If( radius.greaterThan( 0 ), () => {

			const up = select( abs( direction.z ).lessThan( 0.999 ), vec3( 0.0, 0.0, 1.0 ), vec3( 1.0, 0.0, 0.0 ) );
			const tangent = normalize( cross( up, direction ) ).toVar();
			const bitangent = cross( direction, tangent ).toVar();

			// Weight tangent-plane taps by angular Gaussian and solid angle.
			// Uniform bounds prevent loop unrolling.
			const radius2 = radius.mul( radius ).toVar();

			Loop( { start: radius.negate(), end: radius, condition: '<=' }, ( { i } ) => {

				const jMax = int( sqrt( float( radius2.sub( i.mul( i ) ) ).add( 0.5 ) ) ).toVar();
				const ox = float( i ).mul( spacing ).toVar();
				const row = direction.add( tangent.mul( ox ) ).toVar();

				Loop( { start: 0, end: jMax, name: 'j', condition: '<=' }, ( { j } ) => {

					const oy = float( j ).mul( spacing ).toVar();
					const r2 = ox.mul( ox ).add( oy.mul( oy ) ).toVar();

					const theta = atan( sqrt( r2 ) ).toVar();
					const invR = inverseSqrt( r2.add( 1.0 ) ).toVar();
					const weight = exp( falloff.mul( theta.mul( theta ) ) ).mul( invR.mul( invR ).mul( invR ) ).toVar();
					const dy = bitangent.mul( oy ).toVar();

					const tap = row.add( dy ).toVar();

					color.addAssign( sampleSource( tap ).mul( weight ) );
					weightSum.addAssign( weight );

					// Mirrored taps share Gaussian and solid angle weights.
					If( j.greaterThan( 0 ), () => {

						const mirroredTap = row.sub( dy ).toVar();
						color.addAssign( sampleSource( mirroredTap ).mul( weight ) );
						weightSum.addAssign( weight );

					} );

				} );

			} );

		} ).Else( () => {

			// Wide blurs pair every texel of the source with its antipode.
			Loop( 3, sourceSize, sourceSize, ( { i: axis, j: y, k: x } ) => {

				const st = vec2( float( x ), float( y ) ).add( 0.5 ).mul( spacing ).sub( 1.0 ).toVar();

				const d = select( axis.equal( 0 ), vec3( 1.0, st ), select( axis.equal( 1 ), vec3( st.x, 1.0, st.y ), vec3( st, 1.0 ) ) ).toVar();
				const r2 = dot( d, d ).toVar();
				const solidAngle = inverseSqrt( r2.mul( r2 ).mul( r2 ) ).toVar();

				const theta = acos( clamp( dot( direction, d.mul( inverseSqrt( r2 ) ) ), - 1.0, 1.0 ) ).toVar();
				const weight = exp( falloff.mul( theta.mul( theta ) ) ).mul( solidAngle ).toVar();

				color.addAssign( envMap.sample( d ).level( level ).rgb.mul( weight ) );
				weightSum.addAssign( weight );

				theta.assign( float( Math.PI ).sub( theta ) );
				weight.assign( exp( falloff.mul( theta.mul( theta ) ) ).mul( solidAngle ) );

				color.addAssign( envMap.sample( d.negate() ).level( level ).rgb.mul( weight ) );
				weightSum.addAssign( weight );

			} );

		} );

		return vec4( color.div( weightSum ), 1.0 );

	} )();

	return createCubeMaterial( 'Background Blur / Gaussian', uniforms, fragmentNode );

}

export default BackgroundBlurGenerator;
