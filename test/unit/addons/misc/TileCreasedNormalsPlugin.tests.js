import { BoxGeometry, Group, Mesh } from 'three';
import { TileCreasedNormalsPlugin } from '../../../../examples/jsm/misc/TileCreasedNormalsPlugin.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Misc', () => {

		QUnit.module( 'TileCreasedNormalsPlugin', ( hooks ) => {

			const createObjectURL = URL.createObjectURL;
			const revokeObjectURL = URL.revokeObjectURL;

			hooks.afterEach( () => {

				URL.createObjectURL = createObjectURL;
				URL.revokeObjectURL = revokeObjectURL;

			} );

			QUnit.test( 'revokes the object URL of its worker', async ( assert ) => {

				assert.timeout( 10000 );

				const created = new Set();
				const revoked = new Set();

				URL.createObjectURL = function ( object ) {

					const url = createObjectURL.call( this, object );
					created.add( url );

					return url;

				};

				URL.revokeObjectURL = function ( url ) {

					revoked.add( url );
					revokeObjectURL.call( this, url );

				};

				const plugin = new TileCreasedNormalsPlugin();

				try {

					assert.ok( created.size > 0, 'The worker is created from an object URL.' );
					assert.ok( [ ...created ].every( ( url ) => revoked.has( url ) ), 'Every object URL is revoked.' );

					// the worker runs although its URL is revoked

					const mesh = new Mesh( new BoxGeometry() );

					await plugin.processTileModel( new Group().add( mesh ) );

					assert.strictEqual( mesh.geometry.getAttribute( 'normal' ).count, 36, 'The worker computes the normals.' );

				} finally {

					plugin.dispose();

				}

			} );

		} );

	} );

} );
