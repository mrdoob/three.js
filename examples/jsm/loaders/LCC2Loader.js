import {
	FileLoader,
	Loader,
	LoaderUtils
} from 'three';

import { gunzipSync, unzipSync } from '../libs/fflate.module.js';
import { ZSTDDecoder } from '../libs/zstddec.module.js';
import { WebPDecoder } from '../libs/webp/WebPDecoder.js';
import {
	createGaussianSplatGeometry,
	createPackedSphericalHarmonicsBand,
	SH_BAND_WORDS,
	writeCovariance
} from '../utils/GaussianSplatUtils.js';

const SQRT2 = Math.sqrt( 2 );

// Inverse of logTransform(x) = sign(x) * ln(|x| + 1)
function invLogTransform( v ) {

	const a = Math.abs( v );
	const e = Math.exp( a ) - 1;
	return v < 0 ? - e : e;

}

// Unpack a smallest-three quaternion from SOG V2 format.
// px, py, pz are byte-range [0,255]; tag is 252-255 indicating the largest component.
const QUAT_IDX = [ 1, 2, 3, 0, 2, 3, 0, 1, 3, 0, 1, 2 ];

function unpackQuat( px, py, pz, tag, target ) {

	const maxComp = tag - 252;
	const a = ( px / 255 * 2 - 1 ) / SQRT2;
	const b = ( py / 255 * 2 - 1 ) / SQRT2;
	const c = ( pz / 255 * 2 - 1 ) / SQRT2;
	target[ 0 ] = 0; target[ 1 ] = 0; target[ 2 ] = 0; target[ 3 ] = 0;
	const base = maxComp * 3;
	target[ QUAT_IDX[ base ] ] = a;
	target[ QUAT_IDX[ base + 1 ] ] = b;
	target[ QUAT_IDX[ base + 2 ] ] = c;
	const t = 1 - ( a * a + b * b + c * c );
	target[ maxComp ] = Math.sqrt( Math.max( 0, t ) );

}

/**
 * A loader for the XGrids LCC2 (`.lcc2`) Gaussian splat format.
 *
 * Specification: {@link https://github.com/xgrids/LCC2Whitepaper}
 *
 * LCC2 is a multi-file format that uses an octree spatial structure with
 * multiple LOD levels. It consists of:
 *
 * - `meta.lcc2` — JSON metadata describing the octree, LOD levels, and chunk file paths
 * - `data/3dgs/*.sog` — SOG chunk files (ZIP archives containing meta.json + WebP textures)
 * - `data/3dgs/*.spz` — SPZ chunk files (Niantic compressed splat format)
 *
 * The chunk encoding type is determined by `splatType` in meta.lcc2
 * (`.sog` or `.spz`, defaults to `.sog`). SOG chunks require the WebP WASM
 * decoder; SPZ chunks use gzip (v2/v3) or ZSTD (v4) decompression.
 *
 * The loader reads meta.lcc2, selects the highest LOD level whose point
 * count does not exceed `maxPoints`, then loads and decodes all chunk files
 * for that level into a single BufferGeometry compatible with
 * {@link GaussianSplat}.
 *
 * ```js
 * const loader = new LCC2Loader();
 * const data = await loader.loadAsync( './models/lcc2/meta.lcc2' );
 * scene.add( new GaussianSplat( data ) );
 * ```
 *
 * @augments Loader
 * @three_import import { LCC2Loader } from 'three/addons/loaders/LCC2Loader.js';
 */
class LCC2Loader extends Loader {

	constructor( manager ) {

		super( manager );

		/**
		 * Maximum number of splat points to load. The loader picks the highest
		 * LOD level whose point count does not exceed this value.
		 *
		 * @type {number}
		 * @default 10000000
		 */
		this.maxPoints = 10000000;

	}

