import { CapsuleGeometry } from '../../../../src/geometries/CapsuleGeometry.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { runStdGeometryTests } from '../../utils/qunit-utils.js';

export default QUnit.module( 'Geometries', () => {

	QUnit.module( 'CapsuleGeometry', ( hooks ) => {

		let geometries = undefined;
		hooks.beforeEach( function () {

			const parameters = {
				radius: 2,
				height: 2,
				capSegments: 20,
				radialSegments: 20,
				heightSegments: 1
			};

			geometries = [
				new CapsuleGeometry(),
				new CapsuleGeometry( parameters.radius ),
				new CapsuleGeometry( parameters.radius, parameters.height ),
				new CapsuleGeometry( parameters.radius, parameters.height, parameters.capSegments ),
				new CapsuleGeometry( parameters.radius, parameters.height, parameters.capSegments, parameters.radialSegments ),
				new CapsuleGeometry( parameters.radius, parameters.height, parameters.capSegments, parameters.radialSegments, parameters.heightSegments )
			];

		} );

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new CapsuleGeometry();
			assert.strictEqual(
				object instanceof BufferGeometry, true,
				'CapsuleGeometry extends from BufferGeometry'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new CapsuleGeometry();
			assert.ok( object, 'Can instantiate a CapsuleGeometry.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new CapsuleGeometry();
			assert.ok(
				object.type === 'CapsuleGeometry',
				'CapsuleGeometry.type should be CapsuleGeometry'
			);

		} );

		// OTHERS
		QUnit.test( 'Standard geometry tests', ( assert ) => {

			runStdGeometryTests( assert, geometries );

		} );

		QUnit.test( 'uvs', ( assert ) => {

			const geometry = new CapsuleGeometry();
			geometry.computeBoundingBox();

			const position = geometry.getAttribute( 'position' );
			const uv = geometry.getAttribute( 'uv' );
			const index = geometry.getIndex();
			const poles = [ geometry.boundingBox.min.y, geometry.boundingBox.max.y ];

			let offCenterPoles = 0;

			for ( let i = 0; i < index.count; i += 3 ) {

				const face = [ index.getX( i ), index.getX( i + 1 ), index.getX( i + 2 ) ];

				for ( const y of poles ) {

					const pole = face.filter( ( v ) => position.getY( v ) === y );
					const ring = face.filter( ( v ) => position.getY( v ) !== y );

					if ( pole.length !== 1 ) continue;

					const center = ( uv.getX( ring[ 0 ] ) + uv.getX( ring[ 1 ] ) ) / 2;

					if ( Math.abs( uv.getX( pole[ 0 ] ) - center ) > 1e-6 ) offCenterPoles ++;

				}

			}

			assert.strictEqual( offCenterPoles, 0, 'Pole uvs are centered between their ring vertices.' );

		} );

	} );

} );
