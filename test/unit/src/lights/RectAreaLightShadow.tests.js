import { RectAreaLightShadow } from '../../../../src/lights/RectAreaLightShadow.js';

import { LightShadow } from '../../../../src/lights/LightShadow.js';
import { RectAreaLight } from '../../../../src/lights/RectAreaLight.js';
import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';

export default QUnit.module( 'Lights', () => {

	QUnit.module( 'RectAreaLightShadow', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new RectAreaLightShadow();
			assert.strictEqual(
				object instanceof LightShadow, true,
				'RectAreaLightShadow extends from LightShadow'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new RectAreaLightShadow();
			assert.ok( object, 'Can instantiate a RectAreaLightShadow.' );

		} );

		// PUBLIC
		QUnit.test( 'isRectAreaLightShadow', ( assert ) => {

			const object = new RectAreaLightShadow();
			assert.ok(
				object.isRectAreaLightShadow,
				'RectAreaLightShadow.isRectAreaLightShadow should be true'
			);

		} );

		// OTHERS
		QUnit.test( 'clone/copy', ( assert ) => {

			const a = new RectAreaLightShadow();
			const b = new RectAreaLightShadow();

			assert.notDeepEqual( a, b, 'Newly instanced shadows are not equal' );

			const c = a.clone();
			assert.smartEqual( a, c, 'Shadows are identical after clone()' );

			c.mapSize.set( 256, 256 );
			assert.notDeepEqual( a, c, 'Shadows are different again after change' );

			b.copy( a );
			assert.smartEqual( a, b, 'Shadows are identical after copy()' );

			b.mapSize.set( 512, 512 );
			assert.notDeepEqual( a, b, 'Shadows are different again after change' );

		} );

		QUnit.test( 'toJSON', ( assert ) => {

			const light = new RectAreaLight();
			const shadow = new RectAreaLightShadow();

			shadow.bias = 10;
			shadow.radius = 5;
			shadow.mapSize.set( 128, 128 );
			light.shadow = shadow;

			const json = light.toJSON();
			const newLight = new ObjectLoader().parse( json );

			assert.smartEqual( newLight.shadow, light.shadow, 'Reloaded shadow is equal to the original one' );

		} );

	} );

} );
