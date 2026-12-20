import {
	BufferAttribute,
	BufferGeometry,
	Color,
	FileLoader,
	Loader,
	SRGBColorSpace
} from 'three';

const _posPow10 = new Float64Array( 45 );
const _negPow10 = new Float64Array( 45 );

for ( let e = - 22; e <= 22; e ++ ) {

	const v = Number( '1e' + e );
	_posPow10[ e + 22 ] = v;
	_negPow10[ e + 22 ] = - v;

}

let _textDecoder = null;
let _textEncoder = null;

function _decodeNameBytes( u8, start, end ) {

	for ( let i = start; i < end; i ++ ) {

		if ( u8[ i ] >= 128 ) {

			if ( _textDecoder === null ) _textDecoder = new TextDecoder();
			return _textDecoder.decode( u8.subarray( start, end ) );

		}

	}

	let out = '';

	for ( let i = start; i < end; i ++ ) {

		out += String.fromCharCode( u8[ i ] );

	}

	return out;

}

function _parseFloatBytes( u8, start, end ) {

	let s = '';

	for ( let i = start; i < end; i ++ ) {

		s += String.fromCharCode( u8[ i ] );

	}

	return parseFloat( s );

}

function _growFloat32Array( arr, minCapacity ) {

	let newCap = arr.length * 2;
	while ( newCap < minCapacity ) newCap *= 2;
	const next = new Float32Array( newCap );
	next.set( arr );
	return next;

}

