import { BufferAttribute } from 'three';
import WebGPUAttributeUtils from '../../../../../src/renderers/webgpu/utils/WebGPUAttributeUtils.js';

function recordUploads( attribute, ranges, bufferData = {} ) {

	const uploads = [];
	const utils = new WebGPUAttributeUtils( {
		device: {
			queue: {
				writeBuffer( buffer, offset, data, start = 0, count = data.length ) {

					uploads.push( [ offset, Array.from( data.subarray( start, start + count ) ) ] );

				}
			}
		},
		getBufferAttribute: () => attribute,
		get: () => bufferData
	} );

	for ( const [ start, count ] of ranges ) attribute.addUpdateRange( start, count );

	utils.updateAttribute( attribute );
	return uploads;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUAttributeUtils', () => {

			QUnit.test( 'merge touching and overlapping ranges but leave gaps untouched', ( assert ) => {

				const attribute = new BufferAttribute( new Float32Array( [ 0, 1, 2, 3, 4, 5, 6, 7, 8 ] ), 1 );
				const uploads = recordUploads( attribute, [[ 6, 2 ], [ 3, 2 ], [ 1, 2 ], [ 4, 1 ]] );

				assert.deepEqual( uploads, [[ 4, [ 1, 2, 3, 4 ]], [ 24, [ 6, 7 ]]] );
				assert.strictEqual( attribute.updateRanges.length, 0 );

			} );

			QUnit.test( 'combine ranges in the same aligned word and preserve the padded tail', ( assert ) => {

				const attribute = new BufferAttribute( new Uint8Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ] ), 1, true );
				const uploads = recordUploads( attribute, [[ 3, 1 ], [ 9, 1 ], [ 1, 1 ]] );

				assert.deepEqual( uploads, [[ 0, [ 1, 2, 3, 4 ]], [ 8, [ 9, 10, 11, 0 ]]] );

			} );

			QUnit.test( 'merge ranges covering a single padded vertex', ( assert ) => {

				const attribute = new BufferAttribute( new Uint8Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3, true );
				const uploads = recordUploads( attribute, [[ 2, 1 ], [ 8, 1 ], [ 0, 1 ]], { _itemSize: 3, _paddedItemSize: 4 } );

				assert.deepEqual( uploads, [[ 0, [ 1, 2, 3, 0 ]], [ 8, [ 7, 8, 9, 0 ]]] );

			} );

			QUnit.test( 'large batches merge touching ranges across block boundaries', ( assert ) => {

				const attribute = new BufferAttribute( Float32Array.from( { length: 4160 }, ( _, i ) => i ), 1 );
				const ranges = Array.from( { length: 64 }, ( _, i ) => [ ( 64 - i ) * 64, 2 ] );
				ranges.push( [ 32, 2 ], [ 31, 1 ] );

				const uploads = recordUploads( attribute, ranges );

				assert.strictEqual( uploads.length, 65 );
				assert.deepEqual( uploads[ 0 ], [ 124, [ 31, 32, 33 ]] );

			} );

			QUnit.test( 'repeated disjoint batches preserve their upload order', ( assert ) => {

				const attribute = new BufferAttribute( Float32Array.from( { length: 4160 }, ( _, i ) => i ), 1 );
				const ranges = Array.from( { length: 64 }, ( _, i ) => [ ( 64 - i ) * 64, 2 ] );
				const expected = ranges.map( ( [ start ] ) => [ start * 4, [ start, start + 1 ]] );

				assert.deepEqual( recordUploads( attribute, ranges ), expected );
				assert.deepEqual( recordUploads( attribute, ranges ), expected );

			} );

		} );

	} );

} );
