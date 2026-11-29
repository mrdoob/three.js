import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';

import { Loader } from '../../../../src/loaders/Loader.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { Sprite } from '../../../../src/objects/Sprite.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { eps } from '../../utils/math-constants.js';

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'ObjectLoader', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ObjectLoader();
			assert.strictEqual(
				object instanceof Loader, true,
				'ObjectLoader extends from Loader'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ObjectLoader();
			assert.ok( object, 'Can instantiate an ObjectLoader.' );

		} );

		// PUBLIC
		QUnit.test( 'parse (pivot)', ( assert ) => {

			const object = new Object3D();
			object.position.set( 1, 2, 3 );
			object.rotation.set( 0.3, - 0.7, 1.2 );
			object.scale.set( 2, 3, 4 );
			object.pivot = new Vector3( 1, - 2, 3 );
			object.updateMatrix();

			const loaded = new ObjectLoader().parse( object.toJSON() );

			assert.ok( loaded.pivot.equals( object.pivot ), 'Pivot is restored' );
			assert.ok( loaded.position.distanceTo( object.position ) < eps, 'Position is restored' );

		} );

		QUnit.test( 'parse (Sprite center)', ( assert ) => {

			const sprite = new Sprite();
			sprite.center.set( 0.5, 0 );

			const loaded = new ObjectLoader().parse( sprite.toJSON() );

			assert.ok( loaded.center.equals( sprite.center ), 'Center is restored' );

		} );

		QUnit.test( 'parse (InstancedMesh morphTexture)', ( assert ) => {

			const geometry = new BoxGeometry();
			geometry.morphAttributes.position = [ geometry.attributes.position.clone() ];

			const material = new MeshBasicMaterial();

			const dummy = new Mesh( geometry, material );
			dummy.morphTargetInfluences = [ 0.5 ];

			const instancedMesh = new InstancedMesh( geometry, material, 2 );
			instancedMesh.setMorphAt( 0, dummy );

			const loaded = new ObjectLoader().parse( instancedMesh.toJSON() );

			assert.ok( loaded.morphTexture !== null, 'morphTexture is restored' );

			const target = new Mesh( geometry, material );
			loaded.getMorphAt( 0, target );
			assert.strictEqual( target.morphTargetInfluences[ 0 ], 0.5, 'morph target influence is restored' );

		} );

	} );

} );
