import { LoadingManager } from 'three';
import { Rhino3dmLoader } from '../../../../examples/jsm/loaders/3DMLoader.js';

// Rhino3dmLoader copies the library into the source of its workers. This stub takes the place of the library.
// The module is ready at once, but it cannot decode anything, so a worker answers every decoding with an error.

const STUB_LIBRARY = 'function rhino3dm( module ) { module.onRuntimeInitialized(); }';

// Returns a loader that uses the stub as the library, and the object URLs of the stub.

function createLoader() {

	const urls = [
		URL.createObjectURL( new Blob( [ STUB_LIBRARY ] ) ),
		URL.createObjectURL( new Blob( [ new Uint8Array( 8 ) ] ) )
	];

	const manager = new LoadingManager();
	manager.setURLModifier( ( url ) => url.endsWith( '.js' ) ? urls[ 0 ] : url.endsWith( '.wasm' ) ? urls[ 1 ] : url );

	return { loader: new Rhino3dmLoader( manager ), urls };

}

// Returns the type of the message that a worker answers a decoding with.

function decode( loader ) {

	return loader.parseAsync( new ArrayBuffer( 8 ) ).then( () => 'decoded', ( message ) => message.type );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( '3DMLoader', ( hooks ) => {

			const createObjectURL = URL.createObjectURL;
			const revokeObjectURL = URL.revokeObjectURL;

			// the object URLs that were created and not revoked

			const live = new Set();

			hooks.beforeEach( () => {

				live.clear();

				URL.createObjectURL = function ( object ) {

					const url = createObjectURL.call( this, object );
					live.add( url );

					return url;

				};

				URL.revokeObjectURL = function ( url ) {

					live.delete( url );
					revokeObjectURL.call( this, url );

				};

			} );

			hooks.afterEach( () => {

				URL.createObjectURL = createObjectURL;
				URL.revokeObjectURL = revokeObjectURL;

			} );

			QUnit.test( 'revokes the object URL of the workers when it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader();

				live.clear(); // the object URLs of the stub

				try {

					assert.strictEqual( await decode( loader ), 'error', 'A worker answers.' );
					assert.strictEqual( live.size, 1, 'The source of the workers is an object URL.' );

					loader.dispose();

					assert.strictEqual( live.size, 0, 'The object URL is revoked.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'decodes again after it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader();

				live.clear(); // the object URLs of the stub

				try {

					assert.strictEqual( await decode( loader ), 'error', 'A worker answers.' );

					loader.dispose();

					assert.strictEqual( await decode( loader ), 'error', 'A worker answers again after dispose().' );

					loader.dispose();

					assert.strictEqual( live.size, 0, 'No object URL is left.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

		} );

	} );

} );
