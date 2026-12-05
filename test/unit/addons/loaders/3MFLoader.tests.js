import { LoadingManager } from 'three';
import { ThreeMFLoader } from '../../../../examples/jsm/loaders/3MFLoader.js';
import { strToU8, zipSync } from '../../../../examples/jsm/libs/fflate.module.js';

// 1x1 PNG

const PNG = Uint8Array.from( atob( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' ), ( c ) => c.charCodeAt( 0 ) );

// A 3MF file with a triangle that uses the given data as its texture.

function create3MF( texture ) {

	const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
	<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`;

	const modelRels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
	<Relationship Target="/3D/Textures/texture.png" Id="rel1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dtexture" />
</Relationships>`;

	const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
	<resources>
		<m:texture2d id="2" path="/3D/Textures/texture.png" contenttype="image/png" />
		<m:texture2dgroup id="5" texid="2">
			<m:tex2coord u="0" v="0" />
			<m:tex2coord u="1" v="0" />
			<m:tex2coord u="0" v="1" />
		</m:texture2dgroup>
		<object id="1" type="model">
			<mesh>
				<vertices>
					<vertex x="0" y="0" z="0" />
					<vertex x="1" y="0" z="0" />
					<vertex x="0" y="1" z="0" />
				</vertices>
				<triangles>
					<triangle v1="0" v2="1" v3="2" pid="5" p1="0" p2="1" p3="2" />
				</triangles>
			</mesh>
		</object>
	</resources>
	<build>
		<item objectid="1" />
	</build>
</model>`;

	const zip = zipSync( {
		'_rels/.rels': strToU8( rels ),
		'3D/_rels/3dmodel.model.rels': strToU8( modelRels ),
		'3D/3dmodel.model': strToU8( model ),
		'3D/Textures/texture.png': texture
	} );

	return zip.buffer.slice( zip.byteOffset, zip.byteOffset + zip.byteLength );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( '3MFLoader', ( hooks ) => {

			const createObjectURL = URL.createObjectURL;
			const revokeObjectURL = URL.revokeObjectURL;

			hooks.afterEach( () => {

				URL.createObjectURL = createObjectURL;
				URL.revokeObjectURL = revokeObjectURL;

			} );

			// Returns the object URLs that were created and revoked while the textures of a 3MF file were loading.

			async function load( texture ) {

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

				// the manager reports that the loading has finished when the texture is loaded or failed to load

				const manager = new LoadingManager();
				const loaded = new Promise( ( resolve ) => {

					manager.onLoad = resolve;

				} );

				new ThreeMFLoader( manager ).parse( create3MF( texture ) );

				await loaded;

				return { created, revoked };

			}

			QUnit.test( 'revokes the object URL of a texture that loads', async ( assert ) => {

				assert.timeout( 5000 );

				const { created, revoked } = await load( PNG );

				assert.ok( created.size > 0, 'The texture is loaded from an object URL.' );
				assert.ok( [ ...created ].every( ( url ) => revoked.has( url ) ), 'Every object URL is revoked.' );

			} );

			QUnit.test( 'revokes the object URL of a texture that fails to load', async ( assert ) => {

				assert.timeout( 5000 );

				const { created, revoked } = await load( new Uint8Array( 16 ) );

				assert.ok( created.size > 0, 'The texture is loaded from an object URL.' );
				assert.ok( [ ...created ].every( ( url ) => revoked.has( url ) ), 'Every object URL is revoked.' );

			} );

		} );

	} );

} );
