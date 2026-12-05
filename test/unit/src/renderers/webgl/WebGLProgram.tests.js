import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { MeshLambertMaterial } from '../../../../../src/materials/MeshLambertMaterial.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLProgram', () => {

			QUnit.test( 'destroy() deletes the shaders of a program that was never used', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const created = new Set();
				const deleted = new Set();

				const createShader = context.createShader;
				const deleteShader = context.deleteShader;

				context.createShader = function () {

					const shader = createShader.apply( this, arguments );
					created.add( shader );
					return shader;

				};

				context.deleteShader = function ( shader ) {

					if ( shader ) deleted.add( shader );
					return deleteShader.apply( this, arguments );

				};

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setSize( 4, 4, false );

				const camera = new PerspectiveCamera();

				// the program of this material is used for rendering

				const usedMaterial = new MeshBasicMaterial();
				const usedScene = new Scene();
				usedScene.add( new Mesh( new BoxGeometry(), usedMaterial ) );
				renderer.render( usedScene, camera );

				// the program of this material is only compiled

				const compiledMaterial = new MeshLambertMaterial();
				const compiledScene = new Scene();
				compiledScene.add( new Mesh( new BoxGeometry(), compiledMaterial ) );
				renderer.compile( compiledScene, camera );

				assert.strictEqual( renderer.info.programs.length, 2, 'The renderer has created two programs.' );

				usedMaterial.dispose();
				compiledMaterial.dispose();

				assert.strictEqual( renderer.info.programs.length, 0, 'Disposing the materials releases both programs.' );
				assert.ok( created.size > 0, 'Shaders have been created.' );
				assert.strictEqual( deleted.size, created.size, 'Every shader is deleted.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