	/**
	 * Starts loading from the given URL and passes the loaded splat geometry
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the meta.lcc2 file.
	 * @param {function(BufferGeometry)} onLoad - Executed when loading finishes.
	 * @param {onProgressCallback} onProgress - Executed while loading.
	 * @param {onErrorCallback} onError - Executed on errors.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;
		const resourcePath = this.resourcePath || LoaderUtils.extractUrlBase( url );

		const jsonLoader = new FileLoader( this.manager );
		jsonLoader.setPath( this.path );
		jsonLoader.setRequestHeader( this.requestHeader );
		jsonLoader.setWithCredentials( this.withCredentials );

		jsonLoader.load( url, function ( text ) {

			try {

				const meta = parseLcc2Meta( text );
				scope._loadChunks( meta, resourcePath, url, onLoad, onError );

			} catch ( e ) {

				if ( onError ) onError( e );
				else console.error( e );
				scope.manager.itemError( url );

			}

		}, onProgress, onError );

	}

	_loadChunks( meta, resourcePath, url, onLoad, onError ) {

		const { totalLevels, splatFiles, tree, lodSplats } = meta;

		// Select the highest LOD level whose point count is under the limit.
		// lodSplats is ordered from high LOD (most points, index 0) to low LOD (fewest points).
		const maxPoints = this.maxPoints;
		let targetLevel = totalLevels - 1; // fallback to lowest detail

		if ( lodSplats && lodSplats.length > 0 ) {

			targetLevel = lodSplats.length - 1;

			for ( let i = 0; i < lodSplats.length; i ++ ) {

				if ( lodSplats[ i ] <= maxPoints ) {

					targetLevel = i;
					break;

				}

			}

		}

		// Collect chunk tasks only for the selected LOD level
		const byLevel = collectChunksByLevel( tree, totalLevels );
		const tasks = [];
		const entries = byLevel.get( targetLevel );

		if ( entries ) {

			for ( const entry of entries ) {

				if ( entry.fileIndex < 0 || entry.fileIndex >= splatFiles.length ) continue;
				tasks.push( entry );

			}

		}

		const scope = this;

		function handleError( e ) {

			if ( onError ) onError( e );
			else console.error( e );
			scope.manager.itemError( url );

		}

		if ( tasks.length === 0 ) {

			handleError( new Error( 'LCC2Loader: No chunks found' ) );
			return;

		}

		// Load all chunk files in parallel
		const binLoader = new FileLoader( this.manager );
		binLoader.setResponseType( 'arraybuffer' );
		binLoader.setRequestHeader( this.requestHeader );
		binLoader.setWithCredentials( this.withCredentials );

		// Deduplicate file loads: multiple tasks may reference the same file index
		const uniqueIndices = [ ...new Set( tasks.map( t => t.fileIndex ) ) ];
		const filePromises = {};

		for ( const idx of uniqueIndices ) {

			const url = LoaderUtils.resolveURL( splatFiles[ idx ], resourcePath );
			filePromises[ idx ] = binLoader.loadAsync( url );

		}

		// Load WebP decoder (for SOG) or ZSTD decoder (for SPZ) + all chunk files
		const splatType = meta.splatType;
		const decoderPromise = splatType === '.spz'
			? getZSTDDecoder().then( zstd => ( { type: 'spz', zstd } ) )
			: WebPDecoder.create().then( webp => ( { type: 'sog', webp } ) );

		Promise.all( [
			decoderPromise,
			Promise.all( uniqueIndices.map( idx => filePromises[ idx ].then( buf => ( { idx, buf } ) ) ) )
		] ).then( ( [ decoderInfo, fileResults ] ) => {

			const bufferMap = {};
			for ( const { idx, buf } of fileResults ) {

				bufferMap[ idx ] = buf;

			}

			try {

				onLoad( scope.parse( meta, tasks, bufferMap, decoderInfo ) );

			} catch ( e ) {

				handleError( e );

			}

		} ).catch( handleError );

	}

	/**
	 * Parses LCC2 data from preloaded chunk buffers.
	 *
	 * @param {Object} meta - Parsed and normalized LCC2 metadata.
	 * @param {Array} tasks - Array of { fileIndex, start, count } decode tasks.
	 * @param {Object} bufferMap - Map of file index -> ArrayBuffer for each chunk.
	 * @param {Object} decoderInfo - Decoder info: { type: 'sog', webp } or { type: 'spz', zstd }.
	 * @return {BufferGeometry} The parsed splat geometry.
	 */
	parse( meta, tasks, bufferMap, decoderInfo ) {

		const splatType = meta.splatType;

		// --- Step 1: Decode chunk files into intermediate data structures ---
		// Each chunk file (SOG ZIP or SPZ binary) is decompressed and parsed once.
		// Multiple octree nodes may reference the same file (with different start/count),
		// so decoded results are cached by fileIndex to avoid redundant decoding.
		const chunkTables = [];
		let totalCount = 0;
		const decodedChunks = {};

		for ( const task of tasks ) {

			if ( decodedChunks[ task.fileIndex ] === undefined ) {

				const bytes = new Uint8Array( bufferMap[ task.fileIndex ] );

				if ( splatType === '.spz' ) {

					decodedChunks[ task.fileIndex ] = decodeSpzChunk( bytes, decoderInfo.zstd );

				} else {

					decodedChunks[ task.fileIndex ] = decodeSogChunk( bytes, decoderInfo.webp );

				}

			}

			const chunkData = decodedChunks[ task.fileIndex ];
			const count = task.count !== undefined ? task.count : chunkData.count;
			const start = task.start || 0;
			chunkTables.push( { chunkData, start, count } );
			totalCount += count;

		}

		// --- Step 2: Decode splat attributes into unified geometry arrays ---
		// Each chunk's [start, start+count) range is expanded from the intermediate
		// data (quantized textures / compressed bytes) into the output float/byte
		// arrays at its precomputed globalOffset, producing one contiguous geometry.

		const centers = new Float32Array( totalCount * 3 );
		const covariances = new Float32Array( totalCount * 6 );
		const colors = new Uint8ClampedArray( totalCount * 4 );
		const tmpQuat = [ 0, 0, 0, 0 ];

		// Detect max SH degree across all chunks
		let maxShBands = 0;

		for ( const { chunkData } of chunkTables ) {

			const bands = chunkData.shBands || 0;
			if ( bands > maxShBands ) maxShBands = bands;

		}

		// Allocate SH band buffers if any chunk has SH
		const sphericalHarmonics = {};
		const shBandBytes = {};

		if ( maxShBands > 0 ) {

			for ( let band = 1; band <= maxShBands; band ++ ) {

				const packed = createPackedSphericalHarmonicsBand( totalCount, band );
				sphericalHarmonics[ `sh${ band }` ] = packed.packed;
				shBandBytes[ band ] = packed.bytes;

			}

		}

		let globalOffset = 0;

		for ( const { chunkData, start, count } of chunkTables ) {

			// Dispatch to the appropriate decoder based on chunk encoding:
			//  - SPZ: Niantic compressed binary (gzip v2/v3 or ZSTD v4)
			//  - SOG V2: codebook-based quantization with WebP textures
			//  Note: SOG V1 (legacy per-channel mins/maxs) is not used by LCC2.
			if ( splatType === '.spz' ) {

				decodeSpzInto( chunkData, start, count, globalOffset, centers, covariances, colors, tmpQuat, maxShBands > 0 ? shBandBytes : null );

			} else {

				decodeV2Chunk( chunkData, start, count, globalOffset, centers, covariances, colors, tmpQuat, maxShBands > 0 ? shBandBytes : null );

			}

			globalOffset += count;

		}

		return createGaussianSplatGeometry( centers, covariances, colors, sphericalHarmonics );

	}

}

