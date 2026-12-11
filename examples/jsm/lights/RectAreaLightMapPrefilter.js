import {
	DataTexture,
	LinearFilter,
	LinearMipmapLinearFilter,
	SRGBColorSpace
} from 'three';

const SRGBToLinear = ( c ) => ( c < 0.04045 ) ? c / 12.92 : Math.pow( ( c + 0.055 ) / 1.055, 2.4 );
const LinearToSRGB = ( c ) => ( c < 0.0031308 ) ? c * 12.92 : 1.055 * Math.pow( c, 1 / 2.4 ) - 0.055;

// Halves one axis of a RGBA image with a Gaussian filter, clamping at the edges.
function halve( src, width, height, horizontal, sigma ) {

	const size = horizontal ? width : height;
	const lines = horizontal ? height : width;
	const dstSize = Math.max( 1, size >> 1 );
	const dstWidth = horizontal ? dstSize : width;
	const dst = new Float32Array( dstSize * lines * 4 );

	const radius = Math.ceil( 3 * sigma );
	const weights = new Float32Array( 2 * radius + 1 );

	for ( let i = 0; i < dstSize; i ++ ) {

		const center = ( i + 0.5 ) * size / dstSize - 0.5;
		const first = Math.round( center ) - radius;

		let sum = 0;

		for ( let t = 0; t < weights.length; t ++ ) {

			const d = first + t - center;
			sum += weights[ t ] = Math.exp( - d * d / ( 2 * sigma * sigma ) );

		}

		for ( let t = 0; t < weights.length; t ++ ) {

			const j = Math.min( Math.max( first + t, 0 ), size - 1 );
			const weight = weights[ t ] / sum;

			for ( let k = 0; k < lines; k ++ ) {

				const s = ( horizontal ? k * width + j : j * width + k ) * 4;
				const d = ( horizontal ? k * dstWidth + i : i * dstWidth + k ) * 4;

				dst[ d ] += src[ s ] * weight;
				dst[ d + 1 ] += src[ s + 1 ] * weight;
				dst[ d + 2 ] += src[ s + 2 ] * weight;
				dst[ d + 3 ] += src[ s + 3 ] * weight;

			}

		}

	}

	return dst;

}

/**
 * Prefilters a texture for the usage as {@link RectAreaLight#map}. The mipmaps of the
 * returned texture are Gaussian blurred versions of the image, see section 6 of
 * [Real-Time Polygonal-Light Shading with Linearly Transformed Cosines](https://eheitzresearch.wordpress.com/415-2/).
 *
 * @param {Texture} texture - The texture to prefilter. Its image must be loaded.
 * @return {DataTexture} The prefiltered texture.
 * @three_import import { prefilterRectAreaLightMap } from 'three/addons/lights/RectAreaLightMapPrefilter.js';
 */
function prefilterRectAreaLightMap( texture ) {

	const image = texture.image;
	const srgb = texture.colorSpace === SRGBColorSpace;

	let width = image.width, height = image.height;

	const canvas = document.createElement( 'canvas' );
	canvas.width = width;
	canvas.height = height;

	const context = canvas.getContext( '2d' );
	context.drawImage( image, 0, 0 );

	const pixels = context.getImageData( 0, 0, width, height ).data;

	let level = new Float32Array( pixels.length );

	for ( let y = 0; y < height; y ++ ) {

		const row = ( texture.flipY ? height - 1 - y : y ) * width * 4;

		for ( let i = 0; i < width * 4; i ++ ) {

			const value = pixels[ row + i ] / 255;

			level[ y * width * 4 + i ] = ( srgb && i % 4 < 3 ) ? SRGBToLinear( value ) : value;

		}

	}

	const mipmaps = [];

	while ( true ) {

		const data = new Uint8Array( level.length );

		for ( let i = 0; i < level.length; i ++ ) {

			data[ i ] = ( ( srgb && i % 4 < 3 ) ? LinearToSRGB( level[ i ] ) : level[ i ] ) * 255 + 0.5;

		}

		mipmaps.push( { data, width, height } );

		if ( width === 1 && height === 1 ) break;

		// every mip has a standard deviation of one texel
		const sigma = ( mipmaps.length === 1 ) ? 2 : Math.sqrt( 3 );

		level = halve( level, width, height, true, sigma );
		width = Math.max( 1, width >> 1 );

		level = halve( level, width, height, false, sigma );
		height = Math.max( 1, height >> 1 );

	}

	const result = new DataTexture( mipmaps[ 0 ].data, mipmaps[ 0 ].width, mipmaps[ 0 ].height );
	result.mipmaps = mipmaps;
	result.colorSpace = texture.colorSpace;
	result.magFilter = LinearFilter;
	result.minFilter = LinearMipmapLinearFilter;
	result.needsUpdate = true;

	return result;

}

export { prefilterRectAreaLightMap };
