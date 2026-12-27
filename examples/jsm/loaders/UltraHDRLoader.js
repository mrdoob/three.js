import {
	ClampToEdgeWrapping,
	DataTexture,
	DataUtils,
	FileLoader,
	HalfFloatType,
	LinearFilter,
	LinearMipMapLinearFilter,
	LinearSRGBColorSpace,
	Loader,
	RGBAFormat,
	UVMapping,
} from 'three';

/**
 * UltraHDR Image Format - https://developer.android.com/media/platform/hdr-image-format
 *
 * Short format brief:
 *
 *  [JPEG headers]
 *  [Metadata describing the MPF container and both SDR and gainmap images]
 *    - XMP metadata (legacy format)
 *    - ISO 21496-1 metadata (current standard)
 *  [Optional metadata] [EXIF] [ICC Profile]
 *  [SDR image]
 *  [Gainmap image with metadata]
 *
 * Each section is separated by a 0xFFXX byte followed by a descriptor byte (0xFFE0, 0xFFE1, 0xFFE2.)
 * Binary image storages are prefixed with a unique 0xFFD8 16-bit descriptor.
 */


// Linearize the 8-bit SDR samples before applying the gain map.
const SRGB_TO_LINEAR = new Float64Array( 256 );
for ( let i = 0; i < 256; i ++ ) {

	const c = i / 255;
	SRGB_TO_LINEAR[ i ] = c <= 0.04045 ? c / 12.92 : Math.pow( ( c + 0.055 ) / 1.055, 2.4 );

}

/**
 * A loader for the Ultra HDR Image Format.
 *
 * Existing HDR or EXR textures can be converted to Ultra HDR with this [tool](https://gainmap-creator.monogrid.com/).
 *
 * Current feature set:
 * - JPEG headers (required)
 * - XMP metadata (legacy format, supported)
 * - ISO 21496-1 metadata (current standard, supported)
 * - XMP validation (not implemented)
 * - EXIF profile (not implemented)
 * - ICC profile (not implemented)
 * - Binary storage for SDR & HDR images (required)
 * - Gainmap metadata (required)
 * - Non-JPEG image formats (not implemented)
 * - Primary image as an HDR image (not implemented)
 *
 * ```js
 * const loader = new UltraHDRLoader();
 * const texture = await loader.loadAsync( 'textures/equirectangular/ice_planet_close.jpg' );
 * texture.mapping = THREE.EquirectangularReflectionMapping;
 *
 * scene.background = texture;
 * scene.environment = texture;
 * ```
 *
 * @augments Loader
 * @three_import import { UltraHDRLoader } from 'three/addons/loaders/UltraHDRLoader.js';
 */
class UltraHDRLoader extends Loader {

