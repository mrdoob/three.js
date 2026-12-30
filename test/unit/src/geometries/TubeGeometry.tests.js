import { assert, beforeEach, describe, test } from 'vitest';

import { TubeGeometry } from '../../../../src/geometries/TubeGeometry.js';

import { CurvePath } from '../../../../src/extras/core/CurvePath.js';
import { LineCurve3 } from '../../../../src/extras/curves/LineCurve3.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { ObjectLoader } from '../../../../src/loaders/ObjectLoader.js';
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
		test( 'toJSON / fromJSON (CurvePath)', () => {

			const line = new LineCurve3( new Vector3(), new Vector3( 1, 0, 0 ) );
			const path = new CurvePath();
			path.add( line );

			const expected = TubeGeometry.fromJSON( new TubeGeometry( line ).toJSON() );
			const reloaded = TubeGeometry.fromJSON( new TubeGeometry( path ).toJSON() );

			assert.strictEqual( reloaded.attributes.position.count, expected.attributes.position.count );
			assert.deepEqual( reloaded.attributes.position.array, expected.attributes.position.array );

			const multiPath = new CurvePath();
			multiPath.add( new LineCurve3( new Vector3( 0, 0, 0 ), new Vector3( 1, 0, 0 ) ) );
			multiPath.add( new LineCurve3( new Vector3( 1, 0, 0 ), new Vector3( 1, 1, 0 ) ) );

			const multiGeo = new TubeGeometry( multiPath );
			const multiReloaded = TubeGeometry.fromJSON( multiGeo.toJSON() );

			assert.strictEqual( multiReloaded.attributes.position.count, multiGeo.attributes.position.count );
			assert.deepEqual( multiReloaded.attributes.position.array, multiGeo.attributes.position.array );

			const loadedMesh = new ObjectLoader().parse( new Mesh( new TubeGeometry( path ) ).toJSON() );

			assert.strictEqual( loadedMesh.geometry instanceof TubeGeometry, true );
			assert.strictEqual( loadedMesh.geometry.attributes.position.count, expected.attributes.position.count );

		} );

	} );

} );
