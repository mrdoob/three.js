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

			assert.strictEqual( material.dynamic, null );
			assert.strictEqual( material.toJSON().dynamic, undefined );

			material.dynamic = [ 'map', 'roughnessMap' ];

			assert.deepEqual( material.clone().dynamic, material.dynamic );

			const copy = new MeshStandardMaterial();
			copy.fromJSON( material.toJSON() );
			assert.deepEqual( copy.dynamic, material.dynamic );

		} );

		QUnit.test( 'dynamic texture bindings', ( assert ) => {

			const material = new MeshStandardMaterial();
			const map = materialReference( 'map', 'texture', material );
			const normal = materialReference( 'normalMap', 'texture', material );
			const ao = materialReference( 'aoMap', 'texture', material );

			assert.strictEqual( map.getValueFromReference(), null );

			material.dynamic = [ 'map', 'normalMap' ];

			const fallback = map.getValueFromReference();
			assert.ok( fallback.isTexture );
			assert.strictEqual( normal.getValueFromReference(), fallback );
			assert.strictEqual( ao.getValueFromReference(), null, 'Not listed' );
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
