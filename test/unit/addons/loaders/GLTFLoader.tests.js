import { GLTFLoader } from '../../../../examples/jsm/loaders/GLTFLoader.js';
import { GLTFGaussianSplatLoaderExtension } from '../../../../examples/jsm/loaders/GLTFGaussianSplatLoaderExtension.js';
import { GLTFExporter } from '../../../../examples/jsm/exporters/GLTFExporter.js';
import { makeClipAdditive } from '../../../../src/animation/AnimationUtils.js';
import { unpackSphericalHarmonicsBand } from '../utils/GaussianSplatTestUtils.js';

const EPS = 1e-6;
const FLOAT = 5126;
const UNSIGNED_BYTE = 5121;

function closeTo( assert, actual, expected, message ) {

	assert.ok( Math.abs( actual - expected ) < EPS, `${ message }: ${ actual } ~= ${ expected }` );

}

function arrayBufferToBase64( buffer ) {

	let binary = '';
	const bytes = new Uint8Array( buffer );

	for ( let i = 0; i < bytes.length; i ++ ) {

		binary += String.fromCharCode( bytes[ i ] );

	}

	return btoa( binary );

}

function createGaussianSplatGLTF( { sphericalHarmonicsDegree = 0 } = {} ) {

	const chunks = [];
	const bufferViews = [];
	const accessors = [];
	const attributes = {};
	let byteOffset = 0;

	function addAccessor( array, type, componentType, normalized = false, min = undefined, max = undefined ) {

		while ( byteOffset % 4 !== 0 ) {

			chunks.push( new Uint8Array( [ 0 ] ) );
			byteOffset ++;

		}

		const bytes = new Uint8Array( array.buffer, array.byteOffset, array.byteLength );
		const bufferView = bufferViews.push( {
			buffer: 0,
			byteOffset,
			byteLength: bytes.byteLength
		} ) - 1;
		const accessor = {
			bufferView,
			componentType,
			count: 1,
			type
		};

		if ( normalized === true ) accessor.normalized = true;
		if ( min !== undefined ) accessor.min = min;
		if ( max !== undefined ) accessor.max = max;

		chunks.push( bytes );
		byteOffset += bytes.byteLength;

		return accessors.push( accessor ) - 1;

	}

	const position = addAccessor( new Float32Array( [ 1, 2, 3 ] ), 'VEC3', FLOAT, false, [ 1, 2, 3 ], [ 1, 2, 3 ] );
	const scale = addAccessor( new Float32Array( [ 2, 3, 4 ] ), 'VEC3', FLOAT );
	const rotation = addAccessor( new Int8Array( [ 0, 0, 0, 127 ] ), 'VEC4', 5120, true );
	const opacity = addAccessor( new Uint8Array( [ 128 ] ), 'SCALAR', UNSIGNED_BYTE, true );
	const sh0 = addAccessor( new Float32Array( [ 0, 0, 0 ] ), 'VEC3', FLOAT );

	attributes.POSITION = position;
	attributes[ 'KHR_gaussian_splatting:SCALE' ] = scale;
	attributes[ 'KHR_gaussian_splatting:ROTATION' ] = rotation;
	attributes[ 'KHR_gaussian_splatting:OPACITY' ] = opacity;
	attributes[ 'KHR_gaussian_splatting:SH_DEGREE_0_COEF_0' ] = sh0;

	for ( let degree = 1; degree <= sphericalHarmonicsDegree; degree ++ ) {

		const coefficientCount = degree * 2 + 1;

		for ( let coefficient = 0; coefficient < coefficientCount; coefficient ++ ) {

			attributes[ `KHR_gaussian_splatting:SH_DEGREE_${ degree }_COEF_${ coefficient }` ] = addAccessor(
				new Float32Array( [ ( coefficient + 1 ) / 128, ( coefficient + 2 ) / 128, ( coefficient + 3 ) / 128 ] ),
				'VEC3',
				FLOAT
			);

		}

	}

	const buffer = new Uint8Array( byteOffset );
	let offset = 0;

	for ( const chunk of chunks ) {

		buffer.set( chunk, offset );
		offset += chunk.byteLength;

	}

	return {
		asset: { version: '2.0' },
		scene: 0,
		scenes: [ { nodes: [ 0 ] } ],
		nodes: [ { mesh: 0 } ],
		meshes: [ {
			primitives: [ {
				mode: 0,
				attributes,
				extensions: {
					KHR_gaussian_splatting: {
						kernel: 'ellipse',
						colorSpace: 'srgb_rec709_display'
					}
				}
			} ]
		} ],
		accessors,
		bufferViews,
		buffers: [ {
			byteLength: buffer.byteLength,
			uri: 'data:application/octet-stream;base64,' + arrayBufferToBase64( buffer.buffer )
		} ],
		extensionsUsed: [ 'KHR_gaussian_splatting' ]
	};

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'GLTFLoader', () => {

			QUnit.test( 'preserve mesh structure separates nodes, meshes, and primitives', async ( assert ) => {

				const extensionName = 'VENDOR_metadata';
				const extension = value => ( { [ extensionName ]: { value } } );
				const primitive = value => ( { attributes: { POSITION: 0 }, extras: { value }, extensions: extension( value ) } );
				const json = {
					asset: { version: '2.0' },
					scenes: [ { nodes: [ 0, 2 ] } ],
					nodes: [
						{ mesh: 0, name: 'Root', children: [ 1 ], translation: [ 1, 2, 3 ], extras: { value: 'node' }, extensions: extension( 'node' ) },
						{ mesh: 1, name: 'Child' },
						{ mesh: 0, name: 'Other' }
					],
					meshes: [
						{ name: 'Shared mesh', primitives: [ primitive( 'first' ), primitive( 'second' ) ], extras: { value: 'mesh' }, extensions: extension( 'mesh' ) },
						{ name: 'ChildMesh', primitives: [ primitive( 'third' ) ] }
					],
					accessors: [ { componentType: FLOAT, count: 3, type: 'VEC3', min: [ 0, 0, 0 ], max: [ 0, 0, 0 ] } ],
					extensionsUsed: [ extensionName ]
				};

				const loader = new GLTFLoader();
				const legacy = await loader.parseAsync( json, '' );
				assert.ok( legacy.scene.getObjectByName( 'Child' ).isMesh, 'the default still returns a single primitive directly' );

				const { scene, parser } = await loader.setPreserveMeshStructure( true ).parseAsync( json, '' );
				const [ root, other ] = scene.children;
				const [ shared, child ] = root.children;
				const [ a, b ] = shared.children;
				const childMesh = child.children[ 0 ];
				const c = childMesh.children[ 0 ];

				assert.deepEqual( root.position.toArray(), [ 1, 2, 3 ] );
				assert.deepEqual( root.userData, { value: 'node', gltfExtensions: extension( 'node' ) } );
				assert.strictEqual( child.name, 'Child' );
				assert.ok( shared.isGroup && childMesh.isGroup, 'each mesh has a group, including a single primitive' );
				assert.strictEqual( childMesh.name, 'ChildMesh' );
				assert.strictEqual( shared.userData.value, 'mesh' );
				assert.deepEqual( shared.userData.gltfExtensions, extension( 'mesh' ) );
				assert.deepEqual( a.userData, { value: 'first', gltfExtensions: extension( 'first' ) } );
				assert.deepEqual( b.userData, { value: 'second', gltfExtensions: extension( 'second' ) } );
				assert.deepEqual( c.userData, { value: 'third', gltfExtensions: extension( 'third' ) } );
				assert.strictEqual( a.geometry, c.geometry, 'primitive metadata does not affect geometry caching' );
				assert.notStrictEqual( a.name, other.children[ 0 ].children[ 0 ].name, 'shared meshes have uniquely named drawable instances' );
				assert.deepEqual( parser.associations.get( root ), { nodes: 0 } );
				assert.deepEqual( parser.associations.get( shared ), { meshes: 0 } );
				assert.deepEqual( parser.associations.get( b ), { meshes: 0, primitives: 1 } );

				const exporter = new GLTFExporter();
				const exported = await exporter.parseAsync( scene, { includeCustomExtensions: true } );
				const rootDef = exported.nodes.find( node => node.name === 'Root' );
				const otherDef = exported.nodes.find( node => node.name === 'Other' );
				const meshDef = exported.meshes[ rootDef.mesh ];
				const childDef = exported.nodes[ rootDef.children[ 0 ] ];
				assert.deepEqual( rootDef.extras, json.nodes[ 0 ].extras );
				assert.deepEqual( rootDef.extensions, json.nodes[ 0 ].extensions );
				assert.strictEqual( otherDef.mesh, rootDef.mesh, 'unchanged mesh instances reuse the exported mesh' );
				assert.strictEqual( childDef.name, 'Child' );
				assert.strictEqual( exported.meshes[ childDef.mesh ].primitives.length, 1 );
				assert.strictEqual( meshDef.name, 'Shared mesh', 'the original glTF mesh name is retained' );
				assert.deepEqual( meshDef.extras, json.meshes[ 0 ].extras );
				assert.deepEqual( meshDef.extensions, json.meshes[ 0 ].extensions );
				assert.deepEqual( meshDef.primitives.map( item => item.extras ), json.meshes[ 0 ].primitives.map( item => item.extras ) );
				assert.deepEqual( meshDef.primitives.map( item => item.extensions ), json.meshes[ 0 ].primitives.map( item => item.extensions ) );

				other.children[ 0 ].children[ 0 ].userData.value = 'edited';
				const edited = await exporter.parseAsync( scene );
				assert.notStrictEqual( edited.nodes.find( node => node.name === 'Root' ).mesh,
					edited.nodes.find( node => node.name === 'Other' ).mesh, 'editing instance metadata creates a distinct mesh' );

			} );

			QUnit.test( 'child credentials', async ( assert ) => {

				const loader = new GLTFLoader().setWithCredentials( true );
				const { parser } = await loader.parseAsync( { asset: { version: '2.0' } }, '' );
				assert.strictEqual( parser.fileLoader.withCredentials, true );
				assert.strictEqual( parser.textureLoader.withCredentials, true );

			} );

			QUnit.test( 'CUBICSPLINE animations can be made additive at an interpolated frame', async ( assert ) => {

				const buffer = new Float32Array( [
					0, 1,
					0, 0, 0, 1, 2, 3, 0, 0, 0,
					0, 0, 0, 3, 4, 5, 0, 0, 0
				] );
				const json = {
					asset: { version: '2.0' },
					scene: 0,
					scenes: [ { nodes: [ 0 ] } ],
					nodes: [ {} ],
					buffers: [ { byteLength: buffer.byteLength, uri: 'data:application/octet-stream;base64,' + arrayBufferToBase64( buffer.buffer ) } ],
					bufferViews: [ { buffer: 0, byteLength: 8 }, { buffer: 0, byteOffset: 8, byteLength: 72 } ],
					accessors: [
						{ bufferView: 0, componentType: FLOAT, count: 2, type: 'SCALAR', min: [ 0 ], max: [ 1 ] },
						{ bufferView: 1, componentType: FLOAT, count: 6, type: 'VEC3' }
					],
					animations: [ {
						samplers: [ { input: 0, output: 1, interpolation: 'CUBICSPLINE' } ],
						channels: [ { sampler: 0, target: { node: 0, path: 'translation' } } ]
					} ]
				};
				const gltf = await new GLTFLoader().parseAsync( JSON.stringify( json ), '' );
				const clip = gltf.animations[ 0 ];

				makeClipAdditive( clip, 15, clip, 30 );

				assert.deepEqual( Array.from( clip.tracks[ 0 ].values ), [
					0, 0, 0, - 1, - 1, - 1, 0, 0, 0,
					0, 0, 0, 1, 1, 1, 0, 0, 0
				], 'Subtracts the interpolated reference value and preserves tangents' );

			} );

			QUnit.test( 'loads KHR_gaussian_splatting primitives as GaussianSplat', async ( assert ) => {

				const loader = new GLTFLoader();
				loader.register( function ( parser ) {

					return new GLTFGaussianSplatLoaderExtension( parser );

				} );

				const gltf = await loader.parseAsync( JSON.stringify( createGaussianSplatGLTF() ), '' );
				const mesh = gltf.scene.children[ 0 ];
				const covariances = mesh.splatGeometry.getAttribute( 'covariance' ).array;

				assert.ok( mesh.isGaussianSplat, 'creates GaussianSplat' );
				assert.deepEqual( Array.from( mesh.splatGeometry.getAttribute( 'position' ).array ), [ 1, 2, 3 ], 'loads centers' );
				closeTo( assert, covariances[ 0 ], 4, 'covariance xx' );
				closeTo( assert, covariances[ 3 ], 9, 'covariance yy' );
				closeTo( assert, covariances[ 5 ], 16, 'covariance zz' );
				assert.deepEqual( Array.from( mesh.splatGeometry.getAttribute( 'color' ).array ), [ 128, 128, 128, 128 ], 'loads degree-0 color and opacity' );

			} );

			QUnit.test( 'loads KHR_gaussian_splatting spherical harmonics attributes', async ( assert ) => {

				const loader = new GLTFLoader();
				loader.register( function ( parser ) {

					return new GLTFGaussianSplatLoaderExtension( parser );

				} );

				const gltf = await loader.parseAsync( JSON.stringify( createGaussianSplatGLTF( { sphericalHarmonicsDegree: 1 } ) ), '' );
				const mesh = gltf.scene.children[ 0 ];

				assert.deepEqual( Array.from( unpackSphericalHarmonicsBand( mesh.splatGeometry.getAttribute( 'sphericalHarmonics1' ).array, 1, 1 ) ), [
					129, 130, 131,
					130, 131, 132,
					131, 132, 133
				], 'loads SH1 coefficients' );

			} );

		} );

	} );

} );
