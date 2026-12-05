import { LoadingManager } from 'three';
import { KTX2Loader } from '../../../../examples/jsm/loaders/KTX2Loader.js';
import { createDefaultContainer, write } from '../../../../examples/jsm/libs/ktx-parse.module.js';

// KTX2Loader copies the transcoder library into the source of its workers. These stubs take the place of
// the library, and answer the messages that ask the worker to transcode a texture before the worker does:
//
// HOLD_TRANSCODER - never answers, so the textures stay pending in the worker
// STUB_TRANSCODER - answers with a texture of 1x1 pixels

const HOLD_TRANSCODER = `
self.addEventListener( 'message', ( e ) => {

	if ( e.data.type === 'transcode' ) e.stopImmediatePropagation();

} );

function BASIS( module ) {

	module.initializeBasis = () => {};
	module.onRuntimeInitialized();

}
`;

const STUB_TRANSCODER = `
self.addEventListener( 'message', ( e ) => {

	if ( e.data.type !== 'transcode' ) return;

	e.stopImmediatePropagation();

	const mipmaps = [ { data: new Uint8Array( 4 ), width: 1, height: 1 } ];

	self.postMessage( {
		type: 'transcode',
		id: e.data.id,
		data: { faces: [ { mipmaps } ], width: 1, height: 1, hasAlpha: false, format: _EngineFormat.RGBAFormat, type: _EngineType.UnsignedByteType, dfdFlags: 0 }
	} );

} );

function BASIS( module ) {

	module.initializeBasis = () => {};
	module.onRuntimeInitialized();

}
`;

const POOL_DISPOSED = 'THREE.WorkerPool: Pool disposed.';
const LOADER_DISPOSED = 'THREE.KTX2Loader: Loader disposed.';

// Returns a loader that uses the stub as the transcoder library, and the object URLs of the stub.

function createLoader( library ) {

	const urls = [
		URL.createObjectURL( new Blob( [ library ] ) ),
		URL.createObjectURL( new Blob( [ new Uint8Array( 8 ) ] ) )
	];

	const manager = new LoadingManager();
	manager.setURLModifier( ( url ) => url.endsWith( '.js' ) ? urls[ 0 ] : url.endsWith( '.wasm' ) ? urls[ 1 ] : url );

	const renderer = { isWebGPURenderer: true, hasFeature: () => false };

	return { loader: new KTX2Loader( manager ).detectSupport( renderer ), urls };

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

// Returns the texture, or the message of the error, that the parsing of a texture ends with.
// The texture is a Basis texture, so that the loader has to transcode it.

function parse( loader ) {

	return new Promise( ( resolve ) => {

		const container = createDefaultContainer();
		container.pixelWidth = 4;
		container.pixelHeight = 4;
		container.levels = [ { levelData: new Uint8Array( 16 ), uncompressedByteLength: 16 } ];

		const data = write( container );
		const buffer = data.buffer.slice( data.byteOffset, data.byteOffset + data.byteLength );

		loader.parse( buffer, resolve, ( error ) => resolve( error.message ) );

	} );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'KTX2Loader', () => {

			QUnit.test( 'rejects the textures that are pending when it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( HOLD_TRANSCODER );

				try {

					// the only worker holds the first texture, and the second texture is queued

					loader.setWorkerLimit( 1 );

					const pending = Promise.all( [ parse( loader ), parse( loader ) ] );

					await loader.init();
					await new Promise( ( resolve ) => setTimeout( resolve ) );

					loader.dispose();

					assert.deepEqual( await pending, [ POOL_DISPOSED, POOL_DISPOSED ], 'Both textures are rejected.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'transcodes again after it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_TRANSCODER );

				try {

					assert.true( ( await parse( loader ) ).isCompressedTexture, 'The loader transcodes.' );

					loader.dispose();

					assert.true( ( await parse( loader ) ).isCompressedTexture, 'The loader transcodes again after dispose().' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'does not create a worker or an object URL when it is disposed while the transcoder is loading', async ( assert ) => {

				assert.timeout( 10000 );

				const { loader, urls } = createLoader( STUB_TRANSCODER );
				const tracker = trackObjectURLs();

				try {

					const pending = parse( loader );

					loader.dispose();

					assert.strictEqual( await pending, LOADER_DISPOSED, 'The texture is rejected.' );
					assert.strictEqual( loader.workerPool.workers.length, 0, 'No worker is created.' );
					assert.strictEqual( tracker.live.size, 0, 'No object URL is left.' );

				} finally {

					tracker.restore();

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

			QUnit.test( 'counts the loaders that are initialized', async ( assert ) => {

				assert.timeout( 10000 );

				const first = createLoader( STUB_TRANSCODER );
				const second = createLoader( STUB_TRANSCODER );

				const warn = console.warn;
				const warnings = [];

				console.warn = ( message ) => warnings.push( message );

				try {

					// a loader that was never initialized is not active

					new KTX2Loader().dispose();

					await first.loader.init();

					assert.strictEqual( warnings.length, 0, 'A single active loader does not warn.' );

					await second.loader.init();

					assert.strictEqual( warnings.length, 1, 'A second active loader warns.' );

				} finally {

					console.warn = warn;

					first.loader.dispose();
					second.loader.dispose();

					first.urls.concat( second.urls ).forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

		} );

	} );

} );
