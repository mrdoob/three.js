import {
	BufferAttribute, Color, DataTexture, DirectionalLight, FloatType, LinearFilter, Mesh, MeshLambertMaterial, MeshPhysicalMaterial,
	OrthographicCamera, PerspectiveCamera, PlaneGeometry, RenderTarget, RepeatWrapping, Scene, SphereGeometry
} from '../../../../../src/Three.Core.js';
import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../../src/renderers/WebGLRenderTarget.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SIZE = 8;

// A normal map of one texel, the tangent space normal ( 0.498, 0.498, 0.710 ) leans to the tangent and to the bitangent
const TEXEL = [ 191, 191, 218, 255 ];
const NORMAL = TEXEL.slice( 0, 3 ).map( ( value ) => value / 255 * 2 - 1 );

// The direction to the light in view space, the camera looks along - z
const LIGHT = [ 1, 1, 2 ];

// A normal map of one texel with a texture transform, which is read from the given uv channel
function createNormalMap( rotation, repeat, channel ) {

	const normalMap = new DataTexture( new Uint8Array( TEXEL ), 1, 1 );
	normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
	normalMap.center.set( 0.5, 0.5 );
	normalMap.rotation = rotation;
	normalMap.repeat.set( ...repeat );
	normalMap.channel = channel;
	normalMap.needsUpdate = true;

	return normalMap;

}

// A plane which faces the camera. The uv of channel 0 run along x and y, the ones of channel 1 are turned by a quarter:
// ( u, v ) = ( v0, 1 - u0 ), so the u of channel 1 increases along y and its v along - x
function createPlane() {

	const geometry = new PlaneGeometry( 2, 2 );
	const uv = geometry.getAttribute( 'uv' );
	const uv1 = new Float32Array( uv.count * 2 );

	for ( let i = 0; i < uv.count; i ++ ) {

		uv1[ i * 2 ] = uv.getY( i );
		uv1[ i * 2 + 1 ] = 1 - uv.getX( i );

	}

	geometry.setAttribute( 'uv1', new BufferAttribute( uv1, 2 ) );

	return geometry;

}

