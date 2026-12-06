import {
	Color, DataTexture, FloatType, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene
} from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// The red channel of the center pixel of a full screen quad whose alphaMap has one uniform texel: white blended over
// black ( opacity ), or white drawn on black when it passes the alpha test.
async function drawQuad( renderer, texel, options ) {

	const map = new DataTexture( new Uint8Array( [ ...texel, ...texel, ...texel, ...texel ] ), 2, 2 );
	map.needsUpdate = true;

	const geometry = new PlaneGeometry( 2, 2 );
	const material = new MeshBasicMaterial( { color: 0xffffff, alphaMap: map, ...options } );

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ) );

	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0, 2 );
	camera.position.z = 1;

	const target = new RenderTarget( 4, 4, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const pixel = await renderer.readRenderTargetPixelsAsync( target, 2, 2, 1, 1 );

		return pixel[ 0 ];

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );

		target.dispose();
		material.dispose();
		geometry.dispose();
		map.dispose();

	}

}

// [ description, texel ( r, g, b, a ), opacity ]: the green channel is the opacity, like in WebGLRenderer
const TEXELS = [
	[ 'red only', [ 255, 0, 0, 255 ], 0 ],
	[ 'green only, alpha channel 0', [ 0, 255, 0, 0 ], 1 ],
	[ 'blue only', [ 0, 0, 255, 255 ], 0 ],
	[ 'mixed', [ 64, 192, 32, 128 ], 192 / 255 ]
];

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'MaterialNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// Material.alphaMap documents the green channel of RGB and RGBA textures as the opacity, which is what
				// WebGLRenderer samples ( diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g )

				QUnit.test( `alphaMap: the green channel is the opacity (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					for ( const [ description, texel, opacity ] of TEXELS ) {

						const value = await drawQuad( renderer, texel, { transparent: true } );

						assert.true( Math.abs( value - opacity ) < 0.01, `${ description }: blended with opacity ${ value.toFixed( 3 ) }, expected ${ opacity.toFixed( 3 ) }` );

					}

				} );

				QUnit.test( `alphaMap: the green channel decides the alpha test (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					for ( const [ description, texel, opacity ] of TEXELS ) {

						const value = await drawQuad( renderer, texel, { alphaTest: 0.5 } );
						const expected = opacity > 0.5 ? 1 : 0;

						assert.true( Math.abs( value - expected ) < 0.01, `${ description }: ${ value > 0.5 ? 'drawn' : 'discarded' }, expected ${ expected === 1 ? 'drawn' : 'discarded' }` );

					}

				} );

			}

		} );

	} );

} );
