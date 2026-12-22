import { FloatType, NodeBuilder, Texture } from 'three/webgpu';
import { texture } from 'three/tsl';
import { gaussianBlur } from '../../../../examples/jsm/tsl/display/GaussianBlurNode.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'GaussianBlurNode', () => {

			QUnit.test( 'Exposes the output texture type before the first render', assert => {

				const map = new Texture();
				map.type = FloatType;

				const blur = gaussianBlur( texture( map ) );
				const output = blur.setup( new NodeBuilder() );

				assert.strictEqual( output.value.type, FloatType, 'The shader must see the float texture when selecting a sampler.' );

				blur.dispose();

			} );

		} );

	} );

} );
