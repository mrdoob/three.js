import { Object3D } from '../../../../src/core/Object3D.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { SkinnedMesh } from '../../../../src/objects/SkinnedMesh.js';
import { Bone } from '../../../../src/objects/Bone.js';
import { Skeleton } from '../../../../src/objects/Skeleton.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { Float32BufferAttribute, Uint16BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { Box3 } from '../../../../src/math/Box3.js';
import { Sphere } from '../../../../src/math/Sphere.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { Vector4 } from '../../../../src/math/Vector4.js';
import { AttachedBindMode, DetachedBindMode, DoubleSide } from '../../../../src/constants.js';

function createSkinnedBox() {

	const geometry = new BoxGeometry( 2, 4, 2, 1, 4, 1 );
	const count = geometry.attributes.position.count;
	const skinIndices = [];
	const skinWeights = [];

	for ( let i = 0; i < count; i ++ ) {

		const y = geometry.attributes.position.getY( i );
		const weight = ( y + 2 ) / 4;

		skinIndices.push( 0, 1, 0, 0 );
		skinWeights.push( 1 - weight, weight, 0, 0 );

	}

	geometry.setAttribute( 'skinIndex', new Uint16BufferAttribute( skinIndices, 4 ) );
	geometry.setAttribute( 'skinWeight', new Float32BufferAttribute( skinWeights, 4 ) );

	const rootBone = new Bone();
	const childBone = new Bone();
	childBone.position.y = 2;
	rootBone.add( childBone );

	const material = new MeshBasicMaterial( { side: DoubleSide } );
	const skinnedMesh = new SkinnedMesh( geometry, material );
	const skeleton = new Skeleton( [ rootBone, childBone ] );

	skinnedMesh.add( rootBone );
	skinnedMesh.bind( skeleton );

	return { skinnedMesh, rootBone, childBone };

}

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'SkinnedMesh', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const skinnedMesh = new SkinnedMesh();

			assert.strictEqual( skinnedMesh instanceof Object3D, true, 'SkinnedMesh extends from Object3D' );
			assert.strictEqual( skinnedMesh instanceof Mesh, true, 'SkinnedMesh extends from Mesh' );

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok( object, 'Can instantiate a SkinnedMesh.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.type === 'SkinnedMesh',
				'SkinnedMesh.type should be SkinnedMesh'
			);

		} );

		QUnit.test( 'bindMode', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.bindMode === AttachedBindMode,
				'SkinnedMesh.bindMode should be AttachedBindMode'
			);

		} );

		// PUBLIC
		QUnit.test( 'isSkinnedMesh', ( assert ) => {

			const object = new SkinnedMesh();
			assert.ok(
				object.isSkinnedMesh,
				'SkinnedMesh.isSkinnedMesh should be true'
			);

		} );

		QUnit.test( 'computeBoundingBox', ( assert ) => {

			const { skinnedMesh, childBone } = createSkinnedBox();

			childBone.position.x = 3;
			childBone.rotation.z = Math.PI / 4;
			skinnedMesh.updateMatrixWorld( true );

			skinnedMesh.computeBoundingBox();

			const expected = new Box3();
			const vertex = new Vector3();
			const count = skinnedMesh.geometry.attributes.position.count;

			for ( let i = 0; i < count; i ++ ) {

				skinnedMesh.getVertexPosition( i, vertex );
				expected.expandByPoint( vertex );

			}

			assert.deepEqual( skinnedMesh.boundingBox.min, expected.min, 'boundingBox.min matches transformed vertices' );
			assert.deepEqual( skinnedMesh.boundingBox.max, expected.max, 'boundingBox.max matches transformed vertices' );

			skinnedMesh.bindMode = DetachedBindMode;
			skinnedMesh.position.set( 5, - 2, 1 );
			skinnedMesh.updateMatrixWorld( true );
			skinnedMesh.computeBoundingBox();

			expected.makeEmpty();

			for ( let i = 0; i < count; i ++ ) {

				skinnedMesh.getVertexPosition( i, vertex );
				expected.expandByPoint( vertex );

			}

			assert.deepEqual( skinnedMesh.boundingBox.min, expected.min, 'DetachedBindMode boundingBox.min matches' );
			assert.deepEqual( skinnedMesh.boundingBox.max, expected.max, 'DetachedBindMode boundingBox.max matches' );

		} );

		QUnit.test( 'computeBoundingSphere', ( assert ) => {

			const { skinnedMesh, childBone } = createSkinnedBox();

			childBone.position.set( - 2, 3, 1 );
			skinnedMesh.updateMatrixWorld( true );

			skinnedMesh.computeBoundingSphere();

			const expected = new Sphere();
			const vertex = new Vector3();
			const count = skinnedMesh.geometry.attributes.position.count;

			for ( let i = 0; i < count; i ++ ) {

				skinnedMesh.getVertexPosition( i, vertex );
				expected.expandByPoint( vertex );

			}

			assert.deepEqual( skinnedMesh.boundingSphere.center, expected.center, 'boundingSphere.center matches transformed vertices' );
			assert.strictEqual( skinnedMesh.boundingSphere.radius, expected.radius, 'boundingSphere.radius matches transformed vertices' );

		} );

		QUnit.test( 'raycast', ( assert ) => {

			const { skinnedMesh, rootBone } = createSkinnedBox();

			const raycaster = new Raycaster( new Vector3( 0, 0, 5 ), new Vector3( 0, 0, - 1 ) );
			const intersections = [];

			skinnedMesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'ray hits skinned mesh in rest pose' );
			assert.strictEqual( intersections[ 0 ].object, skinnedMesh, 'intersection references skinnedMesh' );

			rootBone.position.x = 10;
			skinnedMesh.updateMatrixWorld( true );
			skinnedMesh.computeBoundingSphere();
			skinnedMesh.computeBoundingBox();

			intersections.length = 0;
			skinnedMesh.raycast( raycaster, intersections );
			assert.strictEqual( intersections.length, 0, 'ray misses after bone moves mesh away' );

			raycaster.ray.origin.set( 10, 0, 5 );
			skinnedMesh.raycast( raycaster, intersections );
			assert.ok( intersections.length > 0, 'ray hits skinned mesh at displaced bone position' );

		} );

		QUnit.test( 'applyBoneTransform', ( assert ) => {

			const { skinnedMesh, rootBone } = createSkinnedBox();

			rootBone.position.set( 4, 0, 0 );
			skinnedMesh.updateMatrixWorld( true );

			const pos3 = new Vector3().fromBufferAttribute( skinnedMesh.geometry.attributes.position, 0 );
			const expectedX = pos3.x + 4;
			skinnedMesh.applyBoneTransform( 0, pos3 );
			assert.ok( Math.abs( pos3.x - expectedX ) < 1e-6, 'Vector3 position translated by bone' );

			const dir4 = new Vector4( 0, 1, 0, 0 );
			skinnedMesh.applyBoneTransform( 0, dir4 );
			assert.strictEqual( dir4.w, 0, 'Vector4 direction preserves w = 0' );
			assert.ok( Math.abs( dir4.y - 1 ) < 1e-6, 'Vector4 direction ignores translation' );

		} );

	} );

} );
