import {
	AnimationClip,
	Bone,
	BufferGeometry,
	Float32BufferAttribute,
	Group,
	InstancedMesh,
	Line,
	Matrix4,
	Mesh,
	MeshStandardMaterial,
	NumberKeyframeTrack,
	Object3D,
	Skeleton,
	SkinnedMesh,
	Uint16BufferAttribute,
	VectorKeyframeTrack
} from 'three';
import { GLTFExporter } from '../../../../examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from '../../../../examples/jsm/loaders/GLTFLoader.js';

function createTriangle() {

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'position', new Float32BufferAttribute( [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ], 3 ) );
	return geometry;

}

function createMeshGroup( ...children ) {

	const group = new Group();
	group.gltfMesh = true;
	group.add( ...children );
	return group;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Exporters', () => {

		QUnit.module( 'GLTFExporter', () => {

			QUnit.test( 'a marked group exports drawable children as primitives', async ( assert ) => {

				const geometry = createTriangle();
				const red = new MeshStandardMaterial( { color: 0xff0000 } );
				const blue = new MeshStandardMaterial( { color: 0x0000ff } );
				const triangle = new Mesh( geometry, red );
				const line = new Line( geometry, blue );
				const hidden = new Mesh( geometry, blue );
				const group = createMeshGroup( triangle, line, hidden );
				group.name = 'Drawables';
				group.userData.part = 'assembly';
				triangle.userData.part = 'surface';
				line.userData.part = 'outline';
				hidden.visible = false;

				const child = new Object3D();
				child.name = 'Anchor';
				group.add( child );

				const exporter = new GLTFExporter();
				const json = await exporter.parseAsync( group );
				const node = json.nodes[ json.scenes[ 0 ].nodes[ 0 ] ];
				const mesh = json.meshes[ node.mesh ];
				const [ surface, outline ] = mesh.primitives;

				assert.strictEqual( json.nodes.length, 2, 'only the group and anchor are nodes' );
				assert.strictEqual( json.nodes[ node.children[ 0 ] ].name, 'Anchor' );
				assert.strictEqual( json.meshes.length, 1 );
				assert.strictEqual( mesh.name, 'Drawables' );
				assert.deepEqual( mesh.extras, { part: 'assembly' } );
				assert.strictEqual( mesh.primitives.length, 2, 'the hidden drawable is omitted' );
				assert.deepEqual( [ surface.mode, outline.mode ], [ 4, 3 ], 'each primitive retains its draw mode' );
				assert.notStrictEqual( surface.material, outline.material );
				assert.strictEqual( surface.attributes.POSITION, outline.attributes.POSITION, 'shared attributes reuse accessors' );
				assert.deepEqual( [ surface.extras, outline.extras ], [ { part: 'surface' }, { part: 'outline' } ] );

				const all = await exporter.parseAsync( group, { onlyVisible: false } );
				assert.strictEqual( all.meshes[ 0 ].primitives.length, 3 );
				assert.strictEqual( group.children.length, 4, 'export leaves the input hierarchy intact' );

			} );

			QUnit.test( 'unmarked groups and incompatible drawables retain their nodes', async ( assert ) => {

				const geometry = createTriangle();
				const material = new MeshStandardMaterial();
				const first = new Mesh( geometry, material );
				const second = new Mesh( geometry, material );
				const group = new Group().add( first, second );
				const exporter = new GLTFExporter();

				let json = await exporter.parseAsync( group );
				assert.strictEqual( json.nodes.length, 3, 'ordinary groups retain their drawable nodes' );
				assert.deepEqual( json.nodes[ 0 ].children, [ 1, 2 ] );
				assert.strictEqual( json.nodes[ 1 ].mesh, json.nodes[ 2 ].mesh, 'the mesh cache is shared by ordinary nodes' );

				group.gltfMesh = true;
				second.matrixAutoUpdate = false;
				second.matrix.makeTranslation( 2, 0, 0 );

				json = await exporter.parseAsync( group );
				assert.deepEqual( json.nodes[ 0 ].children, [ 1, 2 ] );
				assert.strictEqual( json.nodes[ 2 ].matrix[ 12 ], 2, 'manual matrices remain on their nodes' );

				second.matrix.identity();
				const track = new VectorKeyframeTrack( second.uuid + '.position', [ 0, 1 ], [ 0, 0, 0, 2, 0, 0 ] );
				json = await exporter.parseAsync( group, { animations: [ new AnimationClip( 'Move', - 1, [ track ] ) ] } );
				assert.strictEqual( json.nodes.length, 3, 'a drawable with its own transform animation retains its node' );
				assert.strictEqual( json.animations[ 0 ].channels[ 0 ].target.node, 2 );

			} );

			QUnit.test( 'the writeMesh hook receives a drawable for grouped meshes', async ( assert ) => {

				const first = new Mesh( createTriangle() );
				const second = new Line( createTriangle() );
				const group = createMeshGroup( first, second );
				const exporter = new GLTFExporter();
				const drawables = [];

				exporter.register( () => ( {
					writeMesh( mesh, meshDef ) {

						drawables.push( mesh );
						meshDef.extras = { vertexCount: mesh.geometry.getAttribute( 'position' ).count };

					}
				} ) );

				const grouped = await exporter.parseAsync( group );
				assert.strictEqual( drawables.length, 1 );
				assert.strictEqual( drawables[ 0 ], first );
				assert.strictEqual( grouped.meshes[ 0 ].primitives.length, 2 );
				assert.deepEqual( grouped.meshes[ 0 ].extras, { vertexCount: 3 } );

				const single = await exporter.parseAsync( second );
				assert.strictEqual( drawables.length, 2 );
				assert.strictEqual( drawables[ 1 ], second );
				assert.deepEqual( single.meshes[ 0 ].extras, { vertexCount: 3 } );

			} );

			QUnit.test( 'material groups and individual drawables can share a glTF mesh', async ( assert ) => {

				const geometry = createTriangle();
				const position = geometry.getAttribute( 'position' ).array;
				geometry.setAttribute( 'position', new Float32BufferAttribute( [ ...position, ...position ], 3 ) );
				geometry.addGroup( 0, 3, 0 );
				geometry.addGroup( 3, 3, 1 );
				const firstMaterial = new MeshStandardMaterial();
				const secondMaterial = new MeshStandardMaterial();
				const multiMaterial = new Mesh( geometry, [ firstMaterial, secondMaterial ] );
				const singleMaterial = new Mesh( createTriangle(), firstMaterial );

				const json = await new GLTFExporter().parseAsync( createMeshGroup( multiMaterial, singleMaterial ) );
				const primitives = json.meshes[ 0 ].primitives;

				assert.strictEqual( primitives.length, 3 );
				assert.deepEqual( primitives.map( primitive => primitive.material ), [ 0, 1, 0 ] );
				assert.deepEqual( primitives.slice( 0, 2 ).map( primitive => json.accessors[ primitive.indices ].count ), [ 3, 3 ] );
				assert.strictEqual( json.bufferViews[ json.accessors[ primitives[ 0 ].indices ].bufferView ].target, 34963 );
				assert.strictEqual( geometry.index, null, 'synthesized indices stay within the export' );

			} );

			QUnit.test( 'compatible skinning is shared by grouped primitives', async ( assert ) => {

				const geometry = createTriangle();
				geometry.setAttribute( 'skinIndex', new Uint16BufferAttribute( new Uint16Array( 12 ), 4 ) );
				geometry.setAttribute( 'skinWeight', new Float32BufferAttribute( [ 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0 ], 4 ) );

				const joint = new Bone();
				const skeleton = new Skeleton( [ joint ] );
				const first = new SkinnedMesh( geometry );
				const second = new SkinnedMesh( geometry );
				first.bind( skeleton, new Matrix4() );
				second.bind( skeleton, new Matrix4() );

				const root = new Object3D().add( createMeshGroup( first, second ), joint );
				const json = await new GLTFExporter().parseAsync( root );
				const node = json.nodes[ 0 ];
				assert.strictEqual( json.meshes[ node.mesh ].primitives.length, 2 );
				assert.deepEqual( json.skins[ node.skin ].joints, node.children );

				const { scene } = await new GLTFLoader().setPreserveMeshStructure( true ).parseAsync( json, '' );
				const [ a, b ] = scene.children[ 0 ].children[ 0 ].children;
				assert.ok( a.isSkinnedMesh && b.isSkinnedMesh );
				assert.strictEqual( a.skeleton, b.skeleton );

			} );

			QUnit.test( 'compatible GPU instancing is shared by grouped primitives', async ( assert ) => {

				const geometry = createTriangle();
				const first = new InstancedMesh( geometry, new MeshStandardMaterial(), 2 );
				const second = new InstancedMesh( geometry, new MeshStandardMaterial(), 2 );
				const transform = new Matrix4().makeTranslation( 1, 2, 3 );
				first.setMatrixAt( 1, transform );
				second.setMatrixAt( 1, transform );

				const exporter = new GLTFExporter();
				const group = createMeshGroup( first, second );
				const json = await exporter.parseAsync( group );
				const node = json.nodes[ 0 ];
				assert.strictEqual( json.meshes[ node.mesh ].primitives.length, 2 );
				assert.ok( node.extensions.EXT_mesh_gpu_instancing );

				const { scene } = await new GLTFLoader().setPreserveMeshStructure( true ).parseAsync( json, '' );
				const [ a, b ] = scene.children[ 0 ].children[ 0 ].children;
				assert.ok( a.isInstancedMesh && b.isInstancedMesh );
				b.getMatrixAt( 1, transform );
				assert.deepEqual( transform.elements.slice( 12, 15 ), [ 1, 2, 3 ] );

				second.setMatrixAt( 1, new Matrix4() );
				const incompatible = await exporter.parseAsync( group );
				assert.strictEqual( incompatible.nodes.length, 3, 'different instance transforms require separate nodes' );

			} );

			QUnit.test( 'a mesh with animated morph targets exports one weight channel', async ( assert ) => {

				const geometry = createTriangle();
				const target = new Float32BufferAttribute( [ 0, 0, 1, 1, 0, 1, 0, 1, 1 ], 3 );
				target.name = 'Raised';
				geometry.morphAttributes.position = [ target ];

				const a = new Mesh( geometry );
				const b = new Mesh( geometry );
				a.name = 'Surface';
				b.name = 'Backing';

				const tracks = [ a, b ].map( mesh => new NumberKeyframeTrack( mesh.name + '.morphTargetInfluences', [ 0, 1 ], [ 0, 1 ] ) );
				const clip = new AnimationClip( 'Raise', - 1, tracks );
				const group = createMeshGroup( a, b );
				const exporter = new GLTFExporter();
				const binary = await exporter.parseAsync( group, { animations: [ clip ], binary: true } );
				const { scene, animations } = await new GLTFLoader().setPreserveMeshStructure( true ).parseAsync( binary, '' );
				const node = scene.children[ 0 ];
				assert.strictEqual( node.children[ 0 ].children.length, 2 );
				assert.strictEqual( animations[ 0 ].tracks.length, 2, 'both drawables are animated in three.js' );

				const json = await exporter.parseAsync( node, { animations } );
				assert.strictEqual( json.nodes.length, 1 );
				assert.strictEqual( json.meshes[ 0 ].primitives.length, 2 );
				assert.deepEqual( json.animations[ 0 ].channels, [ { sampler: 0, target: { node: 0, path: 'weights' } } ] );
				assert.deepEqual( json.meshes[ 0 ].extras.targetNames, [ 'Raised' ] );

				tracks[ 1 ].values[ 1 ] = 0.5;
				const incompatible = await exporter.parseAsync( group, { animations: [ clip ] } );
				assert.strictEqual( incompatible.nodes.length, 3, 'independent weight animation requires separate nodes' );
				assert.strictEqual( incompatible.animations[ 0 ].channels.length, 2 );

			} );

		} );

	} );

} );
