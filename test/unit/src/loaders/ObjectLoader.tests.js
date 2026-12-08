import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';

import { Loader } from '../../../../src/loaders/Loader.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { DirectionalLight } from '../../../../src/lights/DirectionalLight.js';
import { Sprite } from '../../../../src/objects/Sprite.js';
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

		QUnit.test( 'parse (LightShadow autoUpdate)', ( assert ) => {

			const light = new DirectionalLight();
			light.castShadow = true;
			light.shadow.autoUpdate = false;

			const loaded = new ObjectLoader().parse( light.toJSON() );

			assert.strictEqual( loaded.shadow.autoUpdate, false, 'Shadow autoUpdate is restored' );

		} );

	} );

} );
