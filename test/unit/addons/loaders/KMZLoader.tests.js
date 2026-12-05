import { KMZLoader } from '../../../../examples/jsm/loaders/KMZLoader.js';
import { strToU8, zipSync } from '../../../../examples/jsm/libs/fflate.module.js';

import { CONSOLE_LEVEL } from '../../utils/console-wrapper.js';

// A KMZ file with a model that uses a texture.

function createKMZ() {

	const kml = '<kml><Placemark><Model><Link><href>model.dae</href></Link></Model></Placemark></kml>';

	const dae = `<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
	<asset><up_axis>Y_UP</up_axis></asset>
	<library_images><image id="image"><init_from>texture.png</init_from></image></library_images>
	<library_effects><effect id="effect"><profile_COMMON>
		<newparam sid="surface"><surface type="2D"><init_from>image</init_from></surface></newparam>
		<newparam sid="sampler"><sampler2D><source>surface</source></sampler2D></newparam>
		<technique sid="common"><lambert><diffuse><texture texture="sampler" texcoord="UVMap"/></diffuse></lambert></technique>
	</profile_COMMON></effect></library_effects>
	<library_materials><material id="material"><instance_effect url="#effect"/></material></library_materials>
	<library_geometries><geometry id="geometry"><mesh>
		<source id="positions">
			<float_array id="positions-array" count="9">0 0 0 1 0 0 0 1 0</float_array>
			<technique_common><accessor source="#positions-array" count="3" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common>
		</source>
		<vertices id="vertices"><input semantic="POSITION" source="#positions"/></vertices>
		<triangles material="material" count="1"><input semantic="VERTEX" source="#vertices" offset="0"/><p>0 1 2</p></triangles>
	</mesh></geometry></library_geometries>
	<library_visual_scenes><visual_scene id="scene"><node><instance_geometry url="#geometry"><bind_material><technique_common>
		<instance_material symbol="material" target="#material"/>
	</technique_common></bind_material></instance_geometry></node></visual_scene></library_visual_scenes>
	<scene><instance_visual_scene url="#scene"/></scene>
</COLLADA>`;

	// 1x1 PNG

	const png = Uint8Array.from( atob( 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' ), ( c ) => c.charCodeAt( 0 ) );

	const zip = zipSync( { 'doc.kml': strToU8( kml ), 'model.dae': strToU8( dae ), 'texture.png': png } );

	return zip.buffer.slice( zip.byteOffset, zip.byteOffset + zip.byteLength );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'KMZLoader', ( hooks ) => {

			const createObjectURL = URL.createObjectURL;
			const revokeObjectURL = URL.revokeObjectURL;

			hooks.afterEach( () => {

				URL.createObjectURL = createObjectURL;
				URL.revokeObjectURL = revokeObjectURL;

			} );

			QUnit.test( 'revokes the object URLs of the textures', ( assert ) => {

				assert.timeout( 5000 );

				const done = assert.async();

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

				console.level = CONSOLE_LEVEL.WARN; // the loader logs the files it loads

				const { scene } = new KMZLoader().parse( createKMZ() );

				console.level = CONSOLE_LEVEL.DEFAULT;

				let map = null;

				scene.traverse( ( object ) => {

					if ( object.material ) map = object.material.map;

				} );

				// the image is assigned to the texture as soon as it is loaded

				function check() {

					if ( map.image === null ) {

						setTimeout( check, 10 );
						return;

					}

					assert.ok( created.size > 0, 'The texture is loaded from an object URL.' );
					assert.ok( [ ...created ].every( ( url ) => revoked.has( url ) ), 'Every object URL is revoked.' );

					done();

				}

				check();

			} );

		} );

	} );

} );