	/**
	 * Constructs a new Ultra HDR loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

		/**
		 * The texture type.
		 *
		 * @type {(HalfFloatType|FloatType)}
		 * @default HalfFloatType
		 */
		this.type = HalfFloatType;

	}

	/**
	 * Sets the texture type.
	 *
	 * @param {(HalfFloatType|FloatType)} value - The texture type to set.
	 * @return {UltraHDRLoader} A reference to this loader.
	 */
	setDataType( value ) {

		this.type = value;

		return this;

	}

	/**
	 * Parses the given Ultra HDR texture data.
	 *
	 * @param {ArrayBuffer} buffer - The raw texture data.
	 * @param {Function} onLoad - The `onLoad` callback.
	 * @param {onErrorCallback} [onError] - Called if image decoding fails.
	 */
	parse( buffer, onLoad, onError ) {

		const metadata = {
			version: null,
			baseRenditionIsHDR: null,
			channels: [],
		};
		const textDecoder = new TextDecoder();

		const bytes = new Uint8Array( buffer );

		const sections = [];

		let primaryImage, gainmapImage, isoData;

		// JPEG segment-aware scanner using length headers
		let offset = 0;

		while ( offset < bytes.length - 1 ) {

			// Find marker prefix
			if ( bytes[ offset ] !== 0xff ) {

				offset ++;
				continue;

			}

			const markerType = bytes[ offset + 1 ];

			// Record the actual end of the primary JPEG. Some cameras underreport its size in MPF.
			if ( markerType === 0xd9 && primaryImage === undefined ) {

				primaryImage = bytes.subarray( 0, offset + 2 );

			}

			// APP1 and APP2 payloads start after the marker and the two-byte segment length.
			if ( markerType === 0xe1 || markerType === 0xe2 ) {

				const segmentLength = ( bytes[ offset + 2 ] << 8 ) | bytes[ offset + 3 ];
				const segmentEnd = offset + 2 + segmentLength;

				sections.push( {
					sectionType: markerType,
					section: bytes.subarray( offset + 4, segmentEnd ),
				} );

				offset = segmentEnd;
				continue;

			}

			// Skip other markers with length fields (0xC0-0xFE range, except RST, SOI and EOI)
			if ( markerType >= 0xc0 && markerType <= 0xfe && ( markerType < 0xd0 || markerType > 0xd9 ) ) {

				const segmentLength = ( bytes[ offset + 2 ] << 8 ) | bytes[ offset + 3 ];
				offset += 2 + segmentLength;
				continue;

			}

			// SOI, EOI or RST markers (0xD0-0xD7) - no length field
			offset += 2;

		}

		const xmpNamespace = 'http://ns.adobe.com/xap/1.0/\0';
		const isoNamespace = 'urn:iso:std:iso:ts:21496:-1\0';

		for ( let i = 0; i < sections.length; i ++ ) {

			const { sectionType, section } = sections[ i ];

			if ( sectionType === 0xe1 ) {

				// APP1 may also contain EXIF or extended XMP.
				if ( textDecoder.decode( section.subarray( 0, xmpNamespace.length ) ) === xmpNamespace ) {

					this._parseXMPMetadata( textDecoder.decode( section.subarray( xmpNamespace.length ) ), metadata );

				}

			} else if ( sectionType === 0xe2 ) {

				if ( textDecoder.decode( section.subarray( 0, isoNamespace.length ) ) === isoNamespace ) {

					// The primary image can carry just the two 16-bit version fields.
					if ( section.length > isoNamespace.length + 4 ) isoData = section.subarray( isoNamespace.length );

					continue;

				}

				// MPF offsets are relative to the TIFF header following "MPF\0".
				if ( section.length >= 86 && textDecoder.decode( section.subarray( 0, 4 ) ) === 'MPF\0' ) {

					const tiff = new DataView( section.buffer, section.byteOffset + 4, section.byteLength - 4 );
					const mpfLittleEndian = tiff.getUint32( 0 ) === 0x49492a00;

					// The two 16-byte MP entries follow the TIFF header and three index tags.
					const gainmapEntry = 50 + 16;
					const gainmapImageSize = tiff.getUint32( gainmapEntry + 4, mpfLittleEndian );
					const gainmapImageOffset = tiff.byteOffset + tiff.getUint32( gainmapEntry + 8, mpfLittleEndian );

					gainmapImage = new Uint8Array(
						buffer,
						gainmapImageOffset,
						gainmapImageSize
					);

				}

			}

		}

		// Prefer the ISO metadata when both formats are present.
		if ( isoData ) this._parseISOMetadata( isoData, metadata );

		/* Minimal sufficient validation - https://developer.android.com/media/platform/hdr-image-format#signal_of_the_format */
		// Version can come from either XMP or ISO metadata
		if ( ! metadata.version ) {

			throw new Error( 'THREE.UltraHDRLoader: Not a valid UltraHDR image' );

		}

		if ( primaryImage && gainmapImage ) {

			this._applyGainmapToSDR(
				metadata,
				primaryImage,
				gainmapImage,
				( hdrBuffer, width, height ) => {

					onLoad( {
						width,
						height,
						data: hdrBuffer,
						format: RGBAFormat,
						type: this.type,
					} );

				},
				onError
			);

		} else {

			throw new Error( 'THREE.UltraHDRLoader: Could not parse UltraHDR images' );

		}

	}

	/**
	 * Parses ISO 21496-1 gainmap metadata from binary data.
	 *
	 * @private
	 * @param {Uint8Array} data - The binary ISO metadata.
	 * @param {Object} metadata - The metadata object to populate.
	 */
	_parseISOMetadata( data, metadata ) {

		const view = new DataView( data.buffer, data.byteOffset, data.byteLength );

		// Skip minimum version (2 bytes) and writer version (2 bytes)
		let offset = 4;

		// Read flags (1 byte)
		const flags = view.getUint8( offset );
		offset += 1;

		const channelCount = ( flags & 0x80 ) !== 0 ? 3 : 1;
		const useCommonDenominator = ( flags & 0x08 ) !== 0;
		const commonDenominator = useCommonDenominator ? view.getUint32( offset ) : null;
		if ( useCommonDenominator ) offset += 4;

		// Skip both headroom values. Full HDR recovery is independent of the display.
		offset += useCommonDenominator ? 8 : 16;

		function readFraction( signed ) {

			const numerator = signed ? view.getInt32( offset ) : view.getUint32( offset );
			offset += 4;

			if ( useCommonDenominator ) return numerator / commonDenominator;

			const denominator = view.getUint32( offset );
			offset += 4;
			return numerator / denominator;

		}

		metadata.version = '1.0';
		metadata.baseRenditionIsHDR = ( flags & 0x04 ) !== 0;
		metadata.channels = [];

		for ( let i = 0; i < channelCount; i ++ ) {

			metadata.channels.push( {
				gainMapMin: readFraction( true ),
				gainMapMax: readFraction( true ),
				gamma: readFraction( false ),
				offsetSDR: readFraction( true ),
				offsetHDR: readFraction( true )
			} );

		}

	}

	/**
	 * Starts loading from the given URL and passes the loaded Ultra HDR texture
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the files to be loaded. This can also be a data URI.
	 * @param {function(DataTexture, Object)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 * @return {DataTexture} The Ultra HDR texture.
	 */
	load( url, onLoad, onProgress, onError ) {

		const texture = new DataTexture(
			this.type === HalfFloatType ? new Uint16Array() : new Float32Array(),
			0,
			0,
			RGBAFormat,
			this.type,
			UVMapping,
			ClampToEdgeWrapping,
			ClampToEdgeWrapping,
			LinearFilter,
			LinearMipMapLinearFilter,
			1,
			LinearSRGBColorSpace
		);
		texture.generateMipmaps = true;
		texture.flipY = true;

		const loader = new FileLoader( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setResponseType( 'arraybuffer' );
		loader.setRequestHeader( this.requestHeader );
		loader.setPath( this.path );
		loader.setWithCredentials( this.withCredentials );

		const handleError = ( error ) => {

			if ( onError ) onError( error );
			else console.error( error );

			this.manager.itemError( url );

		};

		loader.load( url, ( buffer ) => {

			try {

				this.parse(
					buffer,
					( texData ) => {

						texture.image = {
							data: texData.data,
							width: texData.width,
							height: texData.height,
						};
						texture.needsUpdate = true;

						if ( onLoad ) onLoad( texture, texData );

					},
					handleError
				);

			} catch ( error ) {

				handleError( error );

			}

		}, onProgress, onError );

		return texture;

	}

	_parseXMPMetadata( xmpDataString, metadata ) {

		const domParser = new DOMParser();

		const xmpXml = domParser.parseFromString(
			xmpDataString.substring(
				xmpDataString.indexOf( '<' ),
				xmpDataString.lastIndexOf( '>' ) + 1
			),
			'text/xml'
		);

		/* Determine if given XMP metadata is the primary GContainer descriptor or a gainmap descriptor */
		const [ hasHDRContainerDescriptor ] = xmpXml.getElementsByTagName(
			'Container:Directory'
		);

		if ( hasHDRContainerDescriptor ) {
			/* There's not much useful information in the container descriptor besides memory-validation */
		} else {

			/* Gainmap descriptor - defaults from https://developer.android.com/media/platform/hdr-image-format#HDR_gain_map_metadata */

			const [ gainmapNode ] = xmpXml.getElementsByTagName( 'rdf:Description' );

			if ( ! gainmapNode || ! gainmapNode.hasAttribute( 'hdrgm:Version' ) ) return;

			metadata.version = gainmapNode.getAttribute( 'hdrgm:Version' );
			metadata.baseRenditionIsHDR =
				gainmapNode.getAttribute( 'hdrgm:BaseRenditionIsHDR' ) === 'True';

			// Each property can independently be a scalar or an ordered RGB sequence.
			function readValues( name, defaultValue ) {

				const [ element ] = gainmapNode.getElementsByTagName( name );
				const items = element?.getElementsByTagName( 'rdf:li' );

				if ( items?.length === 3 ) return Array.from( items, item => parseFloat( item.textContent ) );

				const value = parseFloat( gainmapNode.getAttribute( name ) ?? element?.textContent ?? defaultValue );
				return [ value, value, value ];

			}

			const gainMapMin = readValues( 'hdrgm:GainMapMin', 0 );
			const gainMapMax = readValues( 'hdrgm:GainMapMax', 1 );
			const gamma = readValues( 'hdrgm:Gamma', 1 );
			const offsetSDR = readValues( 'hdrgm:OffsetSDR', 1 / 64 );
			const offsetHDR = readValues( 'hdrgm:OffsetHDR', 1 / 64 );

			metadata.channels = gainMapMin.map( ( min, i ) => ( {
				gainMapMin: min,
				gainMapMax: gainMapMax[ i ],
				gamma: gamma[ i ],
				offsetSDR: offsetSDR[ i ],
				offsetHDR: offsetHDR[ i ]
			} ) );

		}

	}

	_applyGainmapToSDR(
		metadata,
		sdrBuffer,
		gainmapBuffer,
		onSuccess,
		onError
	) {

		const decodeImage = ( data, options ) => createImageBitmap( new Blob( [ data ], { type: 'image/jpeg' } ), options );

		// Gain map samples are data. A color profile conversion changes the recovered gain.
		Promise.all( [ decodeImage( sdrBuffer ), decodeImage( gainmapBuffer, { colorSpaceConversion: 'none' } ) ] )
			.then( ( [ sdrImage, gainmapImage ] ) => {

				const sdrWidth = sdrImage.width;
				const sdrHeight = sdrImage.height;

				// Allow one pixel of rounding when the gain map is downsampled.
				if ( Math.abs( sdrWidth * gainmapImage.height - sdrHeight * gainmapImage.width ) > Math.max( sdrWidth, sdrHeight ) ) {

					throw new Error( 'THREE.UltraHDRLoader: Aspect ratio mismatch between SDR and Gainmap images' );

				}

				const canvas = document.createElement( 'canvas' );
				const ctx = canvas.getContext( '2d', {
					willReadFrequently: true,
					colorSpace: 'srgb',
				} );

				canvas.width = sdrWidth;
				canvas.height = sdrHeight;

				/* Use out-of-the-box interpolation of Canvas API to scale gainmap to fit the SDR resolution */
				ctx.drawImage(
					gainmapImage,
					0,
					0,
					gainmapImage.width,
					gainmapImage.height,
					0,
					0,
					sdrWidth,
					sdrHeight
				);
				const gainmapImageData = ctx.getImageData(
					0,
					0,
					sdrWidth,
					sdrHeight,
					{ colorSpace: 'srgb' }
				);

				ctx.drawImage( sdrImage, 0, 0 );
				const sdrImageData = ctx.getImageData(
					0,
					0,
					sdrWidth,
					sdrHeight,
					{ colorSpace: 'srgb' }
				);

				// Recover the full HDR texture independently of the display (weight factor 1).
				// https://developer.android.com/media/platform/hdr-image-format#use_the_gain_map_to_create_adapted_HDR_rendition
				const gain = new Float64Array( 256 );
				const sdrData = sdrImageData.data;
				const gainmapData = gainmapImageData.data;
				const dataLength = sdrData.length;
				const isHalfFloat = this.type === HalfFloatType;
				const toHalfFloat = DataUtils.toHalfFloat;

				// Reuse the same table for channels with identical metadata.
				const tables = [];

				for ( const channel of metadata.channels ) {

					const { gainMapMin, gainMapMax, gamma, offsetSDR, offsetHDR } = channel;
					const index = metadata.channels.findIndex( c =>
						c.gainMapMin === gainMapMin && c.gainMapMax === gainMapMax &&
						c.gamma === gamma && c.offsetSDR === offsetSDR && c.offsetHDR === offsetHDR
					);

					if ( tables[ index ] ) {

						tables.push( tables[ index ] );
						continue;

					}

					for ( let i = 0; i < 256; i ++ ) {

						const recovery = Math.pow( i / 255, 1 / gamma );
						gain[ i ] = Math.pow( 2, gainMapMin + ( gainMapMax - gainMapMin ) * recovery );

					}

					// Each (SDR, gain) byte pair always produces the same output value.
					const values = isHalfFloat ? new Uint16Array( 65536 ) : new Float32Array( 65536 );

					for ( let i = 0; i < 256; i ++ ) {

						const sdr = SRGB_TO_LINEAR[ i ] + offsetSDR;

						for ( let j = 0; j < 256; j ++ ) {

							const hdr = Math.min( Math.max( sdr * gain[ j ] - offsetHDR, 0 ), 65504 );
							values[ i * 256 + j ] = isHalfFloat ? toHalfFloat( hdr ) : hdr;

						}

					}

					tables.push( values );

				}

				const [ red, green = red, blue = red ] = tables;
				const hdrBuffer = isHalfFloat ? new Uint16Array( dataLength ) : new Float32Array( dataLength );
				const alpha = isHalfFloat ? toHalfFloat( 1 ) : 1;

				for ( let i = 0; i < dataLength; i += 4 ) {

					hdrBuffer[ i ] = red[ sdrData[ i ] * 256 + gainmapData[ i ] ];
					hdrBuffer[ i + 1 ] = green[ sdrData[ i + 1 ] * 256 + gainmapData[ i + 1 ] ];
					hdrBuffer[ i + 2 ] = blue[ sdrData[ i + 2 ] * 256 + gainmapData[ i + 2 ] ];
					hdrBuffer[ i + 3 ] = alpha;

				}

				onSuccess( hdrBuffer, sdrWidth, sdrHeight );

			} )
			.catch( ( e ) => {

				if ( onError ) onError( e );
				else throw e;

			} );

	}

}

export { UltraHDRLoader };
