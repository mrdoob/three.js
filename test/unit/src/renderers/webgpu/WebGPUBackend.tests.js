import { Fn, instanceIndex, mrt, storage, uint, vec3, vec4 } from 'three/tsl';
import { HalfFloatType, NodeMaterial, QuadMesh, RenderTarget, StorageBufferAttribute, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'GPU-only storage keeps its item count without a CPU copy', ( assert ) => {

				const attribute = StorageBufferAttribute.createGPUOnly( 8, 3, Uint32Array );
				const cloned = attribute.clone();

				assert.strictEqual( attribute.count, 8, 'The logical item count is retained.' );
				assert.strictEqual( attribute.array.byteLength, 0, 'No element data are allocated.' );
				assert.ok( attribute.array instanceof Uint32Array, 'The empty array carries the element type.' );
				assert.strictEqual( cloned.count, 8, 'The clone retains the logical size.' );
				assert.strictEqual( cloned.array.byteLength, 0, 'The clone also skips its CPU allocation.' );
				const cpuAttribute = new StorageBufferAttribute( new Uint32Array( [ 2, 3 ] ), 1 );
				assert.deepEqual( cpuAttribute.toJSON().array, [ 2, 3 ], 'CPU-backed attributes still serialize their data.' );
				assert.throws( () => attribute.toJSON(), /GPU-only attributes cannot be serialized/, 'GPU-only attributes cannot serialize as empty data.' );
				assert.throws( () => cloned.toJSON(), /GPU-only attributes cannot be serialized/, 'Clones retain the same serialization behavior.' );
				assert.throws( () => StorageBufferAttribute.createGPUOnly( - 1, 3 ), RangeError, 'The count must not be negative.' );
				assert.throws( () => StorageBufferAttribute.createGPUOnly( 8, 0 ), RangeError, 'The item size must be positive.' );

			} );

			QUnit.test( 'GPU-only storage can be written and read without a CPU copy', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const before = renderer.info.memory.storageAttributesSize;
				const cases = [
					[ Uint32Array, 1, 'uint', uint( 7 ), [ 7, 7 ]],
					[ Float32Array, 3, 'vec3', vec3( 1, 2, 3 ), [ 1, 2, 3, 0, 1, 2, 3, 0 ]]
				];

				for ( const [ ArrayType, itemSize, type, delta, expected ] of cases ) {

					const attribute = StorageBufferAttribute.createGPUOnly( 2, itemSize, ArrayType );
					const values = storage( attribute, type, 2 );
					const compute = Fn( () => {

						values.element( instanceIndex ).addAssign( delta );

					} )().compute( 2 );

					try {

						renderer.compute( compute );

						const data = await renderer.getArrayBufferAsync( attribute );
						assert.deepEqual( Array.from( new ArrayType( data ) ), expected, 'Compute used zero-initialized GPU storage.' );
						assert.strictEqual( attribute.array.byteLength, 0, 'Readback does not attach a CPU copy.' );
						assert.strictEqual( renderer.info.memory.storageAttributesSize - before, data.byteLength, 'GPU bytes are tracked.' );

					} finally {

						compute.dispose();
						attribute.dispose();

					}

					assert.strictEqual( renderer.info.memory.storageAttributesSize, before, 'Disposing releases the tracked bytes.' );

				}

			} );

			QUnit.test( 'render pipelines honor the formats of all color attachments', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				// both targets share the format of the first attachment

				const targetA = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				const targetB = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				targetB.textures[ 1 ].type = HalfFloatType;

				const material = new NodeMaterial();
				material.fragmentNode = mrt( { output: vec4( 1 ), data: vec4( 0 ) } );

				const quad = new QuadMesh( material );
				const device = renderer.backend.device;

				device.pushErrorScope( 'validation' );

				for ( const target of [ targetA, targetB ] ) {

					target.textures[ 0 ].name = 'output';
					target.textures[ 1 ].name = 'data';

					renderer.setRenderTarget( target );
					quad.render( renderer );

				}

				const error = await device.popErrorScope();

				assert.strictEqual( error, null, 'No validation error.' );

				renderer.setRenderTarget( null );
				targetA.dispose();
				targetB.dispose();
				material.dispose();

			} );

		} );

	} );

} );
