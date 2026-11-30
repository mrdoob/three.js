import { mrt, vec4 } from 'three/tsl';
import { BatchedMesh, HalfFloatType, Matrix4, MeshBasicMaterial, NodeMaterial, OrthographicCamera, PlaneGeometry, QuadMesh, RenderTarget, Scene, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'renders new BatchedMesh instances after resizing a rendered batch', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const target = new RenderTarget( 16, 8 );
				const scene = new Scene();
				const camera = new OrthographicCamera( - 2, 2, 1, - 1, 0.1, 10 );
				camera.position.z = 2;

				const geometry = new PlaneGeometry();
				const material = new MeshBasicMaterial( { color: 0xff0000 } );
				const batch = new BatchedMesh( 1, 4, 6, material );
				const geometryId = batch.addGeometry( geometry );
				batch.setMatrixAt( batch.addInstance( geometryId ), new Matrix4().makeTranslation( - 1, 0, 0 ) );
				scene.add( batch );

				const previousTarget = renderer.getRenderTarget();
				try {

					renderer.setRenderTarget( target );
					renderer.render( scene, camera );
					const first = await renderer.readRenderTargetPixelsAsync( target, 4, 4, 1, 1 );
					const empty = await renderer.readRenderTargetPixelsAsync( target, 12, 4, 1, 1 );
					assert.ok( first[ 0 ] > empty[ 0 ], 'only the first instance is visible before resizing' );

					batch.setInstanceCount( 2 );
					batch.setMatrixAt( batch.addInstance( geometryId ), new Matrix4().makeTranslation( 1, 0, 0 ) );
					renderer.render( scene, camera );
					const retained = await renderer.readRenderTargetPixelsAsync( target, 4, 4, 1, 1 );
					const second = await renderer.readRenderTargetPixelsAsync( target, 12, 4, 1, 1 );
					assert.deepEqual( retained, first, 'the original instance remains visible' );
					assert.deepEqual( second, first, 'the newly added instance renders with the same color' );

				} finally {

					renderer.setRenderTarget( previousTarget );
					batch.dispose();
					geometry.dispose();
					material.dispose();
					target.dispose();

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
