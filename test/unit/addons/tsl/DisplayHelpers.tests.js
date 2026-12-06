import { DataTexture, RenderPipeline, RenderTarget, UnsignedByteType } from 'three/webgpu';
import { texture, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';

import { boxBlur } from '../../../../examples/jsm/tsl/display/boxBlur.js';
import { hashBlur } from '../../../../examples/jsm/tsl/display/hashBlur.js';
import { radialBlur } from '../../../../examples/jsm/tsl/display/radialBlur.js';
import { lensDirt } from '../../../../examples/jsm/tsl/display/lensDirt.js';
import { colorBleeding } from '../../../../examples/jsm/tsl/display/CRT.js';

// these helpers sample their input, so an input that is not a texture is rendered into a texture first (convertToTexture(): a RTT node with a render target of its own):
// the render target belongs to the node that is created for the application, it must not be created again every time the shader is built

const dirt = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
dirt.needsUpdate = true;

const helpers = {

	boxBlur: ( input ) => boxBlur( input ),
	hashBlur: ( input ) => hashBlur( input, 0.01 ),
	radialBlur: ( input ) => radialBlur( input ),
	lensDirt: ( input ) => lensDirt( input, texture( dirt ) ),
	colorBleeding: ( input ) => vec4( colorBleeding( input ), 1 )

};

// a RTT node is updated once per frame of the renderer, the frame advances with the animation frames of the browser

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => requestAnimationFrame( resolve ) ) );

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'DisplayHelpers', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const [ name, createHelper ] of Object.entries( helpers ) ) {

					QUnit.test( `${ name }() does not allocate render targets when the shader is built again (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const memory = () => ( { renderTargets: renderer.info.memory.renderTargets, textures: renderer.info.memory.textures } );

						const pipeline = new RenderPipeline( renderer, createHelper( vec4( 0.5, 0.25, 0.125, 1 ) ) );
						pipeline.outputColorTransform = false;

						const render = async () => {

							await nextFrame();

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

						};

						const first = await render();
						const before = memory();

						// a change of the output node, of outputColorTransform, ... is applied by building the shader again

						for ( let i = 0; i < 3; i ++ ) {

							pipeline.needsUpdate = true;
							await render();

						}

						assert.deepEqual( memory(), before, 'three more builds of the shader add no render target and no texture' );
						assert.notDeepEqual( first, [ 0, 0, 0, 0 ], 'the helper is drawn' );
						assert.deepEqual( await render(), first, 'the picture is the same after the shader was built again' );

						pipeline.dispose();
						target.dispose();

					} );

				}

			}

		} );

	} );

} );
