import { assert, describe, test } from 'vitest';

import { StorageBufferAttribute } from 'three/webgpu';
import { instanceIndex, storage } from 'three/tsl';
import { CountingSort } from '../../../../examples/jsm/gpgpu/CountingSort.js';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';

const backend = import.meta.env.THREE_GPU_BACKEND;

describe( 'Addons', () => {

	describe( 'GPGPU', () => {

		describe( 'CountingSort', () => {

			// The bin counts cover full and partial vec4s at the end of the prefix sum.
			test.runIf( backend === 'webgpu' ).each( [ 16, 255, 4096, 4097, 4098 ] )( 'orders every element with %i bins', async ( binCount ) => {

				const renderer = await getSharedRenderer( backend );
				const count = 5000;
				const keys = Uint32Array.from( { length: count }, ( _, i ) => i % 10 === 0 ? binCount - 1 : ( i * 7919 ) % binCount );
				const keyAttribute = new StorageBufferAttribute( keys, 1 );
				const keyRead = storage( keyAttribute, 'uint' ).toReadOnly();

				const sort = new CountingSort( count, { binCount } );
				sort.setBinNode( () => keyRead.element( instanceIndex ) );
				sort.compute( renderer );

				const order = new Uint32Array( await renderer.getArrayBufferAsync( sort.orderAttribute ) );

				assert.strictEqual( new Set( order ).size, count, 'no element is lost' );
				assert.deepEqual( Array.from( order, ( i ) => keys[ i ] ), Array.from( keys ).sort( ( a, b ) => a - b ), 'elements are ordered by bin' );

				sort.dispose();
				keyAttribute.dispose();

			} );

		} );

	} );

} );
