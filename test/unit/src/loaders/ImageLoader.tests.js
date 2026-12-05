import { ImageLoader } from '../../../../src/loaders/ImageLoader.js';

import { Cache } from '../../../../src/loaders/Cache.js';
import { Loader } from '../../../../src/loaders/Loader.js';
import { LoadingManager } from '../../../../src/loaders/LoadingManager.js';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const BROKEN_IMAGE = 'data:image/png;base64,AAAA';

// A browser completes the request for an image that it has already loaded at once. Therefore
// each test uses its own URL, so that the loader sees a new image that is still loading.

function createImageURL( name ) {

	return `data:image/png;name=${name};base64,${PNG}`;

}

// A manager that logs its notifications into the given array.

function createManager( events ) {

	return new LoadingManager(
		() => events.push( 'manager.onLoad' ),
		() => events.push( 'manager.onProgress' ),
		() => events.push( 'manager.onError' )
	);

}

// A callback that logs its name and throws. It lets the test continue after the
// exception has been reported to the browser.

function createThrowingCallback( events, name, resolve ) {

	return () => {

		events.push( name );
		setTimeout( resolve, 0 );

		throw new Error( name );

	};

}

// Resolves with the messages of the exceptions that reached the browser. They
// are suppressed so they do not fail the test.

async function catchUncaughtErrors( executor ) {

	const messages = [];
	const onerror = window.onerror;

	window.onerror = ( message, source, line, column, error ) => {

		messages.push( error.message );

		return true;

	};

	try {

		await new Promise( executor );

	} finally {

		window.onerror = onerror;

	}

	return messages;

}

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'ImageLoader', () => {

		QUnit.test( 'image request priority', async ( assert ) => {

			const image = await new ImageLoader().setPriority( 'high' ).loadAsync( '/examples/textures/uv_grid_opengl.jpg' );
			assert.strictEqual( image.fetchPriority, 'high' );

		} );

		QUnit.test( 'loading manager is notified when onLoad throws', async ( assert ) => {

			const url = createImageURL( 'throw' );
			const events = [];
			const loader = new ImageLoader( createManager( events ) );

			const errors = await catchUncaughtErrors( ( resolve ) => {

				loader.load( url, createThrowingCallback( events, 'onLoad', resolve ) );

			} );

			assert.deepEqual( events, [ 'onLoad', 'manager.onProgress', 'manager.onLoad' ], 'The item has ended.' );
			assert.deepEqual( errors, [ 'onLoad' ], 'The exception has not been swallowed.' );

		} );

		QUnit.test( 'loading manager is notified when onLoad of a duplicate request throws', async ( assert ) => {

			Cache.enabled = true;

			try {

				const url = createImageURL( 'duplicate' );
				const events = [];
				const loader = new ImageLoader( createManager( events ) );

				const errors = await catchUncaughtErrors( ( resolve ) => {

					loader.load( url, () => events.push( 'onLoad' ) );
					loader.load( url, createThrowingCallback( events, 'onLoad of the duplicate', resolve ) );

				} );

				assert.deepEqual( events, [ 'onLoad', 'onLoad of the duplicate', 'manager.onProgress', 'manager.onLoad' ], 'The item has ended once.' );
				assert.deepEqual( errors, [ 'onLoad of the duplicate' ], 'The exception has not been swallowed.' );

			} finally {

				Cache.enabled = false;
				Cache.clear();

			}

		} );

		QUnit.test( 'loading manager is notified when onLoad throws for a cached image', async ( assert ) => {

			Cache.enabled = true;

			try {

				const url = createImageURL( 'cached' );

				await new ImageLoader().loadAsync( url );

				const events = [];
				const loader = new ImageLoader( createManager( events ) );

				const errors = await catchUncaughtErrors( ( resolve ) => {

					loader.load( url, createThrowingCallback( events, 'onLoad', resolve ) );

				} );

				assert.deepEqual( events, [ 'onLoad', 'manager.onProgress', 'manager.onLoad' ], 'The item has ended.' );
				assert.deepEqual( errors, [ 'onLoad' ], 'The exception has not been swallowed.' );

			} finally {

				Cache.enabled = false;
				Cache.clear();

			}

		} );

		QUnit.test( 'loading manager is notified and cache is cleaned when onError throws', async ( assert ) => {

			Cache.enabled = true;

			try {

				const events = [];
				const loader = new ImageLoader( createManager( events ) );

				const errors = await catchUncaughtErrors( ( resolve ) => {

					loader.load( BROKEN_IMAGE, undefined, undefined, createThrowingCallback( events, 'onError', resolve ) );

				} );

				assert.deepEqual( events, [ 'onError', 'manager.onError', 'manager.onProgress', 'manager.onLoad' ], 'The item has failed and ended.' );
				assert.strictEqual( Cache.get( `image:${BROKEN_IMAGE}` ) === undefined, true, 'The failed image is not cached.' );
				assert.deepEqual( errors, [ 'onError' ], 'The exception has not been swallowed.' );

			} finally {

				Cache.enabled = false;
				Cache.clear();

			}

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ImageLoader();
			assert.strictEqual(
				object instanceof Loader, true,
				'ImageLoader extends from Loader'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ImageLoader();
			assert.ok( object, 'Can instantiate an ImageLoader.' );

		} );

	} );

} );
