import { assert, describe, test } from 'vitest';

import { ExtrudeGeometry } from '../../../../src/geometries/ExtrudeGeometry.js';

import { CurvePath } from '../../../../src/extras/core/CurvePath.js';
import { Shape } from '../../../../src/extras/core/Shape.js';
import { LineCurve3 } from '../../../../src/extras/curves/LineCurve3.js';
import { Vector2 } from '../../../../src/math/Vector2.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
// import { runStdGeometryTests } from '../../utils/test-utils.js';

describe( 'Geometries', () => {

	describe( 'ExtrudeGeometry', () => {

		// INHERITANCE
		test( 'Extending', () => {

			const object = new ExtrudeGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'ExtrudeGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		test( 'Instancing', () => {

			const object = new ExtrudeGeometry();
			assert.ok( object, 'Can instantiate an ExtrudeGeometry.' );

		} );

		// PROPERTIES
		test( 'type', () => {

			const object = new ExtrudeGeometry();
			assert.ok(
				object.type === 'ExtrudeGeometry',
				'ExtrudeGeometry.type should be ExtrudeGeometry'
			);

		} );

		// STATIC
		test( 'fromJSON', () => {

			const shape = new Shape( [ new Vector2( 0, 0 ), new Vector2( 0, 1 ), new Vector2( 1, 1 ) ] );
			const line = new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 0, 0 ) );

			const curvePath = new CurvePath();
			curvePath.add( line );
			curvePath.add( new LineCurve3( new Vector3( 1, 0, 0 ), new Vector3( 1, 1, 0 ) ) );

			for ( const extrudePath of [ line, curvePath ] ) {

				const geometry = new ExtrudeGeometry( shape, { steps: 8, extrudePath } );
				const json = JSON.parse( JSON.stringify( geometry.toJSON() ) );
				const copy = ExtrudeGeometry.fromJSON( json, { [ shape.uuid ]: shape } );

				assert.strictEqual( copy.parameters.options.extrudePath.type, extrudePath.type, extrudePath.type + ' is restored' );
				assert.deepEqual( copy.attributes.position.array, geometry.attributes.position.array, extrudePath.type + ' gives the same vertices' );

			}

		} );

	} );

} );
