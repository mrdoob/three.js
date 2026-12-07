import {
	Color, DataTexture, DirectionalLight, FloatType, Mesh, MeshLambertMaterial, OrthographicCamera, PlaneGeometry, RenderTarget,
	RepeatWrapping, Scene
} from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 8;

// A normal map of one texel, the tangent space normal ( 0.498, 0.498, 0.710 ) leans to the tangent and to the bitangent
const TEXEL = [ 191, 191, 218, 255 ];
const NORMAL = TEXEL.slice( 0, 3 ).map( ( value ) => value / 255 * 2 - 1 );

// The direction to the light in view space, the camera looks along - z
const LIGHT = [ 1, 1, 2 ];

// A normal map of one texel with a texture transform
function createNormalMap( rotation, repeat ) {

	const normalMap = new DataTexture( new Uint8Array( TEXEL ), 1, 1 );
	normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
	normalMap.center.set( 0.5, 0.5 );
	normalMap.rotation = rotation;
	normalMap.repeat.set( ...repeat );
	normalMap.needsUpdate = true;

	return normalMap;

}

// The shading of a plane which faces the camera, lit by a directional light, the normal map is one texel
async function shadePlane( renderer, rotation, repeat ) {

	const geometry = new PlaneGeometry( 2, 2 );

	const normalMap = createNormalMap( rotation, repeat );

	const material = new MeshLambertMaterial( { color: 0xffffff, normalMap } );

	const light = new DirectionalLight( 0xffffff, Math.PI );
	light.position.set( ...LIGHT );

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

		const pixel = await renderer.readRenderTargetPixelsAsync( target, SIZE / 2, SIZE / 2, 1, 1 );

		return pixel[ 0 ];

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );

		target.dispose();
		material.dispose();
		geometry.dispose();
		normalMap.dispose();

	}

}

// The shading of planes which face the camera side by side, each one with its own normal map, all rendered in one frame
async function shadePlanes( renderer, cases ) {

	const geometry = new PlaneGeometry( 2, 2 );

	const light = new DirectionalLight( 0xffffff, Math.PI );
	light.position.set( ...LIGHT );

	const scene = new Scene();
	scene.add( light );

	const materials = cases.map( ( { rotation, repeat }, i ) => {

		const material = new MeshLambertMaterial( { color: 0xffffff, normalMap: createNormalMap( rotation, repeat ) } );

		const mesh = new Mesh( geometry, material );
		mesh.position.x = i * 2;
		scene.add( mesh );

		return material;

	} );

	const camera = new OrthographicCamera( - 1, cases.length * 2 - 1, 1, - 1, 0.1, 10 );
	camera.position.set( 0, 0, 2 );

	const target = new RenderTarget( SIZE * cases.length, SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, SIZE / 2, SIZE * cases.length, 1 );

		return cases.map( ( _, i ) => pixels[ ( i * SIZE + SIZE / 2 ) * 4 ] );

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );

		target.dispose();
		geometry.dispose();

		for ( const material of materials ) {

			material.normalMap.dispose();
			material.dispose();

		}

	}

}

// The Lambert shading of a unit white surface which leans to the given tangent space: the normal of the texel is
// expressed by the tangent ( the direction in which the u of the map increases ) and the bitangent ( the one of v ) of the
// transformed map, both scaled by the same factor so that the longer one has length 1. The plane faces the camera and
// its u and v run along x and y, so before the texture transform the tangent is x and the bitangent is y.
function expectedShading( rotation, repeat ) {

	const cos = Math.cos( rotation ), sin = Math.sin( rotation );

	// the linear part of the uv transform of the texture: u' = rx * ( cos * u + sin * v ), v' = ry * ( - sin * u + cos * v )
	const tangent = [ repeat[ 0 ] * cos, repeat[ 0 ] * sin ];
	const bitangent = [ - repeat[ 1 ] * sin, repeat[ 1 ] * cos ];

	const scale = 1 / Math.max( Math.hypot( ...tangent ), Math.hypot( ...bitangent ) );

	const normal = [
		( tangent[ 0 ] * NORMAL[ 0 ] + bitangent[ 0 ] * NORMAL[ 1 ] ) * scale,
		( tangent[ 1 ] * NORMAL[ 0 ] + bitangent[ 1 ] * NORMAL[ 1 ] ) * scale,
		NORMAL[ 2 ]
	];

	const dot = ( a, b ) => a[ 0 ] * b[ 0 ] + a[ 1 ] * b[ 1 ] + a[ 2 ] * b[ 2 ];

	// the light intensity of Math.PI cancels the 1 / PI of the Lambert BRDF
	return Math.max( 0, dot( normal, LIGHT ) / Math.sqrt( dot( normal, normal ) * dot( LIGHT, LIGHT ) ) );

}

const CASES = [
	{ description: 'no transform', rotation: 0, repeat: [ 1, 1 ] },
	{ description: 'rotation of a quarter turn', rotation: Math.PI / 2, repeat: [ 1, 1 ] },
	{ description: 'rotation of a half turn', rotation: Math.PI, repeat: [ 1, 1 ] },
	{ description: 'repeat 4 x 1', rotation: 0, repeat: [ 4, 1 ] }
];

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Display', () => {

		QUnit.module( 'NormalMapNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// Without tangents WebGLRenderer derives the tangent space from the uv of the normal map, which includes the
				// texture transform ( getTangentFrame( - vViewPosition, normal, vNormalMapUv ) ), so a rotated map rotates its tangent space.

				QUnit.test( `tangent space of a normal map without tangents follows the texture transform (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					for ( const { description, rotation, repeat } of CASES ) {

						const expected = expectedShading( rotation, repeat );
						const value = await shadePlane( renderer, rotation, repeat );

						assert.true( Math.abs( value - expected ) < 2e-3, `${ description }: shading ${ value.toFixed( 4 ) }, expected ${ expected.toFixed( 4 ) }` );

					}

				} );

				// The tangent space of a map is part of the shader of its material, the transform of the map is a uniform which the
				// materials share by their normal map property: it has to be the transform of the material that is drawn.

				QUnit.test( `materials with different texture transforms of their normal maps are shaded by their own transform in one frame (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const cases = [ CASES[ 0 ], CASES[ 1 ], CASES[ 3 ] ];

					// every material is drawn after each of the others
					for ( const order of [ cases, cases.slice().reverse() ] ) {

						const values = await shadePlanes( renderer, order );

						order.forEach( ( { description, rotation, repeat }, i ) => {

							const expected = expectedShading( rotation, repeat );

							assert.true( Math.abs( values[ i ] - expected ) < 2e-3, `${ description }: shading ${ values[ i ].toFixed( 4 ) }, expected ${ expected.toFixed( 4 ) }` );

						} );

					}

				} );

			}

		} );

	} );

} );
