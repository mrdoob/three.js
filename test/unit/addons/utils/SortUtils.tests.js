import { assert, describe, test } from 'vitest';

import { radixSort } from '../../../../examples/jsm/utils/SortUtils.js';

describe( 'Addons', () => {

	describe( 'Utils', () => {

		describe( 'SortUtils', () => {

			// covers the insertion sort and both digit sizes of the radix sort
			const lengths = [ 0, 1, 2, 64, 65, 2047, 2048, 5000 ];

			let seed = 1;

			function random() {

				seed = ( seed * 1664525 + 1013904223 ) >>> 0;
				return seed / 4294967296;

			}

			function check( length, getKey, message ) {

				const list = Array.from( { length }, ( _, i ) => ( { key: getKey( i ), index: i } ) );
				const aux = new Array( length );

				for ( const reversed of [ false, true ] ) {

					const expected = list.slice().sort( ( a, b ) => reversed ? b.key - a.key : a.key - b.key );
					const actual = list.slice();
					radixSort( actual, { get: el => el.key, aux, reversed } );

					assert.deepEqual( actual.map( el => el.index ), expected.map( el => el.index ), `${ message }, length: ${ length }, reversed: ${ reversed }` );

				}

			}

			test( 'sorts by unsigned 32 bit keys', () => {

				for ( const length of lengths ) {

					check( length, () => Math.floor( random() * 4294967296 ), 'full range' );
					check( length, () => random() < 0.5 ? 0 : 0xffffffff, 'range limits' );
					check( length, ( i ) => i, 'ascending' );
					check( length, ( i ) => length - i, 'descending' );

				}

			} );

			test( 'is stable', () => {

				for ( const length of lengths ) {

					check( length, () => 7, 'equal keys' );
					check( length, () => Math.floor( random() * 5 ) * 0x20000000, 'repeated keys' );

				}

			} );

			test( 'ignores the fraction of a key', () => {

				const list = Array.from( { length: 500 }, ( _, i ) => ( { key: Math.floor( random() * 1000 ) + 0.5, index: i } ) );
				const expected = list.slice().sort( ( a, b ) => a.key - b.key );
				radixSort( list, { get: el => el.key } );
				assert.deepEqual( list, expected );

			} );

			test( 'sorts typed arrays without options', () => {

				for ( const length of lengths ) {

					const array = Uint32Array.from( { length }, () => random() * 4294967296 );
					const expected = array.slice().sort();
					radixSort( array );
					assert.deepEqual( array, expected );

				}

			} );

			test( 'accepts a larger auxiliary array', () => {

				const list = Array.from( { length: 300 }, () => Math.floor( random() * 1000 ) );
				const expected = list.slice().sort( ( a, b ) => a - b );
				radixSort( list, { aux: new Array( 1000 ) } );
				assert.deepEqual( list, expected );

			} );

		} );

	} );

} );
