import { FloatType, HalfFloatType, UnsignedByteType } from '../../../../../src/constants.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { pass } from '../../../../../src/nodes/display/PassNode.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Display', () => {

		QUnit.module( 'PassNode', () => {

			QUnit.test( 'output type', ( assert ) => {

				const renderer = { samples: 0, reversedDepthBuffer: false, getOutputBufferType: () => HalfFloatType };
				const scene = new Scene();
				const camera = new PerspectiveCamera();

				const defaultPass = pass( scene, camera );
				defaultPass.setup( { renderer } );

				assert.strictEqual( defaultPass.renderTarget.texture.type, HalfFloatType, 'Defaults to the output buffer type of the renderer.' );

				const bytePass = pass( scene, camera, { type: UnsignedByteType } );
				bytePass.setup( { renderer } );

				assert.strictEqual( bytePass.renderTarget.texture.type, UnsignedByteType, 'Honors the type option.' );

			} );

			QUnit.test( 'compileAsync configures render target attachments', async ( assert ) => {

				let currentRenderTarget = null;
				let seenDuringCompile = null;

				const renderer = {
					samples: 4,
					reversedDepthBuffer: true,
					contextNode: null,
					getOutputBufferType: () => UnsignedByteType,
					getDrawingBufferSize: ( target ) => target.set( 128, 64 ),
					getRenderTarget: () => currentRenderTarget,
					setRenderTarget: ( target ) => {

						currentRenderTarget = target;

					},
					getMRT: () => null,
					setMRT: () => {},
					compileAsync: async () => {

						seenDuringCompile = {
							samples: currentRenderTarget.samples,
							colorType: currentRenderTarget.texture.type,
							depthType: currentRenderTarget.depthTexture.type
						};

					}
				};

				const scene = new Scene();
				const camera = new PerspectiveCamera();

				const defaultPass = pass( scene, camera );
				defaultPass.getPreviousTextureNode();
				defaultPass.getPreviousTextureNode( 'depth' );

				await defaultPass.compileAsync( renderer );

				assert.strictEqual( seenDuringCompile.samples, 4, 'Applies renderer samples before compiling.' );
				assert.strictEqual( seenDuringCompile.colorType, UnsignedByteType, 'Applies renderer output buffer type before compiling.' );
				assert.strictEqual( seenDuringCompile.depthType, FloatType, 'Applies FloatType depth texture for reversedDepthBuffer before compiling.' );
				assert.strictEqual( defaultPass.getPreviousTexture( 'output' ).type, UnsignedByteType, 'Syncs previous color texture type.' );
				assert.strictEqual( defaultPass.getPreviousTexture( 'depth' ).type, FloatType, 'Syncs previous depth texture type.' );

				const floatPass = pass( scene, camera, { type: FloatType, samples: 0 } );
				await floatPass.compileAsync( renderer );

				assert.strictEqual( seenDuringCompile.samples, 0, 'Honors explicit samples option in compileAsync.' );
				assert.strictEqual( seenDuringCompile.colorType, FloatType, 'Honors explicit type option in compileAsync.' );

			} );

		} );

	} );

} );
