import { FloatType } from 'three';
import { UltraHDRLoader } from '../../../../examples/jsm/loaders/UltraHDRLoader.js';

function jpeg( width, height, color = 'white' ) {

	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext( '2d' );
	ctx.fillStyle = color;
	ctx.fillRect( 0, 0, width, height );

	return new Promise( resolve => canvas.toBlob( resolve, 'image/jpeg' ) );

}

function segment( marker, ...parts ) {

	const payload = new Blob( parts );
	const size = payload.size + 2;
	return new Blob( [ new Uint8Array( [ 0xff, marker, size >> 8, size & 0xff ] ), payload ] );

}

async function makeImage( gainMap, color, { xmp, gains = [ 2 ], commonDenominator = false } = {} ) {

	const base = await jpeg( 16, 11, color );
	const exif = segment( 0xe1, 'Exif\0\0' );
	const namespace = 'urn:iso:std:iso:ts:21496:-1\0';
	const version = new Uint8Array( 4 );
	const primaryISO = segment( 0xe2, namespace, version );

	// ISO headroom followed by min, max, gamma and both offsets per channel.
	const flags = 0x40 | ( gains.length === 3 ? 0x80 : 0 ) | ( commonDenominator ? 0x08 : 0 );
	const fields = [ 0, Math.max( ...gains ), ...gains.flatMap( max => [ 0, max, 1, 0, 0 ] ) ];
	const words = commonDenominator
		? [ 10, ...fields.map( value => value * 10 ) ]
		: fields.flatMap( ( value, i ) => [ value * ( i + 1 ), i + 1 ] );
	const values = new DataView( new ArrayBuffer( words.length * 4 ) );
	words.forEach( ( word, i ) => values.setInt32( i * 4, word ) );

	const descriptor = xmp
		? segment( 0xe1, 'http://ns.adobe.com/xap/1.0/\0', xmp )
		: segment( 0xe2, namespace, version, new Uint8Array( [ flags ] ), values );
	const gain = new Blob( [ gainMap.slice( 0, 2 ), descriptor, gainMap.slice( 2 ) ] );

	// Big-endian MP Index IFD with two MP entries.
	const tiff = new Uint8Array( 82 );
	tiff.set( [
		0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 3,
		0xb0, 0, 0, 7, 0, 0, 0, 4, 48, 49, 48, 48,
		0xb0, 1, 0, 4, 0, 0, 0, 1, 0, 0, 0, 2,
		0xb0, 2, 0, 7, 0, 0, 0, 32, 0, 0, 0, 50
	] );

	const entries = new DataView( tiff.buffer, 50 );
	entries.setUint32( 4, base.size + exif.size + primaryISO.size + 8 + tiff.length );
	entries.setUint32( 20, gain.size );
	entries.setUint32( 24, tiff.length + base.size - 2 );

	const mpf = segment( 0xe2, 'MPF\0', tiff );
	return new Blob( [ base.slice( 0, 2 ), exif, primaryISO, mpf, base.slice( 2 ), gain ] );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'UltraHDRLoader', () => {

			QUnit.test( 'decodes EXIF and ISO metadata with a downsampled gain map', async ( assert ) => {

				const image = await makeImage( await jpeg( 4, 3 ) );
				const loader = new UltraHDRLoader().setDataType( FloatType );
				const buffer = await image.arrayBuffer();
				const result = await new Promise( ( resolve, reject ) => loader.parse( buffer, resolve, reject ) );

				assert.strictEqual( result.width, 16 );
				assert.strictEqual( result.height, 11 );
				assert.ok( result.data.every( Number.isFinite ), 'Zero base headroom produces finite pixels.' );
				assert.strictEqual( result.data[ 0 ], 4, 'Two stops of gain on white.' );

			} );

			QUnit.test( 'applies gain and XMP offsets in linear space', async ( assert ) => {

				// OffsetSDR defaults to 1/64. OffsetHDR is explicitly zero.
				const xmp = `<rdf:Description xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
					xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" hdrgm:Version="1.0"
					hdrgm:GainMapMax="2" hdrgm:HDRCapacityMax="2" hdrgm:OffsetHDR="0"/>`;
				const image = await makeImage( await jpeg( 4, 3 ), '#808080', { xmp } );
				const buffer = await image.arrayBuffer();
				const loader = new UltraHDRLoader().setDataType( FloatType );
				const result = await new Promise( ( resolve, reject ) => loader.parse( buffer, resolve, reject ) );

				// Linear mid-gray is about 0.216. Allow for JPEG rounding.
				assert.ok( Math.abs( result.data[ 0 ] - ( 0.216 + 1 / 64 ) * 4 ) < 0.02 );
				assert.strictEqual( result.data[ 3 ], 1 );

			} );

			QUnit.test( 'applies XMP gain sequences alongside scalar offsets', async ( assert ) => {

				const xmp = `<rdf:Description xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
					xmlns:hdrgm="http://ns.adobe.com/hdr-gain-map/1.0/" hdrgm:Version="1.0"
					hdrgm:HDRCapacityMax="3" hdrgm:OffsetSDR="0" hdrgm:OffsetHDR="0">
					<hdrgm:GainMapMax><rdf:Seq><rdf:li>3</rdf:li><rdf:li>1</rdf:li><rdf:li>2</rdf:li></rdf:Seq></hdrgm:GainMapMax>
				</rdf:Description>`;
				const image = await makeImage( await jpeg( 4, 3 ), 'white', { xmp } );
				const buffer = await image.arrayBuffer();
				const loader = new UltraHDRLoader().setDataType( FloatType );
				const result = await new Promise( ( resolve, reject ) => loader.parse( buffer, resolve, reject ) );

				assert.deepEqual( Array.from( result.data.slice( 0, 4 ) ), [ 8, 2, 4, 1 ] );

			} );

			QUnit.test( 'applies per-channel ISO gains with shared or individual denominators', async ( assert ) => {

				for ( const commonDenominator of [ false, true ] ) {

					const image = await makeImage( await jpeg( 4, 3 ), 'white', { gains: [ 1, 2, 3 ], commonDenominator } );
					const buffer = await image.arrayBuffer();
					const loader = new UltraHDRLoader().setDataType( FloatType );
					const result = await new Promise( ( resolve, reject ) => loader.parse( buffer, resolve, reject ) );

					assert.deepEqual( Array.from( result.data.slice( 0, 4 ) ), [ 2, 4, 8, 1 ] );

				}

			} );

			QUnit.test( 'decodes XMP when the MPF primary size is too small', async ( assert ) => {

				const response = await fetch( '/examples/textures/equirectangular/ice_planet_close.jpg' );
				const original = await response.blob();

				// Insert 307 bytes before MPF without updating the primary size, as in Pixel 6 Pro images.
				const exif = segment( 0xe1, 'Exif\0\0', new Uint8Array( 297 ) );
				const image = new Blob( [ original.slice( 0, 2 ), exif, original.slice( 2 ) ] );
				const buffer = await image.arrayBuffer();
				const loader = new UltraHDRLoader();
				const result = await new Promise( ( resolve, reject ) => loader.parse( buffer, resolve, reject ) );

				assert.strictEqual( result.width, 2048 );
				assert.strictEqual( result.height, 1024 );

			} );

			QUnit.test( 'loadAsync rejects when the gain map cannot be decoded', async ( assert ) => {

				const image = await makeImage( new Blob( [ new Uint8Array( [ 0xff, 0xd8, 0xff, 0xd9 ] ) ] ) );
				const url = URL.createObjectURL( image );

				try {

					assert.timeout( 5000 );
					await assert.rejects( new UltraHDRLoader().loadAsync( url ), error => error.name === 'InvalidStateError' );

				} finally {

					URL.revokeObjectURL( url );

				}

			} );

		} );

	} );

} );
