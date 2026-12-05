import { BoxGeometry, Mesh, PerspectiveCamera, RenderTarget, Scene } from '../../../../../src/Three.Core.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { mrt, normalView, output } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'RenderContexts', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `disposing a MRT releases the render objects created for it (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const geometry = new BoxGeometry();
					const material = new MeshStandardNodeMaterial();

					const scene = new Scene();
					scene.add( new Mesh( geometry, material ) );

					const camera = new PerspectiveCamera( 50, 1, 0.1, 10 );
					camera.position.z = 3;

					const target = new RenderTarget( 4, 4, { count: 2 } );
					target.textures[ 0 ].name = 'output';
					target.textures[ 1 ].name = 'normal';

					const previousTarget = renderer.getRenderTarget();
					const previousMRT = renderer.getMRT();

					// renders the scene with a new MRT and disposes the MRT again

					function useMRT() {

						const mrtNode = mrt( { output, normal: normalView } );

						renderer.setMRT( mrtNode );
						renderer.setRenderTarget( target );
						renderer.render( scene, camera );

						mrtNode.dispose();

					}

					try {

						useMRT(); // creates the resources that are kept for the following MRTs

						const uniformBuffers = renderer.info.memory.uniformBuffers;

						for ( let i = 0; i < 3; i ++ ) useMRT();

						assert.strictEqual( renderer.info.memory.uniformBuffers, uniformBuffers, 'The disposed MRTs leave no uniform buffers behind.' );

					} finally {

						renderer.setMRT( previousMRT );
						renderer.setRenderTarget( previousTarget );

						material.dispose();
						geometry.dispose();
						target.dispose();

					}

				} );

			}

		} );

	} );

} );
