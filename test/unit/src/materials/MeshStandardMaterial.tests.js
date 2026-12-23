import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';

import { materialReference } from '../../../../src/nodes/accessors/MaterialReferenceNode.js';
import { Texture } from '../../../../src/textures/Texture.js';
import { Material } from '../../../../src/materials/Material.js';

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'MeshStandardMaterial', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.strictEqual(
				object instanceof Material, true,
				'MeshStandardMaterial extends from Material'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok( object, 'Can instantiate a MeshStandardMaterial.' );

		} );

		// PROPERTIES

		QUnit.test( 'type', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok(
				object.type === 'MeshStandardMaterial',
				'MeshStandardMaterial.type should be MeshStandardMaterial'
			);

		} );

		QUnit.test( 'dynamic', ( assert ) => {

			const material = new MeshStandardMaterial();

			assert.strictEqual( material.dynamic, false );
			assert.strictEqual( material.toJSON().dynamic, undefined );

			material.dynamic = true;

			assert.strictEqual( material.clone().dynamic, true );

			const copy = new MeshStandardMaterial();
			copy.fromJSON( material.toJSON() );
			assert.strictEqual( copy.dynamic, true );

		} );

		QUnit.test( 'dynamic texture bindings', ( assert ) => {

			const material = new MeshStandardMaterial();
			const map = materialReference( 'map', 'texture', material );
			const normal = materialReference( 'normalMap', 'texture', material );

			assert.strictEqual( map.getValueFromReference(), null );

			material.dynamic = true;

			const fallback = map.getValueFromReference();
			assert.ok( fallback.isTexture );
			assert.strictEqual( normal.getValueFromReference(), fallback );
			assert.strictEqual( material.map, null );
			assert.strictEqual( material.normalMap, null );

			material.map = new Texture();
			assert.strictEqual( map.getValueFromReference(), material.map );

			material.map = null;
			assert.strictEqual( map.getValueFromReference(), fallback );

			material.bumpMap = new Texture();
			assert.strictEqual( normal.getValueFromReference(), null, 'Keep bump mapping active' );

		} );

		// PUBLIC
		QUnit.test( 'isMeshStandardMaterial', ( assert ) => {

			const object = new MeshStandardMaterial();
			assert.ok(
				object.isMeshStandardMaterial,
				'MeshStandardMaterial.isMeshStandardMaterial should be true'
			);

		} );

	} );

} );