// --- SOG chunk decoding ---

function decodeSogChunk( zipBytes, decoder ) {

	const zip = unzipSync( zipBytes );

	// Parse meta.json from the ZIP
	const metaJsonBytes = zip[ 'meta.json' ];
	if ( ! metaJsonBytes ) throw new Error( 'LCC2Loader: SOG chunk missing meta.json' );
	const sogMeta = JSON.parse( new TextDecoder().decode( metaJsonBytes ) );

	const version = sogMeta.version ?? 1;

	// Decode all WebP textures referenced in meta.
	// LCC2 only produces SOG V2 chunks (codebook-based quantization).
	// SOG V1 (legacy per-channel mins/maxs) is not used by the LCC2 format.
	const textures = {};

	const decodeTexture = ( filename ) => {

		const bytes = zip[ filename ];
		if ( ! bytes ) throw new Error( 'LCC2Loader: SOG chunk missing file: ' + filename );
		return decoder.decodeRGBA( bytes );

	};

	if ( version !== 2 ) {

		throw new Error( 'LCC2Loader: Unsupported SOG version ' + version + '. LCC2 requires SOG V2.' );

	}

	const count = sogMeta.count;
	textures.meansLo = decodeTexture( sogMeta.means.files[ 0 ] );
	textures.meansHi = decodeTexture( sogMeta.means.files[ 1 ] );
	textures.quats = decodeTexture( sogMeta.quats.files[ 0 ] );
	textures.scales = decodeTexture( sogMeta.scales.files[ 0 ] );
	textures.sh0 = decodeTexture( sogMeta.sh0.files[ 0 ] );

	// shN: optional higher-order spherical harmonics (palette-based)
	let shBands = 0;
	if ( sogMeta.shN && sogMeta.shN.bands > 0 && sogMeta.shN.files ) {

		shBands = sogMeta.shN.bands;
		textures.shNCentroids = decodeTexture( sogMeta.shN.files[ 0 ] );
		textures.shNLabels = decodeTexture( sogMeta.shN.files[ 1 ] );

	}

	return { version: 2, sogMeta, count, textures, shBands };

}

