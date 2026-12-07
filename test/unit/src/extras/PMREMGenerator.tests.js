import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { PMREMGenerator } from '../../../../src/extras/PMREMGenerator.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { SphereGeometry } from '../../../../src/geometries/SphereGeometry.js';
import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';
import { CubeTexture } from '../../../../src/textures/CubeTexture.js';
import { DataTexture } from '../../../../src/textures/DataTexture.js';
import { EquirectangularReflectionMapping, FloatType, RGBAFormat } from '../../../../src/constants.js';

// Creates a renderer and a PMREM generator that records the materials it renders with. Returns null if WebGL2
// is not available.

function createFixture() {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setPixelRatio( 1 );
	renderer.setSize( 8, 8, false );

	// the generator draws a box mesh with the material of each of its passes

	const materials = new Set();

	const render = renderer.render;

	renderer.render = function ( scene, camera ) {

		if ( scene.isMesh ) materials.add( scene.material );

		return render.call( this, scene, camera );

	};

	const generator = new PMREMGenerator( renderer );

	// a metal sphere that reflects the PMREM, read at its center. Without an environment it is black.

	const material = new MeshStandardMaterial( { metalness: 1, roughness: 0.4 } );

	const scene = new Scene();
	scene.add( new Mesh( new SphereGeometry( 1, 16, 8 ), material ) );

	const camera = new PerspectiveCamera( 50, 1, 0.1, 10 );
	camera.position.z = 3;

	const pixel = new Uint8Array( 4 );

	function shade( target ) {

		material.envMap = target.texture;
		renderer.render( scene, camera );
		context.readPixels( 4, 4, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

		return Array.from( pixel );

	}

	return { renderer, generator, materials, shade };

}

function createEquirectangular() {

	const data = new Float32Array( 8 * 4 * 4 );

	for ( let y = 0; y < 4; y ++ ) {

		for ( let x = 0; x < 8; x ++ ) {

			data.set( [ x / 7, y / 3, 0.5, 1 ], ( y * 8 + x ) * 4 );

		}

	}

	const texture = new DataTexture( data, 8, 4, RGBAFormat, FloatType );
	texture.mapping = EquirectangularReflectionMapping;
	texture.needsUpdate = true;

	return texture;

}

function createCubemap() {

	const colors = [[ 255, 0, 0 ], [ 0, 255, 0 ], [ 0, 0, 255 ], [ 255, 255, 0 ], [ 0, 255, 255 ], [ 255, 0, 255 ]];

	const faces = colors.map( ( [ r, g, b ] ) => {

		const face = new DataTexture( new Uint8Array( 4 * 4 * 4 ).map( ( _, i ) => [ r, g, b, 255 ][ i % 4 ] ), 4, 4 );
		face.needsUpdate = true;

		return face;

	} );

	const cube = new CubeTexture( faces );
	cube.needsUpdate = true;

	return cube;

}

export default QUnit.module( 'Extras', () => {

	QUnit.module( 'PMREMGenerator', () => {

		// A generator lives as long as its renderer (WebGLEnvironments keeps one) or as long as the application
		// keeps it, which is what the examples do. It must not keep the last texture it converted alive.

		QUnit.test( 'fromEquirectangular() does not keep the source texture', ( assert ) => {

			const fixture = createFixture();

			if ( fixture === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const { renderer, generator, materials } = fixture;

			const texture = createEquirectangular();
			const target = generator.fromEquirectangular( texture );

			assert.ok( target.texture.isPMREMTexture, 'A PMREM is generated.' );

			const conversion = Array.from( materials ).filter( ( material ) => material.uniforms.envMap !== undefined );

			assert.ok( conversion.length > 0, 'The generator drew with materials that have an envMap uniform.' );

			for ( const material of conversion ) {

				assert.notStrictEqual( material.uniforms.envMap.value, texture, 'The material "' + material.name + '" does not keep the equirectangular texture.' );

			}

			target.dispose();
			generator.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'fromCubemap() does not keep the source texture', ( assert ) => {

			const fixture = createFixture();

			if ( fixture === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const { renderer, generator, materials } = fixture;

			const texture = createCubemap();
			const target = generator.fromCubemap( texture );

			assert.ok( target.texture.isPMREMTexture, 'A PMREM is generated.' );

			const conversion = Array.from( materials ).filter( ( material ) => material.uniforms.envMap !== undefined );

			assert.ok( conversion.length > 0, 'The generator drew with materials that have an envMap uniform.' );

			for ( const material of conversion ) {

				assert.notStrictEqual( material.uniforms.envMap.value, texture, 'The material "' + material.name + '" does not keep the cube texture.' );

			}

			target.dispose();
			generator.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'the PMREMs of both kinds of sources are generated after the source was released', ( assert ) => {

			const fixture = createFixture();

			if ( fixture === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const { renderer, generator, shade } = fixture;

			const cube = generator.fromCubemap( createCubemap() );
			const equirectangular = generator.fromEquirectangular( createEquirectangular() );

			const cubePixel = shade( cube );
			const equirectangularPixel = shade( equirectangular );

			assert.notDeepEqual( cubePixel, [ 0, 0, 0, 255 ], 'The metal sphere reflects the PMREM of the cube map.' );
			assert.notDeepEqual( equirectangularPixel, [ 0, 0, 0, 255 ], 'The metal sphere reflects the PMREM of the equirectangular texture.' );
			assert.notDeepEqual( equirectangularPixel, cubePixel, 'The two PMREMs look different.' );

			cube.dispose();
			equirectangular.dispose();
			generator.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

	} );

} );
