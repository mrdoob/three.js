import { QuadMesh, Scene, PerspectiveCamera, Mesh, BoxGeometry, MeshStandardMaterial, DirectionalLight, RenderTarget, RenderPipeline, Color, UnsignedByteType } from 'three/webgpu';
import { pass, vec2 } from 'three/tsl';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { bloom } from '../../../../examples/jsm/tsl/display/BloomNode.js';
import { gaussianBlur } from '../../../../examples/jsm/tsl/display/GaussianBlurNode.js';
import { bilateralBlur } from '../../../../examples/jsm/tsl/display/BilateralBlurNode.js';
import { sharpen } from '../../../../examples/jsm/tsl/display/SharpenNode.js';
import { smaa } from '../../../../examples/jsm/tsl/display/SMAANode.js';
import { afterImage } from '../../../../examples/jsm/tsl/display/AfterImageNode.js';
import { lensflare } from '../../../../examples/jsm/tsl/display/LensflareNode.js';

// the quads that render() was called on while the function ran

async function renderedQuads( fn ) {

	const quads = new Set();
	const render = QuadMesh.prototype.render;

	QuadMesh.prototype.render = function ( renderer ) {

		quads.add( this );

		return render.call( this, renderer );

	};

	try {

		await fn();

	} finally {

		QuadMesh.prototype.render = render;

	}

	return quads;

}

// the nodes draw their passes with a quad that is shared by all nodes of the module
// stable: the same input gives the same picture in every frame; output: how the node goes into the output of the pipeline, by default it is the output

const nodes = [
	{ name: 'BloomNode', stable: true, create: ( input ) => bloom( input, 1, 0.5, 0 ), output: ( input, node ) => input.add( node ) },
	{ name: 'GaussianBlurNode', stable: true, create: ( input ) => gaussianBlur( input, 2 ) },
	{ name: 'BilateralBlurNode', stable: true, create: ( input ) => bilateralBlur( input, vec2( 1, 0 ), 4 ) },
	{ name: 'SharpenNode', stable: true, create: ( input ) => sharpen( input, 1 ) },
	{ name: 'SMAANode', stable: true, create: ( input ) => smaa( input ) },
	{ name: 'LensflareNode', stable: true, create: ( input ) => lensflare( input ), output: ( input, node ) => input.add( node ) },
	{ name: 'AfterImageNode', stable: false, create: ( input ) => afterImage( input, 0.9 ) }
];

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'DisplayNodes', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const { name, stable, create, output } of nodes ) {

					QUnit.test( `${ name }: the shared quad does not keep the material of the last pass (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const scene = new Scene();
						const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
						const light = new DirectionalLight( 0xffffff, 3 );
						const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
						const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
						const pipelines = [];

						light.position.set( 2, 4, 2 );
						camera.position.set( 0, 2, 4 );
						camera.lookAt( 0, 0, 0 );
						scene.background = new Color( 0x335577 );
						scene.add( light, box );

						const draw = async ( pipeline ) => {

							renderer.setRenderTarget( target );
							pipeline.render();
							renderer.setRenderTarget( null );

							return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height ) );

						};

						try {

							// two pipelines with their own nodes: a quad that both of them render is shared, the quad of a pipeline itself is not

							const quads = [];
							let frames;

							for ( let i = 0; i < 2; i ++ ) {

								const scenePass = pass( scene, camera );
								const node = create( scenePass );
								const pipeline = new RenderPipeline( renderer );

								pipeline.outputNode = output ? output( scenePass, node ) : node;
								pipelines.push( { pipeline, scenePass, node } );

								quads.push( await renderedQuads( async () => {

									const drawn = [];

									for ( let j = 0; j < 3; j ++ ) drawn.push( await draw( pipeline ) );

									if ( i === 0 ) frames = drawn;

								} ) );

							}

							const shared = [ ...quads[ 0 ] ].filter( ( quad ) => quads[ 1 ].has( quad ) );

							assert.ok( shared.length > 0, 'The node renders its passes with a quad that is shared' );

							for ( const quad of shared ) {

								// not strictEqual: a failure would make QUnit dump the whole material

								assert.ok( quad.material === null, 'The shared quad holds no material after the passes' );

							}

							assert.ok( frames[ 2 ].some( ( value ) => value !== 0 ), 'The node draws a picture' );

							if ( stable === true ) assert.deepEqual( frames[ 2 ], frames[ 1 ], 'The node draws the same picture in the following frames' );

						} finally {

							renderer.setRenderTarget( null );

							for ( const { pipeline, scenePass, node } of pipelines ) {

								pipeline.dispose();
								node.dispose();
								scenePass.dispose();

							}

							scene.background = null;
							target.dispose();
							box.geometry.dispose();
							box.material.dispose();

						}

					} );

				}

			}

		} );

	} );

} );
