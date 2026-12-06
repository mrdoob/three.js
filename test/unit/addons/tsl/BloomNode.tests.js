import { BoxGeometry, DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera, RenderPipeline, RenderTarget, Scene, UnsignedByteType, WebGPURenderer } from 'three/webgpu';
import { pass } from 'three/tsl';
import { bloom } from '../../../../examples/jsm/tsl/display/BloomNode.js';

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

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'BloomNode', () => {

			QUnit.test( 'a BloomNode that is built again keeps the blur materials of its first build', async ( assert ) => {

				const renderer = await createRenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
				const light = new DirectionalLight( 0xffffff, 3 );
				const box = new Mesh( new BoxGeometry(), new MeshStandardMaterial( { color: 0xcc6633 } ) );
				const target = new RenderTarget( 64, 64, { type: UnsignedByteType } );

				light.position.set( 2, 4, 2 );
				camera.position.set( 0, 2, 4 );
				camera.lookAt( 0, 0, 0 );
				scene.add( light, box );

				const scenePass = pass( scene, camera );
				const node = bloom( scenePass.getTextureNode( 'output' ), 0.5, 0.4, 0.8 );
				const renderPipeline = new RenderPipeline( renderer );
				renderPipeline.outputNode = scenePass.getTextureNode( 'output' ).add( node );

				const draw = async () => {

					await nextFrame();

					renderer.setRenderTarget( target );
					renderPipeline.render();
					renderer.setRenderTarget( null );

					return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height ) );

				};

				try {

					const first = await draw();

					// one blur material for each of the five mips, the node renders with these

					const blurMaterials = node._separableBlurMaterials.slice();

					assert.strictEqual( blurMaterials.length, 5, 'The node has one blur material per mip after the first build.' );

					// the application changes its post processing, the render pipeline builds the node again

					let last;

					for ( let i = 0; i < 3; i ++ ) {

						renderPipeline.needsUpdate = true;

						last = await draw();

					}

					assert.strictEqual( node._separableBlurMaterials.length, 5, 'The node has no more blur materials after it was built three more times.' );
					assert.true( blurMaterials.every( ( material, i ) => node._separableBlurMaterials[ i ] === material ), 'The blur materials are the ones of the first build.' );

					assert.true( first.some( ( value ) => value !== 0 ), 'The node draws a picture.' );

					// not deepEqual: a failure would make QUnit dump both pictures

					assert.true( last.length === first.length && last.every( ( value, i ) => value === first[ i ] ), 'The picture is the same after the node was built again.' );

				} finally {

					renderer.setRenderTarget( null );

					renderPipeline.dispose();
					node.dispose();
					scenePass.dispose();
					target.dispose();
					box.geometry.dispose();
					box.material.dispose();

					await renderer.dispose();

				}

			} );

		} );

	} );

} );
