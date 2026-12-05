import { CurvePath } from '../../../../../src/extras/core/CurvePath.js';

import { Curve } from '../../../../../src/extras/core/Curve.js';
import { LineCurve3 } from '../../../../../src/extras/curves/LineCurve3.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';

export default QUnit.module( 'Extras', () => {

	QUnit.module( 'Core', () => {

		QUnit.module( 'CurvePath', () => {

			// INHERITANCE
			QUnit.test( 'Extending', ( assert ) => {

				const object = new CurvePath();
				assert.strictEqual(
					object instanceof Curve, true,
					'CurvePath extends from Curve'
				);

			} );

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new CurvePath();
				assert.ok( object, 'Can instantiate a CurvePath.' );

			} );

			// PROPERTIES
			QUnit.test( 'type', ( assert ) => {

				const object = new Curve();
				assert.ok(
					object.type === 'Curve',
					'Curve.type should be Curve'
				);

			} );

			// PUBLIC
			QUnit.test( 'getPoint', ( assert ) => {

				// a path along the x-axis with curves of different lengths, some of them without length

				const lengths = [ 2, 0, 1, 4, 0, 0, 3 ];
				const path = new CurvePath();

				let x = 0;

				for ( const length of lengths ) {

					path.add( new LineCurve3( new Vector3( x, 0, 0 ), new Vector3( x + length, 0, 0 ) ) );
					x += length;

				}

				assert.strictEqual( path.getLength(), 10, 'The path has the total length of its curves.' );

				for ( const t of [ 0, 0.05, 0.2, 0.25, 0.3, 0.5, 0.7, 0.75, 0.95, 1 ] ) {

					assert.ok( Math.abs( path.getPoint( t ).x - t * 10 ) < 1e-9, 'The point at ' + t + ' is at the same fraction of the length.' );

				}

				assert.strictEqual( path.getPoint( 1.1 ), null, 'There is no point after the end of the path.' );
				assert.strictEqual( new CurvePath().getPoint( 0.5 ), null, 'There is no point on an empty path.' );

			} );

			QUnit.test( 'getPoint with many curves', ( assert ) => {

				const count = 1024;
				const path = new CurvePath();

				for ( let i = 0; i < count; i ++ ) {

					path.add( new LineCurve3( new Vector3( i, 0, 0 ), new Vector3( i + 1, 0, 0 ) ) );

				}

				// count the reads of the cumulative curve lengths

				let reads = 0;

				path.cacheLengths = new Proxy( path.getCurveLengths(), {

					get( target, property, receiver ) {

						if ( typeof property === 'string' && /^\d+$/.test( property ) ) reads ++;

						return Reflect.get( target, property, receiver );

					}

				} );

				let error = 0;

				for ( let i = 0; i <= count; i ++ ) {

					error = Math.max( error, Math.abs( path.getPoint( i / count ).x - i ) );

				}

				assert.ok( error < 1e-9, 'The points on the path are found.' );

				// a scan of the curve lengths reads half of them on average

				assert.ok( reads <= ( count + 1 ) * 2 * Math.log2( count ), 'The curve lengths are not scanned linearly (' + reads + ' reads).' );

			} );

		} );

	} );

} );
