import { assert, beforeEach, describe, test } from 'vitest';

import { TubeGeometry } from '../../../../src/geometries/TubeGeometry.js';

import { CurvePath } from '../../../../src/extras/core/CurvePath.js';
import { LineCurve3 } from '../../../../src/extras/curves/LineCurve3.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
// import { runStdGeometryTests } from '../../utils/test-utils.js';

describe( 'Geometries', () => {

	describe( 'TubeGeometry', () => {

		let geometries = undefined; // eslint-disable-line no-unused-vars
		beforeEach( function () {

			const path = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 0, 1, 0 ) );

			geometries = [
				new TubeGeometry( path ),
			];

		} );

		// INHERITANCE
		test( 'Extending', () => {

			const object = new TubeGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'TubeGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		test( 'Instancing', () => {

			const object = new TubeGeometry();
			assert.ok( object, 'Can instantiate a TubeGeometry.' );

		} );

		// PROPERTIES
		test( 'type', () => {

			const object = new TubeGeometry();
			assert.ok(
				object.type === 'TubeGeometry',
				'TubeGeometry.type should be TubeGeometry'
			);

		} );

		// SERIALIZATION
		test( 'fromJSON with CurvePath', () => {

			const line = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 0, 0 ) );
			const path = new CurvePath();
			path.add( line );

			const geometry = new TubeGeometry( path );
			const deserialized = TubeGeometry.fromJSON( geometry.toJSON() );

			assert.strictEqual(
				deserialized.attributes.position.count,
				geometry.attributes.position.count,
				'TubeGeometry.fromJSON should deserialize a CurvePath'
			);
			assert.ok(
				deserialized.parameters.path instanceof CurvePath,
				'Deserialized path should be a CurvePath'
			);

		} );

		test( 'fromJSON with nested CurvePath', () => {

			const line = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 0, 0 ) );
			const inner = new CurvePath();
			inner.add( line );
			const path = new CurvePath();
			path.add( inner );

			const geometry = new TubeGeometry( path );
			const deserialized = TubeGeometry.fromJSON( geometry.toJSON() );

			assert.strictEqual(
				deserialized.attributes.position.count,
				geometry.attributes.position.count,
				'TubeGeometry.fromJSON should deserialize a nested CurvePath'
			);

		} );

	} );

} );
