import Background from '../../../../../src/renderers/common/Background.js';
import Color4 from '../../../../../src/renderers/common/Color4.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { texture } from '../../../../../src/nodes/accessors/TextureNode.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const RED = [ 255, 0, 0, 255 ];
const GREEN = [ 0, 255, 0, 255 ];
const BLUE = [ 0, 0, 255, 255 ];

function createMap( color ) {

	const map = new DataTexture( new Uint8Array( color ), 1, 1 );
	map.needsUpdate = true;

	return map;

}

// no GPU, the renderer and the node manager are reduced to what update() reads

function createBackground() {

	const renderer = { _clearColor: new Color4(), autoClear: false, xr: { getEnvironmentBlendMode: () => 'opaque' } };
	const nodes = { getBackgroundNode: ( scene ) => scene.backgroundNode };

	return new Background( renderer, nodes );

}

// returns the mesh that update() puts into the render list, null if there is none

function update( background, scene ) {

	let mesh = null;

	const renderList = {
		unshift: ( object ) => {

			mesh = object;

		}
	};

	background.update( scene, renderList, {} );

	return mesh;

}

// records the dispose event of an object

function trackDispose( object ) {

	const state = { disposed: false };

	object.addEventListener( 'dispose', () => {

		state.disposed = true;

	} );

	return state;

}

function holds( data, ...objects ) {

	return Object.values( data ).some( ( value ) => objects.includes( value ) );

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Background', () => {

			QUnit.test( 'the mesh data is released when the background node is disposed', ( assert ) => {

				const background = createBackground();
				const scene = new Scene();
				const node = texture( createMap( RED ) );

				scene.backgroundNode = node;

				const mesh = update( background, scene );

				assert.ok( mesh !== null && mesh.isMesh === true, 'A mesh is rendered for the background' );

				const meshNode = mesh.material.colorNode;

				const geometry = trackDispose( mesh.geometry );
				const material = trackDispose( mesh.material );

				node.dispose();

				assert.ok( geometry.disposed && material.disposed, 'The geometry and the material of the mesh are disposed' );
				assert.notOk( holds( background.get( scene ), mesh, meshNode ), 'The scene data holds neither the mesh nor its node after the background node was disposed' );

			} );

			QUnit.test( 'the background that follows a disposed one gets its own mesh', ( assert ) => {

				const background = createBackground();
				const scene = new Scene();
				const first = texture( createMap( RED ) );
				const second = texture( createMap( GREEN ) );

				scene.backgroundNode = first;

				const firstMesh = update( background, scene );

				first.dispose();
				scene.backgroundNode = second;

				const secondMesh = update( background, scene );

				assert.ok( secondMesh !== firstMesh, 'A new mesh is created for the next background' );

				const geometry = trackDispose( secondMesh.geometry );

				second.dispose();

				assert.ok( geometry.disposed, 'The new mesh is disposed together with the node it was created for' );
				assert.notOk( holds( background.get( scene ), secondMesh ), 'The scene data does not hold the new mesh after its background node was disposed' );

			} );

			QUnit.test( 'disposing a background that was swapped out leaves the mesh of the current one alone', ( assert ) => {

				const background = createBackground();
				const scene = new Scene();
				const first = texture( createMap( RED ) );
				const second = texture( createMap( GREEN ) );

				scene.backgroundNode = first;

				const mesh = update( background, scene );

				scene.backgroundNode = second;

				assert.ok( update( background, scene ) === mesh, 'The mesh is reused while the background node changes' );

				const geometry = trackDispose( mesh.geometry );

				first.dispose();

				assert.notOk( geometry.disposed, 'The mesh that draws the second background is not disposed with the first one' );
				assert.ok( update( background, scene ) === mesh, 'The second background is still drawn with the same mesh' );

				second.dispose();

				assert.ok( geometry.disposed, 'The mesh is disposed together with the node it draws' );
				assert.notOk( holds( background.get( scene ), mesh ), 'The scene data does not hold the mesh after the node it draws was disposed' );

			} );

			QUnit.test( 'the mesh is released with the current background although the first one is still in use', ( assert ) => {

				const background = createBackground();
				const scene = new Scene();
				const first = texture( createMap( RED ) );
				const second = texture( createMap( GREEN ) );

				scene.backgroundNode = first;

				const mesh = update( background, scene );

				scene.backgroundNode = second;
				update( background, scene );

				scene.backgroundNode = null;
				update( background, scene );

				second.dispose();

				assert.notOk( holds( background.get( scene ), mesh ), 'The scene data does not hold the mesh after the second background node was disposed' );

				first.dispose();

			} );

			QUnit.test( 'the mesh is kept while the background is removed and set again', ( assert ) => {

				const background = createBackground();
				const scene = new Scene();
				const node = texture( createMap( RED ) );

				scene.backgroundNode = node;

				const mesh = update( background, scene );

				scene.backgroundNode = null;

				assert.ok( update( background, scene ) === null, 'No mesh is rendered without a background' );

				scene.backgroundNode = node;

				assert.ok( update( background, scene ) === mesh, 'The same mesh is rendered when the background comes back' );

				node.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `backgrounds are drawn after earlier ones were disposed (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera();
					const target = new RenderTarget( 4, 4 );

					const draw = async ( map ) => {

						scene.background = map;

						renderer.setRenderTarget( target );
						await renderer.renderAsync( scene, camera );
						renderer.setRenderTarget( null );

						return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

					};

					const red = createMap( RED );
					const green = createMap( GREEN );
					const blue = createMap( BLUE );

					try {

						const empty = await draw( null );

						assert.deepEqual( await draw( red ), RED, 'The first background is drawn' );

						// the first one is disposed while the second one is the background

						scene.background = green;
						red.dispose();

						assert.deepEqual( await draw( green ), GREEN, 'The second background is drawn after the first one was disposed' );

						// the background is removed, then disposed

						scene.background = null;
						green.dispose();

						assert.deepEqual( await draw( null ), empty, 'Nothing is drawn after the background was removed and disposed' );

						// a new one, disposed while it is the background and used again

						assert.deepEqual( await draw( blue ), BLUE, 'A new background is drawn after the earlier ones were disposed' );

						blue.dispose();

						assert.deepEqual( await draw( blue ), BLUE, 'The background is drawn again after it was disposed while it was in use' );

					} finally {

						renderer.setRenderTarget( null );

						scene.background = null;
						target.dispose();
						red.dispose();
						green.dispose();
						blue.dispose();

					}

				} );

			}

		} );

	} );

} );
