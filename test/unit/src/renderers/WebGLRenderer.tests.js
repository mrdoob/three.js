import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { RGBAFormat, RedFormat, UnsignedShortType } from '../../../../src/constants.js';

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

	} );

} );
