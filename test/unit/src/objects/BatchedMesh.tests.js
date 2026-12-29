import { assert, describe, test } from 'vitest';

import { BatchedMesh } from '../../../../src/objects/BatchedMesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Color } from '../../../../src/math/Color.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';

describe( 'Objects', () => {

	describe( 'BatchedMesh', () => {

		// PUBLIC

		test( 'setInstanceCount', () => {

			const box = new BoxGeometry( 1, 1, 1 );
			const material = new MeshBasicMaterial( { color: 0x00ff00 } );

			// initialize and add a geometry into the batched mesh
			const batchedMesh = new BatchedMesh( 4, 5000, 10000, material );
			const boxGeometryId = batchedMesh.addGeometry( box );

			// create instances of this geometry
			const boxInstanceIds = [];
			for ( let i = 0; i < 4; i ++ ) {

				boxInstanceIds.push( batchedMesh.addInstance( boxGeometryId ) );

			}

			batchedMesh.deleteInstance( boxInstanceIds[ 2 ] );
			batchedMesh.deleteInstance( boxInstanceIds[ 3 ] );

			// shrink the instance count
			batchedMesh.setInstanceCount( 2 );

			assert.ok( batchedMesh.instanceCount === 2, 'instance count unequal 2' );

		} );

		test( 'addInstance reuses the smallest deleted id', () => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 8, 1000, 2000, material );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );

			for ( let i = 0; i < 8; i ++ ) batchedMesh.addInstance( geometryId );

			const deleted = [ 6, 2, 5, 0, 7, 3 ];
			for ( const id of deleted ) batchedMesh.deleteInstance( id );

			const reused = deleted.map( () => batchedMesh.addInstance( geometryId ) );
			assert.deepEqual( reused, [ 0, 2, 3, 5, 6, 7 ], 'ids are reused in ascending order' );

		} );

		test( 'addGeometry reuses the smallest deleted id', () => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 1, 5000, 10000, material );

			for ( let i = 0; i < 4; i ++ ) batchedMesh.addGeometry( new BoxGeometry() );

			batchedMesh.deleteGeometry( 2 );
			batchedMesh.deleteGeometry( 1 );

			assert.strictEqual( batchedMesh.addGeometry( new BoxGeometry() ), 1, 'reuses id 1 first' );

		} );

		test( 'clone', () => {

			const matrix = new Matrix4().makeTranslation( 1, 2, 3 );
			const color = new Color( 1, 0, 0 );

			const batchedMesh = new BatchedMesh( 4, 1000, 2000, new MeshBasicMaterial() );
			const instanceId = batchedMesh.addInstance( batchedMesh.addGeometry( new BoxGeometry() ) );
			batchedMesh.setMatrixAt( instanceId, matrix );

			assert.strictEqual( batchedMesh.clone()._colorsTexture, null, 'missing colors texture is supported' );

			batchedMesh.setColorAt( instanceId, color );

			const clone = batchedMesh.clone();

			for ( const name of [ '_indirectTexture', '_matricesTexture', '_colorsTexture' ] ) {

				assert.deepEqual( clone[ name ].image, batchedMesh[ name ].image, `${ name } data are copied` );
				assert.notStrictEqual( clone[ name ].source, batchedMesh[ name ].source, `${ name } source is not shared` );
				assert.notStrictEqual( clone[ name ].image.data, batchedMesh[ name ].image.data, `${ name } array is not shared` );

			}

			// changing the clone must not affect the original

			clone.setMatrixAt( instanceId, new Matrix4() );
			clone.setColorAt( instanceId, new Color( 0, 0, 1 ) );

			assert.deepEqual( batchedMesh.getMatrixAt( instanceId, new Matrix4() ), matrix, 'original matrix is unchanged' );
			assert.ok( batchedMesh.getColorAt( instanceId, new Color() ).equals( color ), 'original color is unchanged' );

		} );

		test( 'setGeometrySize', () => {

			const material = new MeshBasicMaterial();
			const camera = new PerspectiveCamera();
			camera.updateMatrixWorld();

			const batchedMesh = new BatchedMesh( 4, 1000, 2000, material );
			batchedMesh.perObjectFrustumCulled = false;
			batchedMesh.sortObjects = false;
			batchedMesh.addGeometry( new BoxGeometry() );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );
			batchedMesh.addInstance( geometryId );

			batchedMesh.onBeforeRender( {}, null, camera, batchedMesh.geometry, material );

			// growing beyond 65535 vertices switches the index buffer to 32 bit
			batchedMesh.setGeometrySize( 70000, 2000 );
			batchedMesh.onBeforeRender( {}, null, camera, batchedMesh.geometry, material );

			const { start } = batchedMesh.getGeometryRangeAt( geometryId );
			assert.strictEqual( batchedMesh._multiDrawStarts[ 0 ], start * 4, 'draw offsets are updated for the new index type' );

			assert.throws( () => batchedMesh.setGeometrySize( 10, 2000 ), /outside the range 10\./, 'error reports the vertex limit' );

		} );

	} );

} );
