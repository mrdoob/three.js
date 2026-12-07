import { Scene, PerspectiveCamera, Mesh, BoxGeometry, MeshBasicMaterial, RenderTarget, Color, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// the message of the error that the function throws, null when it does not throw

function errorOf( fn ) {

	try {

		fn();

	} catch ( error ) {

		return error.message;

	}

	return null;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL Fallback', () => {

		QUnit.module( 'WebGLBackend', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `clear() of a render target array with an array depth texture, after it was used (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 10 );
					const box = new Mesh( new BoxGeometry( 3, 3, 3 ), new MeshBasicMaterial( { color: 0xffffff } ) );
					const target = new RenderTarget( 16, 16, { depth: 2, depthBuffer: true, useArrayDepthTexture: true, type: UnsignedByteType } );
					const clearColor = renderer.getClearColor( new Color() );
					const clearAlpha = renderer.getClearAlpha();

					camera.position.z = 4;
					scene.add( box );

					// the box covers the middle of the first layer

					const center = async () => Array.from( await renderer.readRenderTargetPixelsAsync( target, 8, 8, 1, 1 ) );

					try {

						renderer.setClearColor( 0x000000, 0 );
						renderer.setRenderTarget( target );

						assert.strictEqual( errorOf( () => renderer.render( scene, camera ) ), null, 'render() does not throw' );
						assert.deepEqual( await center(), [ 255, 255, 255, 255 ], 'The box is drawn' );

						// the clear calls have no camera, the render context that they use has none

						assert.strictEqual( errorOf( () => renderer.clear() ), null, 'clear() after render() does not throw' );
						assert.strictEqual( errorOf( () => renderer.clear() ), null, 'clear() a second time does not throw' );
						assert.strictEqual( errorOf( () => renderer.clearDepth() ), null, 'clearDepth() does not throw' );
						assert.deepEqual( await center(), [ 0, 0, 0, 0 ], 'The render target is cleared' );

						assert.strictEqual( errorOf( () => renderer.render( scene, camera ) ), null, 'render() after the clear calls does not throw' );
						assert.deepEqual( await center(), [ 255, 255, 255, 255 ], 'The box is drawn again' );

					} finally {

						renderer.setRenderTarget( null );
						renderer.setClearColor( clearColor, clearAlpha );
						target.dispose();
						box.geometry.dispose();
						box.material.dispose();

					}

				} );

			}

		} );

	} );

} );
