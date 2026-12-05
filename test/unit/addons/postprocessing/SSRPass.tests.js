import { BoxGeometry, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from '../../../../examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from '../../../../examples/jsm/postprocessing/RenderPass.js';
import { SSRPass } from '../../../../examples/jsm/postprocessing/SSRPass.js';

export default QUnit.module( 'Postprocessing', () => {

	QUnit.module( 'SSRPass', () => {

		QUnit.test( 'resizing does not compile another program', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 16, 16, false );

			const mesh = new Mesh( new BoxGeometry(), new MeshStandardMaterial() );

			const scene = new Scene();
			scene.add( mesh );

			const camera = new PerspectiveCamera();
			camera.position.z = 3;

			const composer = new EffectComposer( renderer );
			composer.addPass( new RenderPass( scene, camera ) );

			const pass = new SSRPass( { renderer, scene, camera, width: 16, height: 16, selects: [ mesh ] } );
			composer.addPass( pass );

			composer.render();

			const programs = renderer.info.programs.length;

			for ( let size = 17; size < 25; size ++ ) {

				composer.setSize( size, size );
				composer.render();

			}

			assert.strictEqual( renderer.info.programs.length, programs, 'No program is compiled for the other sizes.' );

			pass.dispose();
			composer.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

	} );

} );