function decodeV2Chunk( sogData, start, count, globalOffset, centers, covariances, colors, tmpQuat, shBandBytes ) {

	const { sogMeta, textures, shBands } = sogData;
	const lo = textures.meansLo.rgba;
	const hi = textures.meansHi.rgba;
	const qr = textures.quats.rgba;
	const sl = textures.scales.rgba;
	const c0 = textures.sh0.rgba;

	const { mins, maxs } = sogMeta.means;
	const xMin = mins[ 0 ], xScale = ( maxs[ 0 ] - mins[ 0 ] ) || 1;
	const yMin = mins[ 1 ], yScale = ( maxs[ 1 ] - mins[ 1 ] ) || 1;
	const zMin = mins[ 2 ], zScale = ( maxs[ 2 ] - mins[ 2 ] ) || 1;
	const sCode = new Float32Array( sogMeta.scales.codebook );
	const cCode = new Float32Array( sogMeta.sh0.codebook );

	for ( let i = 0; i < count; i ++ ) {

		const g = globalOffset + i;
		const si = ( start + i ) * 4;

		// Position: 16-bit lerp between logTransform'd mins/maxs
		const xv = lo[ si ] | ( hi[ si ] << 8 );
		const yv = lo[ si + 1 ] | ( hi[ si + 1 ] << 8 );
		const zv = lo[ si + 2 ] | ( hi[ si + 2 ] << 8 );

		centers[ g * 3 ] = invLogTransform( xMin + xScale * ( xv / 65535 ) );
		centers[ g * 3 + 1 ] = invLogTransform( yMin + yScale * ( yv / 65535 ) );
		centers[ g * 3 + 2 ] = invLogTransform( zMin + zScale * ( zv / 65535 ) );

		// Quaternion
		const tag = qr[ si + 3 ];
		if ( tag >= 252 && tag <= 255 ) {

			unpackQuat( qr[ si ], qr[ si + 1 ], qr[ si + 2 ], tag, tmpQuat );

		} else {

			tmpQuat[ 0 ] = 1; tmpQuat[ 1 ] = 0; tmpQuat[ 2 ] = 0; tmpQuat[ 3 ] = 0;

		}

		// Scale: codebook lookup
		const sx = Math.exp( sCode[ sl[ si ] ] );
		const sy = Math.exp( sCode[ sl[ si + 1 ] ] );
		const sz = Math.exp( sCode[ sl[ si + 2 ] ] );

		// tmpQuat = [w, x, y, z]
		writeCovariance( covariances, g * 6, sx, sy, sz, tmpQuat[ 1 ], tmpQuat[ 2 ], tmpQuat[ 3 ], tmpQuat[ 0 ] );

		// Color: codebook lookup for SH0 DC + sigmoid opacity
		const dcR = cCode[ c0[ si ] ];
		const dcG = cCode[ c0[ si + 1 ] ];
		const dcB = cCode[ c0[ si + 2 ] ];
		const opacity = c0[ si + 3 ] / 255;

		// SH0 DC coefficients → linear color → byte
		const SH_C0 = 0.2820947917738781;
		colors[ g * 4 ] = Math.round( Math.max( 0, Math.min( 1, dcR * SH_C0 + 0.5 ) ) * 255 );
		colors[ g * 4 + 1 ] = Math.round( Math.max( 0, Math.min( 1, dcG * SH_C0 + 0.5 ) ) * 255 );
		colors[ g * 4 + 2 ] = Math.round( Math.max( 0, Math.min( 1, dcB * SH_C0 + 0.5 ) ) * 255 );
		colors[ g * 4 + 3 ] = Math.round( opacity * 255 );

		// Spherical harmonics: palette-based lookup (V2 codebook)
		if ( shBandBytes && shBands > 0 ) {

			decodeSogSHInto( sogData, start + i, g, shBandBytes );

		}

	}

}

// --- SOG Spherical Harmonics decoding ---

