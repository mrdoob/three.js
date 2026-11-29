import { FileLoader } from '../../../../src/loaders/FileLoader.js';

import { Loader } from '../../../../src/loaders/Loader.js';
import { LoadingManager } from '../../../../src/loaders/LoadingManager.js';

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'FileLoader', () => {

		for ( const url of [ 'constructor', 'toString', 'hasOwnProperty', '__proto__' ] ) {

			QUnit.test( `load concurrent requests for ${url}`, async ( assert ) => {

				const originalFetch = globalThis.fetch;
				let requests = 0;

				globalThis.fetch = () => {

					requests ++;
					return Promise.resolve( new Response( 'file contents' ) );

				};

				try {

					const loader = new FileLoader( new LoadingManager() );
					const results = await Promise.all( [ loader.loadAsync( url ), loader.loadAsync( url ) ] );

					assert.deepEqual( results, [ 'file contents', 'file contents' ], 'Both requests receive the file contents.' );
					assert.strictEqual( requests, 1, 'Concurrent requests share one fetch.' );

				} finally {

					globalThis.fetch = originalFetch;

				}

			} );

		}

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new FileLoader();
			assert.strictEqual(
				object instanceof Loader, true,
				'FileLoader extends from Loader'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new FileLoader();
			assert.ok( object, 'Can instantiate a FileLoader.' );

		} );

	} );

} );
