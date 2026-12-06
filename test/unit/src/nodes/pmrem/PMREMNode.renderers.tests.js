import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { EquirectangularReflectionMapping } from '../../../../../src/constants.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { SphereGeometry } from '../../../../../src/geometries/SphereGeometry.js';
import { MeshStandardNodeMaterial, PMREMGenerator, WebGPURenderer } from 'three/webgpu';
import { pmremTexture } from 'three/tsl';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// a second renderer of a backend, it is kept for the whole test page like the shared renderers

const otherRenderers = {};

async function getOtherRenderer( backend ) {

	if ( otherRenderers[ backend ] === undefined ) {

		const renderer = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

		try {

			await renderer.init();
			otherRenderers[ backend ] = renderer;

		} catch ( error ) {

			otherRenderers[ backend ] = null;

		}

	}

	return otherRenderers[ backend ];

}

function createRedEnvironment() {

	const data = new Uint8Array( 32 * 16 * 4 );

	for ( let i = 0; i < data.length; i += 4 ) {

		data[ i ] = 255;
		data[ i + 3 ] = 255;

	}

	const environment = new DataTexture( data, 32, 16 );
	environment.mapping = EquirectangularReflectionMapping;
	environment.needsUpdate = true;

	return environment;

}

// a metal sphere that reflects the environment of a pmremTexture node, which the application builds once

function createScene( environment ) {

	const material = new MeshStandardNodeMaterial( { metalness: 1, roughness: 0.15 } );
	material.envNode = pmremTexture( environment );

	const scene = new Scene();
	scene.add( new Mesh( new SphereGeometry( 0.8, 16, 8 ), material ) );

	return scene;

}

function renderToTarget( renderer, scene, camera, target ) {

	const previousTarget = renderer.getRenderTarget();

	renderer.setRenderTarget( target );
	renderer.render( scene, camera );
	renderer.setRenderTarget( previousTarget );

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'PMREM', () => {

		QUnit.module( 'PMREMNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `Every renderer converts the environment of a shared node itself (${ backend })`, async ( assert ) => {

					const renderers = [ await getSharedRenderer( backend ), await getOtherRenderer( backend ) ];

					if ( renderers.includes( null ) ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const environment = createRedEnvironment();
					const scene = createScene( environment );
					const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
					camera.position.z = 5;

					// every renderer draws into a render target of its own

					const targets = renderers.map( () => new RenderTarget( 8, 8 ) );

					async function renderScene( j ) {

						renderToTarget( renderers[ j ], scene, camera, targets[ j ] );

						return renderers[ j ].readRenderTargetPixelsAsync( targets[ j ], 4, 4, 1, 1 );

					}

					try {

						// the renderers draw the scene one after the other and then alternately

						for ( const j of [ 0, 1, 0, 1, 1, 0 ] ) {

							const pixel = await renderScene( j );

							assert.true( pixel[ 0 ] > 200 && pixel[ 1 ] < 5 && pixel[ 2 ] < 5, `Renderer ${ j } reflects the red environment: ${ Array.from( pixel ) }` );

						}

					} finally {

						for ( const target of targets ) target.dispose();

						environment.dispose();

					}

				} );

			}

			QUnit.test( 'dispose() disposes the generator of every renderer that has used the node (webgl)', async ( assert ) => {

				const renderers = [ await getSharedRenderer( 'webgl' ), await getOtherRenderer( 'webgl' ) ];

				if ( renderers.includes( null ) ) {

					assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
					return;

				}

				const environment = createRedEnvironment();
				const scene = createScene( environment );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 5;

				const node = scene.children[ 0 ].material.envNode;
				const targets = renderers.map( () => new RenderTarget( 8, 8 ) );

				// the generators are the internals of the node, count how many of them are disposed

				const dispose = PMREMGenerator.prototype.dispose;
				let disposed = 0;

				try {

					for ( let j = 0; j < renderers.length; j ++ ) renderToTarget( renderers[ j ], scene, camera, targets[ j ] );

					PMREMGenerator.prototype.dispose = function () {

						disposed ++;

						return dispose.call( this );

					};

					node.dispose();

					assert.strictEqual( disposed, renderers.length, 'The generator of each of the renderers is disposed.' );

				} finally {

					PMREMGenerator.prototype.dispose = dispose;

					for ( const target of targets ) target.dispose();

					environment.dispose();

				}

			} );

			QUnit.test( 'A shared node does not keep a disposed renderer alive (webgl)', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
					return;

				}

				const environment = createRedEnvironment();
				const scene = createScene( environment );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 5;

				// the renderer only exists inside of this function, the test keeps a weak reference to it

				async function renderAndDispose() {

					const renderer = new WebGPURenderer( { antialias: false, forceWebGL: true } );

					try {

						await renderer.init();

					} catch ( error ) {

						return null;

					}

					const target = new RenderTarget( 8, 8 );

					renderer.setRenderTarget( target );
					renderer.render( scene, camera );

					const reference = new WeakRef( renderer );

					renderer.dispose();
					target.dispose();

					return reference;

				}

				try {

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

					assert.true( first.deref() === undefined, 'The first renderer is garbage collected while the application still holds the node.' );
					assert.true( second.deref() === undefined, 'The second renderer is garbage collected while the application still holds the node.' );

				} finally {

					environment.dispose();

				}

			} );

		} );

	} );

} );
