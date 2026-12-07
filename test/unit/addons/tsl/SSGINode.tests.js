import { DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, RenderPipeline, RenderTarget, Scene, UnsignedByteType } from 'three/webgpu';
import { mrt, normalView, output, packNormalToRGB, pass, sample, unpackRGBToNormal, vec3, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { ssgi } from '../../../../examples/jsm/tsl/display/SSGINode.js';

const SIZE = 64;
const BORDER = 12; // the samples of the pixels at the border of the picture leave the screen

// The ambient occlusion that SSGINode writes for a white floor, with the defaults of the node. The camera looks down at the floor and its field of view does
// not reach the horizon, so that every pixel of the picture is the floor. With a wall, the floor ends at an upright wall and the pixels near the crease are
// occluded. Returns the values of the pixels inside of the border, from 0 to 1.

async function readOcclusion( renderer, elevation, wall ) {

	const scene = new Scene();
	const material = new MeshLambertMaterial( { color: 0xffffff } );
	const light = new DirectionalLight( 0xffffff, 3 );
	const camera = new PerspectiveCamera( 40, 1, 0.5, 100 );
	const angle = elevation * Math.PI / 180;

	light.position.set( - 4, 5, 3 );

	if ( wall === true ) {

		const azimuth = 35 * Math.PI / 180;

		scene.add( new Mesh( new PlaneGeometry( 100, 100 ).rotateX( - Math.PI / 2 ).translate( - 50, 0, 0 ), material ), new Mesh( new PlaneGeometry( 100, 100 ).rotateY( - Math.PI / 2 ).translate( 0, 50, 0 ), material ), light );

		camera.position.set( - 2.2 - 11 * Math.cos( angle ) * Math.cos( azimuth ), 1.6 + 11 * Math.sin( angle ), 11 * Math.cos( angle ) * Math.sin( azimuth ) );
		camera.lookAt( - 2.2, 1.6, 0 );

	} else {

		scene.add( new Mesh( new PlaneGeometry( 200, 200 ).rotateX( - Math.PI / 2 ), material ), light );

		camera.position.set( 0, 6 * Math.sin( angle ), 6 * Math.cos( angle ) );
		camera.lookAt( 0, 0, 0 );

	}

	const scenePass = pass( scene, camera );
	scenePass.setMRT( mrt( { output, normal: packNormalToRGB( normalView ) } ) );

	const normal = sample( ( uv ) => unpackRGBToNormal( scenePass.getTextureNode( 'normal' ).sample( uv ) ) );
	const node = ssgi( scenePass.getTextureNode( 'output' ), scenePass.getTextureNode( 'depth' ), normal, camera );

	node.useTemporalFiltering = false;

	const renderPipeline = new RenderPipeline( renderer );
	renderPipeline.outputNode = vec4( vec3( node.getAONode().r ), 1 );
	renderPipeline.outputColorTransform = false;

	const target = new RenderTarget( SIZE, SIZE, { type: UnsignedByteType } );

	try {

		let pixels;

		// the first frame builds the passes

		for ( let i = 0; i < 2; i ++ ) {

			renderer.setRenderTarget( target );
			renderPipeline.render();
			renderer.setRenderTarget( null );

			pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE );

		}

		const values = [];

		for ( let y = BORDER; y < SIZE - BORDER; y ++ ) {

			for ( let x = BORDER; x < SIZE - BORDER; x ++ ) values.push( pixels[ ( y * SIZE + x ) * 4 ] / 255 );

		}

		return values;

	} finally {

		renderPipeline.dispose();
		target.dispose();
		node.dispose();
		scenePass.dispose();

		scene.traverse( ( object ) => {

			if ( object.isMesh === true ) object.geometry.dispose();

		} );

		material.dispose();

	}

}

const mean = ( values ) => values.reduce( ( sum, value ) => sum + value, 0 ) / values.length;

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'SSGINode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// the render target of the node has a format with 11 bits for the red and the green channel, the WebGPU backend needs a feature to draw into it

				const getRenderer = async () => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer !== null && renderer.backend.isWebGPUBackend === true && renderer.hasFeature( 'rg11b10ufloat-renderable' ) === false ) return null;

					return renderer;

				};

				QUnit.test( `does not occlude a flat surface (${ backend })`, async ( assert ) => {

					const renderer = await getRenderer();

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: the "${ backend }" backend cannot draw the ambient occlusion in this environment.` );
						return;

					}

					// nothing is in the way of a lone floor, its ambient occlusion is 1 at every elevation of the camera

					for ( const elevation of [ 30, 60 ] ) {

						const values = await readOcclusion( renderer, elevation, false );

						assert.ok( mean( values ) >= 0.99, `The mean occlusion of a floor seen from ${ elevation } degrees is ${ mean( values ).toFixed( 3 ) }, expected 1` );
						assert.ok( Math.min( ...values ) >= 0.98, `The most occluded pixel of a floor seen from ${ elevation } degrees has ${ Math.min( ...values ).toFixed( 3 ) }, expected 1` );

					}

				} );

				QUnit.test( `occludes the floor next to a wall (${ backend })`, async ( assert ) => {

					const renderer = await getRenderer();

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: the "${ backend }" backend cannot draw the ambient occlusion in this environment.` );
						return;

					}

					const values = await readOcclusion( renderer, 30, true );

					// a point at the crease sees about half of its hemisphere

					assert.ok( Math.min( ...values ) < 0.6, `The pixels at the crease are occluded: ${ Math.min( ...values ).toFixed( 3 ) }, expected below 0.6` );
					assert.ok( mean( values ) < 0.9, `The corner is darker than a lone floor: ${ mean( values ).toFixed( 3 ) }, expected below 0.9` );

				} );

			}

		} );

	} );

} );
