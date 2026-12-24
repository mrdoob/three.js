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


// Pre-calculated sRGB to linear lookup table for values 0-1023
const SRGB_TO_LINEAR = new Float64Array( 1024 );
for ( let i = 0; i < 1024; i ++ ) {

	// (1/255) * 0.9478672986 = 0.003717127
	SRGB_TO_LINEAR[ i ] = Math.pow( i * 0.003717127 + 0.0521327014, 2.4 );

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
			gainMapMin: null,
			gainMapMax: null,
			gamma: null,
			offsetSDR: null,
			offsetHDR: null,
			hdrCapacityMin: null,
			hdrCapacityMax: null,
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

		const backwardDirection = ( flags & 0x4 ) !== 0;
		const useCommonDenominator = ( flags & 0x8 ) !== 0;

		let gainMapMin, gainMapMax, gamma, offsetSDR, offsetHDR, hdrCapacityMin, hdrCapacityMax;

		// Both headroom values are already in log2 units.
		if ( useCommonDenominator ) {

			// Read common denominator (4 bytes, unsigned)
			const commonDenominator = view.getUint32( offset, false );
			offset += 4;

			// Read baseHdrHeadroom (4 bytes, unsigned)
			const baseHdrHeadroomN = view.getUint32( offset, false );
			offset += 4;
			hdrCapacityMin = baseHdrHeadroomN / commonDenominator;

			// Read alternateHdrHeadroom (4 bytes, unsigned)
			const alternateHdrHeadroomN = view.getUint32( offset, false );
			offset += 4;
			hdrCapacityMax = alternateHdrHeadroomN / commonDenominator;

			// Read first channel (or only channel) parameters
			const gainMapMinN = view.getInt32( offset, false );
			offset += 4;
			gainMapMin = gainMapMinN / commonDenominator;

			const gainMapMaxN = view.getInt32( offset, false );
			offset += 4;
			gainMapMax = gainMapMaxN / commonDenominator;

			const gammaN = view.getUint32( offset, false );
			offset += 4;
			gamma = gammaN / commonDenominator;

			const offsetSDRN = view.getInt32( offset, false );
			offset += 4;
			offsetSDR = ( offsetSDRN / commonDenominator ) * 255.0;

			const offsetHDRN = view.getInt32( offset, false );
			offsetHDR = ( offsetHDRN / commonDenominator ) * 255.0;

		} else {

			// Read baseHdrHeadroom numerator and denominator
			const baseHdrHeadroomN = view.getUint32( offset, false );
			offset += 4;
			const baseHdrHeadroomD = view.getUint32( offset, false );
			offset += 4;
			hdrCapacityMin = baseHdrHeadroomN / baseHdrHeadroomD;

			// Read alternateHdrHeadroom numerator and denominator
			const alternateHdrHeadroomN = view.getUint32( offset, false );
			offset += 4;
			const alternateHdrHeadroomD = view.getUint32( offset, false );
			offset += 4;
			hdrCapacityMax = alternateHdrHeadroomN / alternateHdrHeadroomD;

			// Read first channel parameters
			const gainMapMinN = view.getInt32( offset, false );
			offset += 4;
			const gainMapMinD = view.getUint32( offset, false );
			offset += 4;
			gainMapMin = gainMapMinN / gainMapMinD;

			const gainMapMaxN = view.getInt32( offset, false );
			offset += 4;
			const gainMapMaxD = view.getUint32( offset, false );
			offset += 4;
			gainMapMax = gainMapMaxN / gainMapMaxD;

			const gammaN = view.getUint32( offset, false );
			offset += 4;
			const gammaD = view.getUint32( offset, false );
			offset += 4;
			gamma = gammaN / gammaD;

			const offsetSDRN = view.getInt32( offset, false );
			offset += 4;
			const offsetSDRD = view.getUint32( offset, false );
			offset += 4;
			offsetSDR = ( offsetSDRN / offsetSDRD ) * 255.0;

			const offsetHDRN = view.getInt32( offset, false );
			offset += 4;
			const offsetHDRD = view.getUint32( offset, false );
			offsetHDR = ( offsetHDRN / offsetHDRD ) * 255.0;

		}

		metadata.version = '1.0'; // ISO standard doesn't encode version string, use default
		metadata.baseRenditionIsHDR = backwardDirection;
		metadata.gainMapMin = gainMapMin;
		metadata.gainMapMax = gainMapMax;
		metadata.gamma = gamma;
		metadata.offsetSDR = offsetSDR;
		metadata.offsetHDR = offsetHDR;
		metadata.hdrCapacityMin = hdrCapacityMin;
		metadata.hdrCapacityMax = hdrCapacityMax;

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
			metadata.gainMapMin = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:GainMapMin' ) || 0.0
			);
			metadata.gainMapMax = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:GainMapMax' ) || 1.0
			);
			metadata.gamma = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:Gamma' ) || 1.0
			);
			metadata.offsetSDR = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:OffsetSDR' ) / ( 1 / 64 )
			);
			metadata.offsetHDR = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:OffsetHDR' ) / ( 1 / 64 )
			);
			metadata.hdrCapacityMin = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:HDRCapacityMin' ) || 0.0
			);
			metadata.hdrCapacityMax = parseFloat(
				gainmapNode.getAttribute( 'hdrgm:HDRCapacityMax' ) || 1.0
			);

		}

	}

	_srgbToLinear( value ) {

		// 0.04045 * 255 = 10.31475
		if ( value < 10.31475 ) {

			// (1/255) * 0.0773993808
			return value * 0.000303527;

		}

		if ( value < 1024 ) {

			return SRGB_TO_LINEAR[ value | 0 ];

		}

		// (1/255) * 0.9478672986 = 0.003717127
		return Math.pow( value * 0.003717127 + 0.0521327014, 2.4 );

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

				/* HDR Recovery formula - https://developer.android.com/media/platform/hdr-image-format#use_the_gain_map_to_create_adapted_HDR_rendition */

				/* 1.8 instead of 2 near-perfectly rectifies approximations introduced by precalculated SRGB_TO_LINEAR values */
				const maxDisplayBoost = 1.8 ** ( metadata.hdrCapacityMax * 0.5 );
				const unclampedWeightFactor =
					( Math.log2( maxDisplayBoost ) - metadata.hdrCapacityMin ) /
					( metadata.hdrCapacityMax - metadata.hdrCapacityMin );
				const weightFactor = Math.min(
					Math.max( unclampedWeightFactor, 0.0 ),
					1.0
				);

				const sdrData = sdrImageData.data;
				const gainmapData = gainmapImageData.data;
				const dataLength = sdrData.length;
				const gainMapMin = metadata.gainMapMin;
				const gainMapMax = metadata.gainMapMax;
				const offsetSDR = metadata.offsetSDR;
				const offsetHDR = metadata.offsetHDR;
				const invGamma = 1.0 / metadata.gamma;
				const useGammaOne = metadata.gamma === 1.0;
				const isHalfFloat = this.type === HalfFloatType;
				const toHalfFloat = DataUtils.toHalfFloat;
				const srgbToLinear = this._srgbToLinear;

				const hdrBuffer = isHalfFloat
					? new Uint16Array( dataLength ).fill( 15360 )
					: new Float32Array( dataLength ).fill( 1.0 );

				for ( let i = 0; i < dataLength; i += 4 ) {

					for ( let c = 0; c < 3; c ++ ) {

						const idx = i + c;
						const sdrValue = sdrData[ idx ];
						const gainmapValue = gainmapData[ idx ] * 0.00392156862745098; // 1/255

						const logRecovery = useGammaOne
							? gainmapValue
							: Math.pow( gainmapValue, invGamma );

						const logBoost = gainMapMin + ( gainMapMax - gainMapMin ) * logRecovery;

						const hdrValue =
							( sdrValue + offsetSDR ) *
								( logBoost * weightFactor === 0.0
									? 1.0
									: Math.pow( 2, logBoost * weightFactor ) ) -
							offsetHDR;

						const linearHDRValue = Math.min(
							Math.max( srgbToLinear( hdrValue ), 0 ),
							65504
						);

						hdrBuffer[ idx ] = isHalfFloat
							? toHalfFloat( linearHDRValue )
							: linearHDRValue;

					}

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
