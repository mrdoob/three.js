import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import NodeBuilder from '../../../../../src/nodes/core/NodeBuilder.js';
import { MeshBasicNodeMaterial, MeshPhysicalNodeMaterial, RenderPipeline, WebGPURenderer } from 'three/webgpu';
import { convertToTexture, uv, vec3, vec4 } from 'three/tsl';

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

const skipGC = 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.';
const skipWebGL = 'SKIPPED: "webgl" backend is not available in this environment.';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Core', () => {

		QUnit.module( 'NodeBuilder', () => {

			QUnit.test( 'getSharedContext() does not share the setup functions that are bound to the builder', ( assert ) => {

				const bound = () => {};

				const clearcoat = () => {};

				const clipSpace = {};

				// the builder only needs its context for this call

				const builder = Object.create( NodeBuilder.prototype );

				builder.context = {
					material: {},
					setupNormal: bound,
					setupClearcoatNormal: clearcoat,
					setupPositionView: bound,
					setupModelViewProjection: bound,
					clipSpace
				};

				const shared = builder.getSharedContext();

				// every material sets these three before its nodes are built

				for ( const name of [ 'material', 'setupNormal', 'setupPositionView', 'setupModelViewProjection' ] ) {

					assert.false( name in shared, 'The shared context does not have "' + name + '".' );

				}

				// only a physical material sets it, the nodes of another material that read clearcoatNormalView need it

				assert.true( shared.setupClearcoatNormal === clearcoat, 'The shared context keeps the setup of the clearcoat normal.' );
				assert.true( shared.clipSpace === clipSpace, 'The shared context keeps the other entries of the context.' );
				assert.true( builder.context.setupNormal === bound, 'The context of the builder is not changed.' );

			} );

			QUnit.test( 'getSharedContext() does not keep the render pipeline alive', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, skipGC );
					return;

				}

				const builder = Object.create( NodeBuilder.prototype );

				let shared = null;
				let reference = null;

				// the render pipeline only exists inside of this function, the test keeps a weak reference to it

				( () => {

					const renderPipeline = { isRenderPipeline: true };

					reference = new WeakRef( renderPipeline );

					builder.context = { renderPipeline, renderPipelineState: { viewOffsetOwner: null } };

					shared = builder.getSharedContext();

					assert.true( shared.renderPipeline === renderPipeline, 'The shared context gives access to the render pipeline while it is alive.' );
					assert.true( builder.renderPipeline === renderPipeline, 'The builder gives access to the render pipeline.' );

				} )();

				builder.context = {};

				await collect();

				assert.true( reference.deref() === undefined, 'The render pipeline is garbage collected while the shared context is still held.' );
				assert.strictEqual( shared.renderPipeline, undefined, 'The shared context does not give access to a render pipeline that has been collected.' );
				assert.deepEqual( shared.renderPipelineState, { viewOffsetOwner: null }, 'The shared context keeps the state of the render pipeline.' );

			} );

			for ( const Material of [ MeshBasicNodeMaterial, MeshPhysicalNodeMaterial ] ) {

				QUnit.test( 'An RTT node of the application does not keep a disposed renderer alive ( ' + Material.name + ' )', async ( assert ) => {

					if ( typeof globalThis.gc !== 'function' ) {

						assert.ok( true, skipGC );
						return;

					}

					// the application builds the node once, a material of its scene draws it

					const material = new Material();
					material.colorNode = convertToTexture( vec3( uv(), 0.5 ) );

					const scene = new Scene();
					scene.add( new Mesh( new BoxGeometry(), material ) );

					const camera = new PerspectiveCamera();
					camera.position.z = 3;

					// the renderer only exists inside of this function, the test keeps a weak reference to it

					async function renderAndDispose() {

						const renderer = await createRenderer();

						if ( renderer === null ) return null;

						for ( let i = 0; i < 2; i ++ ) {

							renderer.render( scene, camera );

							await nextFrame();

						}

						const reference = new WeakRef( renderer );

						await renderer.dispose();

						return reference;

					}

					try {

						const reference = await renderAndDispose();

						if ( reference === null ) {

							assert.ok( true, skipWebGL );
							return;

						}

						await collect();

						assert.true( reference.deref() === undefined, 'The renderer is garbage collected while the application still holds the material with the node.' );

					} finally {

						material.dispose();

					}

				} );

			}

			QUnit.test( 'The output node of a render pipeline does not keep a disposed renderer alive', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, skipGC );
					return;

				}

				// the application builds the node once, a render pipeline of the renderer draws it

				const outputNode = convertToTexture( vec4( uv(), 0.5, 1 ) );

				// the renderer and the render pipeline only exist inside of this function, the test keeps a weak reference to the renderer

				async function renderAndDispose() {

					const renderer = await createRenderer();

					if ( renderer === null ) return null;

					const renderPipeline = new RenderPipeline( renderer );
					renderPipeline.outputNode = outputNode;

					for ( let i = 0; i < 2; i ++ ) {

						renderPipeline.render();

						await nextFrame();

					}

					const reference = new WeakRef( renderer );

					renderPipeline.dispose();

					await renderer.dispose();

					return reference;

				}

				const reference = await renderAndDispose();

				if ( reference === null ) {

					assert.ok( true, skipWebGL );
					return;

				}

				await collect();

				assert.true( reference.deref() === undefined, 'The renderer is garbage collected while the application still holds the output node.' );
				assert.true( outputNode.isRTTNode === true, 'The application still holds the output node.' );

			} );

		} );

	} );

} );
