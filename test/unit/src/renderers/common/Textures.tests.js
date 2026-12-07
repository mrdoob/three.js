import Info from '../../../../../src/renderers/common/Info.js';
import Textures from '../../../../../src/renderers/common/Textures.js';
import { DepthTexture } from '../../../../../src/textures/DepthTexture.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Textures', () => {

			QUnit.test( 'updateTexture tracks reallocated depth texture memory', ( assert ) => {

				const info = new Info();
				const backend = { createTexture() {}, destroyTexture() {} };
				const textures = new Textures( {}, backend, info );
				const depthTexture = new DepthTexture( 1, 1 );

				textures.updateTexture( depthTexture );

				const resource = info.memoryMap.get( depthTexture );
				assert.strictEqual( resource.size, 4, 'Initial depth texture size' );

				depthTexture.image.width = 1920;
				depthTexture.image.height = 1080;
				depthTexture.needsUpdate = true;
				textures.updateTexture( depthTexture );

				const size = 1920 * 1080 * 4;
				assert.strictEqual( info.memory.textures, 1, 'Texture count is unchanged' );
				assert.strictEqual( resource.size, size, 'Resource size reflects the reallocation' );
				assert.strictEqual( info.memory.texturesSize, size, 'Texture memory reflects the reallocation' );
				assert.strictEqual( info.memory.total, size, 'Total memory reflects the reallocation' );

				depthTexture.dispose();

			} );

		} );

	} );

} );
