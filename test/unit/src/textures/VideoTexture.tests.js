import { VideoTexture } from '../../../../src/textures/VideoTexture.js';
import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';

import { Texture } from '../../../../src/textures/Texture.js';

// A video that keeps the callbacks registered with requestVideoFrameCallback().
// present() calls them like the browser does when it presents a new video frame.

function createVideo() {

	const callbacks = new Map();
	let id = 0;

	return {

		callbacks,

		requestVideoFrameCallback( callback ) {

			callbacks.set( ++ id, callback );

			return id;

		},

		cancelVideoFrameCallback( id ) {

			callbacks.delete( id );

		},

		present() {

			const pending = [ ...callbacks.values() ];

			callbacks.clear();

			for ( const callback of pending ) callback();

		}

	};

}

export default QUnit.module( 'Textures', () => {

	QUnit.module( 'VideoTexture', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const videoDocumentElement = {};
			const object = new VideoTexture( videoDocumentElement );
			assert.strictEqual(
				object instanceof Texture, true,
				'VideoTexture extends from Texture'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const videoDocumentElement = {};
			const object = new VideoTexture( videoDocumentElement );
			assert.ok( object, 'Can instantiate a VideoTexture.' );

		} );

		// PUBLIC STUFF
		QUnit.test( 'isVideoTexture', ( assert ) => {

			const videoDocumentElement = {};
			const object = new VideoTexture( videoDocumentElement );
			assert.ok(
				object.isVideoTexture,
				'VideoTexture.isVideoTexture should be true'
			);

		} );

		QUnit.test( 'dispose() cancels the video frame callback', ( assert ) => {

			const video = createVideo();
			const texture = new VideoTexture( video );

			assert.strictEqual( video.callbacks.size, 1, 'The texture requests a video frame callback.' );

			video.present();
			assert.strictEqual( video.callbacks.size, 1, 'Each video frame requests the next one.' );
			assert.strictEqual( texture.version, 1, 'A video frame updates the texture.' );

			texture.dispose();
			assert.strictEqual( video.callbacks.size, 0, 'dispose() cancels the callback.' );

			video.present();
			assert.strictEqual( texture.version, 1, 'A disposed texture is not updated by video frames.' );

		} );

		QUnit.test( 'a disposed texture that is used again is updated by new video frames', ( assert ) => {

			const video = createVideo();
			const texture = new VideoTexture( video );

			video.present();
			texture.dispose();

			// the renderer calls update() when it uses the texture, and it uploads the texture again

			texture.update();
			assert.strictEqual( video.callbacks.size, 1, 'The video frame callback is requested again.' );

			video.present();
			video.present();
			video.present();
			assert.strictEqual( texture.version, 4, 'The texture is updated by every new video frame.' );
			assert.strictEqual( video.callbacks.size, 1, 'There is still a single video frame callback.' );

			texture.dispose();
			assert.strictEqual( video.callbacks.size, 0, 'dispose() cancels the callback again.' );

			video.present();
			assert.strictEqual( texture.version, 4, 'The disposed texture is not updated again.' );

		} );

		QUnit.test( 'update() requests at most one video frame callback', ( assert ) => {

			const video = createVideo();
			const texture = new VideoTexture( video );

			texture.update();
			texture.update();
			assert.strictEqual( video.callbacks.size, 1, 'A texture that was not disposed has a callback already.' );

			video.present();
			texture.update();
			assert.strictEqual( video.callbacks.size, 1, 'A texture that received a video frame has a callback already.' );

			texture.dispose();
			texture.update();
			texture.update();
			assert.strictEqual( video.callbacks.size, 1, 'A disposed texture requests the callback once.' );

			texture.dispose();

		} );

		QUnit.test( 'update() polls the video if requestVideoFrameCallback() is not supported', ( assert ) => {

			const video = { readyState: 0, HAVE_CURRENT_DATA: 2 };
			const texture = new VideoTexture( video );

			texture.update();
			assert.strictEqual( texture.version, 0, 'The texture is not updated while the video has no data.' );

			video.readyState = 2;
			texture.update();
			assert.strictEqual( texture.version, 1, 'The texture is updated when the video has data.' );

			texture.dispose();
			texture.update();
			assert.strictEqual( texture.version, 2, 'A disposed texture is updated when it is used again.' );

		} );


		QUnit.test( 'a disposed texture that WebGLRenderer uses again requests video frames again', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 4, 4, false );

			const video = createVideo();

			const texture = new VideoTexture( video );

			const scene = new Scene();
			scene.add( new Mesh( new PlaneGeometry( 8, 8 ), new MeshBasicMaterial( { map: texture } ) ) );

			const camera = new PerspectiveCamera();
			camera.position.z = 3;

			renderer.render( scene, camera );
			assert.strictEqual( video.callbacks.size, 1, 'The texture requests video frames.' );

			texture.dispose();
			assert.strictEqual( video.callbacks.size, 0, 'Disposing the texture cancels the request.' );

			renderer.render( scene, camera );
			assert.strictEqual( video.callbacks.size, 1, 'Rendering the texture again requests video frames again.' );

			texture.dispose();
			assert.strictEqual( video.callbacks.size, 0, 'Disposing the texture cancels the request again.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

	} );

} );
