import {
	BufferAttribute,
	BufferGeometry,
	Color,
	ColorManagement,
	FileLoader,
	LinearSRGBColorSpace,
	Loader,
	SRGBColorSpace
} from 'three';

const _isLittleEndian = new Uint16Array( new Uint8Array( [ 1, 0 ] ).buffer )[ 0 ] === 1;
const _posPow10 = new Float64Array( 45 );
const _negPow10 = new Float64Array( 45 );

for ( let e = - 22; e <= 22; e ++ ) {

	const v = Number( '1e' + e );
	_posPow10[ e + 22 ] = v;
	_negPow10[ e + 22 ] = - v;

}

const _f32Scratch = new Float32Array( 1 );
const _u32Scratch = new Uint32Array( _f32Scratch.buffer );
const _color = new Color();

let _srgb5LutU32 = null;
let _srgb5LutEnabled = null;
let _srgb5LutWorkingSpace = null;
let _textDecoder = null;
let _textEncoder = null;

function _floatToU32( value ) {

	_f32Scratch[ 0 ] = value;
	return _u32Scratch[ 0 ];

}

function _getSRGB5LutU32() {

	const enabled = ColorManagement.enabled;
	const workingSpace = ColorManagement.workingColorSpace;

	if ( enabled && workingSpace !== LinearSRGBColorSpace ) {

		return null;

	}

	if ( _srgb5LutU32 === null || _srgb5LutEnabled !== enabled || _srgb5LutWorkingSpace !== workingSpace ) {

		_srgb5LutU32 = new Uint32Array( 32 );

		for ( let i = 0; i < 32; i ++ ) {

			_color.setRGB( i / 31, 0, 0, SRGBColorSpace );
			_srgb5LutU32[ i ] = _floatToU32( _color.r );

		}

		_srgb5LutEnabled = enabled;
		_srgb5LutWorkingSpace = workingSpace;

	}

	return _srgb5LutU32;

}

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

function _isBinaryBuffer( reader, u8 ) {

	const byteLength = reader.byteLength;

	if ( byteLength >= 84 && 84 + reader.getUint32( 80, true ) * 50 === byteLength ) {

		return true;

	}

	// ASCII STL starts with 'solid' (optionally preceded by a BOM of up to 5 bytes).

	const maxOff = Math.min( 5, byteLength - 4 );

	for ( let off = 0; off < maxOff; off ++ ) {

		if ( u8[ off ] === 115 && u8[ off + 1 ] === 111 && u8[ off + 2 ] === 108 && u8[ off + 3 ] === 105 && u8[ off + 4 ] === 100 ) {

			return false;

		}

	}

	return true;

}

function _isBinaryString( str ) {

	const len = str.length;

	if ( len >= 84 ) {

		const nFaces = (
			( str.charCodeAt( 80 ) & 0xff ) |
			( ( str.charCodeAt( 81 ) & 0xff ) << 8 ) |
			( ( str.charCodeAt( 82 ) & 0xff ) << 16 ) |
			( ( str.charCodeAt( 83 ) & 0xff ) << 24 )
		) >>> 0;

		if ( 84 + nFaces * 50 === len ) {

			return true;

		}

	}

	const maxOff = Math.min( 5, len - 4 );

	for ( let off = 0; off < maxOff; off ++ ) {

		if (
			str.charCodeAt( off ) === 115 &&
			str.charCodeAt( off + 1 ) === 111 &&
			str.charCodeAt( off + 2 ) === 108 &&
			str.charCodeAt( off + 3 ) === 105 &&
			str.charCodeAt( off + 4 ) === 100
		) {

			return false;

		}

	}

	return true;

}

function _ensureBinary( str ) {

	const len = str.length;
	const bytes = new Uint8Array( len );

	for ( let i = 0; i < len; i ++ ) {

		bytes[ i ] = str.charCodeAt( i ) & 0xff; // implicitly assumes little-endian

	}

	return bytes;

}

