import { assert, describe, test } from 'vitest';

import { mrt, vec4 } from 'three/tsl';
import { HalfFloatType, NodeMaterial, QuadMesh, RenderTarget, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

describe( 'Renderers', () => {

	describe( 'WebGPU', () => {

		describe( 'WebGPUBackend', () => {

			test.runIf( import.meta.env.THREE_GPU_BACKEND === 'webgpu' )( 'render pipelines honor the formats of all color attachments', async ( context ) => {

				const renderer = await getSharedRenderer( 'webgpu', context );

				if ( renderer.backend.isWebGPUBackend !== true ) context.skip( 'WebGPU is not available.' );

				// both targets share the format of the first attachment

				const targetA = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				const targetB = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				targetB.textures[ 1 ].type = HalfFloatType;

				const material = new NodeMaterial();
				material.fragmentNode = mrt( { output: vec4( 1 ), data: vec4( 0 ) } );

				const quad = new QuadMesh( material );
				const device = renderer.backend.device;

				device.pushErrorScope( 'validation' );

				for ( const target of [ targetA, targetB ] ) {

					target.textures[ 0 ].name = 'output';
					target.textures[ 1 ].name = 'data';

					renderer.setRenderTarget( target );
					quad.render( renderer );

				}

				const error = await device.popErrorScope();

				assert.strictEqual( error, null, 'No validation error.' );

				renderer.setRenderTarget( null );
				targetA.dispose();
				targetB.dispose();
				material.dispose();

			} );

			QUnit.test( 'XR output uses an sRGB view when the layer texture allows it', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const device = renderer.backend.device;
				const material = new NodeMaterial();
				material.fragmentNode = vec4( 1 );

				const quad = new QuadMesh( material );
				const viewSupport = renderer.backend.compatibilityMode ? [ false ] : [ false, true ];

				for ( const supportsSRGB of viewSupport ) {

					const target = new RenderTarget( 1, 1, { depthBuffer: false, samples: supportsSRGB ? 4 : 0 } );
					const colorTexture = device.createTexture( {
						size: [ 1, 1 ],
						format: 'rgba8unorm',
						viewFormats: supportsSRGB ? [ 'rgba8unorm-srgb' ] : [],
						usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
					} );

					device.pushErrorScope( 'validation' );
					try {

						renderer.setRenderTarget( null );
						renderer.setOutputRenderTarget( target );
						await renderer.backend.setXRRenderTargetTextures( target, colorTexture );

						assert.strictEqual( renderer.needsFrameBufferTarget, ! supportsSRGB, 'A color pass is needed when the sRGB view is unavailable.' );

						quad.render( renderer );

					} finally {

						renderer.setRenderTarget( null );
						renderer.setOutputRenderTarget( null );
						target.dispose();
						colorTexture.destroy();

						const error = await device.popErrorScope();
						assert.strictEqual( error, null, 'The selected view and render pipeline are compatible.' );

					}

				}

				material.dispose();

			} );

			QUnit.test( 'XR output keeps the sRGB view when the target texture data is recreated', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true || renderer.backend.compatibilityMode ) {

					assert.ok( true, 'SKIPPED: WebGPU without compatibility mode is not available.' );
					return;

				}

				const backend = renderer.backend;
				const target = new RenderTarget( 1, 1, { depthBuffer: false, samples: 4 } );
				const colorTexture = backend.device.createTexture( {
					size: [ 1, 1 ],
					format: 'rgba8unorm',
					viewFormats: [ 'rgba8unorm-srgb' ],
					usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
				} );

				try {

					renderer.setRenderTarget( null );
					renderer.setOutputRenderTarget( target );
					await backend.setXRRenderTargetTextures( target, colorTexture );

					assert.strictEqual( renderer.needsFrameBufferTarget, false, 'The probed sRGB view replaces the color pass.' );

					// Reallocating the target's attachments (e.g. for a new sample count) recreates the texture data.
					backend.destroyTexture( target.texture );

					assert.strictEqual( backend.setXRRenderTargetTextures( target, colorTexture ), undefined, 'The sRGB view is not probed again.' );
					assert.strictEqual( renderer.needsFrameBufferTarget, false, 'The color pass stays off.' );

				} finally {

					renderer.setRenderTarget( null );
					renderer.setOutputRenderTarget( null );
					target.dispose();
					colorTexture.destroy();

				}

			} );

		} );

	} );

} );