// Zero-call canonical-facet batch kernel: parses runs of standard
// `facet normal ... outer loop vertex ... vertex ... vertex ... endloop endfacet`
// blocks and stops cleanly on `endsolid`, EOF, or non-canonical tokens.
function _parseASCIIBatchBytes( u8, view, p, o, maxOut, outV, outN, state ) {

	const len = u8.length | 0;
	let nx = 0.0, ny = 0.0, nz = 0.0;
	let faces = 0;

	p = p | 0;
	o = o | 0;
	maxOut = maxOut | 0;

	facetLoop: while ( ( o + 9 ) <= maxOut ) {

		while ( p < len && u8[ p ] <= 32 ) p = ( p + 1 ) | 0;

		if ( ( p + 6 ) >= len || view.getUint32( p, true ) !== 0x65636166 || u8[ p + 4 ] !== 116 || u8[ p + 5 ] > 32 ) break;
		let cur = ( p + 6 ) | 0;

		while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;

		if ( ( cur + 7 ) >= len || view.getUint32( cur, true ) !== 0x6d726f6e || view.getUint16( cur + 4, true ) !== 0x6c61 || u8[ cur + 6 ] > 32 ) break;
		cur = ( cur + 7 ) | 0;

		for ( let fIdx = 0; fIdx < 12; fIdx = ( fIdx + 1 ) | 0 ) {

			if ( fIdx === 3 ) {

				while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
				if ( ( cur + 6 ) >= len || view.getUint32( cur, true ) !== 0x6574756f || u8[ cur + 4 ] !== 114 || u8[ cur + 5 ] > 32 ) break facetLoop;
				cur = ( cur + 6 ) | 0;

				while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
				if ( ( cur + 5 ) >= len || view.getUint32( cur, true ) !== 0x706f6f6c || u8[ cur + 4 ] > 32 ) break facetLoop;
				cur = ( cur + 5 ) | 0;

				while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
				if ( ( cur + 7 ) >= len || view.getUint32( cur, true ) !== 0x74726576 || view.getUint16( cur + 4, true ) !== 0x7865 || u8[ cur + 6 ] > 32 ) break facetLoop;
				cur = ( cur + 7 ) | 0;

			} else if ( fIdx === 6 || fIdx === 9 ) {

				while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
				if ( ( cur + 7 ) >= len || view.getUint32( cur, true ) !== 0x74726576 || view.getUint16( cur + 4, true ) !== 0x7865 || u8[ cur + 6 ] > 32 ) break facetLoop;
				cur = ( cur + 7 ) | 0;

			}

			while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
			const numStart = cur;
			let neg = 0;

			if ( cur < len ) {

				const sc = u8[ cur ];
				if ( sc === 45 ) {

					neg = 1;
					cur = ( cur + 1 ) | 0;

				} else if ( sc === 43 ) {

					cur = ( cur + 1 ) | 0;

				}

			}

			let hasZero = 0;
			while ( cur < len && u8[ cur ] === 48 ) {

				hasZero = 1;
				cur = ( cur + 1 ) | 0;

			}

			let mant = 0;
			let mantLo = 0;
			let digits = 0;
			let loDigits = 0;
			let overflow = 0;

			while ( cur < len ) {

				const d = ( u8[ cur ] - 48 ) >>> 0;
				if ( d > 9 ) break;

				if ( digits < 9 ) {

					mant = ( Math.imul( mant, 10 ) + d ) | 0;
					digits = ( digits + 1 ) | 0;

				} else if ( loDigits < 6 ) {

					mantLo = ( Math.imul( mantLo, 10 ) + d ) | 0;
					loDigits = ( loDigits + 1 ) | 0;

				} else {

					overflow = 1;

				}

				cur = ( cur + 1 ) | 0;

			}

			let exp = 0;

			if ( cur < len && u8[ cur ] === 46 ) {

				cur = ( cur + 1 ) | 0;
				const fStart = cur;

				if ( digits === 0 ) {

					while ( cur < len && u8[ cur ] === 48 ) {

						hasZero = 1;
						cur = ( cur + 1 ) | 0;

					}

				}

				while ( cur < len ) {

					const d = ( u8[ cur ] - 48 ) >>> 0;
					if ( d > 9 ) break;

					if ( digits < 9 ) {

						mant = ( Math.imul( mant, 10 ) + d ) | 0;
						digits = ( digits + 1 ) | 0;

					} else if ( loDigits < 6 ) {

						mantLo = ( Math.imul( mantLo, 10 ) + d ) | 0;
						loDigits = ( loDigits + 1 ) | 0;

					} else {

						overflow = 1;

					}

					cur = ( cur + 1 ) | 0;

				}

				exp = ( fStart - cur ) | 0;

			}

			if ( cur < len && ( u8[ cur ] | 32 ) === 101 ) {

				cur = ( cur + 1 ) | 0;
				let eNeg = 0;

				if ( cur < len ) {

					const esc = u8[ cur ];
					if ( esc === 45 ) {

						eNeg = 1;
						cur = ( cur + 1 ) | 0;

					} else if ( esc === 43 ) {

						cur = ( cur + 1 ) | 0;

					}

				}

				let eVal = 0;

				while ( cur < len ) {

					const d = ( u8[ cur ] - 48 ) >>> 0;
					if ( d > 9 ) break;
					if ( eVal < 1000 ) eVal = ( Math.imul( eVal, 10 ) + d ) | 0;
					cur = ( cur + 1 ) | 0;

				}

				exp = ( exp + ( eNeg ? - eVal : eVal ) ) | 0;

			}

			let val = 0.0;

			if ( ! overflow && ( digits > 0 || hasZero ) && exp >= - 22 && exp <= 22 ) {

				const scale = neg ? _negPow10[ exp + 22 ] : _posPow10[ exp + 22 ];
				val = loDigits === 0 ? mant * scale : ( mant * _posPow10[ loDigits + 22 ] + mantLo ) * scale;

			} else {

				if ( cur === numStart ) break facetLoop;
				val = _parseFloatBytes( u8, numStart, cur );
				if ( val !== val ) break facetLoop;

			}

			if ( fIdx < 3 ) {

				if ( fIdx === 0 ) nx = val;
				else if ( fIdx === 1 ) ny = val;
				else nz = val;

			} else {

				outV[ o + fIdx - 3 ] = val;

			}

		}

		while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
		if ( ( cur + 8 ) >= len || view.getUint32( cur, true ) !== 0x6c646e65 || view.getUint16( cur + 4, true ) !== 0x6f6f || u8[ cur + 6 ] !== 112 || u8[ cur + 7 ] > 32 ) break;
		cur = ( cur + 8 ) | 0;

		while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;
		if ( ( cur + 8 ) > len || view.getUint32( cur, true ) !== 0x66646e65 || view.getUint32( cur + 4, true ) !== 0x74656361 || ( ( cur + 8 ) < len && u8[ cur + 8 ] > 32 ) ) break;

		outN[ o ] = nx;
		outN[ o + 1 ] = ny;
		outN[ o + 2 ] = nz;
		outN[ o + 3 ] = nx;
		outN[ o + 4 ] = ny;
		outN[ o + 5 ] = nz;
		outN[ o + 6 ] = nx;
		outN[ o + 7 ] = ny;
		outN[ o + 8 ] = nz;

		p = ( cur + 8 ) | 0;
		o = ( o + 9 ) | 0;
		faces = ( faces + 1 ) | 0;

	}

	state[ 0 ] = p;
	state[ 1 ] = o;
	return faces;

}

