import { DRACOLoader as DracoJSLoader } from '../libs/draco.module.min.js';

/**
 * A loader for the Draco format.
 *
 * [Draco](https://google.github.io/draco/) is an open source library for compressing
 * and decompressing 3D meshes and point clouds. Compressed geometry can be significantly smaller,
 * at the cost of additional decoding time on the client device.
 *
 * Standalone Draco files have a `.drc` extension, and contain vertex positions, normals, colors,
 * and other attributes. Draco files do not contain materials, textures, animation, or node hierarchies –
 * to use these features, embed Draco geometry inside of a glTF file. A normal glTF file can be converted
 * to a Draco-compressed glTF file using [glTF-Pipeline](https://github.com/CesiumGS/gltf-pipeline).
 * When using Draco with glTF, an instance of `DRACOLoader` will be used internally by {@link GLTFLoader}.
 *
 * It is recommended to create one DRACOLoader instance and reuse it to avoid creating
 * multiple sets of workers.
 *
 * `DRACOLoader` decodes in workers with [draco.js](https://github.com/mrdoob/draco.js), a JavaScript
 * decoder. It falls back to the main thread if workers are not available. Triangle meshes using
 * version 2.2 of the Draco bitstream are supported. Point clouds and older bitstreams are not.
 *
 * ```js
 * const loader = new DRACOLoader();
 * const geometry = await loader.loadAsync( 'models/draco/bunny.drc' );
 * geometry.computeVertexNormals(); // optional
 *
 * loader.dispose();
 * ```
 *
 * @augments Loader
 * @three_import import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
 */
class DRACOLoader extends DracoJSLoader {

	/**
	 * Constructs a new Draco loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

	}

	/**
	 * Starts loading from the given URL and passes the loaded Draco asset
	 * to the `onLoad()` callback.
	 *
	 * @method
	 * @name DRACOLoader#load
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(BufferGeometry)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */

	/**
	 * Parses the given Draco data.
	 *
	 * @method
	 * @name DRACOLoader#parse
	 * @param {ArrayBuffer} buffer - The raw Draco data as an array buffer.
	 * @param {function(BufferGeometry)} onLoad - Executed when the loading/parsing process has been finished.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */

	/**
	 * Sets the maximum number of Web Workers to be used during decoding.
	 * A lower limit may be preferable if workers are also for other tasks in the application.
	 * Use `0` to decode on the main thread.
	 *
	 * @method
	 * @name DRACOLoader#setWorkerLimit
	 * @param {number} workerLimit - The worker limit.
	 * @return {DRACOLoader} A reference to this loader.
	 */

	/**
	 * The decoder is part of the loader, so there is no path to configure anymore.
	 *
	 * @deprecated
	 * @return {DRACOLoader} A reference to this loader.
	 */
	setDecoderPath() {

		console.warn( 'THREE.DRACOLoader: setDecoderPath() is no longer needed. It has been deprecated and will be removed in r199.' ); // @deprecated, r189

		return this;

	}

	/**
	 * There is a single decoder, so there is nothing to configure anymore.
	 *
	 * @deprecated
	 * @return {DRACOLoader} A reference to this loader.
	 */
	setDecoderConfig() {

		console.warn( 'THREE.DRACOLoader: setDecoderConfig() has been deprecated and will be removed in r194.' ); // @deprecated, r184

		return this;

	}

}

/**
 * Not needed anymore, since there are no decoder files to configure.
 *
 * @deprecated
 * @type {Object}
 */
const DRACO_GLTF_CONFIG = {}; // @deprecated, r189

export { DRACOLoader, DRACO_GLTF_CONFIG };
