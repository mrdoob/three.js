import { FBXLoader } from '../../../../examples/jsm/loaders/FBXLoader.js';
import { LoadingManager } from '../../../../src/loaders/LoadingManager.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'FBXLoader', () => {

			QUnit.test( 'morphAttributes length match geometry position length', ( assert ) => {

				const fbxLoader = new FBXLoader();
				const done = assert.async();
				fbxLoader.load( '/examples/models/fbx/morph_test.fbx', ( fbx ) => {

					const mesh = fbx.children[ 0 ];
					const baseGeometryLength = mesh.geometry.attributes.position.count;
					const morphAttributesLength = mesh.geometry.morphAttributes.position[ 0 ].count;

					assert.ok( baseGeometryLength === morphAttributesLength, 'length is the same' );
					done();

				} );

			} );

			QUnit.test( 'revokes the object URLs of embedded textures', ( assert ) => {

				const done = assert.async();

				const created = new Set();
				const revoked = new Set();

				const createObjectURL = URL.createObjectURL;
				const revokeObjectURL = URL.revokeObjectURL;

				URL.createObjectURL = function ( object ) {

					const url = createObjectURL.call( this, object );
					created.add( url );

					return url;

				};

				URL.revokeObjectURL = function ( url ) {

					revoked.add( url );
					revokeObjectURL.call( this, url );

				};

				// the manager signals when the model and its embedded textures are loaded

				const manager = new LoadingManager();
				manager.onLoad = () => {

					URL.createObjectURL = createObjectURL;
					URL.revokeObjectURL = revokeObjectURL;

					assert.ok( created.size > 0, 'The embedded texture is loaded from an object URL.' );
					assert.ok( [ ...created ].every( ( url ) => revoked.has( url ) ), 'Every object URL is revoked.' );

					done();

				};

				new FBXLoader( manager ).load( '/examples/models/fbx/monkey_embedded_texture.fbx' );

			} );

		} );

	} );

} );