function _readThreeFloatsFallback( u8, pos, len, out, outIdx ) {

	for ( let k = 0; k < 3; k ++ ) {

		while ( pos < len && u8[ pos ] <= 32 ) pos ++;
		const numStart = pos;
		if ( pos < len && ( u8[ pos ] === 45 || u8[ pos ] === 43 ) ) pos ++;
		while ( pos < len && ( ( u8[ pos ] - 48 ) >>> 0 ) <= 9 ) pos ++;
		if ( pos < len && u8[ pos ] === 46 ) {

			pos ++;
			while ( pos < len && ( ( u8[ pos ] - 48 ) >>> 0 ) <= 9 ) pos ++;

		}

		if ( pos < len && ( u8[ pos ] | 32 ) === 101 ) {

			pos ++;
			if ( pos < len && ( u8[ pos ] === 45 || u8[ pos ] === 43 ) ) pos ++;
			while ( pos < len && ( ( u8[ pos ] - 48 ) >>> 0 ) <= 9 ) pos ++;

		}

		if ( pos === numStart ) {

			out[ outIdx + k ] = NaN;
			while ( pos < len && u8[ pos ] > 32 ) pos ++;

		} else {

			out[ outIdx + k ] = _parseFloatBytes( u8, numStart, pos );

		}

	}

	return pos;

}

