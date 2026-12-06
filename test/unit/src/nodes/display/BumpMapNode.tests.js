import {
	BufferAttribute, Color, DataTexture, DirectionalLight, FloatType, LinearFilter, Mesh, MeshStandardMaterial, OrthographicCamera,
	PlaneGeometry, RenderTarget, RepeatWrapping, Scene
} from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 32;

// A smooth height pattern, one period over 16 x 16 texels
function createBumpTexture( channel ) {

	const data = new Uint8Array( 16 * 16 * 4 );

	for ( let y = 0; y < 16; y ++ ) {

		for ( let x = 0; x < 16; x ++ ) {

			const height = Math.round( 128 + 127 * Math.sin( x / 16 * Math.PI * 2 ) * Math.cos( y / 16 * Math.PI * 2 ) );

			data.set( [ height, height, height, 255 ], ( y * 16 + x ) * 4 );

		}

	}

	const texture = new DataTexture( data, 16, 16 );
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.minFilter = texture.magFilter = LinearFilter;
	texture.channel = channel;
	texture.needsUpdate = true;

	return texture;

}

// A plane with the uv coordinates 0 .. 1, and a second uv set that is a scaled and shifted copy of them.
// bumpUvSet 'uv1': the shifted coordinates are the second uv set; 'uv': they replace the first one.
function createPlane( bumpUvSet ) {

	const geometry = new PlaneGeometry( 2, 2 );
	const uv = geometry.getAttribute( 'uv' );
	const shifted = new Float32Array( uv.array.length );

	for ( let i = 0; i < uv.count; i ++ ) {

		shifted[ i * 2 ] = uv.getX( i ) * 3 + 0.25;
		shifted[ i * 2 + 1 ] = uv.getY( i ) * 2 + 0.1;

	}

	geometry.setAttribute( bumpUvSet, new BufferAttribute( shifted, 2 ) );

	return geometry;

}

// A plane lit from the side, the bump map changes the shading
async function renderPlane( renderer, bumpUvSet, channel ) {

	const geometry = createPlane( bumpUvSet );
	const bumpMap = createBumpTexture( channel );
	const material = new MeshStandardMaterial( { color: 0xffffff, roughness: 0.6, metalness: 0, bumpMap, bumpScale: 4 } );

	const light = new DirectionalLight( 0xffffff, 3 );
	light.position.set( 1, 1, 2 );

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ), light );

	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
	camera.position.set( 0, 0, 2 );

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
		bumpMap.dispose();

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

	QUnit.module( 'Display', () => {

		QUnit.module( 'BumpMapNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// Texture.channel documents the uv channel of the texture, which is what WebGLRenderer samples
				// ( vBumpMapUv is derived from the attribute of that channel ) and what the sampling of the node library does
				// for every other map.

				QUnit.test( `the bump map is sampled with the uv channel of the texture (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					// the shifted coordinates as the second uv set, sampled with channel 1, and as the first uv set, sampled with channel 0
					const secondUvSet = await renderPlane( renderer, 'uv1', 1 );
					const firstUvSet = await renderPlane( renderer, 'uv', 0 );

					// the same plane, the same texture, the first uv set instead of the second one
					const otherUvSet = await renderPlane( renderer, 'uv1', 0 );

					assert.true( difference( otherUvSet, firstUvSet ) > 0.05, `The uv set is visible in the test scene (${ difference( otherUvSet, firstUvSet ).toFixed( 3 ) })` );

					assert.true( difference( secondUvSet, firstUvSet ) < 1e-3, `Channel 1 looks like channel 0 with the same coordinates (largest difference ${ difference( secondUvSet, firstUvSet ).toExponential( 2 ) })` );

				} );

			}

		} );

	} );

} );
