import { MTLLoader } from '../../../../examples/jsm/loaders/MTLLoader.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'MTLLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new MTLLoader();

				assert.ok( loader instanceof MTLLoader, 'Can instantiate an MTLLoader.' );

			} );

			QUnit.test( 'parse() accepts tabs between a keyword and its value', ( assert ) => {

				const text = [
					'newmtl\tred',
					'Kd\t1 0 0',
					'Ns\t10',
					'map_Kd\tred.png',
					'',
					'newmtl blue',
					'Kd 0 0 1',
				].join( '\n' );

				const { materialsInfo } = new MTLLoader().parse( text, '' );

				assert.deepEqual( Object.keys( materialsInfo ), [ 'red', 'blue' ], 'Both materials are read' );
				assert.deepEqual( materialsInfo.red.kd, [ 1, 0, 0 ], 'Color after a tab' );
				assert.strictEqual( materialsInfo.red.ns, '10', 'Value after a tab' );
				assert.strictEqual( materialsInfo.red.map_kd, 'red.png', 'Map after a tab' );
				assert.deepEqual( materialsInfo.blue.kd, [ 0, 0, 1 ], 'Color after a space' );

			} );

			QUnit.test( 'parse() keeps spaces inside a material name', ( assert ) => {

				const { materialsInfo } = new MTLLoader().parse( 'newmtl my material\nKd 1 1 1\n', '' );

				assert.ok( materialsInfo[ 'my material' ], 'Name with a space' );

			} );

		} );

	} );

} );
