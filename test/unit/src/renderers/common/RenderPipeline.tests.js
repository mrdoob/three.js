import { RenderPipeline, RenderTarget, UnsignedByteType } from 'three/webgpu';
import { convertToTexture, rtt, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// convertToTexture() wraps an input that is not a texture in a RTT node with a render target of its own, the effects of the addons do it for their input:
// the application has no reference to that node, so the pipeline that renders it has to release it

const outputNodes = {

	'one RTT node': () => convertToTexture( vec4( 0.5, 0.25, 0.125, 1 ) ),
	'a RTT node inside of a RTT node': () => convertToTexture( convertToTexture( vec4( 0.5, 0.25, 0.125, 1 ) ).mul( 0.5 ) ),
	'a RTT node that is not updated automatically': () => rtt( vec4( 0.5, 0.25, 0.125, 1 ), null, null, { autoUpdate: false } )

};

// a RTT node is updated once per frame of the renderer, the frame advances with the animation frames of the browser

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) );

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'RenderPipeline', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const [ name, createOutputNode ] of Object.entries( outputNodes ) ) {

					QUnit.test( `dispose() releases the render targets of the RTT nodes in the output node: ${ name } (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const memory = () => ( { renderTargets: renderer.info.memory.renderTargets, textures: renderer.info.memory.textures } );

						// the pipeline renders into a render target, the application builds a new output node and disposes the pipeline in every cycle

						const cycle = async () => {

							const pipeline = new RenderPipeline( renderer, createOutputNode() );
							pipeline.outputColorTransform = false;

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );

							pipeline.dispose();

						};

						await cycle(); // creates what lives as long as the renderer

						const before = memory();

						await cycle();
						await cycle();

						assert.deepEqual( memory(), before, 'two more cycles leave no render target and no texture behind' );

						target.dispose();

					} );

					QUnit.test( `the output node can be rendered again after dispose(): ${ name } (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const outputNode = createOutputNode();

						// one pipeline renders two frames, so that a RTT node that is not updated automatically has drawn its render target for good

						const first = new RenderPipeline( renderer, outputNode );
						first.outputColorTransform = false;

						const render = async ( pipeline ) => {

							await nextFrame();

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

						};

						await render( first );
						const before = await render( first );

						first.dispose();

						// another pipeline renders the same output node in the next frame

						const second = new RenderPipeline( renderer, outputNode );
						second.outputColorTransform = false;

						const after = await render( second );

						assert.notDeepEqual( before, [ 0, 0, 0, 0 ], 'the RTT node is drawn' );
						assert.deepEqual( after, before, 'the render target of the RTT node is allocated and drawn again, the picture is the same' );

						second.dispose();
						target.dispose();

					} );

				}

			}

		} );

	} );

} );
