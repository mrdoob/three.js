import {
	DataTexture, FloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, NearestFilter, OrthographicCamera,
	PlaneGeometry, RenderTarget, Scene
} from '../../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../../../nodes/tsl/gpu-test-utils.js';

const TEXTURE_SIZE = 64;
const TARGET_SIZE = 4;

// A texture of 64 x 64 texels, only the texels ( 16 i + 8, 16 j + 8 ) are white, the others are black. It is drawn to a
// target of 4 x 4 pixels, so 16 x 16 texels fall on each pixel ( level of detail 4 ) and the mip level 4 is 4 x 4 texels
// with the value 1 / 256 each. The texture offset moves every sample to 3 / 4 of the width of the white texel, a sample
// of the base level is 1 for NearestFilter and 3 / 4 * 3 / 4 = 0.5625 for LinearFilter ( the neighbors are black ).
const OFFSET = 0.75 / TEXTURE_SIZE;

function createMap( minFilter, magFilter ) {

	const data = new Uint8Array( TEXTURE_SIZE * TEXTURE_SIZE * 4 );

	for ( let y = 0; y < TEXTURE_SIZE; y ++ ) {

		for ( let x = 0; x < TEXTURE_SIZE; x ++ ) {

			const index = ( y * TEXTURE_SIZE + x ) * 4;
			const value = x % 16 === 8 && y % 16 === 8 ? 255 : 0;

			data[ index ] = data[ index + 1 ] = data[ index + 2 ] = value;
			data[ index + 3 ] = 255;

		}

	}

	const map = new DataTexture( data, TEXTURE_SIZE, TEXTURE_SIZE );
	map.minFilter = minFilter;
	map.magFilter = magFilter;
	map.generateMipmaps = true;
	map.offset.set( OFFSET, OFFSET );
	map.needsUpdate = true;

	return map;

}

// The red channel of the 16 pixels of the target
async function drawMap( renderer, map ) {

	const geometry = new PlaneGeometry( 2, 2 );
	const material = new MeshBasicMaterial( { map } );

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ) );

	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
	camera.position.set( 0, 0, 2 );

	const target = new RenderTarget( TARGET_SIZE, TARGET_SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();

	try {

		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, TARGET_SIZE, TARGET_SIZE );

		return Array.from( { length: TARGET_SIZE * TARGET_SIZE }, ( _, index ) => pixels[ index * 4 ] );

	} finally {

		renderer.setRenderTarget( previousTarget );

		target.dispose();
		material.dispose();
		geometry.dispose();
		map.dispose();

	}

}

const CASES = [
	{ description: 'min NearestFilter, mag NearestFilter', minFilter: NearestFilter, magFilter: NearestFilter, expected: 1 },
	{ description: 'min LinearFilter, mag NearestFilter', minFilter: LinearFilter, magFilter: NearestFilter, expected: 0.5625 },
	{ description: 'min LinearFilter, mag LinearFilter', minFilter: LinearFilter, magFilter: LinearFilter, expected: 0.5625 },
	{ description: 'min NearestFilter, mag LinearFilter', minFilter: NearestFilter, magFilter: LinearFilter, expected: 1 },
	{ description: 'min LinearMipmapLinearFilter, mag LinearFilter ( the mipmaps are used )', minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, expected: 1 / 256, tolerance: 0.02 }
];

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'Utils', () => {

			QUnit.module( 'WebGPUTextureUtils', () => {

				for ( const backend of [ 'webgpu', 'webgl' ] ) {

					// The texture has mipmaps ( generateMipmaps ). Like WebGL, only a mipmap min filter uses them, NearestFilter and
					// LinearFilter sample the base level and keep their own filter ( the mag filter is not used instead ).

					QUnit.test( `a min filter without mipmaps samples the base level (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null || ( backend === 'webgpu' && renderer.backend.isWebGPUBackend !== true ) ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						for ( const { description, minFilter, magFilter, expected, tolerance = 0.01 } of CASES ) {

							const values = await drawMap( renderer, createMap( minFilter, magFilter ) );
							const error = Math.max( ...values.map( ( value ) => Math.abs( value - expected ) ) );

							assert.true( error < tolerance, `${ description }: ${ Math.min( ...values ).toFixed( 4 ) } to ${ Math.max( ...values ).toFixed( 4 ) }, expected ${ expected.toFixed( 4 ) }` );

						}

					} );

				}

			} );

		} );

	} );

} );
