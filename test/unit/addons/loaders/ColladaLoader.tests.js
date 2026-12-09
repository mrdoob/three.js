import { ColladaLoader } from '../../../../examples/jsm/loaders/ColladaLoader.js';

function triangle( id ) {

	return `
		<geometry id="${ id }">
			<mesh>
				<source id="${ id }-positions">
					<float_array id="${ id }-array" count="9">0 0 0 1 0 0 0 1 0</float_array>
					<technique_common>
						<accessor source="#${ id }-array" count="3" stride="3">
							<param name="X" type="float"/>
							<param name="Y" type="float"/>
							<param name="Z" type="float"/>
						</accessor>
					</technique_common>
				</source>
				<vertices id="${ id }-vertices">
					<input semantic="POSITION" source="#${ id }-positions"/>
				</vertices>
				<triangles count="1">
					<input semantic="VERTEX" source="#${ id }-vertices" offset="0"/>
					<p>0 1 2</p>
				</triangles>
			</mesh>
		</geometry>`;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'ColladaLoader', () => {

			QUnit.test( 'nodes without id in library_nodes', ( assert ) => {

				const dae = `<?xml version="1.0" encoding="utf-8"?>
					<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
						<asset/>
						<library_geometries>${ triangle( 'a' ) }${ triangle( 'b' ) }</library_geometries>
						<library_nodes>
							<node id="part">
								<node name="child_a"><instance_geometry url="#a"/></node>
								<node name="child_b"><instance_geometry url="#b"/></node>
							</node>
						</library_nodes>
						<library_visual_scenes>
							<visual_scene id="scene">
								<node name="root"><instance_node url="#part"/></node>
							</visual_scene>
						</library_visual_scenes>
						<scene><instance_visual_scene url="#scene"/></scene>
					</COLLADA>`;

				const { scene } = new ColladaLoader().parse( dae, '' );

				const names = [];
				scene.traverse( ( object ) => {

					if ( object.isMesh ) names.push( object.name );

				} );

				assert.deepEqual( names.sort(), [ 'child_a', 'child_b' ], 'both child nodes are loaded' );

			} );

		} );

	} );

} );