function _parseASCII( u8, view ) {

	const geometry = new BufferGeometry();
	const len = u8.length;

	let capacity = Math.max( 1024, ( ( len / 180 ) | 0 ) * 9 );
	let vertices = new Float32Array( capacity );
	let normals = new Float32Array( capacity );
	let outIdx = 0;

	const groupNames = [];
	const state = new Int32Array( 2 );
	const normalOut = new Float32Array( 3 );
	let groupCount = 0;
	let startVertex = 0;
	let faceCounter = 0;

	let inSolid = false;
	let inFacet = false;
	let normalCountPerFace = 0;
	let vertexCountPerFace = 0;
	let faceStartIdx = 0;
	let nx = 0, ny = 0, nz = 0;

	let pos = 0;
	let batchFacets = 16;

	if ( len >= 3 && u8[ 0 ] === 0xEF && u8[ 1 ] === 0xBB && u8[ 2 ] === 0xBF ) {

		pos = 3;

	}

	while ( pos < len ) {

		if ( inSolid && ! inFacet ) {

			if ( outIdx + 9 > capacity ) {

				vertices = _growFloat32Array( vertices, outIdx + 9 );
				normals = _growFloat32Array( normals, outIdx + 9 );
				capacity = vertices.length;

			}

			const limit = Math.min( capacity, outIdx + batchFacets * 9 );
			const parsedFaces = _parseASCIIBatchBytes( u8, view, pos, outIdx, limit, vertices, normals, state );

			if ( parsedFaces > 0 ) {

				pos = state[ 0 ];
				outIdx = state[ 1 ];
				faceCounter += parsedFaces;
				if ( batchFacets < 512 ) batchFacets <<= 2;
				continue;

			}

		}

		while ( pos < len && u8[ pos ] <= 32 ) pos ++;
		if ( pos >= len ) break;

		const c = u8[ pos ];

		if ( c === 118 /* 'v' */ ) {

			if (
				inFacet &&
				pos + 6 < len &&
				u8[ pos + 1 ] === 101 && u8[ pos + 2 ] === 114 && u8[ pos + 3 ] === 116 &&
				u8[ pos + 4 ] === 101 && u8[ pos + 5 ] === 120 && u8[ pos + 6 ] <= 32
			) {

				if ( outIdx + 3 > capacity ) {

					vertices = _growFloat32Array( vertices, outIdx + 3 );
					normals = _growFloat32Array( normals, outIdx + 3 );
					capacity = vertices.length;

				}

				pos = _readThreeFloatsFallback( u8, pos + 6, len, vertices, outIdx );
				normals[ outIdx ] = nx;
				normals[ outIdx + 1 ] = ny;
				normals[ outIdx + 2 ] = nz;
				outIdx += 3;
				vertexCountPerFace ++;
				continue;

			}

		} else if ( c === 102 /* 'f' */ ) {

			if (
				inSolid &&
				pos + 5 < len &&
				u8[ pos + 1 ] === 97 && u8[ pos + 2 ] === 99 && u8[ pos + 3 ] === 101 &&
				u8[ pos + 4 ] === 116 && u8[ pos + 5 ] <= 32
			) {

				pos += 5;
				inFacet = true;
				normalCountPerFace = 0;
				vertexCountPerFace = 0;
				faceStartIdx = outIdx;
				continue;

			}

		} else if ( c === 110 /* 'n' */ ) {

			if (
				inFacet &&
				pos + 6 < len &&
				u8[ pos + 1 ] === 111 && u8[ pos + 2 ] === 114 && u8[ pos + 3 ] === 109 &&
				u8[ pos + 4 ] === 97 && u8[ pos + 5 ] === 108 && u8[ pos + 6 ] <= 32
			) {

				pos = _readThreeFloatsFallback( u8, pos + 6, len, normalOut, 0 );
				nx = normalOut[ 0 ];
				ny = normalOut[ 1 ];
				nz = normalOut[ 2 ];
				normalCountPerFace ++;

				if ( vertexCountPerFace > 0 ) {

					for ( let i = faceStartIdx; i < outIdx; i += 3 ) {

						normals[ i ] = nx;
						normals[ i + 1 ] = ny;
						normals[ i + 2 ] = nz;

					}

				}

				continue;

			}

		} else if ( c === 101 /* 'e' */ ) {

			if (
				inFacet &&
				pos + 8 <= len &&
				u8[ pos + 1 ] === 110 && u8[ pos + 2 ] === 100 && u8[ pos + 3 ] === 102 &&
				u8[ pos + 4 ] === 97 && u8[ pos + 5 ] === 99 && u8[ pos + 6 ] === 101 && u8[ pos + 7 ] === 116 &&
				( pos + 8 === len || u8[ pos + 8 ] <= 32 )
			) {

				pos += 8;

				if ( normalCountPerFace !== 1 ) {

					console.error( 'THREE.STLLoader: Something isn\'t right with the normal of face number ' + faceCounter );

				}

				if ( vertexCountPerFace !== 3 ) {

					console.error( 'THREE.STLLoader: Something isn\'t right with the vertices of face number ' + faceCounter );

				}

				faceCounter ++;
				inFacet = false;
				continue;

			} else if (
				inSolid &&
				pos + 8 <= len &&
				u8[ pos + 1 ] === 110 && u8[ pos + 2 ] === 100 && u8[ pos + 3 ] === 115 &&
				u8[ pos + 4 ] === 111 && u8[ pos + 5 ] === 108 && u8[ pos + 6 ] === 105 && u8[ pos + 7 ] === 100 &&
				( pos + 8 === len || u8[ pos + 8 ] <= 32 )
			) {

				pos += 8;
				const endVertex = outIdx / 3;

				geometry.userData.groupNames = groupNames;
				geometry.addGroup( startVertex, endVertex - startVertex, groupCount );
				groupCount ++;
				inSolid = false;
				inFacet = false;

				while ( pos < len && u8[ pos ] !== 10 && u8[ pos ] !== 13 ) pos ++;
				continue;

			}

		} else if ( c === 115 /* 's' */ ) {

			if (
				! inSolid &&
				pos + 5 <= len &&
				u8[ pos + 1 ] === 111 && u8[ pos + 2 ] === 108 && u8[ pos + 3 ] === 105 && u8[ pos + 4 ] === 100 &&
				( pos + 5 === len || u8[ pos + 5 ] <= 32 )
			) {

				pos += 5;
				inSolid = true;
				startVertex = outIdx / 3;

				let name = '';

				if ( pos < len && ( u8[ pos ] === 32 || u8[ pos ] === 9 ) ) {

					pos ++;
					const nameStart = pos;
					while ( pos < len && u8[ pos ] !== 10 && u8[ pos ] !== 13 ) pos ++;
					if ( pos > nameStart ) name = _decodeNameBytes( u8, nameStart, pos );

				} else {

					while ( pos < len && u8[ pos ] !== 10 && u8[ pos ] !== 13 ) pos ++;

				}

				groupNames.push( name );
				continue;

			}

		}

		while ( pos < len && u8[ pos ] > 32 ) pos ++;

	}

	const finalVertices = outIdx === capacity ? vertices : ( outIdx * 4 >= capacity * 3 ? vertices.subarray( 0, outIdx ) : vertices.slice( 0, outIdx ) );
	const finalNormals = outIdx === capacity ? normals : ( outIdx * 4 >= capacity * 3 ? normals.subarray( 0, outIdx ) : normals.slice( 0, outIdx ) );

	geometry.setAttribute( 'position', new BufferAttribute( finalVertices, 3 ) );
	geometry.setAttribute( 'normal', new BufferAttribute( finalNormals, 3 ) );

	return geometry;

}

