import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { LinearSRGBColorSpace } from '../../../../../src/constants.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { CanvasTarget, WebGPURenderer } from 'three/webgpu';

// a canvas target that belongs to the application

function createCanvasTarget() {

	const canvas = document.createElement( 'canvas' );

	canvas.width = canvas.height = 16;

	return new CanvasTarget( canvas );

}

// the number of listeners of an event of an EventDispatcher ( they are in _listeners )

function listeners( dispatcher, type ) {

	return ( dispatcher._listeners !== undefined && dispatcher._listeners[ type ] !== undefined ) ? dispatcher._listeners[ type ].length : 0;

}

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

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			QUnit.test( 'dispose() removes the listeners from the canvas target of the application', async ( assert ) => {

				const renderer = await createRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
					return;

				}

				const canvasTarget = createCanvasTarget();

				renderer.setCanvasTarget( canvasTarget );

				assert.strictEqual( listeners( canvasTarget, 'resize' ), 1, 'The renderer listens to the resize events of its canvas target.' );
				assert.strictEqual( listeners( canvasTarget, 'dispose' ), 1, 'The renderer listens to the dispose event of its canvas target.' );

				await renderer.dispose();

				assert.strictEqual( listeners( canvasTarget, 'resize' ), 0, 'The disposed renderer does not listen to the resize events of the canvas target.' );
				assert.strictEqual( listeners( canvasTarget, 'dispose' ), 0, 'The disposed renderer does not listen to the dispose event of the canvas target.' );

			} );

			QUnit.test( 'A canvas target of the application does not keep a disposed renderer alive', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
					return;

				}

				const scene = new Scene();
				scene.add( new Mesh( new BoxGeometry(), new MeshBasicMaterial() ) );

				const camera = new PerspectiveCamera();
				camera.position.z = 3;

				// the application owns two canvas targets and the renderer draws into both of them
				// ( a canvas target of the application is switched with setCanvasTarget(), as examples/webgpu_multiple_canvas.html does )

				const canvasTargets = [ createCanvasTarget(), createCanvasTarget() ];

				// the renderer only exists inside of this function, the test keeps a weak reference to it

				async function renderAndDispose( linearOutput ) {

					const renderer = await createRenderer();

					if ( renderer === null ) return null;

					// the sRGB output conversion of the default renderer renders through an internal frame buffer target that is released
					// with the canvas targets, a renderer with a linear output draws into the canvas targets directly

					if ( linearOutput === true ) renderer.outputColorSpace = LinearSRGBColorSpace;

					for ( const canvasTarget of canvasTargets ) {

						renderer.setCanvasTarget( canvasTarget );
						renderer.render( scene, camera );

						await nextFrame();

					}

					const reference = new WeakRef( renderer );

					await renderer.dispose();

					return reference;

				}

				const collect = async () => {

					// a weak reference keeps its target alive until the end of the current task

					await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
					globalThis.gc();
					await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );
					globalThis.gc();

				};

				try {

					const srgb = await renderAndDispose( false );
					const linear = await renderAndDispose( true );

					if ( srgb === null || linear === null ) {

						assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
						return;

					}

					await collect();

					assert.true( srgb.deref() === undefined, 'The renderer with an sRGB output is garbage collected while the application still holds the canvas targets.' );
					assert.true( linear.deref() === undefined, 'The renderer with a linear output is garbage collected while the application still holds the canvas targets.' );

				} finally {

					for ( const canvasTarget of canvasTargets ) canvasTarget.dispose();

				}

			} );

		} );

	} );

} );
