import { Color, PerspectiveCamera, Scene } from 'three/webgpu';
import { XRRenderTarget } from '../../../../../src/renderers/common/XRRenderTarget.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'XRRenderTarget', () => {

		QUnit.test( 'WebGL renders to the default framebuffer for a null XR framebuffer', async ( assert ) => {

			const renderer = await getSharedRenderer( 'webgl' );

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL 2 is not available.' );
				return;

			}

			const gl = renderer.getContext();
			const previousTarget = renderer.getRenderTarget();
			const target = new XRRenderTarget( 1, 1 );
			target._isOpaqueFramebuffer = true;

			const scene = new Scene();
			scene.background = new Color( 0x00ff00 );

			try {

				renderer.backend.setXRTarget( null );
				renderer.setRenderTarget( target );
				renderer.render( scene, new PerspectiveCamera() );

				assert.strictEqual( gl.getParameter( gl.DRAW_FRAMEBUFFER_BINDING ), null, 'The default framebuffer is bound.' );

				const pixel = new Uint8Array( 4 );
				gl.readPixels( 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel );
				assert.deepEqual( Array.from( pixel ), [ 0, 255, 0, 255 ], 'The canvas receives the scene background.' );

			} finally {

				renderer.setRenderTarget( previousTarget );
				target.dispose();

			}

		} );

	} );

} );