/**
 * A loader for the STL format, as created by Solidworks and other CAD programs.
 *
 * Supports both binary and ASCII encoded files. The loader returns a non-indexed buffer geometry.
 *
 * Limitations:
 * - Binary decoding supports "Magics" color format (http://en.wikipedia.org/wiki/STL_(file_format)#Color_in_binary_STL).
 * - There is perhaps some question as to how valid it is to always assume little-endian-ness.
 * - ASCII decoding assumes file is UTF-8.
 *
 * ```js
 * const loader = new STLLoader();
 * const geometry = await loader.loadAsync( './models/stl/slotted_disk.stl' )
 * scene.add( new THREE.Mesh( geometry ) );
 * ```
 * For binary STLs geometry might contain colors for vertices. To use it:
 * ```js
 * // use the same code to load STL as above
 * if ( geometry.hasColors ) {
 * 	material = new THREE.MeshPhongMaterial( { opacity: geometry.alpha, vertexColors: true } );
 * }
 * const mesh = new THREE.Mesh( geometry, material );
 * ```
 * For ASCII STLs containing multiple solids, each solid is assigned to a different group.
 * Groups can be used to assign a different color by defining an array of materials with the same length of
 * geometry.groups and passing it to the Mesh constructor:
 *
 * ```js
 * const materials = [];
 * const nGeometryGroups = geometry.groups.length;
 *
 * for ( let i = 0; i < nGeometryGroups; i ++ ) {
 * 	const material = new THREE.MeshPhongMaterial( { color: colorMap[ i ], wireframe: false } );
 * 	materials.push( material );
 * }
 *
 * const mesh = new THREE.Mesh(geometry, materials);
 * ```
 *
 * @augments Loader
 * @three_import import { STLLoader } from 'three/addons/loaders/STLLoader.js';
 */
