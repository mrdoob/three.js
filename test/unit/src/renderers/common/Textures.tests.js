import { VideoTexture } from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Textures', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `a disposed video texture requests video frames again when it is used (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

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

					renderer.initTexture( texture );
					assert.strictEqual( requested.size, 1, 'The texture requests video frames.' );

					texture.dispose();
					assert.strictEqual( requested.size, 0, 'Disposing the texture cancels the request.' );

					renderer.initTexture( texture );
					assert.strictEqual( requested.size, 1, 'Using the texture again requests video frames again.' );

					texture.dispose();
					assert.strictEqual( requested.size, 0, 'Disposing the texture cancels the request again.' );

				} );

			}

		} );

	} );

} );
