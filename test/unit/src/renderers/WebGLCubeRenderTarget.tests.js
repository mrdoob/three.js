import { NearestFilter } from '../../../../src/constants.js';
import { WebGLCubeRenderTarget } from '../../../../src/renderers/WebGLCubeRenderTarget.js';

import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGLCubeRenderTarget', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new WebGLCubeRenderTarget();
			assert.strictEqual(
				object instanceof WebGLRenderTarget, true,
				'WebGLCubeRenderTarget extends from WebGLRenderTarget'
			);

			const options = new WebGLCubeRenderTarget( 1, { magFilter: NearestFilter } );
			assert.ok( options.width === 1 && options.height === 1 && options.texture.magFilter === NearestFilter, 'Can instantiate a WebGLCubeRenderTarget with texture options.' );

		} );

		QUnit.test( 'The texture refers to the render target', ( assert ) => {

			const object = new WebGLCubeRenderTarget( 1 );
			assert.strictEqual( object.texture.renderTarget, object, 'The cube texture knows the render target it belongs to.' );

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new WebGLCubeRenderTarget();
			assert.ok( object, 'Can instantiate a WebGLCubeRenderTarget.' );

		} );

	} );

} );