class STLLoader extends Loader {

	/**
	 * Constructs a new STL loader.
	 *
	 * @param {LoadingManager} [manager] - The loading manager.
	 */
	constructor( manager ) {

		super( manager );

	}

	/**
	 * Starts loading from the given URL and passes the loaded STL asset
	 * to the `onLoad()` callback.
	 *
	 * @param {string} url - The path/URL of the file to be loaded. This can also be a data URI.
	 * @param {function(BufferGeometry)} onLoad - Executed when the loading process has been finished.
	 * @param {onProgressCallback} onProgress - Executed while the loading is in progress.
	 * @param {onErrorCallback} onError - Executed when errors occur.
	 */
	load( url, onLoad, onProgress, onError ) {

		const scope = this;

		const loader = new FileLoader( this.manager );
		loader.setPriority( this.priority );
		loader.setCache( this.cache );
		loader.setPath( this.path );
		loader.setResponseType( 'arraybuffer' );
		loader.setRequestHeader( this.requestHeader );
		loader.setWithCredentials( this.withCredentials );

		loader.load( url, function ( text ) {

			try {

				onLoad( scope.parse( text ) );

			} catch ( e ) {

				if ( onError ) {

					onError( e );

				} else {

					console.error( e );

				}

				scope.manager.itemError( url );

			}

		}, onProgress, onError );

	}

