/** @module Halton */

/**
 * Returns an element of the Halton low-discrepancy sequence: the radical inverse of an index in a base.
 *
 * @param {number} index - The index, from 1.
 * @param {number} base - The base, a prime.
 * @return {number} The element, in [0, 1).
 */
function halton( index, base ) {

	let fraction = 1;
	let result = 0;

	while ( index > 0 ) {

		fraction /= base;
		result += fraction * ( index % base );
		index = Math.floor( index / base );

	}

	return result;

}

/**
 * Returns the first elements of a two dimensional Halton sequence, e.g. Halton(2, 3) as sub-pixel jitter offsets.
 *
 * @param {number} baseX - The base of the first dimension, a prime.
 * @param {number} baseY - The base of the second dimension, a prime.
 * @param {number} length - The number of elements.
 * @return {Array<Array<number>>} The elements, two values in [0, 1) each.
 */
function haltonSequence( baseX, baseY, length ) {

	return Array.from( { length }, ( _, index ) => [ halton( index + 1, baseX ), halton( index + 1, baseY ) ] );

}

export { halton, haltonSequence };
