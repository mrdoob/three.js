/**
 * @module SortUtils
 * @three_import import * as SortUtils from 'three/addons/utils/SortUtils.js';
 */

const KEY_BITS = 32;

// Long arrays are sorted in three passes of 11 bits. For shorter arrays, four
// passes of 8 bits are faster since there are fewer bins to reset and accumulate.
const LARGE_RADIX_BITS = 11;
const SMALL_RADIX_BITS = 8;
const LARGE_RADIX_LENGTH = 2048;

// Up to this length an insertion sort is faster than the radix sort.
const INSERTION_SORT_LENGTH = 64;

const bins = new Uint32Array( 1 << LARGE_RADIX_BITS );

let capacity = 0;
let keysA, keysB, indicesA, indicesB;

const defaultGet = ( el ) => el;

const reserve = ( count ) => {

	if ( count <= capacity ) return;

	capacity = Math.max( count, capacity * 2 );

	keysA = new Uint32Array( capacity );
	keysB = new Uint32Array( capacity );
	indicesA = new Uint32Array( capacity );
	indicesB = new Uint32Array( capacity );

};

const insertionSort = ( arr, get, flip ) => {

	for ( let i = 1; i < arr.length; i ++ ) {

		const el = arr[ i ];
		const key = ( get( el ) ^ flip ) >>> 0;

		let j = i;

		while ( j > 0 && ( ( get( arr[ j - 1 ] ) ^ flip ) >>> 0 ) > key ) {

			arr[ j ] = arr[ j - 1 ];
			j --;

		}

		arr[ j ] = el;

	}

};

/**
 * Stable radix sort which sorts the given array in place.
 *
 * Expects unsigned 32b integer values.
 *
 * The keys are read once and sorted together with the element indices in internal typed
 * arrays, starting from the least significant digit. The elements are only moved at the end.
 * The internal arrays grow to the largest sorted length and are shared by all calls.
 *
 * @function
 * @param {Array<Object>} arr - The array to sort.
 * @param {Object} opt - The options
 * @param {Array<Object>} [opt.aux] - An auxiliary array with at least the length of `arr`. Reusing one avoids an allocation per call.
 * @param {Function} [opt.get] - Returns the sort key of an element. By default, the element itself is the key.
 * @param {boolean} [opt.reversed=false] - Whether to sort in descending order.
 */
export const radixSort = ( arr, opt ) => {

	const len = arr.length;

	const options = opt || {};
	const get = options.get || defaultGet;

	// inverting the bits of the keys reverses the order and keeps the sort stable
	const flip = options.reversed ? 0xffffffff : 0;

	if ( len <= INSERTION_SORT_LENGTH ) {

		insertionSort( arr, get, flip );
		return;

	}

	reserve( len );

	let keys = keysA, nextKeys = keysB;
	let indices = indicesA, nextIndices = indicesB;

	// read the keys

	let sorted = true;
	let prev = 0;

	for ( let i = 0; i < len; i ++ ) {

		const key = ( get( arr[ i ] ) ^ flip ) >>> 0;

		if ( key < prev ) sorted = false;
		prev = key;

		keys[ i ] = key;
		indices[ i ] = i;

	}

	if ( sorted ) return;

	const bits = len < LARGE_RADIX_LENGTH ? SMALL_RADIX_BITS : LARGE_RADIX_BITS;
	const size = 1 << bits;
	const mask = size - 1;

	for ( let shift = 0; shift < KEY_BITS; shift += bits ) {

		// count the digits

		for ( let i = 0; i < size; i ++ ) bins[ i ] = 0;
		for ( let i = 0; i < len; i ++ ) bins[ ( keys[ i ] >>> shift ) & mask ] ++;

		// skip the pass if all keys share the same digit

		if ( bins[ ( keys[ 0 ] >>> shift ) & mask ] === len ) continue;

		// convert the counts to start offsets

		let sum = 0;

		for ( let i = 0; i < size; i ++ ) {

			const count = bins[ i ];
			bins[ i ] = sum;
			sum += count;

		}

		for ( let i = 0; i < len; i ++ ) {

			const key = keys[ i ];
			const target = bins[ ( key >>> shift ) & mask ] ++;

			nextKeys[ target ] = key;
			nextIndices[ target ] = indices[ i ];

		}

		let temp = keys;
		keys = nextKeys;
		nextKeys = temp;

		temp = indices;
		indices = nextIndices;
		nextIndices = temp;

	}

	// move the elements

	const aux = options.aux || new arr.constructor( len );

	for ( let i = 0; i < len; i ++ ) aux[ i ] = arr[ i ];
	for ( let i = 0; i < len; i ++ ) arr[ i ] = aux[ indices[ i ] ];

};
