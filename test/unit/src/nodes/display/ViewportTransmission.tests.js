import {
	Color, DataTexture, DirectionalLight, FloatType, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NearestFilter, PerspectiveCamera, PlaneGeometry,
	RenderTarget, RGBAFormat, Scene, SphereGeometry
} from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// A transmissive material refracts the picture that has been drawn before it. In a viewport that is a part of the render
// target ( RenderTarget.viewport, renderer.setViewport() ) that picture is the picture of the viewport, so the viewport has
// to show what a render target of the size of the viewport shows.

const SIZE = 48;

// x and y are the upper left corner of the viewport ( the origin of the viewport of WebGPURenderer ) in a buffer of width x height
const PLACEMENTS = [
	{ name: 'right of another viewport', width: 2 * SIZE, height: SIZE, x: SIZE, y: 0 },
	{ name: 'left of another viewport', width: 2 * SIZE, height: SIZE, x: 0, y: 0 },
	{ name: 'below another viewport', width: SIZE, height: 2 * SIZE, x: 0, y: SIZE },
	{ name: 'above another viewport', width: SIZE, height: 2 * SIZE, x: 0, y: 0 },
	{ name: 'inside a larger buffer', width: 3 * SIZE, height: 3 * SIZE, x: SIZE, y: SIZE }
];

function createChecker() {

	const data = new Uint8Array( 8 * 8 * 4 );

	for ( let j = 0; j < 8; j ++ ) {

		for ( let i = 0; i < 8; i ++ ) {

			const light = ( i + j ) % 2 === 0;
			data.set( light ? [ 230, 200, 160, 255 ] : [ 60, 90, 140, 255 ], ( j * 8 + i ) * 4 );

		}

	}

	const texture = new DataTexture( data, 8, 8, RGBAFormat );
	texture.magFilter = texture.minFilter = NearestFilter;
	texture.needsUpdate = true;

	return texture;

}

// the picture of the scene in a render target of width x height, the rectangle of the viewport if there is one, the rows from the bottom to the top

async function draw( renderer, scene, camera, width, height, viewport = null ) {

	const target = new RenderTarget( width, height, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		if ( viewport !== null ) target.viewport.set( viewport.x, viewport.y, SIZE, SIZE );

		renderer.setClearColor( 0x000000, 0 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		let pixels = Float32Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, width, height ) );

		if ( renderer.backend.isWebGPUBackend === true ) {

			// WebGPU stores the rows of a texture top-down, WebGL bottom-up

			const rows = new Float32Array( pixels.length );

			for ( let y = 0; y < height; y ++ ) rows.set( pixels.subarray( y * width * 4, ( y + 1 ) * width * 4 ), ( height - 1 - y ) * width * 4 );

			pixels = rows;

		}

		if ( viewport === null ) return pixels;

		const region = new Float32Array( SIZE * SIZE * 4 );
		const bottom = height - viewport.y - SIZE;

		for ( let y = 0; y < SIZE; y ++ ) region.set( pixels.subarray( ( ( bottom + y ) * width + viewport.x ) * 4, ( ( bottom + y ) * width + viewport.x + SIZE ) * 4 ), y * SIZE * 4 );

		return region;

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );
		target.dispose();

	}

}

// Largest and mean difference of the colors ( the alpha channel is irrelevant ) of two pictures of SIZE x SIZE pixels.

function compare( a, b ) {

	let max = 0, sum = 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( i % 4 === 3 ) continue;

		const delta = Math.abs( a[ i ] - b[ i ] );

		max = Number.isNaN( delta ) ? Infinity : Math.max( max, delta );
		sum += delta;

	}

	return { max, mean: sum / ( a.length * 0.75 ) };

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Display', () => {

		QUnit.module( 'ViewportTransmission', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `Transmission in a viewport that is a part of the render target shows the picture of a render target of that size (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const checker = createChecker();
					const backdropGeometry = new PlaneGeometry( 12, 12 );
					const backdropMaterial = new MeshBasicMaterial( { map: checker } );
					const geometry = new SphereGeometry( 1, 48, 24 );
					const material = new MeshPhysicalMaterial( { color: 0xffffff, roughness: 0.1, metalness: 0, transmission: 1, thickness: 1, ior: 1.5 } );
					const light = new DirectionalLight( 0xffffff, 2 );
					light.position.set( 2, 3, 4 );

					const backdrop = new Mesh( backdropGeometry, backdropMaterial );
					backdrop.position.z = - 3;

					const scene = new Scene();
					scene.add( backdrop, new Mesh( geometry, material ), light );

					const camera = new PerspectiveCamera( 40, 1, 0.1, 30 );
					camera.position.set( 0, 0, 3.2 );
					camera.lookAt( 0, 0, 0 );

					try {

						const expected = await draw( renderer, scene, camera, SIZE, SIZE );

						assert.true( expected.some( ( value, i ) => i % 4 !== 3 && value > 0.1 ), 'The picture of the render target is not empty' );

						for ( const placement of PLACEMENTS ) {

							const actual = await draw( renderer, scene, camera, placement.width, placement.height, placement );
							const result = compare( expected, actual );

							assert.true( result.mean < 1e-3 && result.max < 0.05, `${ placement.name }: the largest difference to the picture of a ${ SIZE } x ${ SIZE } render target is ${ result.max.toFixed( 4 ) }, the mean ${ result.mean.toExponential( 2 ) }` );

						}

					} finally {

						checker.dispose();
						backdropGeometry.dispose();
						backdropMaterial.dispose();
						geometry.dispose();
						material.dispose();

					}

				} );

			}

		} );

	} );

} );
