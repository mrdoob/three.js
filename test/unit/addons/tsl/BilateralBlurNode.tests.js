import { CompressedTexture, NodeBuilder, RedFormat, RenderTarget, RGBAFormat, RGBA_S3TC_DXT1_Format, RGBFormat, UnsignedByteType, UnsignedInt101111Type } from 'three/webgpu';
import { texture } from 'three/tsl';
import { bilateralBlur } from '../../../../examples/jsm/tsl/display/BilateralBlurNode.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'BilateralBlurNode', () => {

			QUnit.test( 'Uses the type and format of a render target texture before the first render', assert => {

				for ( const [ format, type ] of [[ RGBFormat, UnsignedInt101111Type ], [ RedFormat, UnsignedByteType ]] ) {

					const renderTarget = new RenderTarget( 1, 1, { format, type } );

					const blur = bilateralBlur( texture( renderTarget.texture ) );
					const output = blur.setup( new NodeBuilder() ).value;

					assert.strictEqual( output.type, type, 'type' );
					assert.strictEqual( output.format, format, 'format' );

					blur.dispose();
					renderTarget.dispose();

				}

			} );

			QUnit.test( 'Does not use the format of a compressed texture', assert => {

				const map = new CompressedTexture( [], 4, 4, RGBA_S3TC_DXT1_Format );

				const blur = bilateralBlur( texture( map ) );
				const output = blur.setup( new NodeBuilder() ).value;

				assert.strictEqual( output.format, RGBAFormat );

				blur.dispose();

			} );

		} );

	} );

} );
