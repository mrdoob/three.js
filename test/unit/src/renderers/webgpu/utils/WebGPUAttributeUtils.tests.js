import { Fn, instanceIndex, storage, vec4 } from 'three/tsl';
import { StorageBufferAttribute } from 'three/webgpu';
import { getSharedRenderer } from '../../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUAttributeUtils', () => {

			QUnit.test( 'updating a storage attribute with three components keeps its data', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const count = 3;

				const input = new StorageBufferAttribute( new Float32Array( [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ] ), 3 );
				const output = new StorageBufferAttribute( new Float32Array( count * 4 ), 4 );

				const inputNode = storage( input, 'vec3', count );
				const outputNode = storage( output, 'vec4', count );

				const copy = Fn( () => {

					outputNode.element( instanceIndex ).assign( vec4( inputNode.element( instanceIndex ), 0 ) );

				} )().compute( count );

				const expected = [ 1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0 ];

				await renderer.computeAsync( copy );

				assert.deepEqual( Array.from( new Float32Array( await renderer.getArrayBufferAsync( output ) ) ), expected, 'The data is uploaded.' );

				// upload the unchanged data again

				input.needsUpdate = true;

				await renderer.computeAsync( copy );

				assert.deepEqual( Array.from( new Float32Array( await renderer.getArrayBufferAsync( output ) ) ), expected, 'The data is the same after it is uploaded again.' );

			} );

		} );

	} );

} );
