import { float, Fn, fract, int, uint, uvec2, uvec3, uvec4, vec2, vec3, vec4 } from 'three/tsl';

/**
 * Per-dimension steps (0.32 fixed point) of the R1, R2, R3 and R4 generalized golden ratio
 * low-discrepancy sequences: `round( fract( 1 / phi_d ** k ) * 2 ** 32 )`, where `phi_d` is the
 * real root of `x ** ( d + 1 ) = x + 1`. Multiply by a sample index as a `uint` and scale by
 * `2 ** - 32` for the sample in [0, 1). See
 * {@link https://web.archive.org/web/20250301162105/https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/}.
 */
export const R1_STEPS = [ 2654435769 ];
export const R2_STEPS = [ 3242174889, 2447445414 ];
export const R3_STEPS = [ 3518319155, 2882110345, 2360945575 ];
export const R4_STEPS = [ 3679390609, 3152041523, 2700274806, 2313257605 ];

/**
 * Returns the sample of the R1, R2, R3 or R4 sequence at an index, in [0, 1) per dimension.
 *
 * @param {Node<uint>} index - The sample index.
 * @param {number} dimensions - The number of dimensions, 1 to 4.
 * @return {Node<float>|Node<vec2>|Node<vec3>|Node<vec4>} The sample.
 */
export const rSequence = ( index, dimensions ) => {

	const steps = [ R1_STEPS, R2_STEPS, R3_STEPS, R4_STEPS ][ dimensions - 1 ];
	const unsignedType = [ uint, uvec2, uvec3, uvec4 ][ dimensions - 1 ];
	const floatType = [ float, vec2, vec3, vec4 ][ dimensions - 1 ];
	const values = unsignedType( ...steps ).mul( uint( index ) ).shiftRight( unsignedType( 8 ) );

	return floatType( values ).mul( 2 ** - 24 );

};

/**
 * Returns a TSL function that samples texture-free analytic R² noise.
 * Index 0 uses continuous screen pixels; other indices tile-shift with an R²
 * sequence into a 64×64 period. Values are four independent R² dimensions
 * hashed from the sample coordinates.
 *
 * @param {UniformNode<Vector2>} resolution
 * @param {number} [seed=0] - Added to the coordinate hash so each pass gets an independent R² phase.
 */
export function bindAnalyticNoise( resolution, seed = 0 ) {

	const seedOffset = int( seed );

	const r4 = ( coords ) => {

		const P = 1.32471795724474602596;

		const t = coords.x.mul( 1 / P ).add( coords.y.mul( 1 / P ** 2 ) ).add( float( seed ) );

		return vec4(
			fract( t.mul( P ).mul( 1 / P ) ),
			fract( t.mul( P * 2 ).mul( 1 / P ** 2 ) ),
			fract( t.mul( P * 3 ).mul( 0.4198754210 ) ), // this is not 1 / P ** 3, however this magic constant gives better noise
			fract( t.mul( P * 4 ).mul( 1 / P ** 3 ) )
		);

	};

	return Fn( ( [ uvCoord, sampleIndex ] ) => {

		const index = int( sampleIndex ).add( seedOffset );
		const noise = vec4().toVar();

		const tileSize = float( 32 );

		const screenPixel = uvCoord.mul( resolution ).floor();
		const offset = rSequence( index, 2 ).mul( tileSize ).floor();
		const coords = screenPixel.add( offset ).mod( tileSize );

		noise.assign( r4( coords ) );

		return noise;

	} );

}
