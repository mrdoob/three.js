import { BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera, RenderPipeline, Scene, WebGPURenderer } from 'three/webgpu';
import { mrt, output, packNormalToRGB, pass, normalView, unpackRGBToNormal, velocity } from 'three/tsl';
import { traa } from '../../../../examples/jsm/tsl/display/TRAANode.js';
import { ao } from '../../../../examples/jsm/tsl/display/GTAONode.js';
import { ssgi } from '../../../../examples/jsm/tsl/display/SSGINode.js';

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

// the output node of the render pipeline, the application builds the nodes once and hands them to every renderer

const nodes = [
	{ name: 'TRAANode', velocity: true, create: ( { camera, color, depth, velocity } ) => traa( color, depth, velocity, camera ) },
	{ name: 'GTAONode', create: ( { camera, color, depth, normal } ) => color.mul( ao( depth, normal, camera ).getTextureNode() ) },
	{ name: 'SSGINode', create: ( { camera, color, depth, normal } ) => ssgi( color, depth, normal, camera ) }
];

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'ScreenSpaceNodes', () => {

			for ( const node of nodes ) {

				QUnit.test( `${ node.name } of the application does not keep a disposed renderer alive`, async ( assert ) => {

					if ( typeof globalThis.gc !== 'function' ) {

						assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
					const light = new DirectionalLight( 0xffffff, 3 );

					light.position.set( 2, 4, 2 );
					camera.position.set( 0, 2, 4 );
					camera.lookAt( 0, 0, 0 );
					scene.add( light, new Mesh( new BoxGeometry(), new MeshStandardMaterial( { color: 0xcc6633 } ) ) );

					// the passes and the node belong to the application

					const scenePass = pass( scene, camera );

					if ( node.velocity === true ) scenePass.setMRT( mrt( { output, velocity } ) );

					const normalPass = pass( scene, camera );
					normalPass.setMRT( mrt( { output: packNormalToRGB( normalView ) } ) );

					const outputNode = node.create( {
						camera,
						color: scenePass.getTextureNode( 'output' ),
						depth: scenePass.getTextureNode( 'depth' ),
						velocity: scenePass.getTextureNode( 'velocity' ),
						normal: unpackRGBToNormal( normalPass.getTextureNode( 'output' ) )
					} );

					// the renderer and the render pipeline only exist inside of this function, the test keeps a weak reference to the renderer

					async function renderAndDispose() {

						const renderer = await createRenderer();

						if ( renderer === null ) return null;

						const renderPipeline = new RenderPipeline( renderer );
						renderPipeline.outputNode = outputNode;

						for ( let i = 0; i < 3; i ++ ) {

							renderPipeline.render();

							await nextFrame();

						}

						const reference = new WeakRef( renderer );

						renderPipeline.dispose();

						await renderer.dispose();

						return reference;

					}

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

						assert.true( references[ i ].deref() === undefined, 'Renderer ' + i + ' is garbage collected while the application still holds the node.' );

					}

					assert.true( outputNode.isNode === true, 'The application still holds the node.' );

				} );

			}

		} );

	} );

} );
