import { BoxGeometry, Mesh, PerspectiveCamera, RenderTarget, Scene } from '../../../../../src/Three.Core.js';
import { MeshStandardNodeMaterial, WebGPURenderer } from 'three/webgpu';
import { mrt, normalView, output } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// a renderer on the WebGL2 backend, null if the browser has none

async function createRenderer() {

	const renderer = new WebGPURenderer( { antialias: false, forceWebGL: true } );

	try {

		await renderer.init();

	} catch ( error ) {

		return null;

	}

	return renderer;

}

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => resolve() ) );

// a weak reference keeps its target alive until the end of the current task

async function collect() {

	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	globalThis.gc();
	await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
	globalThis.gc();

}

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

			QUnit.test( 'a MRT of the application does not keep a disposed renderer alive', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
					return;

				}

				// the application owns the MRT, the scene and the render target and uses them with every renderer

				const mrtNode = mrt( { output, normal: normalView } );

				const geometry = new BoxGeometry();
				const material = new MeshStandardNodeMaterial();

				const scene = new Scene();
				scene.add( new Mesh( geometry, material ) );

				const camera = new PerspectiveCamera( 50, 1, 0.1, 10 );
				camera.position.z = 3;

				const target = new RenderTarget( 4, 4, { count: 2 } );
				target.textures[ 0 ].name = 'output';
				target.textures[ 1 ].name = 'normal';

				// the renderer only exists inside of this function, the test keeps a weak reference to it

				async function renderAndDispose() {

					const renderer = await createRenderer();

					if ( renderer === null ) return null;

					renderer.setMRT( mrtNode );
					renderer.setRenderTarget( target );

					for ( let i = 0; i < 2; i ++ ) {

						renderer.render( scene, camera );

						await nextFrame();

					}

					const reference = new WeakRef( renderer );

					await renderer.dispose();

					return reference;

				}

				try {

					const references = [];

					for ( let i = 0; i < 2; i ++ ) {

						const reference = await renderAndDispose();

						if ( reference === null ) {

							assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
							return;

						}

						references.push( reference );

					}

					await collect();

					for ( let i = 0; i < references.length; i ++ ) {

						assert.true( references[ i ].deref() === undefined, 'Renderer ' + i + ' is garbage collected while the application still holds the MRT.' );

					}

				} finally {

					material.dispose();
					geometry.dispose();
					target.dispose();
					mrtNode.dispose();

				}

			} );

		} );

	} );

} );
