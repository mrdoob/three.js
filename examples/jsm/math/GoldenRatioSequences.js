/** @module GoldenRatioSequences */

/**
 * Per-dimension steps (0.32 fixed point) of the R2, R3 and R4 generalized golden ratio
 * low-discrepancy sequences: `round( fract( 1 / phi_d ** k ) * 2 ** 32 )`, where `phi_d` is the
 * real root of `x ** ( d + 1 ) = x + 1`. Multiply by a sample index as a `uint` and scale by
 * `2 ** - 32` for the sample in [0, 1). See
 * {@link https://extremelearning.com.au/unreasonable-effectiveness-of-quasirandom-sequences/}.
 */
export const R2_STEPS = [ 3242174889, 2447445414 ];
export const R3_STEPS = [ 3518319155, 2882110345, 2360945575 ];
export const R4_STEPS = [ 3679390609, 3152041523, 2700274806, 2313257605 ];
