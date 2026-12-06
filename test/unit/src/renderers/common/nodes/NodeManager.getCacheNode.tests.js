import { DataTexture } from '../../../../../../src/textures/DataTexture.js';
import { EquirectangularReflectionMapping } from '../../../../../../src/constants.js';
import { OrthographicCamera } from '../../../../../../src/cameras/OrthographicCamera.js';
import { RenderTarget } from '../../../../../../src/core/RenderTarget.js';
import { Scene } from '../../../../../../src/scenes/Scene.js';
import { WebGPURenderer } from 'three/webgpu';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'NodeManager', () => {

			QUnit.test( 'A disposed renderer does not keep the node of the background texture of the application alive (webgl)', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
					return;

				}

				const background = new DataTexture( new Uint8Array( 32 * 16 * 4 ), 32, 16 );
				background.mapping = EquirectangularReflectionMapping;
				background.needsUpdate = true;

				const scene = new Scene();
				scene.background = background;

				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );

				// the renderer only exists inside of this function, the test keeps a weak reference to the node that the renderer created for the background

				async function renderAndDispose() {

					const renderer = new WebGPURenderer( { antialias: false, forceWebGL: true } );

					try {

						await renderer.init();

					} catch ( error ) {

						return null;

					}

					const target = new RenderTarget( 32, 32 );

					renderer.setRenderTarget( target );
					renderer.render( scene, camera );

					const reference = new WeakRef( renderer._nodes.getBackgroundNode( scene ) );

					renderer.dispose();
					target.dispose();

					return reference;

				}

				try {

					// the node system keeps the object that was rendered last in module level singletons ( ModelNode ), which makes
					// the nodes of the last renderer reachable, so the node of the first renderer is checked after a second renderer rendered

					const first = await renderAndDispose();
					const second = await renderAndDispose();

					if ( first === null || second === null ) {

						assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
						return;

					}

					// a weak reference keeps its target alive until the end of the current task

					await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
					globalThis.gc();
					await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
					globalThis.gc();

					assert.true( first.deref() === undefined, 'The node of the first renderer is garbage collected while the application still holds the background texture.' );

				} finally {

					background.dispose();

				}

			} );

		} );

	} );

} );
