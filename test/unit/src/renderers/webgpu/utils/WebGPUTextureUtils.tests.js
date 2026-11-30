import WebGPUTextureUtils from '../../../../../../src/renderers/webgpu/utils/WebGPUTextureUtils.js';
import { GPUFeatureName, GPUTextureFormat } from '../../../../../../src/renderers/webgpu/utils/WebGPUConstants.js';

function createUtils( float32Filterable ) {

	const dataMap = new WeakMap();
	const calls = [];

	const backend = {
		get( texture ) {

			return dataMap.get( texture );

		},
		hasFeature( feature ) {

			return feature === GPUFeatureName.Float32Filterable && float32Filterable;

		}
	};

	const utils = new WebGPUTextureUtils( backend );

	utils._generateMipmaps = ( textureGPU, encoder, layerUpdates ) => {

		calls.push( { textureGPU, encoder, layerUpdates } );

	};

	return { utils, dataMap, calls };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUTextureUtils', () => {

			QUnit.test( 'generateMipmaps skips unfilterable float32 formats without float32-filterable', ( assert ) => {

				const { utils, dataMap, calls } = createUtils( false );

				for ( const format of [ GPUTextureFormat.R32Float, GPUTextureFormat.RG32Float, GPUTextureFormat.RGBA32Float ] ) {

					const texture = {};
					const mipmapLayers = new Set( [ 0 ] );
					dataMap.set( texture, { texture: { format }, format, mipmapLayers } );

					utils.generateMipmaps( texture );

					assert.strictEqual( mipmapLayers.size, 0, `${ format } clears pending mipmapLayers` );

				}

				assert.strictEqual( calls.length, 0, 'skips mipmap generation for all float32 formats without float32-filterable' );

				for ( const format of [ GPUTextureFormat.RGBA16Float, GPUTextureFormat.RGBA8Unorm ] ) {

					const texture = {};
					dataMap.set( texture, { texture: { format }, format } );
					utils.generateMipmaps( texture );

				}

				assert.strictEqual( calls.length, 2, 'generates mipmaps for filterable formats' );

			} );

			QUnit.test( 'generateMipmaps runs for float32 formats when float32-filterable is supported', ( assert ) => {

				const { utils, dataMap, calls } = createUtils( true );

				for ( const format of [ GPUTextureFormat.R32Float, GPUTextureFormat.RG32Float, GPUTextureFormat.RGBA32Float ] ) {

					const texture = {};
					dataMap.set( texture, { texture: { format }, format } );
					utils.generateMipmaps( texture );

				}

				assert.strictEqual( calls.length, 3, 'generates mipmaps for float32 formats when float32-filterable is present' );

			} );

		} );

	} );

} );
