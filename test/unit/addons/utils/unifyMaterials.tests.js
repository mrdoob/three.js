import { MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Texture } from 'three';
import { unifyMaterials } from '../../../../examples/jsm/utils/unifyMaterials.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Utils', () => {

		QUnit.module( 'unifyMaterials', () => {

			QUnit.test( 'lists only the maps and features that vary', ( assert ) => {

				const map = new Texture();
				const normalMap = new Texture();

				const a = new MeshPhysicalMaterial( { map, normalMap } );
				const b = new MeshPhysicalMaterial( { normalMap, clearcoat: 1 } );
				const standard = new MeshStandardMaterial( { map } );
				const basic = new MeshBasicMaterial( { map } );

				unifyMaterials( [ a, b, b, standard, basic ] );

				assert.deepEqual( a.dynamic, [ 'clearcoat', 'map' ] );
				assert.deepEqual( b.dynamic, a.dynamic );
				assert.deepEqual( standard.dynamic, [], 'types are unified separately' );
				assert.strictEqual( basic.dynamic, undefined, 'other types are ignored' );

				const version = a.version;
				unifyMaterials( new Set( [ a, b ] ) );
				assert.strictEqual( a.version, version, 'unchanged lists do not trigger an update' );

			} );

		} );

	} );

} );
