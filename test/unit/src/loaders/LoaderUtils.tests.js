import { assert, describe, test } from 'vitest';

import { LoaderUtils } from '../../../../src/loaders/LoaderUtils.js';

describe( 'Loaders', () => {

	describe( 'LoaderUtils', () => {

		// STATIC

		test( 'extractUrlBase', () => {

			assert.equal( '/path/to/', LoaderUtils.extractUrlBase( '/path/to/model.glb' ) );
			assert.equal( './', LoaderUtils.extractUrlBase( 'model.glb' ) );
			assert.equal( '/', LoaderUtils.extractUrlBase( '/model.glb' ) );

		} );

		test( 'resolveURL', () => {

			const path = 'https://example.com/assets/';

			assert.equal( LoaderUtils.resolveURL( 'model.glb', path ), 'https://example.com/assets/model.glb' );
			assert.equal( LoaderUtils.resolveURL( 'data:text/plain,abc', path ), 'data:text/plain,abc' );

			const svg = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg">\n<rect width="1" height="1"/></svg>';
			assert.equal( LoaderUtils.resolveURL( svg, path ), svg );

		} );

	} );

} );