	/**
	 * Parses the given STL data and returns the resulting geometry.
	 *
	 * @param {ArrayBuffer} data - The raw STL data as an array buffer.
	 * @return {BufferGeometry} The parsed geometry.
	 */
	parse( data ) {

		function isBinary( data ) {

			const reader = new DataView( data );
			const face_size = ( 32 / 8 * 3 ) + ( ( 32 / 8 * 3 ) * 3 ) + ( 16 / 8 );
			const n_faces = reader.getUint32( 80, true );
			const expect = 80 + ( 32 / 8 ) + ( n_faces * face_size );

			if ( expect === reader.byteLength ) {

				return true;

			}

			// An ASCII STL data must begin with 'solid ' as the first six bytes.
			// However, ASCII STLs lacking the SPACE after the 'd' are known to be
			// plentiful.  So, check the first 5 bytes for 'solid'.

			// Several encodings, such as UTF-8, precede the text with up to 5 bytes:
			// https://en.wikipedia.org/wiki/Byte_order_mark#Byte_order_marks_by_encoding
			// Search for "solid" to start anywhere after those prefixes.

			// US-ASCII ordinal values for 's', 'o', 'l', 'i', 'd'

			const solid = [ 115, 111, 108, 105, 100 ];

			for ( let off = 0; off < 5; off ++ ) {

				// If "solid" text is matched to the current offset, declare it to be an ASCII STL.

				if ( matchDataViewAt( solid, reader, off ) ) return false;

			}

			// Couldn't find "solid" text at the beginning; it is binary STL.

			return true;

		}

		function matchDataViewAt( query, reader, offset ) {

			// Check if each byte in query matches the corresponding byte from the current offset

			for ( let i = 0, il = query.length; i < il; i ++ ) {

				if ( query[ i ] !== reader.getUint8( offset + i ) ) return false;

			}

			return true;

		}

		function parseBinary( data ) {

			const reader = new DataView( data );
			const faces = reader.getUint32( 80, true );

			let r, g, b, hasColors = false, colors;
			let defaultR, defaultG, defaultB, alpha;

			// process STL header
			// check for default color in header ("COLOR=rgba" sequence).

			for ( let index = 0; index <= 80 - 10; index ++ ) {

				if ( ( reader.getUint32( index, false ) == 0x434F4C4F /*COLO*/ ) &&
					( reader.getUint8( index + 4 ) == 0x52 /*'R'*/ ) &&
					( reader.getUint8( index + 5 ) == 0x3D /*'='*/ ) ) {

					hasColors = true;
					colors = new Float32Array( faces * 3 * 3 );

					defaultR = reader.getUint8( index + 6 ) / 255;
					defaultG = reader.getUint8( index + 7 ) / 255;
					defaultB = reader.getUint8( index + 8 ) / 255;
					alpha = reader.getUint8( index + 9 ) / 255;

				}

			}

			const dataOffset = 84;
			const faceLength = 12 * 4 + 2;

			const geometry = new BufferGeometry();

			const vertices = new Float32Array( faces * 3 * 3 );
			const normals = new Float32Array( faces * 3 * 3 );

			const color = new Color();

			for ( let face = 0; face < faces; face ++ ) {

				const start = dataOffset + face * faceLength;
				const normalX = reader.getFloat32( start, true );
				const normalY = reader.getFloat32( start + 4, true );
				const normalZ = reader.getFloat32( start + 8, true );

				if ( hasColors ) {

					const packedColor = reader.getUint16( start + 48, true );

					if ( ( packedColor & 0x8000 ) === 0 ) {

						// facet has its own unique color

						r = ( packedColor & 0x1F ) / 31;
						g = ( ( packedColor >> 5 ) & 0x1F ) / 31;
						b = ( ( packedColor >> 10 ) & 0x1F ) / 31;

					} else {

						r = defaultR;
						g = defaultG;
						b = defaultB;

					}

				}

				for ( let i = 1; i <= 3; i ++ ) {

					const vertexstart = start + i * 12;
					const componentIdx = ( face * 3 * 3 ) + ( ( i - 1 ) * 3 );

					vertices[ componentIdx ] = reader.getFloat32( vertexstart, true );
					vertices[ componentIdx + 1 ] = reader.getFloat32( vertexstart + 4, true );
					vertices[ componentIdx + 2 ] = reader.getFloat32( vertexstart + 8, true );

					normals[ componentIdx ] = normalX;
					normals[ componentIdx + 1 ] = normalY;
					normals[ componentIdx + 2 ] = normalZ;

					if ( hasColors ) {

						color.setRGB( r, g, b, SRGBColorSpace );

						colors[ componentIdx ] = color.r;
						colors[ componentIdx + 1 ] = color.g;
						colors[ componentIdx + 2 ] = color.b;

					}

				}

			}

			geometry.setAttribute( 'position', new BufferAttribute( vertices, 3 ) );
			geometry.setAttribute( 'normal', new BufferAttribute( normals, 3 ) );

			if ( hasColors ) {

				geometry.setAttribute( 'color', new BufferAttribute( colors, 3 ) );
				geometry.hasColors = true;
				geometry.alpha = alpha;

			}

			return geometry;

		}

		function ensureBinary( buffer ) {

			if ( typeof buffer === 'string' ) {

				const array_buffer = new Uint8Array( buffer.length );
				for ( let i = 0; i < buffer.length; i ++ ) {

					array_buffer[ i ] = buffer.charCodeAt( i ) & 0xff; // implicitly assumes little-endian

				}

				return array_buffer.buffer || array_buffer;

			} else {

				return buffer;

			}

		}

		// start

		const binData = ensureBinary( data );

		if ( isBinary( binData ) ) return parseBinary( binData );

		let u8, view;

		if ( typeof data === 'string' ) {

			if ( _textEncoder === null ) _textEncoder = new TextEncoder();
			u8 = _textEncoder.encode( data );
			view = new DataView( u8.buffer, u8.byteOffset, u8.byteLength );

		} else {

			u8 = new Uint8Array( data );
			view = new DataView( data );

		}

		return _parseASCII( u8, view );

	}

}

export { STLLoader };
