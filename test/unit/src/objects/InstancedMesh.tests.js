import { assert, describe, test } from 'vitest';

import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Color } from '../../../../src/math/Color.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';

describe( 'Objects', () => {

	describe( 'InstancedMesh', () => {

		// INHERITANCE
		test( 'Extending', () => {

			const object = new InstancedMesh();
			assert.strictEqual(
				object instanceof Mesh, true,
				'InstancedMesh extends from Mesh'
			);

		} );

		// INSTANCING
		test( 'Instancing', () => {

			const object = new InstancedMesh();
			assert.ok( object, 'Can instantiate a InstancedMesh.' );

		} );

		// PUBLIC STUFF
		test( 'isInstancedMesh', () => {

			const object = new InstancedMesh();
			assert.ok(
				object.isInstancedMesh,
				'InstancedMesh.isInstancedMesh should be true'
			);

		} );

		test( 'setMorphAt when increasing the active instance count', () => {

			const object = new InstancedMesh( new BoxGeometry(), new MeshBasicMaterial(), 2 );
			const morph = new Mesh();

			object.count = 1;
			morph.morphTargetInfluences = [ 0.25 ];
			object.setMorphAt( 0, morph );

			object.count = 2;
			morph.morphTargetInfluences = [ 0.75 ];
			object.setMorphAt( 1, morph );

			object.getMorphAt( 0, morph );
			assert.deepEqual( morph.morphTargetInfluences, [ 0.25 ] );
			object.getMorphAt( 1, morph );
			assert.deepEqual( morph.morphTargetInfluences, [ 0.75 ] );

		} );

		test( 'clone', () => {

			const geometry = new BoxGeometry();
			const material = new MeshBasicMaterial();

			const matrix = new Matrix4().makeTranslation( 1, 2, 3 );
			const color = new Color( 1, 0, 0 );
			const morph = new Mesh( geometry, material );
			morph.morphTargetInfluences = [ 0.25, 0.5 ];

			const object = new InstancedMesh( geometry, material, 2 );
			object.setMatrixAt( 1, matrix );
			object.setColorAt( 1, color );
			object.setMorphAt( 1, morph );

			const clone = object.clone();
			const result = {};

			assert.strictEqual( clone.count, 2, 'count is copied' );
			assert.deepEqual( clone.instanceMatrix.array, object.instanceMatrix.array, 'matrices are copied' );
			assert.deepEqual( clone.instanceColor.array, object.instanceColor.array, 'colors are copied' );
			assert.deepEqual( clone.morphTexture.image, object.morphTexture.image, 'morph data are copied' );

			assert.notStrictEqual( clone.morphTexture.source, object.morphTexture.source, 'morph texture source is not shared' );

			// changing the clone must not affect the original

			clone.setMatrixAt( 1, new Matrix4() );
			clone.setColorAt( 1, new Color( 0, 0, 1 ) );
			morph.morphTargetInfluences = [ 0.75, 0 ];
			clone.setMorphAt( 1, morph );

			assert.deepEqual( object.getMatrixAt( 1, new Matrix4() ), matrix, 'original matrix is unchanged' );
			assert.ok( object.getColorAt( 1, new Color() ).equals( color ), 'original color is unchanged' );

			object.getMorphAt( 1, result );
			assert.deepEqual( result.morphTargetInfluences, [ 0.25, 0.5 ], 'original morph influences are unchanged' );

			clone.getMorphAt( 1, result );
			assert.deepEqual( result.morphTargetInfluences, [ 0.75, 0 ], 'clone morph influences are updated' );

		} );

		test( 'dispose', () => {


			const object = new InstancedMesh();
			object.dispose();

		} );

	} );

} );
