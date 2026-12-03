import { float, mrt, texture, uv, vec4 } from 'three/tsl';
import { BoxGeometry, DepthTexture, HalfFloatType, LessEqualCompare, Mesh, MeshBasicNodeMaterial, NodeMaterial, PerspectiveCamera, QuadMesh, RenderTarget, Scene, UnsignedByteType } from 'three/webgpu';
import WebGPUUtils from '../../../../../src/renderers/webgpu/utils/WebGPUUtils.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'render pipelines honor the formats of all color attachments', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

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

			QUnit.test( 'standalone comparison depth textures stay single-sampled in MSAA passes', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
				camera.position.z = 5;

				const depthTexture = new DepthTexture( 16, 16 );
				depthTexture.compareFunction = LessEqualCompare;

				const geometry = new BoxGeometry();
				const material = new MeshBasicNodeMaterial();
				material.colorNode = vec4( texture( depthTexture, uv() ).compare( float( 0.5 ) ), 0, 0, 1 );
				scene.add( new Mesh( geometry, material ) );

				const msaaTarget = new RenderTarget( 16, 16, { samples: 4 } );
				const shadowTarget = new RenderTarget( 16, 16, { depthTexture: new DepthTexture( 16, 16 ) } );
				const device = renderer.backend.device;

				device.pushErrorScope( 'validation' );

				let error = null;

				try {

					renderer.setRenderTarget( msaaTarget );
					renderer.render( scene, camera );

					renderer.setRenderTarget( shadowTarget );
					renderer.clear();
					renderer.setRenderTarget( null );
					renderer.copyTextureToTexture( shadowTarget.depthTexture, depthTexture );

				} finally {

					renderer.setRenderTarget( null );
					error = await device.popErrorScope();

					msaaTarget.dispose();
					shadowTarget.dispose();
					depthTexture.dispose();
					geometry.dispose();
					material.dispose();

				}

				assert.strictEqual( error, null, 'No validation error.' );

			} );

			QUnit.test( 'getTextureSampleData honors allocated count and comparison flag on standalone depth textures', ( assert ) => {

				const data = new WeakMap();
				const utils = new WebGPUUtils( {
					renderer: { currentSamples: 4 },
					get: ( tex ) => data.get( tex ) || {}
				} );

				const plainDepth = new DepthTexture( 16, 16 );
				assert.strictEqual( utils.getTextureSampleData( plainDepth ).samples, 4, 'Unallocated non-comparison depth texture inherits currentSamples.' );

				const compareDepth = new DepthTexture( 16, 16 );
				compareDepth.compareFunction = LessEqualCompare;
				assert.strictEqual( utils.getTextureSampleData( compareDepth ).samples, 1, 'Unallocated comparison depth texture uses 1 sample.' );

				const allocatedDepth = new DepthTexture( 16, 16 );
				allocatedDepth.compareFunction = LessEqualCompare;
				data.set( allocatedDepth, { texture: { sampleCount: 4 } } );
				assert.strictEqual( utils.getTextureSampleData( allocatedDepth ).samples, 4, 'Already-allocated depth texture keeps its GPU sampleCount.' );

			} );

		} );

	} );

} );
