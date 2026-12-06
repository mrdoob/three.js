import {
	AmbientLight, FloatType, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight, RenderTarget, Scene, SphereGeometry, Vector3
} from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// The shadow map of a point light is a cube map that is rendered face by face. The render of a face has to clear the face itself:
// a separate clear that comes first is one more render pass for every face, which only writes the clear value to the face ( and,
// on a tiled GPU, takes the face through memory once more ) and changes nothing in the picture.

const SIZE = 48;

function createScene( castShadow = true ) {

	const scene = new Scene();

	const ground = new Mesh( new PlaneGeometry( 14, 14 ), new MeshStandardMaterial( { color: 0xcccccc, roughness: 0.9 } ) );
	ground.rotation.x = - Math.PI / 2;
	ground.position.y = - 1;
	ground.receiveShadow = true;

	const occluder = new Mesh( new SphereGeometry( 0.5, 24, 12 ), new MeshStandardMaterial( { color: 0xcc6644, roughness: 0.5 } ) );
	occluder.position.set( 0, 0.5, 0 );
	occluder.castShadow = true;

	const light = new PointLight( 0xffffff, 60, 0, 2 );
	light.position.set( 0, 3, 0 );
	light.castShadow = castShadow;
	light.shadow.mapSize.set( 128, 128 );
	light.shadow.bias = - 0.002;

	scene.add( ground, occluder, light, new AmbientLight( 0xffffff, 0.3 ) );

	const camera = new PerspectiveCamera( 45, 1, 0.1, 40 );
	camera.position.set( 0, 7, 7 );
	camera.lookAt( 0, - 1, 0 );

	const dispose = () => {

		ground.geometry.dispose();
		ground.material.dispose();
		occluder.geometry.dispose();
		occluder.material.dispose();

	};

	return { scene, camera, occluder, dispose };

}

// Counts the calls of methods, [ object, name ] each, in counts[ name ]. Returns the function that puts the methods back.

function count( counts, ...methods ) {

	const restores = methods.map( ( [ object, name ] ) => {

		const original = object[ name ];

		counts[ name ] = 0;

		object[ name ] = function ( ...args ) {

			counts[ name ] ++;

			return original.apply( this, args );

		};

		return () => {

			object[ name ] = original;

		};

	} );

	return () => restores.forEach( ( restore ) => restore() );

}

async function withShadows( renderer, callback ) {

	const { enabled, type } = renderer.shadowMap;

	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;

	try {

		return await callback();

	} finally {

		renderer.shadowMap.enabled = enabled;
		renderer.shadowMap.type = type;

	}

}

// Renders the scene into a SIZE x SIZE render target and returns its pixels. Shadow maps are rendered once per animation frame, and
// a compilation starts a new frame. spy() starts the counting of a test and returns the function that stops it; it counts the render only.

async function renderToTarget( renderer, scene, camera, spy = null ) {

	const target = new RenderTarget( SIZE, SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();

	try {

		await renderer.compileAsync( scene, camera );

		renderer.setRenderTarget( target );

		const stop = spy !== null ? spy() : null;

		try {

			renderer.render( scene, camera );

		} finally {

			if ( stop !== null ) stop();

		}

		return Float32Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE ) );

	} finally {

		renderer.setRenderTarget( previousTarget );
		target.dispose();

	}

}

// The luminance of the picture at the point of the ground ( y = - 1 ) with the given x and z. WebGPU stores the rows of a texture top-down, WebGL bottom-up.

function luminanceAt( renderer, camera, pixels, x, z ) {

	const ndc = new Vector3( x, - 1, z ).project( camera );
	const column = Math.floor( ( ndc.x + 1 ) / 2 * SIZE );
	const top = Math.floor( ( 1 - ndc.y ) / 2 * SIZE );
	const i = ( ( renderer.backend.isWebGPUBackend === true ? top : SIZE - 1 - top ) * SIZE + column ) * 4;

	return 0.2126 * pixels[ i ] + 0.7152 * pixels[ i + 1 ] + 0.0722 * pixels[ i + 2 ];

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'PointShadowRenderPasses', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `The faces of a point light shadow map are cleared by the render of the face, not by separate clears (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const { scene, camera, dispose } = createScene();
					const counts = {};

					await withShadows( renderer, async () => {

						// the first frame creates the shadow map, the pipelines and the render targets

						await renderToTarget( renderer, scene, camera );
						await renderToTarget( renderer, scene, camera, () => count( counts, [ renderer, 'render' ], [ renderer, 'clear' ] ) );

					} );

					dispose();

					assert.strictEqual( counts.render, 7, 'The render of the camera and one render for each of the six faces of the shadow map' );
					assert.strictEqual( counts.clear, 0, 'No face is cleared by a separate renderer.clear()' );

				} );

				QUnit.test( `The shadow follows the occluder, no depth of an earlier frame is left in the shadow map (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const { scene, camera, occluder, dispose } = createScene();

					// three points of the ground: in the shadow of the occluder under the light, in the shadow of the occluder at its other place, and in neither
					const under = [ 0, 0.3 ], moved = [ - 2.88, 0 ], far = [ 3.2, 1.5 ];

					const luminances = ( pixels ) => [ under, moved, far ].map( ( [ x, z ] ) => luminanceAt( renderer, camera, pixels, x, z ) );

					await withShadows( renderer, async () => {

						const [ underBefore, movedBefore, farBefore ] = luminances( await renderToTarget( renderer, scene, camera ) );

						occluder.position.set( - 1.8, 0.5, 0 );

						const [ underAfter, movedAfter, farAfter ] = luminances( await renderToTarget( renderer, scene, camera ) );

						// the ground is lit with a luminance of 0.35 to 0.75 and shadowed with 0.06

						assert.true( underBefore < 0.15 && movedBefore > 0.25 && farBefore > 0.25, `The occluder under the light shadows the ground under it, and no other point of the three ( ${ [ underBefore, movedBefore, farBefore ].map( ( v ) => v.toFixed( 3 ) ) } )` );
						assert.true( underAfter > 0.4 && movedAfter < 0.15 && farAfter > 0.25, `The shadow has moved with the occluder, the ground under the light is lit again ( ${ [ underAfter, movedAfter, farAfter ].map( ( v ) => v.toFixed( 3 ) ) } )` );

					} );

					dispose();

				} );

			}

			QUnit.test( 'A point light shadow costs one render pass for each face of the cube (webgpu)', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true || typeof GPUCommandEncoder === 'undefined' ) {

					assert.ok( true, 'SKIPPED: the WebGPU backend is not available in this environment.' );
					return;

				}

				// the render passes that one render of the scene begins

				const renderPasses = async ( castShadow ) => {

					const { scene, camera, dispose } = createScene( castShadow );
					const counts = {};

					await renderToTarget( renderer, scene, camera );
					await renderToTarget( renderer, scene, camera, () => count( counts, [ GPUCommandEncoder.prototype, 'beginRenderPass' ] ) );

					dispose();

					return counts.beginRenderPass;

				};

				await withShadows( renderer, async () => {

					const without = await renderPasses( false );
					const shadowed = await renderPasses( true );

					assert.strictEqual( without, 1, 'The render of the camera is one render pass' );
					assert.strictEqual( shadowed - without, 6, `The shadow map of the point light adds one render pass for each face, ${ shadowed } render passes with the shadow and ${ without } without it` );

				} );

			} );

		} );

	} );

} );
