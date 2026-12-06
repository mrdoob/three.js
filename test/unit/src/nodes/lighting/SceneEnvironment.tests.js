import {
	Color, DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping, FloatType, HalfFloatType,
	LinearFilter, LinearSRGBColorSpace, Mesh, MeshLambertMaterial, MeshPhongMaterial, OrthographicCamera,
	PerspectiveCamera, RGBAFormat, RenderTarget, Scene, SphereGeometry
} from '../../../../../src/Three.Core.js';
import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../../src/renderers/WebGLRenderTarget.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 48;

let glRenderer;

// WebGLRenderer (GLSL shader chunks) is the reference for how a scene environment lights a material.
function getGLRenderer() {

	if ( glRenderer === undefined ) {

		try {

			glRenderer = new WebGLRenderer( { antialias: false } );

		} catch ( error ) {

			console.warn( `SceneEnvironment.tests: WebGLRenderer is not available (${ error.message }) -- skipping.` );
			glRenderer = null;

		}

	}

	return glRenderer;

}

// A sky and ground gradient with a bright lobe: the irradiance changes with the direction of the normal.
function createEnvironment() {

	const width = 64, height = 32;
	const data = new Uint16Array( width * height * 4 );

	for ( let y = 0; y < height; y ++ ) {

		const elevation = Math.sin( ( ( y + 0.5 ) / height - 0.5 ) * Math.PI );

		for ( let x = 0; x < width; x ++ ) {

			const azimuth = ( ( x + 0.5 ) / width ) * Math.PI * 2;
			const sky = elevation * 0.5 + 0.5;
			const lobe = Math.pow( Math.max( 0, Math.cos( azimuth - 2 ) ), 8 ) * Math.max( 0, 1 - Math.abs( elevation - 0.3 ) * 2 );
			const i = ( y * width + x ) * 4;

			data[ i ] = DataUtils.toHalfFloat( 0.1 + 0.25 * sky + 3 * lobe );
			data[ i + 1 ] = DataUtils.toHalfFloat( 0.07 + 0.48 * sky + 2 * lobe );
			data[ i + 2 ] = DataUtils.toHalfFloat( 0.05 + 0.95 * sky + lobe );
			data[ i + 3 ] = DataUtils.toHalfFloat( 1 );

		}

	}

	const texture = new DataTexture( data, width, height, RGBAFormat, HalfFloatType );
	texture.mapping = EquirectangularReflectionMapping;
	texture.colorSpace = LinearSRGBColorSpace;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearFilter;
	texture.needsUpdate = true;

	return texture;

}

