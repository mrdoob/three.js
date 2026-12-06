import {
	Color, DataTexture, DirectionalLight, FloatType, Mesh, MeshPhysicalMaterial, PerspectiveCamera, RenderTarget, Scene, SphereGeometry
} from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 48;

// A glossy white sphere under a directional light: the thin film changes the color of the highlight.
async function renderSphere( renderer, options, iridescenceMapTexel ) {

	const geometry = new SphereGeometry( 1, 48, 24 );
	const material = new MeshPhysicalMaterial( { color: 0xffffff, roughness: 0.2, metalness: 0, ...options } );

	let map = null;

	if ( iridescenceMapTexel !== undefined ) {

		map = new DataTexture( new Uint8Array( [ ...iridescenceMapTexel, ...iridescenceMapTexel, ...iridescenceMapTexel, ...iridescenceMapTexel ] ), 2, 2 );
		map.needsUpdate = true;
		material.iridescenceMap = map;

	}

	const light = new DirectionalLight( 0xffffff, 3 );
	light.position.set( 2, 3, 4 );

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ), light );

	const camera = new PerspectiveCamera( 40, 1, 0.1, 30 );
	camera.position.set( 0, 0, 3.2 );
	camera.lookAt( 0, 0, 0 );

	const target = new RenderTarget( SIZE, SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		return Float32Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE ) );

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );

		target.dispose();
		material.dispose();
		geometry.dispose();
		if ( map !== null ) map.dispose();

	}

}

// Largest difference of one color channel
function difference( a, b ) {

	let max = 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( i % 4 === 3 ) continue;

		const delta = Math.abs( a[ i ] - b[ i ] );

		if ( Number.isNaN( delta ) ) return Infinity;

		max = Math.max( max, delta );

	}

	return max;

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'MaterialNode iridescence', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// MeshPhysicalMaterial.iridescenceMap documents the red channel as the amount of iridescence, which
				// is what WebGLRenderer does ( material.iridescence *= texture2D( iridescenceMap, uv ).r )

				QUnit.test( `iridescenceMap: the red channel scales the iridescence (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const iridescent = await renderSphere( renderer, { iridescence: 1 } );
					const plain = await renderSphere( renderer, { iridescence: 0 } );
					const half = await renderSphere( renderer, { iridescence: 128 / 255 } );

					assert.true( difference( iridescent, plain ) > 0.1, `The iridescence is visible in the test scene (${ difference( iridescent, plain ).toFixed( 3 ) })` );

					// the other channels of the texel are different, so that a wrong channel gives a different picture
					const off = await renderSphere( renderer, { iridescence: 1 }, [ 0, 40, 220, 90 ] );
					const full = await renderSphere( renderer, { iridescence: 1 }, [ 255, 40, 220, 90 ] );
					const partial = await renderSphere( renderer, { iridescence: 1 }, [ 128, 40, 220, 90 ] );

					assert.true( difference( off, plain ) < 1e-3, `Red 0: no iridescence (largest difference to the material without iridescence ${ difference( off, plain ).toExponential( 2 ) })` );
					assert.true( difference( full, iridescent ) < 1e-3, `Red 255: full iridescence (largest difference to the material without a map ${ difference( full, iridescent ).toExponential( 2 ) })` );
					assert.true( difference( partial, half ) < 1e-3, `Red 128: iridescence 128 / 255 (largest difference to the material with that value ${ difference( partial, half ).toExponential( 2 ) })` );

				} );

			}

		} );

	} );

} );