function _copyBinaryChunkF64( srcView, dstV, dstN, faceStart, faceEnd ) {

	let s = 84 + faceStart * 50;
	let d = faceStart * 36;

	for ( let f = faceStart; f < faceEnd; f ++, s += 50, d += 36 ) {

		const n01 = srcView.getFloat64( s, true );
		const n2 = srcView.getUint32( s + 8, true );

		dstN.setFloat64( d, n01, true );
		dstN.setUint32( d + 8, n2, true );
		dstN.setFloat64( d + 12, n01, true );
		dstN.setUint32( d + 20, n2, true );
		dstN.setFloat64( d + 24, n01, true );
		dstN.setUint32( d + 32, n2, true );

		dstV.setFloat64( d, srcView.getFloat64( s + 12, true ), true );
		dstV.setFloat64( d + 8, srcView.getFloat64( s + 20, true ), true );
		dstV.setFloat64( d + 16, srcView.getFloat64( s + 28, true ), true );
		dstV.setFloat64( d + 24, srcView.getFloat64( s + 36, true ), true );
		dstV.setUint32( d + 32, srcView.getUint32( s + 44, true ), true );

	}

}

function _copyBinaryChunkColoredF64( srcView, dstV, dstN, dstC, lutU32, defR, defG, defB, faceStart, faceEnd ) {

	let s = 84 + faceStart * 50;
	let d = faceStart * 36;
	let ci = faceStart * 9;

	for ( let f = faceStart; f < faceEnd; f ++, s += 50, d += 36, ci += 9 ) {

		const n01 = srcView.getFloat64( s, true );
		const n2 = srcView.getUint32( s + 8, true );

		dstN.setFloat64( d, n01, true );
		dstN.setUint32( d + 8, n2, true );
		dstN.setFloat64( d + 12, n01, true );
		dstN.setUint32( d + 20, n2, true );
		dstN.setFloat64( d + 24, n01, true );
		dstN.setUint32( d + 32, n2, true );

		dstV.setFloat64( d, srcView.getFloat64( s + 12, true ), true );
		dstV.setFloat64( d + 8, srcView.getFloat64( s + 20, true ), true );
		dstV.setFloat64( d + 16, srcView.getFloat64( s + 28, true ), true );
		dstV.setFloat64( d + 24, srcView.getFloat64( s + 36, true ), true );
		dstV.setUint32( d + 32, srcView.getUint32( s + 44, true ), true );

		const packed = srcView.getUint16( s + 48, true );
		let cr, cg, cb;

		if ( ( packed & 0x8000 ) === 0 ) {

			cr = lutU32[ packed & 0x1F ];
			cg = lutU32[ ( packed >>> 5 ) & 0x1F ];
			cb = lutU32[ ( packed >>> 10 ) & 0x1F ];

		} else {

			cr = defR;
			cg = defG;
			cb = defB;

		}

		dstC[ ci ] = cr;
		dstC[ ci + 1 ] = cg;
		dstC[ ci + 2 ] = cb;
		dstC[ ci + 3 ] = cr;
		dstC[ ci + 4 ] = cg;
		dstC[ ci + 5 ] = cb;
		dstC[ ci + 6 ] = cr;
		dstC[ ci + 7 ] = cg;
		dstC[ ci + 8 ] = cb;

	}

}