// SH coefficients per band: [0, 3, 8, 15]
const SOG_SH_COEFFS = [ 0, 3, 8, 15 ];

/**
 * Decode spherical harmonics for a single splat from SOG textures.
 *
 * SOG uses a palette-based approach: each splat has a 16-bit label (from the
 * labels texture) indexing into a centroids texture. Each centroid pixel holds
 * one SH coefficient's RGB values as codebook indices (V2) or lerp values (V1).
 *
 * The three.js packed byte layout is coefficient-interleaved:
 *   [c0_R, c0_G, c0_B, c1_R, c1_G, c1_B, ...]
 * Encoding: byte = value * 128 + 128
 */
function decodeSogSHInto( sogData, sourceIndex, splatIndex, shBandBytes ) {

	const { sogMeta, textures, shBands } = sogData;
	const shCoeffs = SOG_SH_COEFFS[ shBands ];
	if ( shCoeffs === 0 ) return;

	const labelsRGBA = textures.shNLabels.rgba;
	const centroidsRGBA = textures.shNCentroids.rgba;
	const cW = textures.shNCentroids.width;
	const cH = textures.shNCentroids.height;
	const paletteCount = sogMeta.shN.count;

	// 16-bit label from labels texture
	const lo4 = sourceIndex * 4;
	const label = labelsRGBA[ lo4 ] | ( labelsRGBA[ lo4 + 1 ] << 8 );
	if ( label >= paletteCount ) return;

	// V2 codebook dequantization
	const shCodebook = sogMeta.shN.codebook;

	// Centroid texture layout: 64 entries per row, each shCoeffs pixels wide
	const cy = Math.floor( label / 64 );
	const cxBase = ( label % 64 ) * shCoeffs;

	for ( let j = 0; j < shCoeffs; j ++ ) {

		const cx = cxBase + j;
		if ( cy >= cH || cx >= cW ) continue;

		const idx = ( cy * cW + cx ) * 4;
		const valR = shCodebook[ centroidsRGBA[ idx ] ] ?? 0;
		const valG = shCodebook[ centroidsRGBA[ idx + 1 ] ] ?? 0;
		const valB = shCodebook[ centroidsRGBA[ idx + 2 ] ] ?? 0;

		// Determine which band this coefficient belongs to
		let band, localCoeff;
		if ( j < 3 ) {

			band = 1; localCoeff = j;

		} else if ( j < 8 ) {

			band = 2; localCoeff = j - 3;

		} else {

			band = 3; localCoeff = j - 8;

		}

		const bytes = shBandBytes[ band ];
		if ( ! bytes ) continue;

		const stride = SH_BAND_WORDS[ band ] * 4;
		const byteIdx = splatIndex * stride + localCoeff * 3;
		bytes[ byteIdx ] = Math.round( Math.max( 0, Math.min( 255, valR * 128 + 128 ) ) );
		bytes[ byteIdx + 1 ] = Math.round( Math.max( 0, Math.min( 255, valG * 128 + 128 ) ) );
		bytes[ byteIdx + 2 ] = Math.round( Math.max( 0, Math.min( 255, valB * 128 + 128 ) ) );

	}

}

// --- Meta parsing ---

function parseLcc2Meta( text ) {

	// Strip trailing commas for non-strict JSON
	let meta;
	try {

		meta = JSON.parse( text );

	} catch {

		meta = JSON.parse( stripTrailingCommas( text ) );

	}

	// Normalize old protocol field names
	if ( meta.total_splats !== undefined && meta.lod_3dgs_info !== undefined && meta.lod_level !== undefined ) {

		meta.totalSplats = meta.total_splats;
		meta.lodSplats = [ ...meta.lod_3dgs_info ].reverse();
		meta.totalLevels = meta.lod_level;
		meta.root.splatFiles = ( meta.root.files ?? [] ).map( ( f ) => {

			let p = f.startsWith( '/' ) ? f.slice( 1 ) : f;
			if ( ! p.endsWith( '.sog' ) ) p = p + '.sog';
			return p;

		} );

		normalizeNodeFields( meta.root );

	}

	return {
		totalSplats: meta.totalSplats,
		lodSplats: meta.lodSplats,
		totalLevels: meta.totalLevels,
		splatFiles: meta.root.splatFiles,
		splatType: meta.splatType ?? '.sog',
		tree: meta.root
	};

}

