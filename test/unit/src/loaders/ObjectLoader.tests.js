import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';

import { Loader } from '../../../../src/loaders/Loader.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { Sprite } from '../../../../src/objects/Sprite.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { DataTexture } from '../../../../src/textures/DataTexture.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { RGBAFormat } from '../../../../src/constants.js';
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

		QUnit.test( 'parse (Texture matrix)', ( assert ) => {

			const texture = new DataTexture( new Uint8Array( [ 255, 0, 0, 255 ] ), 1, 1, RGBAFormat );
			texture.matrixAutoUpdate = false;
			texture.matrix.set( 2, 0, 0.25, 0, 2, 0.5, 0, 0, 1 );

			const mesh = new Mesh( new BoxGeometry(), new MeshBasicMaterial( { map: texture } ) );
			const json = JSON.parse( JSON.stringify( mesh.toJSON() ) );

			const loaded = new ObjectLoader().parse( json );

			assert.strictEqual( loaded.material.map.matrixAutoUpdate, false, 'matrixAutoUpdate is restored' );
			assert.deepEqual( loaded.material.map.matrix.toArray(), texture.matrix.toArray(), 'matrix is restored' );

		} );

	} );

} );