// A uniform environment: a white diffuse surface shows exactly its color.
function createUniformEnvironment( red, green, blue ) {

	const data = new Uint8Array( 32 * 16 * 4 );

	for ( let i = 0; i < data.length; i += 4 ) {

		data[ i ] = red;
		data[ i + 1 ] = green;
		data[ i + 2 ] = blue;
		data[ i + 3 ] = 255;

	}

	const texture = new DataTexture( data, 32, 16 );
	texture.mapping = EquirectangularReflectionMapping;
	texture.needsUpdate = true;

	return texture;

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

// Largest and mean difference of the colors (the alpha channel is irrelevant) of two pictures.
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

const MATERIALS = {

	'MeshLambertMaterial': () => new MeshLambertMaterial( { color: 0xcc8844 } ),
	'MeshPhongMaterial': () => new MeshPhongMaterial( { color: 0xcc8844, specular: 0x444444, shininess: 40 } )

};

const VARIANTS = {

	'the environment': ( scene ) => scene,

	'the environment and a directional light': ( scene ) => {

		const light = new DirectionalLight( 0xffffff, 1.5 );
		light.position.set( 2, 3, 4 );
		scene.add( light );

		return scene;

	},

	'a rotated, dimmed environment and a directional light': ( scene ) => {

		const light = new DirectionalLight( 0xffffff, 1.5 );
		light.position.set( 2, 3, 4 );
		scene.add( light );

		scene.environmentIntensity = 0.4;
		scene.environmentRotation.set( 0.3, 1.1, 0 );

		return scene;

	}

};

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'SceneEnvironment', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				for ( const materialName of Object.keys( MATERIALS ) ) {

					for ( const variantName of Object.keys( VARIANTS ) ) {

						// WebGLRenderer lights MeshLambertMaterial and MeshPhongMaterial with the diffuse
						// irradiance of scene.environment (without a specular reflection), the same material
						// has to look the same in WebGPURenderer

						QUnit.test( `${ materialName } is lit by ${ variantName } like in WebGLRenderer (${ backend })`, async ( assert ) => {

							const renderer = await getSharedRenderer( backend );
							const reference = getGLRenderer();

							if ( renderer === null || reference === null ) {

								assert.ok( true, `SKIPPED: "${ backend }" backend or WebGLRenderer is not available in this environment.` );
								return;

							}

							const environment = createEnvironment();
							const geometry = new SphereGeometry( 1, 48, 24 );
							const material = MATERIALS[ materialName ]();

							const scene = new Scene();
							scene.environment = environment;
							scene.add( new Mesh( geometry, material ) );
							VARIANTS[ variantName ]( scene );

							const camera = new PerspectiveCamera( 40, 1, 0.1, 30 );
							camera.position.set( 0, 0, 3.2 );
							camera.lookAt( 0, 0, 0 );

							try {

								const expected = renderGL( reference, scene, camera );
								const actual = await renderTSL( renderer, scene, camera );
								const result = compare( expected, actual );

								assert.true( result.peak > 0.1, `The reference picture is not empty (peak ${ result.peak.toFixed( 3 ) })` );
								assert.true( result.mean < 1e-3, `Mean difference ${ result.mean.toExponential( 2 ) }` );
								assert.true( result.max < 0.02, `Largest difference ${ result.max.toFixed( 4 ) } at pixel ${ result.pixel } (WebGLRenderer ${ result.gl.toFixed( 4 ) }, node material ${ result.tsl.toFixed( 4 ) })` );

							} finally {

								material.dispose();
								geometry.dispose();
								environment.dispose();

							}

						} );

					}

					QUnit.test( `${ materialName } follows scene.environment and ignores it with an own envMap (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const red = createUniformEnvironment( 255, 0, 0 );
						const blue = createUniformEnvironment( 0, 0, 255 );
						const geometry = new SphereGeometry( 0.8, 16, 8 );
						const material = MATERIALS[ materialName ]();
						material.color.set( 0xffffff );
						material.specular?.set( 0x000000 );

						const scene = new Scene();
						scene.add( new Mesh( geometry, material ) );

						const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
						camera.position.z = 5;

						const target = new RenderTarget( 32, 32 );
						target.texture.colorSpace = LinearSRGBColorSpace;
						const previousTarget = renderer.getRenderTarget();

						async function check( expected, message ) {

							renderer.setRenderTarget( target );
							renderer.render( scene, camera );

							const pixel = await renderer.readRenderTargetPixelsAsync( target, 16, 16, 1, 1 );
							const label = `${ message }: ${ Array.from( pixel ) }`;

							for ( let channel = 0; channel < 3; channel ++ ) {

								assert.true( expected[ channel ] === 1 ? pixel[ channel ] > 240 : pixel[ channel ] < 8, `${ label } (channel ${ channel })` );

							}

						}

						try {

							await check( [ 0, 0, 0 ], 'No environment is black' );

							scene.environment = red;
							await check( [ 1, 0, 0 ], 'A red environment lights the surface red' );

							scene.environment = blue;
							await check( [ 0, 0, 1 ], 'The environment can be replaced' );

							material.envMap = red;
							material.needsUpdate = true;
							await check( [ 0, 0, 0 ], 'An own envMap replaces the scene environment' );

							material.envMap = null;
							material.needsUpdate = true;
							await check( [ 0, 0, 1 ], 'The scene environment is used again without the envMap' );

							scene.environment = null;
							await check( [ 0, 0, 0 ], 'The environment can be removed' );

						} finally {

							renderer.setRenderTarget( previousTarget );
							material.dispose();
							geometry.dispose();
							target.dispose();
							red.dispose();
							blue.dispose();

						}

					} );

				}

			}

		} );

	} );

} );
