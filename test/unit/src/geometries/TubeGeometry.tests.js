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

		// STATIC
		test( 'fromJSON', () => {

			const line = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 0, 0 ) );

			const curvePath = new CurvePath();
			curvePath.add( line );
			curvePath.add( new LineCurve3( new Vector3( 1, 0, 0 ), new Vector3( 1, 1, 0 ) ) );

			for ( const path of [ line, curvePath ] ) {

				const geometry = new TubeGeometry( path, 8 );
				const json = JSON.parse( JSON.stringify( geometry.toJSON() ) );
				const copy = TubeGeometry.fromJSON( json );

				assert.strictEqual( copy.parameters.path.type, path.type, path.type + ' is restored' );
				assert.deepEqual( copy.attributes.position.array, geometry.attributes.position.array, path.type + ' gives the same vertices' );

			}

		} );

	} );

} );
