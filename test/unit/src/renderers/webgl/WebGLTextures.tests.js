import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { VideoTexture } from '../../../../../src/textures/VideoTexture.js';
import { RepeatWrapping } from '../../../../../src/constants.js';

// Creates a renderer with a plane that covers the whole canvas. The returned render()
// function draws the plane with the given map and returns the color of the center pixel.

function createFixture( map ) {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setPixelRatio( 1 );
	renderer.setSize( 4, 4, false );

	const material = new MeshBasicMaterial( { map: map } );

	const scene = new Scene();
	scene.add( new Mesh( new PlaneGeometry( 8, 8 ), material ) );

	const camera = new PerspectiveCamera();
	camera.position.z = 3;

	const pixel = new Uint8Array( 4 );

	function render( map ) {

		material.map = map;
		renderer.render( scene, camera );

		context.readPixels( 2, 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

		return Array.from( pixel );

	}

	return { renderer, context, render };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLTextures', () => {

			QUnit.test( 'a texture whose source is replaced after its first use uses a new WebGLTexture', ( assert ) => {

				const texture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
				texture.needsUpdate = true;

				const fixture = createFixture( texture );

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, context, render } = fixture;

				assert.deepEqual( render( texture ), [ 255, 255, 255, 255 ], 'The texture shows its original source.' );
				assert.strictEqual( renderer.info.memory.textures, 1, 'The renderer has created one WebGLTexture.' );

				// copy() replaces the source with the one of a texture that has a different size

				const replacement = new DataTexture( new Uint8Array( [ 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255 ] ), 2, 2 );

				texture.copy( replacement );

				context.getError();

				assert.deepEqual( render( texture ), [ 0, 0, 0, 255 ], 'The texture shows the replaced source.' );
				assert.strictEqual( context.getError(), context.NO_ERROR, 'The upload does not cause a GL error.' );
				assert.strictEqual( renderer.info.memory.textures, 1, 'The WebGLTexture of the original source is released.' );

				let error = null;

				try {

					texture.dispose();

				} catch ( e ) {

					error = e;

				}

				assert.strictEqual( error, null, 'Disposing the texture does not throw.' );
				assert.strictEqual( renderer.info.memory.textures, 0, 'No WebGLTexture is left after the texture is disposed.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'textures that share a source but not their WebGLTexture are all uploaded', ( assert ) => {

				const data = new Uint8Array( [ 255, 255, 255, 255 ] );

				const texture1 = new DataTexture( data, 1, 1 );
				texture1.needsUpdate = true;

				// the clone shares the source but has a different wrap mode and thus its own WebGLTexture

				const texture2 = texture1.clone();
				texture2.wrapS = RepeatWrapping;

				const fixture = createFixture( texture1 );

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, render } = fixture;

				assert.strictEqual( texture1.source, texture2.source, 'The textures share their source.' );
				assert.deepEqual( render( texture1 ), [ 255, 255, 255, 255 ], 'The first texture shows the data.' );
				assert.deepEqual( render( texture2 ), [ 255, 255, 255, 255 ], 'The second texture shows the data.' );
				assert.strictEqual( renderer.info.memory.textures, 2, 'Each texture has its own WebGLTexture.' );

				// change the shared data and flag both textures before they are rendered again

				data.set( [ 0, 0, 0, 255 ] );

				texture1.needsUpdate = true;
				texture2.needsUpdate = true;

				assert.deepEqual( render( texture1 ), [ 0, 0, 0, 255 ], 'The first texture shows the changed data.' );
				assert.deepEqual( render( texture2 ), [ 0, 0, 0, 255 ], 'The second texture shows the changed data.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

			QUnit.test( 'a disposed video texture requests video frames again when it is used', ( assert ) => {

				const fixture = createFixture( null );

				if ( fixture === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const { renderer, render } = fixture;

				// a video that keeps track of the video frame callbacks that are requested

				const requested = new Set();
				let id = 0;

				const video = {

					requestVideoFrameCallback() {

						requested.add( ++ id );

						return id;

					},

					cancelVideoFrameCallback( id ) {

						requested.delete( id );

					}

				};

				const texture = new VideoTexture( video );

				render( texture );
				assert.strictEqual( requested.size, 1, 'The texture requests video frames.' );

				texture.dispose();
				assert.strictEqual( requested.size, 0, 'Disposing the texture cancels the request.' );

				render( texture );
				assert.strictEqual( requested.size, 1, 'Rendering the texture again requests video frames again.' );

				texture.dispose();
				assert.strictEqual( requested.size, 0, 'Disposing the texture cancels the request again.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
