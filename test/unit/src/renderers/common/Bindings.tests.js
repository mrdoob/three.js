import { describe, test, expect } from 'vitest';

import Bindings from '../../../../../src/renderers/common/Bindings.js';
import BindGroup from '../../../../../src/renderers/common/BindGroup.js';
import { SampledTexture } from '../../../../../src/renderers/common/SampledTexture.js';
import StorageTexture from '../../../../../src/renderers/common/StorageTexture.js';
import { LinearMipmapLinearFilter } from '../../../../../src/constants.js';

function createBindingsHarness( storageTexture ) {

	const generatedMipmaps = [];
	const backendData = new WeakMap();
	const textureDataMap = new WeakMap();

	const backend = {
		get( object ) {

			let data = backendData.get( object );

			if ( data === undefined ) {

				data = {};
				backendData.set( object, data );

			}

			return data;

		},
		createBindings() {},
		deleteBindGroupData() {},
		updateBindings() {},
		generateMipmaps( texture ) {

			generatedMipmaps.push( texture );

		}
	};

	const computeBinding = new SampledTexture( 'storageTex', storageTexture );
	computeBinding.store = true;
	const computeBindGroup = new BindGroup( 'compute', [ computeBinding ] );

	const renderBinding = new SampledTexture( 'map', storageTexture );
	renderBinding.store = false;
	const renderBindGroup = new BindGroup( 'render', [ renderBinding ] );

	const computeNode = {};
	const renderObject = {
		getBindings() {

			return [ renderBindGroup ];

		}
	};

	// the same object every call, or the bind group is rebuilt between frames
	const nodeBuilderState = { bindings: [ computeBindGroup ] };

	const nodes = {
		getForCompute() {

			return nodeBuilderState;

		},
		updateGroup() {

			return true;

		}
	};

	const textures = {
		get( texture ) {

			let data = textureDataMap.get( texture );

			if ( data === undefined ) {

				data = { bindGroups: new Set() };
				textureDataMap.set( texture, data );

			}

			return data;

		},
		has( texture ) {

			return textureDataMap.has( texture );

		},
		updateTexture( texture ) {

			return texture.version;

		},
		needsMipmaps( texture ) {

			return texture.generateMipmaps === true;

		}
	};

	const attributes = {};
	const pipelines = {};
	const info = {};

	const bindings = new Bindings( backend, nodes, textures, attributes, pipelines, info );

	return { bindings, computeNode, renderObject, generatedMipmaps };

}

describe( 'Renderers', () => {

	describe( 'Common', () => {

		describe( 'Bindings', () => {

			test( 'updates StorageTexture mipmaps on shared render refresh', () => {

				const storageTexture = new StorageTexture( 64, 64 );
				storageTexture.minFilter = LinearMipmapLinearFilter;

				const { bindings, computeNode, renderObject, generatedMipmaps } = createBindingsHarness( storageTexture );

				// frame 1: compute write + full render refresh

				bindings.updateForCompute( computeNode );
				bindings.updateForRender( renderObject );

				expect( generatedMipmaps.length ).toBe( 1 );
				expect( generatedMipmaps[ 0 ] ).toBe( storageTexture );

				// frame 2: compute write + shared-only render refresh (unchanged classic material)

				bindings.updateForCompute( computeNode );
				bindings.updateSharedForRender( renderObject );

				expect( generatedMipmaps.length ).toBe( 2 );
				expect( generatedMipmaps[ 1 ] ).toBe( storageTexture );

				// another shared refresh without a new compute write should not regenerate mipmaps

				bindings.updateSharedForRender( renderObject );

				expect( generatedMipmaps.length ).toBe( 2 );

			} );

			test( 'updates StorageTexture mipmaps when render object refresh is NONE', () => {

				const storageTexture = new StorageTexture( 64, 64 );
				storageTexture.minFilter = LinearMipmapLinearFilter;

				const { bindings, computeNode, renderObject, generatedMipmaps } = createBindingsHarness( storageTexture );

				bindings.updateForCompute( computeNode );
				bindings.updateStorageTextureMipmaps( renderObject );

				expect( generatedMipmaps.length ).toBe( 1 );

				// no extra mipmap generation without another compute write

				bindings.updateStorageTextureMipmaps( renderObject );

				expect( generatedMipmaps.length ).toBe( 1 );

			} );

			test( 'respects mipmapsAutoUpdate = false on StorageTexture', () => {

				const storageTexture = new StorageTexture( 64, 64 );
				storageTexture.minFilter = LinearMipmapLinearFilter;
				storageTexture.mipmapsAutoUpdate = false;

				const { bindings, computeNode, renderObject, generatedMipmaps } = createBindingsHarness( storageTexture );

				bindings.updateForCompute( computeNode );
				bindings.updateSharedForRender( renderObject );
				bindings.updateStorageTextureMipmaps( renderObject );

				expect( generatedMipmaps.length ).toBe( 0 );

			} );

		} );

	} );

} );
