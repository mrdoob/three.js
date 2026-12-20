import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector4 } from '../../../../src/math/Vector4.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGLRenderer', () => {

		QUnit.test( 'setSize() sets viewport and scissor to the drawing buffer size, while fractional values are rounded', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );
			const gl = renderer.getContext();
			const drawingBufferSize = new Vector2();
			const viewport = new Vector4();
			const cases = [
				[ 0.5, 974, 817 ],
				[ 1.25, 800, 641 ],
				[ 1.5, 974, 817 ]
			];

			for ( const [ pixelRatio, width, height ] of cases ) {

				renderer.setPixelRatio( pixelRatio );
				renderer.setSize( width, height );
				renderer.setScissor( 0, 0, width, height );

				renderer.getDrawingBufferSize( drawingBufferSize );
				const expected = [ 0, 0, drawingBufferSize.x, drawingBufferSize.y ];

				renderer.getCurrentViewport( viewport );
				assert.deepEqual( viewport.toArray(), expected, `Current viewport matches the drawing buffer (pixelRatio=${ pixelRatio }, size=${ width }x${ height })` );
				assert.deepEqual( Array.from( gl.getParameter( gl.VIEWPORT ) ), expected, `GL viewport matches the drawing buffer (pixelRatio=${ pixelRatio }, size=${ width }x${ height })` );
				assert.deepEqual( Array.from( gl.getParameter( gl.SCISSOR_BOX ) ), expected, `GL scissor matches the drawing buffer (pixelRatio=${ pixelRatio }, size=${ width }x${ height })` );

				renderer.setRenderTarget( null );

				renderer.getCurrentViewport( viewport );
				assert.deepEqual( viewport.toArray(), expected, `Current viewport is unchanged after setRenderTarget( null ) (pixelRatio=${ pixelRatio }, size=${ width }x${ height })` );
				assert.deepEqual( Array.from( gl.getParameter( gl.SCISSOR_BOX ) ), expected, `GL scissor is unchanged after setRenderTarget( null ) (pixelRatio=${ pixelRatio }, size=${ width }x${ height })` );

			}

			renderer.setPixelRatio( 1 );
			renderer.setSize( 974, 817 );
			renderer.setViewport( 10.6, 20.4, 100.6, 50.5 );
			renderer.setScissor( 10.6, 20.4, 100.6, 50.5 );

			const rounded = [ 11, 20, 101, 51 ];

			renderer.getCurrentViewport( viewport );
			assert.deepEqual( viewport.toArray(), rounded, 'Fractional viewport is rounded' );
			assert.deepEqual( Array.from( gl.getParameter( gl.SCISSOR_BOX ) ), rounded, 'Fractional scissor is rounded' );

			renderer.setRenderTarget( null );

			renderer.getCurrentViewport( viewport );
			assert.deepEqual( viewport.toArray(), rounded, 'Fractional viewport is unchanged after setRenderTarget( null )' );
			assert.deepEqual( Array.from( gl.getParameter( gl.SCISSOR_BOX ) ), rounded, 'Fractional scissor is unchanged after setRenderTarget( null )' );

			renderer.dispose();

		} );

	} );

} );
