import { Path } from '../../../../../src/extras/core/Path.js';

import { CurvePath } from '../../../../../src/extras/core/CurvePath.js';

export default QUnit.module( 'Extras', () => {

	QUnit.module( 'Core', () => {

		QUnit.module( 'Path', () => {

			// INHERITANCE
			QUnit.test( 'Extending', ( assert ) => {

				const object = new Path();
				assert.strictEqual(
					object instanceof CurvePath, true,
					'Path extends from CurvePath'
				);

			} );

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const object = new Path();
				assert.ok( object, 'Can instantiate a Path.' );

			} );

			// PROPERTIES
			QUnit.test( 'type', ( assert ) => {

				const object = new Path();
				assert.ok(
					object.type === 'Path',
					'Path.type should be Path'
				);

			} );

			QUnit.test( 'getLengths after adding and closing segments', ( assert ) => {

				const path = new Path();
				path.moveTo( 0, 0 );
				path.lineTo( 2, 0 );
				assert.deepEqual( path.getLengths( 4 ), [ 0, 0.5, 1, 1.5, 2 ] );

				path.lineTo( 4, 0 );
				assert.deepEqual( path.getLengths( 4 ), [ 0, 1, 2, 3, 4 ] );

				path.closePath();
				assert.deepEqual( path.getLengths( 4 ), [ 0, 2, 4, 6, 8 ] );

			} );

		} );

	} );

} );
