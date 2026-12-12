import { mrt, storage, vec4 } from 'three/tsl';
import { HalfFloatType, NodeMaterial, QuadMesh, RenderTarget, StorageBufferAttribute, UnsignedByteType } from 'three/webgpu';
import BindGroup from '../../../../../src/renderers/common/BindGroup.js';
import NodeStorageBuffer from '../../../../../src/renderers/common/nodes/NodeStorageBuffer.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'storage bind groups follow the lifetime of each GPU buffer', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const backend = renderer.backend;
				const a = new StorageBufferAttribute( 1, 4 );
				const b = new StorageBufferAttribute( 1, 4 );
				const c = new StorageBufferAttribute( 1, 4 );
				const second = storage( b );
				const group = new BindGroup( 'test', [ new NodeStorageBuffer( storage( a ) ), new NodeStorageBuffer( second ) ] );

				for ( const binding of group.bindings ) binding.setVisibility( GPUShaderStage.COMPUTE );
				for ( const attribute of [ a, b, c ] ) backend.createStorageAttribute( attribute );

				// Keep the logical key and version stable across reallocation to test the backend cache directly.

				function getGroup() {

					const key = a.id + ',' + second.value.id;
					backend.createBindings( group, [ group ], key, 0 );
					return backend.get( group ).group;

				}

				const first = getGroup();
				second.value = c;
				assert.notStrictEqual( getGroup(), first, 'swapping a storage buffer changes the bind group' );
				second.value = b;
				assert.strictEqual( getGroup(), first, 'a live pair of buffers reuses its bind group' );

				for ( const attribute of [ b, a ] ) {

					const previous = getGroup();
					backend.destroyAttribute( attribute );
					backend.createStorageAttribute( attribute );
					assert.notStrictEqual( getGroup(), previous, 'reallocating either buffer invalidates the pair' );

				}

				backend.deleteBindGroupData( group );
				for ( const attribute of [ a, b, c ] ) backend.destroyAttribute( attribute );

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
