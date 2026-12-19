import { mrt, renderGroup, storage, vec4 } from 'three/tsl';
import { HalfFloatType, Mesh, MeshBasicMaterial, NodeMaterial, OrthographicCamera, PlaneGeometry, QuadMesh, RenderTarget, StorageBufferAttribute, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'static meshes see updates to shared storage buffers', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const attribute = new StorageBufferAttribute( 1, 1 );
				const values = storage( attribute, 'float', 1 ).toReadOnly().setGroup( renderGroup );
				const target = new RenderTarget( 1, 1, { depthBuffer: false } );
				target.texture.name = 'output';

				const mesh = new Mesh( new PlaneGeometry( 2, 2 ), new MeshBasicMaterial() );
				mesh.static = true;
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0, 2 );
				camera.position.z = 1;

				const previousTarget = renderer.getRenderTarget();
				const previousMRT = renderer.getMRT();

				try {

					renderer.setRenderTarget( target );
					renderer.setMRT( mrt( { output: vec4( values.element( 0 ), 0, 0, 1 ) } ) );

					for ( const value of [ 0, 1 ] ) {

						attribute.array[ 0 ] = value;
						attribute.needsUpdate = true;
						renderer.render( mesh, camera );

						const pixel = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
						assert.strictEqual( pixel[ 0 ], value * 255, 'The pixel reflects the current buffer value.' );

					}

				} finally {

					renderer.setMRT( previousMRT );
					renderer.setRenderTarget( previousTarget );
					mesh.geometry.dispose();
					mesh.material.dispose();
					target.dispose();
					attribute.dispose();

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