// The shading of a plane which faces the camera, lit by a directional light, the normal map is one texel
async function shadePlane( renderer, rotation, repeat, channel ) {

	const geometry = createPlane();

	const normalMap = createNormalMap( rotation, repeat, channel );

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

	const geometry = createPlane();

	const light = new DirectionalLight( 0xffffff, Math.PI );
	light.position.set( ...LIGHT );

	const scene = new Scene();
	scene.add( light );

	const materials = cases.map( ( { rotation, repeat, channel }, i ) => {

		const material = new MeshLambertMaterial( { color: 0xffffff, normalMap: createNormalMap( rotation, repeat, channel ) } );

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

// The directions in which the u and the v of the uv channels of the plane increase, in the coordinates of the plane
const CHANNELS = [
	[[ 1, 0 ], [ 0, 1 ]],
	[[ 0, 1 ], [ - 1, 0 ]]
];

// The Lambert shading of a unit white surface which leans to the given tangent space: the normal of the texel is
// expressed by the tangent ( the direction in which the u of the map increases ) and the bitangent ( the one of v ) of the
// transformed map, both scaled by the same factor so that the longer one has length 1. The plane faces the camera, so
// before the texture transform the tangent and the bitangent are the directions of the u and the v of the uv channel.
function expectedShading( rotation, repeat, channel = 0 ) {

	const cos = Math.cos( rotation ), sin = Math.sin( rotation );
	const [ u, v ] = CHANNELS[ channel ];

	// the linear part of the uv transform of the texture: u' = rx * ( cos * u + sin * v ), v' = ry * ( - sin * u + cos * v )
	const tangent = [ repeat[ 0 ] * ( cos * u[ 0 ] + sin * v[ 0 ] ), repeat[ 0 ] * ( cos * u[ 1 ] + sin * v[ 1 ] ) ];
	const bitangent = [ repeat[ 1 ] * ( - sin * u[ 0 ] + cos * v[ 0 ] ), repeat[ 1 ] * ( - sin * u[ 1 ] + cos * v[ 1 ] ) ];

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
	{ description: 'no transform', rotation: 0, repeat: [ 1, 1 ], channel: 0 },
	{ description: 'rotation of a quarter turn', rotation: Math.PI / 2, repeat: [ 1, 1 ], channel: 0 },
	{ description: 'rotation of a half turn', rotation: Math.PI, repeat: [ 1, 1 ], channel: 0 },
	{ description: 'repeat 4 x 1', rotation: 0, repeat: [ 4, 1 ], channel: 0 },
	{ description: 'uv channel 1', rotation: 0, repeat: [ 1, 1 ], channel: 1 },
	{ description: 'uv channel 1, rotation of a quarter turn', rotation: Math.PI / 2, repeat: [ 1, 1 ], channel: 1 },
	{ description: 'uv channel 1, repeat 4 x 1', rotation: 0, repeat: [ 4, 1 ], channel: 1 }
];

const PICTURE_SIZE = 48;

// A smooth tangent space normal map which leans to all directions, sampled with a linear filter so that the pictures of the
// renderers do not differ at the borders of the texels
function createSmoothNormalMap( channel ) {

	const size = 32;
	const data = new Uint8Array( size * size * 4 );

	for ( let y = 0; y < size; y ++ ) {

		for ( let x = 0; x < size; x ++ ) {

			const a = Math.sin( x / size * Math.PI * 8 ) * 0.4;
			const b = Math.cos( y / size * Math.PI * 8 ) * 0.4;
			const c = Math.sqrt( 1 - a * a - b * b );

			data.set( [ a, b, c ].map( ( value ) => Math.round( ( value * 0.5 + 0.5 ) * 255 ) ).concat( 255 ), ( y * size + x ) * 4 );

		}

	}

	const normalMap = new DataTexture( data, size, size );
	normalMap.wrapS = normalMap.wrapT = RepeatWrapping;
	normalMap.magFilter = normalMap.minFilter = LinearFilter;
	normalMap.channel = channel;
	normalMap.needsUpdate = true;

	return normalMap;

}

// A sphere with a second uv channel which is stretched and shifted against the first one
function createSphere() {

	const geometry = new SphereGeometry( 1, 48, 24 );
	const uv = geometry.getAttribute( 'uv' );
	const uv1 = new Float32Array( uv.count * 2 );

	for ( let i = 0; i < uv.count; i ++ ) {

		uv1[ i * 2 ] = uv.getX( i ) * 2 + 0.2;
		uv1[ i * 2 + 1 ] = uv.getY( i ) * 1.5 + 0.1;

	}

	geometry.setAttribute( 'uv1', new BufferAttribute( uv1, 2 ) );

	return geometry;

}

// WebGLRenderer ( the GLSL shader chunks ) is the reference implementation of the tangent space
function renderPictureGL( scene, camera ) {

	let renderer = null;

	try {

		renderer = new WebGLRenderer( { antialias: false } );

	} catch ( error ) {

		return null;

	}

	const target = new WebGLRenderTarget( PICTURE_SIZE, PICTURE_SIZE, { type: FloatType } );
	const pixels = new Float32Array( PICTURE_SIZE * PICTURE_SIZE * 4 );

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );
		renderer.render( scene, camera );
		renderer.readRenderTargetPixels( target, 0, 0, PICTURE_SIZE, PICTURE_SIZE, pixels );

	} finally {

		target.dispose();
		renderer.dispose();
		renderer.forceContextLoss();

	}

	return pixels;

}

async function renderPicture( renderer, scene, camera ) {

	const target = new RenderTarget( PICTURE_SIZE, PICTURE_SIZE, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const data = Float32Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, PICTURE_SIZE, PICTURE_SIZE ) );

		if ( renderer.backend.isWebGPUBackend !== true ) return data;

		// WebGPU stores the rows of a texture top-down, WebGL bottom-up

		const rows = new Float32Array( data.length );

		for ( let y = 0; y < PICTURE_SIZE; y ++ ) rows.set( data.subarray( y * PICTURE_SIZE * 4, ( y + 1 ) * PICTURE_SIZE * 4 ), ( PICTURE_SIZE - 1 - y ) * PICTURE_SIZE * 4 );

		return rows;

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );
		target.dispose();

	}

}

// The largest and the mean difference of the colors ( the alpha channel is irrelevant ) of two pictures, and the peak of the first one
function compare( a, b ) {

	let max = 0, sum = 0, peak = 0;

	for ( let i = 0; i < a.length; i ++ ) {

		if ( i % 4 === 3 ) continue;

		const delta = Math.abs( a[ i ] - b[ i ] );

		max = Number.isNaN( delta ) ? Infinity : Math.max( max, delta );
		sum += delta;
		peak = Math.max( peak, a[ i ] );

	}

	return { max, mean: sum / ( a.length * 0.75 ), peak };

}

const ANISOTROPY = { metalness: 0.6, roughness: 0.4, anisotropy: 0.8, anisotropyRotation: 0.5 };

