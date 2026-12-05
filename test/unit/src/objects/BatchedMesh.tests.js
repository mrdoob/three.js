import { BatchedMesh } from '../../../../src/objects/BatchedMesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'BatchedMesh', () => {

		// Draws 64 instances and returns what the sort of their draw ranges did. The comparators of the sort
		// are not exported, so the one that is passed to Array.prototype.sort() is captured.

		function sortDrawRanges( transparent ) {

			let seed = 1;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

			const camera = new PerspectiveCamera();
			camera.position.set( 0, 0, 10 );
			camera.updateMatrixWorld();

			const material = new MeshBasicMaterial( { transparent } );
			const batchedMesh = new BatchedMesh( 64, 100, 200, material );
			batchedMesh.perObjectFrustumCulled = false;

			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );
			const matrix = new Matrix4();

			for ( let i = 0; i < 64; i ++ ) {

				// the distances of every other instance are on a coarse grid, which results in ties
				const z = i % 2 === 0 ? Math.floor( random() * 6 ) * 0.7 : random() * 4;
				batchedMesh.setMatrixAt( batchedMesh.addInstance( geometryId ), matrix.makeTranslation( random(), random(), z ) );

			}

			const sort = Array.prototype.sort;
			const result = { items: null, comparator: null, comparisons: 0, nonIntegerResults: 0, order: null };

			Array.prototype.sort = function ( comparator ) {

				result.comparator = comparator;
				result.items = this.map( ( item ) => ( { z: item.z, index: item.index } ) );

				return sort.call( this, ( a, b ) => {

					const value = comparator( a, b );

					result.comparisons ++;
					if ( Number.isInteger( value ) === false ) result.nonIntegerResults ++;

					return value;

				} );

			};

			try {

				batchedMesh.onBeforeRender( {}, null, camera, batchedMesh.geometry, material );

			} finally {

				Array.prototype.sort = sort;

			}

			result.order = Array.from( batchedMesh._indirectTexture.image.data.subarray( 0, batchedMesh._multiDrawCount ) );

			return result;

		}

		// PUBLIC

		QUnit.test( 'setInstanceCount', ( assert ) => {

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

		QUnit.test( 'addInstance reuses the smallest deleted id', ( assert ) => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 8, 1000, 2000, material );
			const geometryId = batchedMesh.addGeometry( new BoxGeometry() );

			for ( let i = 0; i < 8; i ++ ) batchedMesh.addInstance( geometryId );

			const deleted = [ 6, 2, 5, 0, 7, 3 ];
			for ( const id of deleted ) batchedMesh.deleteInstance( id );

			const reused = deleted.map( () => batchedMesh.addInstance( geometryId ) );
			assert.deepEqual( reused, [ 0, 2, 3, 5, 6, 7 ], 'ids are reused in ascending order' );

		} );

		QUnit.test( 'addGeometry reuses the smallest deleted id', ( assert ) => {

			const material = new MeshBasicMaterial();
			const batchedMesh = new BatchedMesh( 1, 5000, 10000, material );

			for ( let i = 0; i < 4; i ++ ) batchedMesh.addGeometry( new BoxGeometry() );

			batchedMesh.deleteGeometry( 2 );
			batchedMesh.deleteGeometry( 1 );

			assert.strictEqual( batchedMesh.addGeometry( new BoxGeometry() ), 1, 'reuses id 1 first' );

		} );

		QUnit.test( 'setGeometrySize', ( assert ) => {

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

		QUnit.test( 'sorting of the draw ranges', ( assert ) => {

			// the order is the one of the difference of the distances, a stable sort keeps the order of ties

			const references = {
				false: ( a, b ) => a.z - b.z,
				true: ( a, b ) => b.z - a.z
			};

			const values = [ - Infinity, - 1e308, - 1, - 5e-324, - 0, 0, 5e-324, 0.1, 1, 1e308, Infinity, NaN ];

			for ( const transparent of [ false, true ] ) {

				const { items, comparator, order } = sortDrawRanges( transparent );
				const reference = references[ transparent ];

				assert.deepEqual( order, items.slice().sort( reference ).map( ( item ) => item.index ), 'orders the instances by distance (transparent: ' + transparent + ')' );

				let differences = 0;

				for ( const x of values ) {

					for ( const y of values ) {

						// Array.prototype.sort() treats a result of NaN as 0
						if ( ( Math.sign( comparator( { z: x }, { z: y } ) ) || 0 ) !== ( Math.sign( reference( { z: x }, { z: y } ) ) || 0 ) ) differences ++;

					}

				}

				assert.strictEqual( differences, 0, 'orders all special pairs of distances alike (transparent: ' + transparent + ')' );

			}

		} );

		QUnit.test( 'sorting of the draw ranges does not allocate numbers', ( assert ) => {

			// V8 allocates a heap number for every result of a comparator that is not a small integer

			for ( const transparent of [ false, true ] ) {

				const { comparisons, nonIntegerResults } = sortDrawRanges( transparent );

				assert.ok( comparisons > 64, 'compares the draw ranges (transparent: ' + transparent + ')' );
				assert.strictEqual( nonIntegerResults, 0, 'every comparison returns an integer (transparent: ' + transparent + ')' );

			}

		} );

	} );

} );
