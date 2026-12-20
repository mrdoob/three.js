import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { Float32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { PlaneGeometry } from '../../../../src/geometries/PlaneGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';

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

		QUnit.test( 'raycast/morphTargets', ( assert ) => {

			// morph target moves the plane from z = 0 to z = 1

			const geometry = new PlaneGeometry();
			const position = geometry.attributes.position.clone();

			for ( let i = 0; i < position.count; i ++ ) position.setZ( i, 1 );

			geometry.morphAttributes.position = [ new Float32BufferAttribute( position.array, 3 ) ];

			const object = new InstancedMesh( geometry, new MeshBasicMaterial(), 2 );
			object.setMatrixAt( 0, new Matrix4() );
			object.setMatrixAt( 1, new Matrix4().makeTranslation( 2, 0, 0 ) );

			const mesh = new Mesh( geometry );
			mesh.morphTargetInfluences[ 0 ] = 0;
			object.setMorphAt( 0, mesh );
			mesh.morphTargetInfluences[ 0 ] = 1;
			object.setMorphAt( 1, mesh );

			const raycaster = new Raycaster();
			raycaster.ray.direction.set( 0, 0, - 1 );

			const intersections = [];

			raycaster.ray.origin.set( 0, 0, 5 );
			object.raycast( raycaster, intersections );

			assert.equal( intersections[ 0 ].instanceId, 0, 'instance 0 hit' );
			assert.equal( intersections[ 0 ].point.z, 0, 'instance 0 is not morphed' );

			intersections.length = 0;
			raycaster.ray.origin.set( 2, 0, 5 );
			object.raycast( raycaster, intersections );

			assert.equal( intersections[ 0 ].instanceId, 1, 'instance 1 hit' );
			assert.equal( intersections[ 0 ].point.z, 1, 'instance 1 is morphed' );

		} );

		QUnit.test( 'dispose', ( assert ) => {

			assert.expect( 0 );

			const object = new InstancedMesh();
			object.dispose();

		} );

	} );

} );