function normalizeNodeFields( node ) {

	if ( node.datatype !== undefined ) node.dataType = node.datatype;
	if ( node.child_num !== undefined ) node.childNum = node.child_num;
	for ( const child of getChildren( node ) ) normalizeNodeFields( child );

}

function getChildren( node ) {

	const c = node.child;
	if ( c === null || c === undefined ) return [];
	if ( Array.isArray( c ) ) return c;
	return Object.values( c );

}

function stripTrailingCommas( text ) {

	let result = '';
	let inString = false;
	let escaped = false;

	for ( let i = 0; i < text.length; i ++ ) {

		const c = text[ i ];

		if ( inString ) {

			if ( escaped ) {

				escaped = false;

			} else if ( c === '\\' ) {

				escaped = true;

			} else if ( c === '"' ) {

				inString = false;

			}

			result += c;
			continue;

		}

		if ( c === '"' ) {

			inString = true;
			result += c;
			continue;

		}

		if ( c === ',' ) {

			let j = i + 1;
			while ( j < text.length && /\s/.test( text[ j ] ) ) j ++;
			if ( j < text.length && ( text[ j ] === '}' || text[ j ] === ']' ) ) continue;

		}

		result += c;

	}

	return result;

}

function collectChunksByLevel( tree, totalLevels ) {

	const result = new Map();

	const traverse = ( node, depth ) => {

		for ( const child of getChildren( node ) ) {

			const data = child.data?.[ '3dgs' ];
			if ( data ) {

				const level = totalLevels - depth;
				let entries = result.get( level );
				if ( ! entries ) {

					entries = [];
					result.set( level, entries );

				}

				entries.push( {
					fileIndex: data.name,
					start: data.start ?? 0,
					count: data.count
				} );

			}

			traverse( child, depth + 1 );

		}

	};

	traverse( tree, 1 );
	return result;

}

// --- SPZ chunk decoding ---

const SPZ_MAGIC = 0x5053474e; // 'NGSP'
const SPZ_COLOR_SCALE = 0.2820947917738781 / 0.15; // SH_C0 / 0.15

// Precomputed LUTs matching SPZLoader
const SPZ_SCALE_LUT = new Float32Array( 256 );
const SPZ_COLOR_LUT = new Uint8ClampedArray( 256 );

for ( let i = 0; i < 256; i ++ ) {

	SPZ_SCALE_LUT[ i ] = Math.exp( i / 16 - 10 );
	SPZ_COLOR_LUT[ i ] = ( ( i / 255 - 0.5 ) * SPZ_COLOR_SCALE + 0.5 ) * 255;

}

const SPZ_QUAT_LUT = new Float64Array( 1024 );

for ( let i = 0; i < 1024; i ++ ) {

	const value = Math.SQRT1_2 * ( ( i & 511 ) / 511 );
	SPZ_QUAT_LUT[ i ] = ( i & 512 ) !== 0 ? - value : value;

}

let _zstd;

function getZSTDDecoder() {

	if ( _zstd === undefined ) {

		const decoder = new ZSTDDecoder();
		_zstd = decoder.init().then( () => decoder ).catch( ( e ) => {

			_zstd = undefined;
			throw e;

		} );

	}

	return _zstd;

}

function decodeSpzChunk( fileBytes, zstd ) {

	let bytes = fileBytes;

	// v2/v3: gzip-wrapped — detect by gzip magic
	if ( bytes.length >= 2 && bytes[ 0 ] === 0x1F && bytes[ 1 ] === 0x8B ) {

		bytes = gunzipSync( bytes );

	}

	if ( bytes.length < 16 ) throw new Error( 'LCC2Loader: SPZ chunk too small' );

	const view = new DataView( bytes.buffer, bytes.byteOffset, bytes.byteLength );
	const magic = view.getUint32( 0, true );
	if ( magic !== SPZ_MAGIC ) throw new Error( 'LCC2Loader: Invalid SPZ magic' );

	const version = view.getUint32( 4, true );
	const count = view.getUint32( 8, true );
	const shDegree = view.getUint8( 12 );
	const fractionalBits = view.getUint8( 13 );
	const shBands = Math.min( shDegree, 3 );
	const shComponentCount = [ 0, 9, 24, 45 ][ shBands ] || 0;

	if ( version === 4 ) {

		return decodeSpzV4( bytes, view, count, fractionalBits, shBands, shComponentCount, zstd );

	}

	// v2/v3 sequential layout after 16-byte header
	const rotSize = version >= 3 ? count * 4 : count * 3;
	const shSize = count * shComponentCount;
	let off = 16;
	const positions = bytes.subarray( off, off + count * 9 ); off += count * 9;
	const alphas = bytes.subarray( off, off + count ); off += count;
	const spzColors = bytes.subarray( off, off + count * 3 ); off += count * 3;
	const scales = bytes.subarray( off, off + count * 3 ); off += count * 3;
	const rotations = bytes.subarray( off, off + rotSize ); off += rotSize;
	const sh = shSize > 0 ? bytes.subarray( off, off + shSize ) : null;

	return { count, version, fractionalBits, shBands, shComponentCount, positions, alphas, colors: spzColors, scales, rotations, sh };

}

