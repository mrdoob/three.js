import { BufferGeometry, Color, SRGBColorSpace } from 'three';
import { STLLoader } from '../../../../examples/jsm/loaders/STLLoader.js';

const EPS = 1e-5;

function closeTo( assert, actual, expected, message ) {

	assert.ok( Math.abs( actual - expected ) < EPS, `${ message }: ${ actual } ~= ${ expected }` );

}

function createBinarySTL( faces, options = {} ) {

	const { withColors = false, defaultColor = [ 204, 102, 51, 255 ] } = options;
	const buffer = new ArrayBuffer( 84 + faces.length * 50 );
	const view = new DataView( buffer );
	const bytes = new Uint8Array( buffer );

	if ( withColors ) {

		const header = 'COLOR=';
		for ( let i = 0; i < header.length; i ++ ) bytes[ i ] = header.charCodeAt( i );
		bytes[ 6 ] = defaultColor[ 0 ];
		bytes[ 7 ] = defaultColor[ 1 ];
		bytes[ 8 ] = defaultColor[ 2 ];
		bytes[ 9 ] = defaultColor[ 3 ];

	}

	view.setUint32( 80, faces.length, true );

	for ( let i = 0; i < faces.length; i ++ ) {

		const f = faces[ i ];
		const off = 84 + i * 50;

		view.setFloat32( off, f.normal[ 0 ], true );
		view.setFloat32( off + 4, f.normal[ 1 ], true );
		view.setFloat32( off + 8, f.normal[ 2 ], true );

		for ( let v = 0; v < 3; v ++ ) {

			view.setFloat32( off + 12 + v * 12, f.vertices[ v ][ 0 ], true );
			view.setFloat32( off + 16 + v * 12, f.vertices[ v ][ 1 ], true );
			view.setFloat32( off + 20 + v * 12, f.vertices[ v ][ 2 ], true );

		}

		view.setUint16( off + 48, f.attr || 0, true );

	}

	return buffer;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'STLLoader', () => {

			QUnit.test( 'parses binary STL with even and odd face counts', ( assert ) => {

				const loader = new STLLoader();
				const faces = [
					{ normal: [ 0, 0, 1 ], vertices: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 0, 1, 0 ]] },
					{ normal: [ 0, 1, 0 ], vertices: [[ 1, 2, 3 ], [ 4, 5, 6 ], [ 7, 8, 9 ]] },
					{ normal: [ - 1, 0, 0 ], vertices: [[ - 1.5, 2.25, - 3.75 ], [ 0.5, - 0.5, 1.25 ], [ 3, 4, 5 ]] }
				];

				const geometry = loader.parse( createBinarySTL( faces ) );

				assert.ok( geometry instanceof BufferGeometry, 'returns BufferGeometry' );
				assert.strictEqual( geometry.getAttribute( 'position' ).count, 9, '3 faces = 9 vertices' );
				assert.strictEqual( geometry.getAttribute( 'normal' ).count, 9, '3 faces = 9 normals' );
				assert.strictEqual( geometry.getAttribute( 'color' ), undefined, 'no color attribute' );
				assert.notOk( geometry.hasColors, 'hasColors is falsy' );

				const pos = geometry.getAttribute( 'position' ).array;
				const norm = geometry.getAttribute( 'normal' ).array;

				// Face 0 (even)
				assert.deepEqual( Array.from( pos.slice( 0, 9 ) ), [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ], 'face 0 positions' );
				assert.deepEqual( Array.from( norm.slice( 0, 9 ) ), [ 0, 0, 1, 0, 0, 1, 0, 0, 1 ], 'face 0 normals' );

				// Face 1 (odd, 2-byte unaligned boundary)
				assert.deepEqual( Array.from( pos.slice( 9, 18 ) ), [ 1, 2, 3, 4, 5, 6, 7, 8, 9 ], 'face 1 positions' );
				assert.deepEqual( Array.from( norm.slice( 9, 18 ) ), [ 0, 1, 0, 0, 1, 0, 0, 1, 0 ], 'face 1 normals' );

				// Face 2 (trailing odd face)
				assert.deepEqual( Array.from( pos.slice( 18, 27 ) ), [ - 1.5, 2.25, - 3.75, 0.5, - 0.5, 1.25, 3, 4, 5 ], 'face 2 positions' );
				assert.deepEqual( Array.from( norm.slice( 18, 27 ) ), [ - 1, 0, 0, - 1, 0, 0, - 1, 0, 0 ], 'face 2 normals' );

			} );

			QUnit.test( 'parses binary STL with Magics vertex colors', ( assert ) => {

				const loader = new STLLoader();
				// Face 0: custom RGB555 (r=31, g=15, b=0) -> bit 15 = 0
				// Face 1: default color -> bit 15 = 1
				// Face 2 (trailing odd): custom RGB555 (r=0, g=31, b=16) -> bit 15 = 0
				const faces = [
					{ normal: [ 0, 0, 1 ], vertices: [[ 0, 0, 0 ], [ 1, 0, 0 ], [ 0, 1, 0 ]], attr: ( 31 ) | ( 15 << 5 ) | ( 0 << 10 ) },
					{ normal: [ 0, 0, 1 ], vertices: [[ 1, 0, 0 ], [ 2, 0, 0 ], [ 1, 1, 0 ]], attr: 0x8000 },
					{ normal: [ 0, 0, 1 ], vertices: [[ 2, 0, 0 ], [ 3, 0, 0 ], [ 2, 1, 0 ]], attr: ( 0 ) | ( 31 << 5 ) | ( 16 << 10 ) }
				];

				const geometry = loader.parse( createBinarySTL( faces, { withColors: true, defaultColor: [ 255, 128, 0, 128 ] } ) );

				assert.strictEqual( geometry.hasColors, true, 'hasColors is true' );
				closeTo( assert, geometry.alpha, 128 / 255, 'alpha matches header' );

				const colors = geometry.getAttribute( 'color' ).array;
				assert.strictEqual( colors.length, 27, 'color array length' );

				const expected0 = new Color().setRGB( 31 / 31, 15 / 31, 0 / 31, SRGBColorSpace );
				const expected1 = new Color().setRGB( 255 / 255, 128 / 255, 0 / 255, SRGBColorSpace );
				const expected2 = new Color().setRGB( 0 / 31, 31 / 31, 16 / 31, SRGBColorSpace );

				closeTo( assert, colors[ 0 ], expected0.r, 'face 0 r' );
				closeTo( assert, colors[ 1 ], expected0.g, 'face 0 g' );
				closeTo( assert, colors[ 2 ], expected0.b, 'face 0 b' );
				closeTo( assert, colors[ 9 ], expected1.r, 'face 1 default r' );
				closeTo( assert, colors[ 10 ], expected1.g, 'face 1 default g' );
				closeTo( assert, colors[ 11 ], expected1.b, 'face 1 default b' );
				closeTo( assert, colors[ 18 ], expected2.r, 'face 2 r' );
				closeTo( assert, colors[ 19 ], expected2.g, 'face 2 g' );
				closeTo( assert, colors[ 20 ], expected2.b, 'face 2 b' );

			} );

			QUnit.test( 'parses ASCII STL (string and ArrayBuffer) with multiple solids and scientific notation', ( assert ) => {

				const ascii = [
					'solid part_one',
					'  facet normal 0.000000e+000 0.000000e+000 -1.000000e+000',
					'    outer loop',
					'      vertex -2.506665e-002 1.984229e-001 -8.000000e-002',
					'      vertex +0.5 .25 1.',
					'      vertex 1.2345678901234567e-10 -4.5E+2 0',
					'    endloop',
					'  endfacet',
					'endsolid part_one',
					'solid part_two',
					'  facet normal 1 0 0',
					'    outer loop',
					'      vertex 10 20 30',
					'      vertex 40 50 60',
					'      vertex 70 80 90',
					'    endloop',
					'  endfacet',
					'endsolid part_two'
				].join( '\r\n' );

				const loader = new STLLoader();
				const fromString = loader.parse( ascii );
				const fromBuffer = loader.parse( new TextEncoder().encode( ascii ).buffer );

				for ( const [ label, geo ] of [[ 'string', fromString ], [ 'ArrayBuffer', fromBuffer ]] ) {

					assert.ok( geo instanceof BufferGeometry, `${ label }: returns BufferGeometry` );
					assert.strictEqual( geo.getAttribute( 'position' ).count, 6, `${ label }: vertex count` );
					assert.strictEqual( geo.groups.length, 2, `${ label }: 2 groups` );
					assert.deepEqual( geo.groups[ 0 ], { start: 0, count: 3, materialIndex: 0 }, `${ label }: group 0` );
					assert.deepEqual( geo.groups[ 1 ], { start: 3, count: 3, materialIndex: 1 }, `${ label }: group 1` );
					assert.deepEqual( geo.userData.groupNames, [ 'part_one', 'part_two' ], `${ label }: groupNames` );

					const pos = geo.getAttribute( 'position' ).array;
					closeTo( assert, pos[ 0 ], - 0.02506665, `${ label }: v0.x` );
					closeTo( assert, pos[ 1 ], 0.1984229, `${ label }: v0.y` );
					closeTo( assert, pos[ 2 ], - 0.08, `${ label }: v0.z` );
					closeTo( assert, pos[ 3 ], 0.5, `${ label }: v1.x` );
					closeTo( assert, pos[ 4 ], 0.25, `${ label }: v1.y` );
					closeTo( assert, pos[ 5 ], 1.0, `${ label }: v1.z` );
					closeTo( assert, pos[ 6 ], 1.23456789e-10, `${ label }: v2.x` );
					closeTo( assert, pos[ 7 ], - 450, `${ label }: v2.y` );
					closeTo( assert, pos[ 8 ], 0, `${ label }: v2.z` );

				}

			} );

			QUnit.test( 'parses UTF-8 BOM prefixed ASCII STL', ( assert ) => {

				const ascii = 'solid bom_mesh\n  facet normal 0 0 1\n    outer loop\n      vertex 0 0 0\n      vertex 1 0 0\n      vertex 0 1 0\n    endloop\n  endfacet\nendsolid bom_mesh\n';
				const encoded = new TextEncoder().encode( ascii );
				const withBom = new Uint8Array( 3 + encoded.length );
				withBom[ 0 ] = 0xEF;
				withBom[ 1 ] = 0xBB;
				withBom[ 2 ] = 0xBF;
				withBom.set( encoded, 3 );

				const loader = new STLLoader();
				const geo = loader.parse( withBom.buffer );

				assert.strictEqual( geo.getAttribute( 'position' ).count, 3, 'parsed 3 vertices' );
				assert.deepEqual( geo.userData.groupNames, [ 'bom_mesh' ], 'parsed solid name after BOM' );

			} );

			QUnit.test( 'parses non-zero byteOffset Uint8Array views, >9-digit CAD floats, and non-canonical facets', ( assert ) => {

				const loader = new STLLoader();

				// 1. Unaligned Uint8Array view of binary STL (byteOffset = 7)
				const binBuf = createBinarySTL( [
					{ normal: [ 0, 0, 1 ], vertices: [[ 1.5, - 2.5, 3.5 ], [ 4.5, 5.5, - 6.5 ], [ 7.5, 8.5, 9.5 ]] }
				] );
				const paddedBin = new Uint8Array( binBuf.byteLength + 15 );
				paddedBin.set( new Uint8Array( binBuf ), 7 );
				const binGeo = loader.parse( paddedBin.subarray( 7, 7 + binBuf.byteLength ) );
				assert.strictEqual( binGeo.getAttribute( 'position' ).count, 3, 'unaligned binary view count' );
				assert.deepEqual( Array.from( binGeo.getAttribute( 'position' ).array ), [ 1.5, - 2.5, 3.5, 4.5, 5.5, - 6.5, 7.5, 8.5, 9.5 ], 'unaligned binary positions' );

				// 2. Binary STL passed as string
				let binStr = '';
				const binBytes = new Uint8Array( binBuf );
				for ( let i = 0; i < binBytes.length; i ++ ) binStr += String.fromCharCode( binBytes[ i ] );
				const binStrGeo = loader.parse( binStr );
				assert.deepEqual( Array.from( binStrGeo.getAttribute( 'position' ).array ), [ 1.5, - 2.5, 3.5, 4.5, 5.5, - 6.5, 7.5, 8.5, 9.5 ], 'binary string positions' );

				// 3. ASCII with 10-14 digit CAD mm floats + non-canonical facet (vertices before normal) + unaligned Uint8Array view
				const ascii = [
					'solid cad_mm',
					'  facet normal 0 0 1',
					'    outer loop',
					'      vertex 1234.567891 -9876.543219 0.0000123456',
					'      vertex -0.000000 100000.25 -0.123456789012',
					'      vertex 42 -42 0',
					'    endloop',
					'  endfacet',
					'  facet',
					'    outer loop',
					'      vertex 1 2 3',
					'      vertex 4 5 6',
					'      vertex 7 8 9',
					'    endloop',
					'    normal 0 1 0',
					'  endfacet',
					'endsolid cad_mm'
				].join( '\n' );

				const asciiBytes = new TextEncoder().encode( ascii );
				const paddedAscii = new Uint8Array( asciiBytes.length + 11 );
				paddedAscii.set( asciiBytes, 5 );

				for ( const [ label, input ] of [[ 'view', paddedAscii.subarray( 5, 5 + asciiBytes.length ) ], [ 'string', ascii ]] ) {

					const geo = loader.parse( input );
					assert.strictEqual( geo.getAttribute( 'position' ).count, 6, `${ label }: 6 vertices` );
					const pos = geo.getAttribute( 'position' ).array;
					const norm = geo.getAttribute( 'normal' ).array;
					assert.strictEqual( pos[ 0 ], Math.fround( 1234.567891 ), `${ label }: 10-digit float` );
					assert.strictEqual( pos[ 1 ], Math.fround( - 9876.543219 ), `${ label }: negative 10-digit float` );
					assert.strictEqual( pos[ 2 ], Math.fround( 0.0000123456 ), `${ label }: leading-zero 10-digit float` );
					assert.ok( Object.is( pos[ 3 ], - 0 ), `${ label }: preserves -0` );
					assert.strictEqual( pos[ 4 ], Math.fround( 100000.25 ), `${ label }: 100000.25` );
					assert.strictEqual( pos[ 5 ], Math.fround( - 0.123456789012 ), `${ label }: 12-digit float` );
					assert.deepEqual( Array.from( norm.slice( 9, 18 ) ), [ 0, 1, 0, 0, 1, 0, 0, 1, 0 ], `${ label }: backfilled non-canonical normal` );

				}

			} );

		} );

	} );

} );
