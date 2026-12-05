import { DRACOLoader } from '../../../../examples/jsm/loaders/DRACOLoader.js';

// DRACOLoader copies the decoder library into the source of its workers. This stub takes the place of
// the library and counts the geometries that were created but not destroyed. A geometry lives in the
// heap of the WebAssembly module and is only released by draco.destroy().
//
// The first byte of the data selects the behavior of the stub:
//
// 1 - a mesh whose decoding fails
// 2 - a point cloud whose decoding fails
// 0 - fails with a message that reports the number of geometries that are still alive

const STUB_LIBRARY = `
let alive = 0;

function DracoDecoderModule( config ) {

	const failure = { ok: () => false, error_msg: () => 'stub' };

	const draco = {

		TRIANGULAR_MESH: 1,
		POINT_CLOUD: 2,

		Decoder: function () {

			this.GetEncodedGeometryType = ( array ) => {

				if ( array[ 0 ] === 0 ) throw new Error( 'alive:' + alive );

				return array[ 0 ];

			};

			this.DecodeArrayToMesh = () => failure;
			this.DecodeArrayToPointCloud = () => failure;

		},

		Mesh: function () {

			alive ++;
			this.ptr = 1;

		},

		PointCloud: function () {

			alive ++;
			this.ptr = 1;

		},

		destroy: ( object ) => {

			if ( object instanceof draco.Mesh || object instanceof draco.PointCloud ) alive --;

		}

	};

	config.onModuleLoaded( draco );

}
`;

// This stub never finishes loading the decoder, so the decodings that are posted to a worker stay pending.

const HOLD_LIBRARY = 'function DracoDecoderModule() {}';

const MESH = 1;
const POINT_CLOUD = 2;
const REPORT = 0;

const DISPOSED = 'THREE.DRACOLoader: Loader disposed.';

// Returns a loader that uses the stub as the decoder library, and the object URLs of the stub.

function createLoader( library ) {

	const urls = [
		URL.createObjectURL( new Blob( [ library ] ) ),
		URL.createObjectURL( new Blob( [ new Uint8Array( 8 ) ] ) )
	];

	return { loader: new DRACOLoader().setDecoderPath( { js: urls[ 0 ], wasm: urls[ 1 ] } ), urls };

}

// Collects the object URLs that are created and not revoked.

function trackObjectURLs() {

	const live = new Set();

	const createObjectURL = URL.createObjectURL;
	const revokeObjectURL = URL.revokeObjectURL;

	URL.createObjectURL = function ( object ) {

		const url = createObjectURL.call( this, object );
		live.add( url );

		return url;

	};

	URL.revokeObjectURL = function ( url ) {

		live.delete( url );
		revokeObjectURL.call( this, url );

	};

	return {

		live: live,

		restore: function () {

			URL.createObjectURL = createObjectURL;
			URL.revokeObjectURL = revokeObjectURL;

		}

	};

}

// Returns the message of the error that the decoding of the data ends with.

function decode( loader, type ) {

	return new Promise( ( resolve ) => {

		const buffer = new Uint8Array( [ type ] ).buffer;

		loader.parse( buffer, () => resolve( null ), ( error ) => resolve( error.error || error.message ) );

	} );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'DRACOLoader', () => {

			QUnit.test( 'destroys the geometry of a decoding that fails', async ( assert ) => {

				assert.timeout( 10000 );

				const urls = [
					URL.createObjectURL( new Blob( [ STUB_LIBRARY ] ) ),
					URL.createObjectURL( new Blob( [ new Uint8Array( 8 ) ] ) )
				];

				// a single worker, which holds the count of the stub, decodes all the data

				const loader = new DRACOLoader().setDecoderPath( { js: urls[ 0 ], wasm: urls[ 1 ] } ).setWorkerLimit( 1 );

				try {

					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'No geometry exists at the start.' );

					assert.strictEqual( await decode( loader, MESH ), 'THREE.DRACOLoader: Decoding failed: stub', 'The decoding of the mesh fails.' );
					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The mesh of the failed decoding is destroyed.' );

					assert.strictEqual( await decode( loader, POINT_CLOUD ), 'THREE.DRACOLoader: Decoding failed: stub', 'The decoding of the point cloud fails.' );
					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The point cloud of the failed decoding is destroyed.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'rejects the decodings that are pending when it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( HOLD_LIBRARY );

				try {

					// the worker never finishes loading the decoder, so it holds both decodings

					loader.setWorkerLimit( 1 );

					const pending = Promise.all( [ decode( loader, MESH ), decode( loader, MESH ) ] );

					await loader.decoderPending;
					await new Promise( ( resolve ) => setTimeout( resolve ) );

					loader.dispose();

					assert.deepEqual( await pending, [ DISPOSED, DISPOSED ], 'Both decodings are rejected.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'decodes again after it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_LIBRARY );

				try {

					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The loader decodes.' );

					loader.dispose();

					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The loader decodes again after dispose().' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'does not create an object URL when it is disposed while the decoder is loading', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_LIBRARY );
				const tracker = trackObjectURLs();

				try {

					loader.preload();

					const preloading = loader.decoderPending;

					loader.dispose();

					await preloading;

					assert.strictEqual( tracker.live.size, 0, 'No object URL is left once the libraries are loaded.' );

				} finally {

					tracker.restore();

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'rejects the decodings that wait for the decoder when it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_LIBRARY );
				const tracker = trackObjectURLs();

				try {

					const pending = decode( loader, MESH );

					loader.dispose();

					assert.strictEqual( await pending, DISPOSED, 'The decoding is rejected.' );
					assert.strictEqual( loader.workerPool.length, 0, 'No worker is created.' );
					assert.strictEqual( tracker.live.size, 0, 'No object URL is left.' );

				} finally {

					tracker.restore();

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'reuses an idle worker for the decodings that do not overlap', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_LIBRARY );

				try {

					await decode( loader, MESH );
					await decode( loader, MESH );
					await decode( loader, MESH );

					assert.strictEqual( loader.workerPool.length, 1, 'One worker decodes the decodings that follow each other.' );

					// the decodings that overlap use a worker each, up to the limit of the loader

					await Promise.all( [ decode( loader, MESH ), decode( loader, MESH ) ] );

					assert.strictEqual( loader.workerPool.length, 2, 'Two decodings that overlap use two workers.' );

					await Promise.all( Array.from( { length: 6 }, () => decode( loader, MESH ) ) );

					assert.strictEqual( loader.workerPool.length, 4, 'The workers are limited to the default limit of 4.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

		} );

	} );

} );
