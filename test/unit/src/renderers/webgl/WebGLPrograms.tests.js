import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLPrograms', () => {

			QUnit.test( 'dispose() deletes the programs created by the renderer', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				let created = 0;
				let deleted = 0;

				const createProgram = context.createProgram;
				const deleteProgram = context.deleteProgram;

				context.createProgram = function () {

					created ++;
					return createProgram.apply( this, arguments );

				};

				context.deleteProgram = function ( program ) {

					if ( program ) deleted ++;
					return deleteProgram.apply( this, arguments );

				};

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setSize( 4, 4, false );

				const scene = new Scene();
				scene.add( new Mesh( new BoxGeometry(), new MeshBasicMaterial() ) );
				renderer.render( scene, new PerspectiveCamera() );

				assert.ok( created > 0 && renderer.info.programs.length === created, 'The renderer has created programs.' );

				renderer.dispose();

				assert.strictEqual( renderer.info.programs.length, 0, 'No program is left in the program cache.' );
				assert.strictEqual( deleted, created, 'Every program is deleted from the GL context.' );

				renderer.forceContextLoss();

			} );

		} );

	} );

} );