// The materials of the pictures: the uv channel of the normal map ( normalMap ) and of the clearcoat normal map ( clearcoatNormalMap ),
// and whether the geometry has tangents
const FRAMES = {
	'normal map on uv channel 1': { normalMap: 1 },
	'clearcoat normal map on uv channel 1': { clearcoat: 1, clearcoatRoughness: 0.2, clearcoatNormalMap: 1 },
	'anisotropy with a normal map': { ...ANISOTROPY, normalMap: 0 },
	'anisotropy with a normal map on uv channel 1': { ...ANISOTROPY, normalMap: 1 },
	'anisotropy with a normal map on uv channel 1 and tangents': { ...ANISOTROPY, normalMap: 1, tangents: true }
};

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Display', () => {

		QUnit.module( 'NormalMapNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// Without tangents WebGLRenderer derives the tangent space from the uv of the normal map, which includes the
				// uv channel and the texture transform ( getTangentFrame( - vViewPosition, normal, vNormalMapUv ) ), so a rotated map
				// rotates its tangent space and a map on the second uv channel gets the tangent space of that channel.

				QUnit.test( `tangent space of a normal map without tangents follows the uv channel and the texture transform (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					for ( const { description, rotation, repeat, channel } of CASES ) {

						const expected = expectedShading( rotation, repeat, channel );
						const value = await shadePlane( renderer, rotation, repeat, channel );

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

					const cases = [ CASES[ 0 ], CASES[ 1 ], CASES[ 3 ], CASES[ 4 ], CASES[ 6 ] ];

					// every material is drawn after each of the others
					for ( const order of [ cases, cases.slice().reverse() ] ) {

						const values = await shadePlanes( renderer, order );

						order.forEach( ( { description, rotation, repeat, channel }, i ) => {

							const expected = expectedShading( rotation, repeat, channel );

							assert.true( Math.abs( values[ i ] - expected ) < 2e-3, `${ description }: shading ${ values[ i ].toFixed( 4 ) }, expected ${ expected.toFixed( 4 ) }` );

						} );

					}

				} );


				// WebGLRenderer derives one tangent space from the uv of the normal map ( else of the clearcoat normal map, else of the first
				// channel ) and uses it for the normal map, the clearcoat normal map and the anisotropy, so the same MeshPhysicalMaterial has to
				// look the same in both renderers. A tangent space of the node material that differs shows up as a difference of the pictures.

				for ( const name of Object.keys( FRAMES ) ) {

					QUnit.test( `${ name } matches WebGLRenderer (${ backend })`, async ( assert ) => {

						const renderer = await getSharedRenderer( backend );

						if ( renderer === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const { tangents = false, normalMap, clearcoatNormalMap, ...parameters } = FRAMES[ name ];

						const geometry = createSphere();

						if ( tangents === true ) geometry.computeTangents();

						const material = new MeshPhysicalMaterial( { color: 0xcc8844, ...parameters } );

						if ( normalMap !== undefined ) material.normalMap = createSmoothNormalMap( normalMap );
						if ( clearcoatNormalMap !== undefined ) material.clearcoatNormalMap = createSmoothNormalMap( clearcoatNormalMap );

						const light = new DirectionalLight( 0xffffff, 3 );
						light.position.set( 1, 1, 1 );

						const scene = new Scene();
						scene.add( new Mesh( geometry, material ), light );

						const camera = new PerspectiveCamera( 40, 1, 0.1, 30 );
						camera.position.set( 0, 0, 3.2 );
						camera.lookAt( 0, 0, 0 );

						try {

							const expected = renderPictureGL( scene, camera );

							if ( expected === null ) {

								assert.ok( true, 'SKIPPED: WebGLRenderer is not available in this environment.' );
								return;

							}

							const actual = await renderPicture( renderer, scene, camera );
							const result = compare( expected, actual );

							assert.true( result.peak > 0.1, `The reference picture is not empty (peak ${ result.peak.toFixed( 3 ) })` );
							assert.true( result.mean < 1e-3, `Mean difference ${ result.mean.toExponential( 2 ) }` );
							assert.true( result.max < 0.2 * result.peak, `Largest difference ${ result.max.toFixed( 4 ) }, the peak of the picture is ${ result.peak.toFixed( 3 ) }` );

						} finally {

							if ( material.normalMap !== null ) material.normalMap.dispose();
							if ( material.clearcoatNormalMap !== null ) material.clearcoatNormalMap.dispose();

							material.dispose();
							geometry.dispose();

						}

					} );

				}

			}

		} );

	} );

} );
