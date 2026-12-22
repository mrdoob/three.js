import { FloatType } from 'three';
import { UltraHDRLoader } from '../../../../examples/jsm/loaders/UltraHDRLoader.js';

function jpeg( width, height ) {

	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;
	const ctx = canvas.getContext( '2d' );
	ctx.fillStyle = 'white';
	ctx.fillRect( 0, 0, width, height );

	return new Promise( resolve => canvas.toBlob( resolve, 'image/jpeg' ) );

}

function segment( marker, ...parts ) {

	const payload = new Blob( parts );
	const size = payload.size + 2;
	return new Blob( [ new Uint8Array( [ 0xff, marker, size >> 8, size & 0xff ] ), payload ] );

}

async function makeImage( gainMap ) {

	const base = await jpeg( 16, 11 );
	const exif = segment( 0xe1, 'Exif\0\0' );
	const namespace = 'urn:iso:std:iso:ts:21496:-1\0';
	const version = new Uint8Array( 4 );
	const primaryISO = segment( 0xe2, namespace, version );

	// One channel, headroom and gain from 0 to 2 stops, gamma 1, zero offsets.
	const values = new DataView( new ArrayBuffer( 7 * 8 ) );
	[ 0, 2, 0, 2, 1, 0, 0 ].forEach( ( value, i ) => {

		values.setInt32( i * 8, value );
		values.setUint32( i * 8 + 4, 1 );

	} );

	const gainISO = segment( 0xe2, namespace, version, new Uint8Array( [ 0x40 ] ), values );
	const gain = new Blob( [ gainMap.slice( 0, 2 ), gainISO, gainMap.slice( 2 ) ] );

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
				assert.ok( result.data[ 0 ] > 1, 'Gain was applied to the white base.' );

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
