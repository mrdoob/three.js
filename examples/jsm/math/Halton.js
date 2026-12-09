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
 * Returns the first elements of the Halton(2, 3) sequence, e.g. as sub-pixel jitter offsets.
 *
 * @param {number} length - The number of elements.
 * @return {Array<Array<number>>} The elements, two values in [0, 1) each.
 */
function halton23Sequence( length ) {

	return Array.from( { length }, ( _, index ) => [ halton( index + 1, 2 ), halton( index + 1, 3 ) ] );

}

export { halton, halton23Sequence };
