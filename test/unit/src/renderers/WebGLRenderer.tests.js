import { afterAll, assert, beforeAll, describe, test } from 'vitest';

import { Vector4 } from '../../../../src/math/Vector4.js';
import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';

describe( 'Renderers', () => {

	describe( 'WebGLRenderer', () => {

		// width, height, pixel ratio
		const sizes = [
			[ 402, 302, 1.25 ],
			[ 401, 301, 1.5 ],
			[ 974, 817, 0.5 ],
			[ 402.6, 302.6, 1 ]
		];

		let renderer, renderTarget;

		beforeAll( () => {

			renderer = new WebGLRenderer();
			renderTarget = new WebGLRenderTarget( 4, 4 );

		} );

		afterAll( () => {

			renderTarget.dispose();
			renderer.dispose();

		} );

		function getViewport( ...viewport ) {

			renderer.setViewport( ...viewport );
			const current = renderer.getCurrentViewport( new Vector4() ).toArray();

			// the viewport must survive a render target round trip

			renderer.setRenderTarget( renderTarget );
			renderer.setRenderTarget( null );

			const gl = renderer.getContext();
			assert.deepEqual( Array.from( gl.getParameter( gl.VIEWPORT ) ), current );

			return current;

		}

		test.for( sizes )( 'full viewport matches the drawing buffer (%d x %d @ %d)', ( [ width, height, pixelRatio ] ) => {

			renderer.setDrawingBufferSize( width, height, pixelRatio );
			const canvas = renderer.domElement;

			assert.deepEqual( getViewport( 0, 0, width, height ), [ 0, 0, canvas.width, canvas.height ] );

		} );

		test.for( sizes )( 'split viewports fill the drawing buffer (%d x %d @ %d)', ( [ width, height, pixelRatio ] ) => {

			renderer.setDrawingBufferSize( width, height, pixelRatio );
			const canvas = renderer.domElement;

			const left = getViewport( 0, 0, width / 2, height );
			const right = getViewport( width / 2, 0, width / 2, height );

			assert.deepEqual( left, [ 0, 0, right[ 0 ], canvas.height ] );
			assert.deepEqual( right, [ left[ 2 ], 0, canvas.width - left[ 2 ], canvas.height ] );

			const bottom = getViewport( 0, 0, width, height / 2 );
			const top = getViewport( 0, height / 2, width, height / 2 );

			assert.deepEqual( bottom, [ 0, 0, canvas.width, top[ 1 ] ] );
			assert.deepEqual( top, [ 0, bottom[ 3 ], canvas.width, canvas.height - bottom[ 3 ] ] );

			// collapsed view at the right edge

			assert.strictEqual( getViewport( width, 0, 0, height )[ 2 ], 0 );

		} );

		test( 'viewports that extend past the canvas are not clamped', () => {

			renderer.setDrawingBufferSize( 402, 302, 1.25 );

			assert.deepEqual( getViewport( 100, 100, 402, 302 ), [ 125, 125, 503, 378 ] );

		} );

	} );

} );