function decodeSpzV4( bytes, view, count, fractionalBits, shBands, shComponentCount, zstd ) {

	const numStreams = view.getUint8( 15 );
	const tocByteOffset = view.getUint32( 16, true );

	const streamSizes = [
		count * 9, // positions
		count, // alphas
		count * 3, // colors
		count * 3, // scales
		count * 4 // rotations (v4 always 4 bytes)
	];

	if ( shComponentCount > 0 ) {

		streamSizes.push( count * shComponentCount ); // SH stream

	}

	const toc = [];
	let compressedOffset = tocByteOffset + numStreams * 16;

	for ( let i = 0; i < numStreams; i ++ ) {

		const entryOffset = tocByteOffset + i * 16;
		const compressedSize = Number( view.getBigUint64( entryOffset, true ) );
		toc.push( { compressedOffset, compressedSize } );
		compressedOffset += compressedSize;

	}

	const streams = [];

	for ( let i = 0; i < Math.min( numStreams, streamSizes.length ); i ++ ) {

		const s = toc[ i ];
		const compressed = bytes.subarray( s.compressedOffset, s.compressedOffset + s.compressedSize );
		streams.push( zstd.decode( compressed, streamSizes[ i ] ) );

	}

	return {
		count,
		version: 4,
		fractionalBits,
		shBands,
		shComponentCount,
		positions: streams[ 0 ],
		alphas: streams[ 1 ],
		colors: streams[ 2 ],
		scales: streams[ 3 ],
		rotations: streams[ 4 ],
		sh: streams.length > 5 ? streams[ 5 ] : null
	};

}

function readSpzFixed24( bytes, element, member ) {

	const o = element * 9 + member * 3;
	let v = bytes[ o ] | ( bytes[ o + 1 ] << 8 ) | ( bytes[ o + 2 ] << 16 );
	if ( v & 0x800000 ) v |= 0xFF000000; // sign-extend to 32-bit
	return v;

}

// Precomputed per-component mapping for SPZ SH decoding. Built once per
// shComponentCount + shBandBytes combination and cached, eliminating the
// per-component branch/division/modulo in the hot splat loop.
let _spzSHLUTCache = null;
let _spzSHLUTKey = null;
let _spzSHLUTBandBytes = null;

function getSpzSHMappingLUT( shComponentCount, shBandBytes ) {

	if ( _spzSHLUTKey === shComponentCount && _spzSHLUTBandBytes === shBandBytes && _spzSHLUTCache !== null ) return _spzSHLUTCache;

	const lut = new Array( shComponentCount );

	for ( let c = 0; c < shComponentCount; c ++ ) {

		const channel = c % 3;
		const coeff = ( c / 3 ) | 0;

		let band, localCoeff;
		if ( coeff < 3 ) {

			band = 1; localCoeff = coeff;

		} else if ( coeff < 8 ) {

			band = 2; localCoeff = coeff - 3;

		} else {

			band = 3; localCoeff = coeff - 8;

		}

		const bytes = shBandBytes[ band ];
		const stride = bytes ? SH_BAND_WORDS[ band ] * 4 : 0;

		lut[ c ] = { bytes, stride, offset: localCoeff * 3 + channel };

	}

	_spzSHLUTCache = lut;
	_spzSHLUTKey = shComponentCount;
	_spzSHLUTBandBytes = shBandBytes;
	return lut;

}

