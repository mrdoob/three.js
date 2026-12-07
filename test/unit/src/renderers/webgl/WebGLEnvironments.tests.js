import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { WebGLCubeRenderTarget } from '../../../../../src/renderers/WebGLCubeRenderTarget.js';
import { CubeCamera } from '../../../../../src/cameras/CubeCamera.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { MeshStandardMaterial } from '../../../../../src/materials/MeshStandardMaterial.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLEnvironments', () => {

			QUnit.test( 'the PMREM of a render target texture is released with the render target', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setSize( 4, 4, false );

				const camera = new PerspectiveCamera();
				camera.position.z = 3;

				// the application renders a cube map, uses it as an environment map and disposes it, the documentation of
				// RenderTarget.dispose() says that this frees everything that belongs to it, its textures included

				const cycle = () => {

					const renderTarget = new WebGLCubeRenderTarget( 16 );
					const cubeCamera = new CubeCamera( 0.1, 10, renderTarget );

					const scene = new Scene();
					const other = new Mesh( new BoxGeometry(), new MeshBasicMaterial() );
					const reflective = new Mesh( new BoxGeometry(), new MeshStandardMaterial( { envMap: renderTarget.texture } ) );
					scene.add( other, reflective );

					reflective.visible = false;
					cubeCamera.update( renderer, scene );
					reflective.visible = true;

					renderer.render( scene, camera );

					renderTarget.dispose();

					for ( const mesh of [ other, reflective ] ) {

						mesh.geometry.dispose();
						mesh.material.dispose();

					}

					return renderer.info.memory.textures;

				};

				const first = cycle(); // creates the objects that the renderer keeps for later use
				const second = cycle();
				const third = cycle();

				renderer.dispose();
				renderer.forceContextLoss();

				assert.strictEqual( second, first, 'The second render target does not leave a texture behind' );
				assert.strictEqual( third, first, 'The third render target does not leave a texture behind' );

			} );

		} );

	} );

} );
