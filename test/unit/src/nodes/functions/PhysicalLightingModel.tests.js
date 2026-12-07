import {
	Color, FloatType, Mesh, MeshPhysicalMaterial, PerspectiveCamera, RenderTarget,
	Scene, SphereGeometry, SpotLight
} from '../../../../../src/Three.Core.js';
import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../../src/renderers/WebGLRenderTarget.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 48;

let glRenderer;

// WebGLRenderer (GLSL shader chunks) is the reference implementation of the material model.
function getGLRenderer() {

	if ( glRenderer === undefined ) {

		try {

			glRenderer = new WebGLRenderer( { antialias: false } );

		} catch ( error ) {

			console.warn( `PhysicalLightingModel.tests: WebGLRenderer is not available (${ error.message }) -- skipping.` );
			glRenderer = null;

		}

	}

	return glRenderer;

}

function renderGL( renderer, scene, camera ) {

	const target = new WebGLRenderTarget( SIZE, SIZE, { type: FloatType } );
	const pixels = new Float32Array( SIZE * SIZE * 4 );

	renderer.setClearColor( 0x000000, 1 );
	renderer.setRenderTarget( target );
	renderer.render( scene, camera );
	renderer.readRenderTargetPixels( target, 0, 0, SIZE, SIZE, pixels );
	renderer.setRenderTarget( null );
	target.dispose();

	return pixels;

}

async function renderTSL( renderer, scene, camera ) {

	const target = new RenderTarget( SIZE, SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const data = Float32Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE ) );

		if ( renderer.backend.isWebGPUBackend !== true ) return data;

		// WebGPU stores the rows of a texture top-down, WebGL bottom-up

		const rows = new Float32Array( data.length );

		for ( let y = 0; y < SIZE; y ++ ) rows.set( data.subarray( y * SIZE * 4, ( y + 1 ) * SIZE * 4 ), ( SIZE - 1 - y ) * SIZE * 4 );

		return rows;

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );
		target.dispose();

	}

}

// Largest difference of the colors (the alpha channel is irrelevant) of two pictures.
function compare( a, b ) {

	let max = 0, index = 0, peak = 0, sum = 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( i % 4 === 3 ) continue;

		const delta = Math.abs( a[ i ] - b[ i ] );

		if ( Number.isNaN( delta ) || delta > max ) {

			max = Number.isNaN( delta ) ? Infinity : delta;
			index = i;

			if ( max === Infinity ) break;

		}

		sum += delta;
		peak = Math.max( peak, a[ i ] );

	}

	return { max, mean: sum / ( a.length * 0.75 ), peak, pixel: [ ( index >> 2 ) % SIZE, ( index >> 2 ) / SIZE | 0 ], gl: a[ index ], tsl: b[ index ] };

}

const VARIANTS = {

	'sheen': { sheen: 1, sheenRoughness: 0.5, sheenColor: 0xffffff },
	'clearcoat': { clearcoat: 1, clearcoatRoughness: 0.5 },
	'sheen below clearcoat': { sheen: 1, sheenRoughness: 0.5, sheenColor: 0xffffff, clearcoat: 1, clearcoatRoughness: 0.5 },
	'emissive': { color: 0x202020, emissive: 0x44aa66, emissiveIntensity: 2 },
	'emissive below clearcoat': { color: 0x202020, emissive: 0x44aa66, emissiveIntensity: 2, clearcoat: 1, clearcoatRoughness: 0.5 },
	'emissive below clearcoat, without a light': { color: 0x202020, emissive: 0x44aa66, emissiveIntensity: 2, clearcoat: 1, clearcoatRoughness: 0.5 }

};

// the scene of these variants has no light, the emissive light is all there is
const WITHOUT_LIGHT = new Set( [ 'emissive below clearcoat, without a light' ] );

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Functions', () => {

		QUnit.module( 'PhysicalLightingModel', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const name of Object.keys( VARIANTS ) ) {

					// the same MeshPhysicalMaterial has to look the same in both renderers: a layer order of the
					// node implementation that differs from the shader chunks shows up as a difference of the
					// pictures, at the rim of the sphere where the sheen lives, and so does an emissive light that
					// the clearcoat does not cover: the coat reflects most of the light at the rim

					QUnit.test( `${ name } matches WebGLRenderer (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );
						const reference = getGLRenderer();

						if ( renderer === null || reference === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend or WebGLRenderer is not available in this environment.` );
							return;

						}

						const geometry = new SphereGeometry( 1, 48, 24 );
						const material = new MeshPhysicalMaterial( { color: 0xcc8844, roughness: 0.6, metalness: 0.4, ...VARIANTS[ name ] } );
						const light = new SpotLight( 0xffffff, 40, 12, Math.PI / 6, 0.4, 2 );
						light.position.set( 2, 2, 2.5 );

						const scene = new Scene();
						scene.add( new Mesh( geometry, material ) );

						if ( WITHOUT_LIGHT.has( name ) === false ) scene.add( light );

						const camera = new PerspectiveCamera( 40, 1, 0.1, 30 );
						camera.position.set( 0, 0, 3.2 );
						camera.lookAt( 0, 0, 0 );

						try {

							const expected = renderGL( reference, scene, camera );
							const actual = await renderTSL( renderer, scene, camera );
							const result = compare( expected, actual );

							assert.true( result.peak > 0.1, `The reference picture is not empty (peak ${ result.peak.toFixed( 3 ) })` );
							assert.true( result.mean < 1e-3, `Mean difference ${ result.mean.toExponential( 2 ) }` );
							assert.true( result.max < 0.1, `Largest difference ${ result.max.toFixed( 4 ) } at pixel ${ result.pixel } (WebGLRenderer ${ result.gl.toFixed( 4 ) }, node material ${ result.tsl.toFixed( 4 ) })` );

						} finally {

							material.dispose();
							geometry.dispose();

						}

					} );

				}

			}

		} );

	} );

} );
