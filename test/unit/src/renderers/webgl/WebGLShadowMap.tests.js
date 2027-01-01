import { assert, describe, test } from 'vitest';

import {
	BoxGeometry,
	DataTexture,
	DirectionalLight,
	Mesh,
	MeshDepthMaterial,
	MeshDistanceMaterial,
	MeshStandardMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	Scene,
	WebGLRenderer
} from '../../../../../src/Three.js';

const SIZE = 128;

function createTexture() {

	const texture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
	texture.needsUpdate = true;

	return texture;

}

// Renders the given casters above a floor. Returns the pixels and the sources of the depth/distance shaders.

function renderShadows( light, casters ) {

	const canvas = document.createElement( 'canvas' );
	const gl = canvas.getContext( 'webgl2', { antialias: false } );

	const shadowShaders = [];
	const shaderSource = gl.shaderSource;

	gl.shaderSource = function ( shader, source ) {

		if ( /#define SHADER_TYPE Mesh(Depth|Distance)Material/.test( source ) ) shadowShaders.push( source );

		shaderSource.call( gl, shader, source );

	};

	const renderer = new WebGLRenderer( { canvas, context: gl } );
	renderer.setSize( SIZE, SIZE, false );
	renderer.shadowMap.enabled = true;

	const scene = new Scene();

	const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
	camera.position.set( 0, 5, 6 );
	camera.lookAt( 0, 0, 0 );

	light.position.set( 1, 4, 2 );
	light.castShadow = true;
	scene.add( light );

	const floor = new Mesh( new PlaneGeometry( 10, 10 ), new MeshStandardMaterial() );
	floor.rotation.x = - Math.PI / 2;
	floor.position.y = - 1;
	floor.receiveShadow = true;
	scene.add( floor );

	for ( const caster of casters ) {

		caster.castShadow = true;
		scene.add( caster );

	}

	renderer.render( scene, camera );

	const pixels = new Uint8Array( SIZE * SIZE * 4 );
	gl.readPixels( 0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, pixels );

	renderer.dispose();
	renderer.forceContextLoss();

	return { pixels, shadowShaders };

}

function createCaster( x, parameters ) {

	const caster = new Mesh( new BoxGeometry( 0.8, 0.8, 0.8 ), new MeshStandardMaterial( parameters ) );
	caster.position.x = x;

	return caster;

}

const lights = {
	DirectionalLight: () => new DirectionalLight( 0xffffff, 3 ),
	PointLight: () => new PointLight( 0xffffff, 60 )
};

describe( 'Renderers', () => {

	describe( 'WebGL', () => {

		describe( 'WebGLShadowMap', () => {

			for ( const [ name, createLight ] of Object.entries( lights ) ) {

				test( `${ name }: unused textures do not affect the shared shadow material`, () => {

					const texture = createTexture();

					const { shadowShaders } = renderShadows( createLight(), [
						createCaster( - 1, { map: texture, alphaMap: texture, displacementMap: texture, displacementScale: 0 } ),
						createCaster( 1 )
					] );

					assert.isNotEmpty( shadowShaders, 'shadow shaders are compiled' );

					for ( const source of shadowShaders ) {

						assert.notMatch( source, /#define USE_(MAP|ALPHAMAP|DISPLACEMENTMAP)\b/ );

					}

				} );

				test( `${ name }: displacementBias is applied independently of the render order`, () => {

					const createCasters = () => [
						createCaster( - 1 ),
						createCaster( 1, { displacementMap: createTexture(), displacementScale: 0, displacementBias: 0.3 } )
					];

					const a = renderShadows( createLight(), createCasters() );
					const b = renderShadows( createLight(), createCasters().reverse() );

					let differences = 0;

					for ( let i = 0; i < a.pixels.length; i ++ ) {

						if ( a.pixels[ i ] !== b.pixels[ i ] ) differences ++;

					}

					assert.strictEqual( differences, 0, 'shadows are identical' );

				} );

				test( `${ name }: custom shadow materials receive the textures`, () => {

					const texture = createTexture();
					const caster = createCaster( 0, { map: texture, alphaMap: texture } );

					caster.customDepthMaterial = new MeshDepthMaterial();
					caster.customDistanceMaterial = new MeshDistanceMaterial();

					const light = createLight();
					renderShadows( light, [ caster ] );

					const material = light.isPointLight ? caster.customDistanceMaterial : caster.customDepthMaterial;

					assert.strictEqual( material.map, texture );
					assert.strictEqual( material.alphaMap, texture );

				} );

			}

		} );

	} );

} );