function _parseBinary( reader, u8 ) {

	const geometry = new BufferGeometry();
	const faces = reader.byteLength >= 84 ? reader.getUint32( 80, true ) : 0;

	let hasColors = false;
	let defaultR = 0, defaultG = 0, defaultB = 0, alpha = 0;

	// check for default color in header ("COLOR=rgba" sequence).

	const headerLen = Math.min( 80, u8.length );

	for ( let i = 0; i <= headerLen - 10; i ++ ) {

		if (
			u8[ i ] === 0x43 && u8[ i + 1 ] === 0x4F && u8[ i + 2 ] === 0x4C &&
			u8[ i + 3 ] === 0x4F && u8[ i + 4 ] === 0x52 && u8[ i + 5 ] === 0x3D
		) {

			hasColors = true;
			defaultR = u8[ i + 6 ] / 255;
			defaultG = u8[ i + 7 ] / 255;
			defaultB = u8[ i + 8 ] / 255;
			alpha = u8[ i + 9 ] / 255;

		}

	}

	const vertices = new Float32Array( faces * 9 );
	const normals = new Float32Array( faces * 9 );
	const colors = hasColors ? new Float32Array( faces * 9 ) : null;
	const lutU32 = hasColors && _isLittleEndian ? _getSRGB5LutU32() : null;

	let defLinearR = 0, defLinearG = 0, defLinearB = 0;

	if ( hasColors ) {

		_color.setRGB( defaultR, defaultG, defaultB, SRGBColorSpace );
		defLinearR = _color.r;
		defLinearG = _color.g;
		defLinearB = _color.b;

	}

	if ( _isLittleEndian && ( ! hasColors || lutU32 !== null ) ) {

		const dstV = new DataView( vertices.buffer );
		const dstN = new DataView( normals.buffer );
		const dstC = hasColors ? new Uint32Array( colors.buffer ) : null;
		const defRU32 = hasColors ? _floatToU32( defLinearR ) : 0;
		const defGU32 = hasColors ? _floatToU32( defLinearG ) : 0;
		const defBU32 = hasColors ? _floatToU32( defLinearB ) : 0;

		// Ramped chunks trigger non-OSR TurboFan entry compilation even on cold first load.

		let f = 0;
		let step = 64;

		while ( f < faces ) {

			const end = Math.min( f + step, faces );

			if ( hasColors ) {

				_copyBinaryChunkColoredF64( reader, dstV, dstN, dstC, lutU32, defRU32, defGU32, defBU32, f, end );

			} else {

				_copyBinaryChunkF64( reader, dstV, dstN, f, end );

			}

			f = end;
			if ( step < 4096 ) step <<= 2;

		}

	} else {

		// Fallback for big-endian hosts or non-LinearSRGB working color spaces.

		for ( let face = 0; face < faces; face ++ ) {

			const start = 84 + face * 50;
			const v = face * 9;
			const normalX = reader.getFloat32( start, true );
			const normalY = reader.getFloat32( start + 4, true );
			const normalZ = reader.getFloat32( start + 8, true );

			let cr = defLinearR, cg = defLinearG, cb = defLinearB;

			if ( hasColors ) {

				const packedColor = reader.getUint16( start + 48, true );

				if ( ( packedColor & 0x8000 ) === 0 ) {

					_color.setRGB(
						( packedColor & 0x1F ) / 31,
						( ( packedColor >> 5 ) & 0x1F ) / 31,
						( ( packedColor >> 10 ) & 0x1F ) / 31,
						SRGBColorSpace
					);
					cr = _color.r;
					cg = _color.g;
					cb = _color.b;

				}

			}

			for ( let i = 0; i < 3; i ++ ) {

				const vs = start + 12 + i * 12;
				const idx = v + i * 3;

				vertices[ idx ] = reader.getFloat32( vs, true );
				vertices[ idx + 1 ] = reader.getFloat32( vs + 4, true );
				vertices[ idx + 2 ] = reader.getFloat32( vs + 8, true );

				normals[ idx ] = normalX;
				normals[ idx + 1 ] = normalY;
				normals[ idx + 2 ] = normalZ;

				if ( hasColors ) {

					colors[ idx ] = cr;
					colors[ idx + 1 ] = cg;
					colors[ idx + 2 ] = cb;

				}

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

		// 'face' (0x65636166 LE) + 't' + whitespace
		if ( ( p + 6 ) >= len || view.getUint32( p, true ) !== 0x65636166 || u8[ p + 4 ] !== 116 || u8[ p + 5 ] > 32 ) break;
		let cur = ( p + 6 ) | 0;

		while ( cur < len && u8[ cur ] <= 32 ) cur = ( cur + 1 ) | 0;

		// 'norm' (0x6d726f6e LE) + 'al' (0x6c61 LE) + whitespace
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
	 * @param {ArrayBuffer|ArrayBufferView|string} data - The raw STL data as an array buffer, typed array view, or string.
	 * @return {BufferGeometry} The parsed geometry.
	 */
	parse( data ) {

		if ( typeof data === 'string' ) {

			if ( _isBinaryString( data ) ) {

				const u8 = _ensureBinary( data );
				return _parseBinary( new DataView( u8.buffer ), u8 );

			}

			if ( _textEncoder === null ) _textEncoder = new TextEncoder();
			const u8 = _textEncoder.encode( data );
			return _parseASCII( u8, new DataView( u8.buffer, u8.byteOffset, u8.byteLength ) );

		}

		let reader, u8;

		if ( ArrayBuffer.isView( data ) ) {

			reader = new DataView( data.buffer, data.byteOffset, data.byteLength );
			u8 = new Uint8Array( data.buffer, data.byteOffset, data.byteLength );

		} else {

			reader = new DataView( data );
			u8 = new Uint8Array( data );

		}

		return _isBinaryBuffer( reader, u8 ) ? _parseBinary( reader, u8 ) : _parseASCII( u8, reader );

	}

}

export { STLLoader };
