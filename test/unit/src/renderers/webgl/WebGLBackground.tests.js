import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { MeshPhysicalMaterial } from '../../../../../src/materials/MeshPhysicalMaterial.js';
import { Color } from '../../../../../src/math/Color.js';
import { CubeTexture } from '../../../../../src/textures/CubeTexture.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';

// Creates a renderer and records the materials of the 2D and the cube background. Returns null if WebGL2
// is not available.

function createFixture() {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setPixelRatio( 1 );
	renderer.setSize( 4, 4, false );

	const materials = {};

	const get = renderer.properties.get;

	renderer.properties.get = function ( object ) {

		if ( object.name === 'BackgroundMaterial' ) materials.plane = object;
		if ( object.name === 'BackgroundCubeMaterial' ) materials.box = object;

		return get( object );

	};

	const scene = new Scene();
	const camera = new PerspectiveCamera();

	const pixel = new Uint8Array( 4 );

	function render() {

		renderer.render( scene, camera );
		context.readPixels( 2, 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

		return Array.from( pixel );

	}

	return { renderer, scene, materials, render };

}

function createTexture( r, g, b ) {

	const texture = new DataTexture( new Uint8Array( [ r, g, b, 255 ] ), 1, 1 );
	texture.needsUpdate = true;

	return texture;

}

function createCubeTexture( r, g, b ) {

	const faces = [];

	for ( let i = 0; i < 6; i ++ ) faces.push( createTexture( r, g, b ) );

	const cube = new CubeTexture( faces );
	cube.needsUpdate = true;

	return cube;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLBackground', () => {

			// The background meshes belong to the renderer and are drawn with the texture of scene.background.
			// They must not keep a texture that is no longer the background alive.

			QUnit.test( 'a 2D background is released when the background is removed', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				const texture = createTexture( 255, 0, 0 );

				scene.background = texture;
				assert.deepEqual( render(), [ 255, 0, 0, 255 ], 'The texture is the background.' );
				assert.strictEqual( materials.plane.uniforms.t2D.value, texture, 'The background material draws it.' );

				scene.background = new Color( 0x0000ff );
				assert.deepEqual( render(), [ 0, 0, 255, 255 ], 'The color is the background.' );
				assert.strictEqual( materials.plane.uniforms.t2D.value, null, 'The background material does not keep the texture.' );

				scene.background = texture;
				assert.deepEqual( render(), [ 255, 0, 0, 255 ], 'The texture is the background again.' );

				scene.background = null;
				render();
				assert.strictEqual( materials.plane.uniforms.t2D.value, null, 'The background material does not keep the texture when there is no background.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'a cube background is released when the background is removed', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				const cube = createCubeTexture( 0, 255, 0 );

				scene.background = cube;
				assert.deepEqual( render(), [ 0, 255, 0, 255 ], 'The cube texture is the background.' );
				assert.strictEqual( materials.box.uniforms.envMap.value, cube, 'The background material draws it.' );

				scene.background = null;
				render();
				assert.strictEqual( materials.box.uniforms.envMap.value, null, 'The background material does not keep the cube texture.' );
				assert.strictEqual( renderer.properties.get( materials.box ).envMap, null, 'The properties of the background material do not keep it either.' );

				scene.background = cube;
				assert.deepEqual( render(), [ 0, 255, 0, 255 ], 'The cube texture is the background again.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'a background of the other kind releases the previous one', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				const texture = createTexture( 255, 0, 0 );
				const cube = createCubeTexture( 0, 255, 0 );

				scene.background = cube;
				render();

				scene.background = texture;
				assert.deepEqual( render(), [ 255, 0, 0, 255 ], 'The 2D texture is the background.' );
				assert.strictEqual( materials.box.uniforms.envMap.value, null, 'The cube background material does not keep the cube texture.' );
				assert.strictEqual( renderer.properties.get( materials.box ).envMap, null, 'Its properties do not keep it either.' );

				scene.background = cube;
				assert.deepEqual( render(), [ 0, 255, 0, 255 ], 'The cube texture is the background.' );
				assert.strictEqual( materials.plane.uniforms.t2D.value, null, 'The 2D background material does not keep the 2D texture.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			// PMREMGenerator and CubeCamera render roots of their own while an outer render is in progress, for example when
			// a material is set up that needs the environment. The transmission pass and the main pass both draw the background mesh.

			QUnit.test( 'a render of another root in the middle of a frame does not release the background of the scene', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				// a transmissive object makes the render draw the background twice, the helper renders other roots after the first time

				const transmissive = new Mesh( new BoxGeometry( 0.1, 0.1, 0.1 ), new MeshPhysicalMaterial( { transmission: 1 } ) );
				transmissive.position.set( 100, 0, 0 );
				transmissive.frustumCulled = false;
				scene.add( transmissive );

				const roots = [ new Mesh( new BoxGeometry( 0.1, 0.1, 0.1 ), new MeshBasicMaterial() ), new Scene() ];
				const camera = new PerspectiveCamera();
				let nested = 0;

				const helper = new Mesh( new BoxGeometry( 0.1, 0.1, 0.1 ), new MeshBasicMaterial() );
				helper.position.set( 100, 0, 0 );
				helper.frustumCulled = false;
				helper.onBeforeRender = () => {

					if ( nested % 2 === 0 ) for ( const root of roots ) renderer.render( root, camera );
					nested ++;

				};

				scene.add( helper );

				const cube = createCubeTexture( 0, 255, 0 );
				scene.background = cube;
				assert.deepEqual( render(), [ 0, 255, 0, 255 ], 'The cube texture is the background of the frame with the nested renders.' );
				assert.strictEqual( materials.box.uniforms.envMap.value, cube, 'The background material still draws it.' );
				assert.deepEqual( render(), [ 0, 255, 0, 255 ], 'The cube texture is the background of the next frame.' );
				assert.ok( nested >= 2, 'The other roots were rendered during the frames.' );

				const texture = createTexture( 255, 0, 0 );
				scene.background = texture;
				assert.deepEqual( render(), [ 255, 0, 0, 255 ], 'The 2D texture is the background of the frame with the nested renders.' );
				assert.strictEqual( materials.plane.uniforms.t2D.value, texture, 'The 2D background material still draws it.' );
				assert.strictEqual( materials.box.uniforms.envMap.value, null, 'The scene that changed its background released the cube texture.' );

				scene.background = null;
				render();
				assert.strictEqual( materials.plane.uniforms.t2D.value, null, 'The scene that removed its background released the 2D texture.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'a scene without a background does not release the background of another scene', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				const cube = createCubeTexture( 0, 255, 0 );
				const texture = createTexture( 255, 0, 0 );
				const other = new Scene();
				const camera = new PerspectiveCamera();

				scene.background = cube;
				render();
				renderer.render( other, camera );
				assert.strictEqual( materials.box.uniforms.envMap.value, cube, 'The cube texture stays with the scene that draws it.' );

				// the other scene takes over the cube mesh, so the first scene does not release what is drawn for the other one

				const cube2 = createCubeTexture( 0, 0, 255 );
				other.background = cube2;
				renderer.render( other, camera );
				scene.background = null;
				render();
				assert.strictEqual( materials.box.uniforms.envMap.value, cube2, 'The first scene does not release the cube texture of the other scene.' );

				other.background = null;
				renderer.render( other, camera );
				assert.strictEqual( materials.box.uniforms.envMap.value, null, 'The other scene releases it when it stops drawing it.' );

				scene.background = texture;
				render();
				renderer.render( other, camera );
				assert.strictEqual( materials.plane.uniforms.t2D.value, texture, 'The 2D texture stays with the scene that draws it.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'a background that comes back does not rebuild the background material', ( assert ) => {

				const fixture = createFixture();

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, scene, materials, render } = fixture;

				const texture = createTexture( 255, 0, 0 );
				const hud = new Scene();

				scene.background = texture;
				render();

				const version = materials.plane.version;

				// a second scene without background is rendered between the frames, like a overlay

				for ( let i = 0; i < 3; i ++ ) {

					renderer.render( hud, new PerspectiveCamera() );
					render();

				}

				assert.strictEqual( materials.plane.version, version, 'The background material is not set to needsUpdate again.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