function decodeSpzInto( chunkData, start, count, globalOffset, centers, covariances, colors, tmpQuat, shBandBytes ) {

	const { version, fractionalBits, positions, alphas, scales, rotations, sh, shComponentCount } = chunkData;
	const spzColors = chunkData.colors;
	const fixedScale = 1 / ( 1 << fractionalBits );

	for ( let i = 0; i < count; i ++ ) {

		const s = start + i;
		const g = globalOffset + i;

		// Position: 3 × signed 24-bit fixed-point
		centers[ g * 3 ] = readSpzFixed24( positions, s, 0 ) * fixedScale;
		centers[ g * 3 + 1 ] = readSpzFixed24( positions, s, 1 ) * fixedScale;
		centers[ g * 3 + 2 ] = readSpzFixed24( positions, s, 2 ) * fixedScale;

		// Scale: LUT decode
		const s3 = s * 3;
		const sx = SPZ_SCALE_LUT[ scales[ s3 ] ];
		const sy = SPZ_SCALE_LUT[ scales[ s3 + 1 ] ];
		const sz = SPZ_SCALE_LUT[ scales[ s3 + 2 ] ];

		// Quaternion
		if ( version >= 3 ) {

			// Smallest-three packed uint32
			const rOff = s * 4;
			const packed = rotations[ rOff ] | ( rotations[ rOff + 1 ] << 8 ) |
				( rotations[ rOff + 2 ] << 16 ) | ( rotations[ rOff + 3 ] << 24 );
			const largest = packed >>> 30;
			const a = SPZ_QUAT_LUT[ packed & 1023 ];
			const b = SPZ_QUAT_LUT[ ( packed >>> 10 ) & 1023 ];
			const c = SPZ_QUAT_LUT[ ( packed >>> 20 ) & 1023 ];

			tmpQuat[ 0 ] = 0; tmpQuat[ 1 ] = 0; tmpQuat[ 2 ] = 0; tmpQuat[ 3 ] = 0;

			switch ( largest ) {

				case 0: tmpQuat[ 1 ] = c; tmpQuat[ 2 ] = b; tmpQuat[ 3 ] = a; break;
				case 1: tmpQuat[ 0 ] = c; tmpQuat[ 2 ] = b; tmpQuat[ 3 ] = a; break;
				case 2: tmpQuat[ 0 ] = c; tmpQuat[ 1 ] = b; tmpQuat[ 3 ] = a; break;
				default: tmpQuat[ 0 ] = c; tmpQuat[ 1 ] = b; tmpQuat[ 2 ] = a; break;

			}

			tmpQuat[ largest ] = Math.sqrt( Math.max( 0, 1 - ( a * a + b * b + c * c ) ) );

		} else {

			// v2: 3 × uint8 xyz, w derived
			const rOff = s * 3;
			const qx = rotations[ rOff ] / 127.5 - 1;
			const qy = rotations[ rOff + 1 ] / 127.5 - 1;
			const qz = rotations[ rOff + 2 ] / 127.5 - 1;
			tmpQuat[ 0 ] = qx;
			tmpQuat[ 1 ] = qy;
			tmpQuat[ 2 ] = qz;
			tmpQuat[ 3 ] = Math.sqrt( Math.max( 0, 1 - qx * qx - qy * qy - qz * qz ) );

		}

		// writeCovariance expects (sx, sy, sz, qx, qy, qz, qw)
		// For v3+: tmpQuat = [x, y, z, w] with largest reconstructed
		// For v2: tmpQuat = [x, y, z, w]
		writeCovariance( covariances, g * 6, sx, sy, sz, tmpQuat[ 0 ], tmpQuat[ 1 ], tmpQuat[ 2 ], tmpQuat[ 3 ] );

		// Color: LUT decode
		colors[ g * 4 ] = SPZ_COLOR_LUT[ spzColors[ s3 ] ];
		colors[ g * 4 + 1 ] = SPZ_COLOR_LUT[ spzColors[ s3 + 1 ] ];
		colors[ g * 4 + 2 ] = SPZ_COLOR_LUT[ spzColors[ s3 + 2 ] ];
		colors[ g * 4 + 3 ] = alphas[ s ];

		// SPZ spherical harmonics: bytes in channel-inner order
		// (c0_R, c0_G, c0_B, c1_R, c1_G, c1_B, ...) with encoding (byte - 128) / 128
		if ( shBandBytes && sh && shComponentCount > 0 ) {

			const shBase = s * shComponentCount;
			const lut = getSpzSHMappingLUT( shComponentCount, shBandBytes );

			for ( let c = 0; c < shComponentCount; c ++ ) {

				const entry = lut[ c ];
				entry.bytes[ g * entry.stride + entry.offset ] = sh[ shBase + c ];

			}

		}

	}

}

export { LCC2Loader };
