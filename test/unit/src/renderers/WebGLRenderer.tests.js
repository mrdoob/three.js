import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { RGBAFormat, RedFormat, UnsignedShortType } from '../../../../src/constants.js';

// Creates a renderer, or returns null if WebGL2 is not available.

function createRenderer() {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setSize( 4, 4, false );

	return renderer;

}

// Returns the number of listeners that wait for the disposal of the object.

function countDisposeListeners( object ) {

	const listeners = object._listeners;

	return ( listeners !== undefined && listeners.dispose !== undefined ) ? listeners.dispose.length : 0;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGLRenderer', () => {

		QUnit.test( 'readRenderTargetPixelsAsync() restores the read framebuffer when it rejects', async ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 4, 4, false );
			renderer.render( new Scene(), new PerspectiveCamera() );

			const target = new WebGLRenderTarget( 4, 4, { depthBuffer: false } );
			renderer.setRenderTarget( target );
			renderer.clear();
			renderer.setRenderTarget( null );

			const readFramebuffer = () => context.getParameter( context.READ_FRAMEBUFFER_BINDING );
			const expected = readFramebuffer();
			const rejection = async () => {

				try {

					await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1, new Uint8Array( 4 ) );

				} catch ( error ) {

					return error.message;

				}

				return null;

			};

			// declare a format the framebuffer can not be read with
			target.texture.format = RedFormat;
			assert.ok( /format/.test( await rejection() ), 'Rejects for an unreadable format.' );
			assert.strictEqual( readFramebuffer(), expected, 'The read framebuffer is restored after an unreadable format.' );

			// declare a type the framebuffer can not be read with
			target.texture.format = RGBAFormat;
			target.texture.type = UnsignedShortType;
			assert.ok( /type/.test( await rejection() ), 'Rejects for an unreadable type.' );
			assert.strictEqual( readFramebuffer(), expected, 'The read framebuffer is restored after an unreadable type.' );

			target.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the materials', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const material = new MeshBasicMaterial();
			const scene = new Scene();
			scene.add( new Mesh( new BoxGeometry(), material ) );

			renderer.render( scene, new PerspectiveCamera() );

			assert.strictEqual( countDisposeListeners( material ), 1, 'The renderer listens to the disposal of the material.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( material ), 0, 'The renderer does not listen to the disposal of the material anymore.' );

			renderer.forceContextLoss();

		} );

	} );

} );
