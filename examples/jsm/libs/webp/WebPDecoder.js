import createModule from './webp.js';

const WASM_URL = new URL( './webp.wasm', import.meta.url ).toString();

let _modulePromise;

/**
 * WebP RGBA decoder backed by the libwebp WASM build in `examples/jsm/libs/webp/`.
 *
 * The compiled WASM module is instantiated once and shared across all
 * decoder instances. Callers obtain an instance via the async factory
 * `WebPDecoder.create()`.
 *
 * ```js
 * const decoder = await WebPDecoder.create();
 * const { rgba, width, height } = decoder.decodeRGBA( webpBytes );
 * ```
 */
class WebPDecoder {

	/**
	 * Creates a new WebP decoder, initializing the WASM module on first call.
	 *
	 * @return {Promise<WebPDecoder>} A ready-to-use decoder instance.
	 */
	static create() {

		if ( _modulePromise === undefined ) {

			const promise = createModule( {
				locateFile: ( path ) => {

					if ( path.endsWith( '.wasm' ) ) return WASM_URL;
					return path;

				}
			} );

			promise.catch( () => {

				if ( _modulePromise === promise ) _modulePromise = undefined;

			} );

			_modulePromise = promise;

		}

		return _modulePromise.then( ( Module ) => {

			const instance = new WebPDecoder();
			instance._Module = Module;
			return instance;

		} );

	}

	/**
	 * Decodes a WebP image to RGBA pixels.
	 *
	 * @param {Uint8Array} webp - The raw WebP file bytes.
	 * @return {{ rgba: Uint8Array, width: number, height: number }} Decoded RGBA pixels.
	 */
	decodeRGBA( webp ) {

		const M = this._Module;

		const inPtr = M._malloc( webp.length );
		const outPtrPtr = M._malloc( 4 );
		const widthPtr = M._malloc( 4 );
		const heightPtr = M._malloc( 4 );

		M.HEAPU8.set( webp, inPtr );

		const ok = M._webp_decode_rgba( inPtr, webp.length, outPtrPtr, widthPtr, heightPtr );

		if ( ! ok ) {

			M._free( inPtr );
			M._free( outPtrPtr );
			M._free( widthPtr );
			M._free( heightPtr );
			throw new Error( 'WebPDecoder: decode failed' );

		}

		const outPtr = M.HEAPU32[ outPtrPtr >> 2 ];
		const width = M.HEAPU32[ widthPtr >> 2 ];
		const height = M.HEAPU32[ heightPtr >> 2 ];
		const size = width * height * 4;
		const rgba = M.HEAPU8.slice( outPtr, outPtr + size );

		M._webp_free( outPtr );
		M._free( inPtr );
		M._free( outPtrPtr );
		M._free( widthPtr );
		M._free( heightPtr );

		return { rgba, width, height };

	}

}

export { WebPDecoder };