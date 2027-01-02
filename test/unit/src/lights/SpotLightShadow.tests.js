import { describe, test } from 'vitest';
import { assert } from '../../utils/test-utils.js';

import { SpotLightShadow } from '../../../../src/lights/SpotLightShadow.js';

import { LightShadow } from '../../../../src/lights/LightShadow.js';
import { SpotLight } from '../../../../src/lights/SpotLight.js';
import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';

describe( 'Lights', () => {

	describe( 'SpotLightShadow', () => {

		// INHERITANCE
		test( 'Extending', () => {

			const object = new SpotLightShadow();
			assert.strictEqual(
				object instanceof LightShadow, true,
				'SpotLightShadow extends from LightShadow'
			);

		} );

		// INSTANCING
		test( 'Instancing', () => {

			const object = new SpotLightShadow();
			assert.ok( object, 'Can instantiate a SpotLightShadow.' );

		} );

		// PUBLIC
		test( 'isSpotLightShadow', () => {

			const object = new SpotLightShadow();
			assert.ok(
				object.isSpotLightShadow,
				'SpotLightShadow.isSpotLightShadow should be true'
			);

		} );

		// OTHERS
		test( 'clone/copy', () => {

			const a = new SpotLightShadow();
			const b = new SpotLightShadow();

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

		test( 'updateMatrices() restores the configured far when distance returns to 0', () => {

			const light = new SpotLight();
			const shadow = light.shadow;

			light.distance = 10;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 10, 'far follows a limited distance' );

			light.distance = 0;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 500, 'far returns to the configured far when distance is unlimited' );

			light.distance = 20;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 20, 'far follows a limited distance again' );

			light.distance = 0;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 500, 'far returns to the configured far again' );

		} );

		test( 'updateMatrices() keeps a far value configured by the application', () => {

			const light = new SpotLight();
			const shadow = light.shadow;

			shadow.camera.far = 30;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 30, 'a far set by the application is kept while distance is unlimited' );

			light.distance = 20;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 20, 'far follows a limited distance' );

			light.distance = 0;
			shadow.updateMatrices( light );
			assert.strictEqual( shadow.camera.far, 30, 'far returns to the value set by the application' );

		} );

		test( 'clone() keeps the configured far', () => {

			const light = new SpotLight();
			light.shadow.camera.far = 30;
			light.shadow.updateMatrices( light );

			const clone = light.clone();
			assert.notStrictEqual( clone.shadow, light.shadow, 'clone() creates a new shadow' );

			clone.distance = 20;
			clone.shadow.updateMatrices( clone );
			clone.distance = 0;
			clone.shadow.updateMatrices( clone );

			assert.strictEqual( clone.shadow.camera.far, 30, 'the clone restores the configured far' );

		} );

		test( 'toJSON', () => {

			const light = new SpotLight();
			const shadow = new SpotLightShadow();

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
