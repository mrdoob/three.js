import { assert, describe, test } from 'vitest';

import { LDrawLoader } from '../../../../examples/jsm/loaders/LDrawLoader.js';
import { LDrawConditionalLineMaterial } from '../../../../examples/jsm/materials/LDrawConditionalLineMaterial.js';

function parse( lines ) {

	const loader = new LDrawLoader();
	loader.setConditionalLineMaterial( LDrawConditionalLineMaterial );
	loader.addDefaultMaterials();

	return new Promise( ( resolve, reject ) => loader.parse( lines.join( '\n' ), resolve, reject ) );

}

function getMeshes( group ) {

	const meshes = [];
	group.traverse( c => c.isMesh && meshes.push( c ) );
	return meshes;

}

describe( 'Addons', () => {

	describe( 'Loaders', () => {

		describe( 'LDrawLoader', () => {

			test( 'shares the geometry of repeated parts', async () => {

				const group = await parse( [
					'0 Model',
					'1 16 0 0 0 1 0 0 0 1 0 0 0 1 part.dat',
					'1 16 5 0 0 1 0 0 0 1 0 0 0 1 part.dat',
					'0 FILE part.dat',
					'0 !LDRAW_ORG Part',
					'0 BFC CERTIFY CCW',
					'3 16 0 0 0 1 0 0 0 1 0'
				] );

				const meshes = getMeshes( group );

				assert.strictEqual( meshes.length, 2 );
				assert.strictEqual( meshes[ 0 ].geometry, meshes[ 1 ].geometry );
				assert.deepEqual( group.children.map( c => c.position.x ), [ 0, 5 ] );

			} );

		} );

	} );

} );
