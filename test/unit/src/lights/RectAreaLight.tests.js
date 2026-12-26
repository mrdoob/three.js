import { RectAreaLight } from '../../../../src/lights/RectAreaLight.js';

import { Light } from '../../../../src/lights/Light.js';
import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';
import { DataTexture } from '../../../../src/textures/DataTexture.js';
import { runStdLightTests } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Lights', () => {

	QUnit.module( 'RectAreaLight', ( hooks ) => {

		let lights = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				color: 0xaaaaaa,
				intensity: 0.5,
				width: 100,
				height: 50
			};

			lights = [
				new RectAreaLight( parameters.color ),
				new RectAreaLight( parameters.color, parameters.intensity ),
				new RectAreaLight( parameters.color, parameters.intensity, parameters.width ),
				new RectAreaLight( parameters.color, parameters.intensity, parameters.width, parameters.height )
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new RectAreaLight();
			assert.strictEqual(
				object instanceof Light, true,
				'RectAreaLight extends from Light'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new RectAreaLight();
			assert.ok( object, 'Can instantiate a RectAreaLight.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new RectAreaLight();
			assert.ok(
				object.type === 'RectAreaLight',
				'RectAreaLight.type should be RectAreaLight'
			);

		} );

		QUnit.test( 'power', ( assert ) => {

			const a = new RectAreaLight( 0xaaaaaa, 1, 10, 10 );
			let actual = undefined;
			let expected = undefined;

			a.intensity = 100;
			actual = a.power;
			expected = 100 * a.width * a.height * Math.PI;
			assert.numEqual( actual, expected, 'Correct power for an intensity of 100' );

			a.intensity = 40;
			actual = a.power;
			expected = 40 * a.width * a.height * Math.PI;
			assert.numEqual( actual, expected, 'Correct power for an intensity of 40' );

			a.power = 100;
			actual = a.intensity;
			expected = 100 / ( a.width * a.height * Math.PI );
			assert.numEqual( actual, expected, 'Correct intensity for a power of 100' );

		} );

		// PUBLIC
		QUnit.test( 'isRectAreaLight', ( assert ) => {

			const object = new RectAreaLight();
			assert.ok(
				object.isRectAreaLight,
				'RectAreaLight.isRectAreaLight should be true'
			);

		} );

		QUnit.test( 'toJSON with map', ( assert ) => {

			const light = new RectAreaLight();
			light.map = new DataTexture( new Uint8Array( [ 255, 0, 0, 255 ] ), 1, 1 );

			const json = light.toJSON();
			const parsed = new ObjectLoader().parse( json );

			assert.strictEqual( json.object.map, light.map.uuid );
			assert.strictEqual( parsed.map.uuid, light.map.uuid );

		} );

		// OTHERS
		QUnit.test( 'Standard light tests', ( assert ) => {

			runStdLightTests( assert, lights );

		} );

	} );

} );
