import { assert, describe, test } from 'vitest';

import { Fn, instanceIndex, mrt, textureStore, uniform, uvec2, vec4 } from 'three/tsl';
import { Color, HalfFloatType, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NodeMaterial, OrthographicCamera, PlaneGeometry, QuadMesh, RenderTarget, Scene, StorageTexture, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

describe( 'Renderers', () => {

	describe( 'WebGPU', () => {

		describe( 'WebGPUBackend', () => {

			test.runIf( import.meta.env.THREE_GPU_BACKEND === 'webgpu' )( 'classic materials sample updated storage texture mipmaps', async ( context ) => {

				const renderer = await getSharedRenderer( 'webgpu', context );

				if ( renderer.backend.isWebGPUBackend !== true ) context.skip( 'WebGPU is not available.' );

				const size = 32;
				const map = new StorageTexture( size, size );
				map.minFilter = LinearMipmapLinearFilter;

				const color = uniform( new Color() );
				const fill = Fn( () => {

					textureStore( map, uvec2( instanceIndex.mod( size ), instanceIndex.div( size ) ), vec4( color, 1 ) );

				} )().compute( size * size );

				const target = new RenderTarget( 4, 4 );
				const geometry = new PlaneGeometry( 2, 2 );
				const material = new MeshBasicMaterial( { map } );
				const scene = new Scene();
				scene.add( new Mesh( geometry, material ) );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 2 );
				camera.position.z = 1;

				try {

					renderer.setRenderTarget( target );

					for ( const [ r, g ] of [[ 1, 0 ], [ 1, 0 ], [ 0, 1 ]] ) {

						color.value.setRGB( r, g, 0 );
						renderer.compute( fill );
						renderer.render( scene, camera );

						const pixel = await renderer.readRenderTargetPixelsAsync( target, 2, 2, 1, 1 );
						assert.deepEqual( Array.from( pixel.subarray( 0, 4 ) ), [ 255 * r, 255 * g, 0, 255 ] );

					}

				} finally {

					renderer.setRenderTarget( null );
					target.dispose();
					geometry.dispose();
					material.dispose();
					map.dispose();
					fill.dispose();

				}

			} );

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

		} );

	} );

} );
