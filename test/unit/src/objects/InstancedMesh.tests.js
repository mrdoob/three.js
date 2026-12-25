import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'InstancedMesh', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new InstancedMesh();
			assert.strictEqual(
				object instanceof Mesh, true,
				'InstancedMesh extends from Mesh'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new InstancedMesh();
			assert.ok( object, 'Can instantiate a InstancedMesh.' );

		} );

		// PUBLIC STUFF
		QUnit.test( 'isInstancedMesh', ( assert ) => {

			const object = new InstancedMesh();
			assert.ok(
				object.isInstancedMesh,
				'InstancedMesh.isInstancedMesh should be true'
			);

		} );

		QUnit.test( 'dispose', ( assert ) => {

			assert.expect( 0 );

			const object = new InstancedMesh();
			object.dispose();

		} );

		QUnit.test( 'raycast resets morphTargetInfluences on shared mesh', ( assert ) => {

			const geometry = new BoxGeometry( 1, 1, 1 );
			const morphed = geometry.attributes.position.clone();

			for ( let i = 0; i < morphed.count; i ++ ) {

				morphed.setX( i, morphed.getX( i ) + 10 );

			}

			geometry.morphAttributes.position = [ morphed ];

			const material = new MeshBasicMaterial();
			const dummy = new Mesh( geometry, material );
			dummy.morphTargetInfluences = [ 1 ];

			const meshWithMorph = new InstancedMesh( geometry, material, 1 );
			meshWithMorph.setMorphAt( 0, dummy );

			const meshWithoutMorph = new InstancedMesh( geometry, material, 1 );

			const rayAtOrigin = new Raycaster( new Vector3( 0, 0, 5 ), new Vector3( 0, 0, - 1 ) );
			const rayAt10 = new Raycaster( new Vector3( 10, 0, 5 ), new Vector3( 0, 0, - 1 ) );

			rayAt10.intersectObject( meshWithMorph );

			assert.strictEqual( rayAtOrigin.intersectObject( meshWithoutMorph ).length, 2, 'hits unmorphed mesh at origin' );
			assert.strictEqual( rayAt10.intersectObject( meshWithoutMorph ).length, 0, 'does not reuse stale morphTargetInfluences' );

		} );

	} );

} );
