import { assert, describe, test } from 'vitest';

import { arrayMin, arrayMax, getTypedArray, toPhysicalPixels } from '../../../src/utils.js';
import { Vector4 } from '../../../src/math/Vector4.js';

describe( 'utils', () => {

	test( 'arrayMin', () => {

		assert.equal( arrayMin( [] ), Infinity, 'Empty array return positive infinity' );
		assert.equal( arrayMin( [ 5 ] ), 5, 'Single valued array should return the unique value as minimum' );
		assert.equal( arrayMin( [ 1, 5, 10 ] ), 1, 'The array [ 1, 5, 10 ] return 1' );
		assert.equal( arrayMin( [ 5, 1, 10 ] ), 1, 'The array [ 5, 1, 10 ] return 1' );
		assert.equal( arrayMin( [ 10, 5, 1 ] ), 1, 'The array [ 10, 5, 1 ] return 1' );
		assert.equal( arrayMax( [ - 0, 0 ] ), - 0, 'The array [ - 0, 0 ] return -0' );
		assert.equal( arrayMin( [ - Infinity, 0, Infinity ] ), - Infinity, 'The array [ - Infinity, 0, Infinity ] return -Infinity' );

	} );

	test( 'arrayMax', () => {

		assert.equal( arrayMax( [] ), - Infinity, 'Empty array return negative infinity' );
		assert.equal( arrayMax( [ 5 ] ), 5, 'Single valued array should return the unique value as maximum' );
		assert.equal( arrayMax( [ 10, 5, 1 ] ), 10, 'The array [ 10, 5, 1 ] return 10' );
		assert.equal( arrayMax( [ 1, 10, 5 ] ), 10, 'The array [ 1, 10, 5 ] return 10' );
		assert.equal( arrayMax( [ 1, 5, 10 ] ), 10, 'The array [ 1, 5, 10 ] return 10' );
		assert.equal( arrayMax( [ - 0, 0 ] ), 0, 'The array [ - 0, 0 ] return 0' );
		assert.equal( arrayMax( [ - Infinity, 0, Infinity ] ), Infinity, 'The array [ - Infinity, 0, Infinity ] return Infinity' );

	} );


	test( 'getTypedArray', () => {

		assert.ok( getTypedArray( 'Int8Array', new ArrayBuffer() ) instanceof Int8Array, 'Int8Array' );
		assert.ok( getTypedArray( 'Uint8Array', new ArrayBuffer() ) instanceof Uint8Array, 'Uint8Array' );
		assert.ok( getTypedArray( 'Uint8ClampedArray', new ArrayBuffer() ) instanceof Uint8ClampedArray, 'Uint8ClampedArray' );
		assert.ok( getTypedArray( 'Int16Array', new ArrayBuffer() ) instanceof Int16Array, 'Int16Array' );
		assert.ok( getTypedArray( 'Uint16Array', new ArrayBuffer() ) instanceof Uint16Array, 'Uint16Array' );
		assert.ok( getTypedArray( 'Int32Array', new ArrayBuffer() ) instanceof Int32Array, 'Int32Array' );
		assert.ok( getTypedArray( 'Uint32Array', new ArrayBuffer() ) instanceof Uint32Array, 'Uint32Array' );
		assert.ok( getTypedArray( 'Float32Array', new ArrayBuffer() ) instanceof Float32Array, 'Float32Array' );
		assert.ok( getTypedArray( 'Float64Array', new ArrayBuffer() ) instanceof Float64Array, 'Float64Array' );

	} );

	test( 'toPhysicalPixels', () => {

		const size = 303;
		const tileSize = 101;
		const region = new Vector4();
		const pixels = new Vector4();

		for ( const pixelRatio of [ 1, 1.1, 1.25, 1.5, 1.75, 2 ] ) {

			const canvasSize = Math.floor( size * pixelRatio );

			toPhysicalPixels( region.set( 0, 0, size, size ), pixelRatio, pixels );
			assert.deepEqual( pixels.toArray(), [ 0, 0, canvasSize, canvasSize ], 'A full region matches the canvas size' );

			let end = 0;

			for ( let start = 0; start < size; start += tileSize ) {

				toPhysicalPixels( region.set( start, start, tileSize, tileSize ), pixelRatio, pixels );
				assert.equal( pixels.x, end, 'Tiles share a vertical edge' );
				assert.equal( pixels.y, end, 'Tiles share a horizontal edge' );

				end = pixels.x + pixels.width;

			}

			assert.equal( end, canvasSize, 'The last tile ends at the edge of the canvas' );

		}

	} );

} );
