import {
	BufferAttribute,
	BufferGeometry,
	Color,
	FileLoader,
	Loader,
	SRGBColorSpace
} from 'three';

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

		function isBinary( data, byteLength = data.byteLength ) {

			if ( byteLength < 84 ) return false;

			const reader = new DataView( data );
			const face_size = ( 32 / 8 * 3 ) + ( ( 32 / 8 * 3 ) * 3 ) + ( 16 / 8 );
			const n_faces = reader.getUint32( 80, true );
			const expect = 80 + ( 32 / 8 ) + ( n_faces * face_size );

			if ( expect === byteLength ) {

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

		function growFloat32Array( array, minCapacity ) {

			let capacity = array.length * 2;
			while ( capacity < minCapacity ) capacity *= 2;

			const resized = new Float32Array( capacity );
			resized.set( array );

			return resized;

		}

		function trimFloat32Array( array, length ) {

			if ( length === array.length ) return array;

			return length * 4 >= array.length * 3 ? array.subarray( 0, length ) : array.slice( 0, length );

		}

		function parseASCII( data ) {

			const geometry = new BufferGeometry();
			const patternFloat = /\s+([+-]?(?:\d*)(?:\.\d*)?(?:[eE][+-]?\d+)?)/.source;
			const pattern = new RegExp(
				'facet\\s+normal' + patternFloat + patternFloat + patternFloat +
				'\\s+outer\\s+loop' +
				'\\s+vertex' + patternFloat + patternFloat + patternFloat +
				'\\s+vertex' + patternFloat + patternFloat + patternFloat +
				'\\s+vertex' + patternFloat + patternFloat + patternFloat +
				'\\s+endloop\\s+endfacet' +
				'|facet([\\s\\S]*?)endfacet' +
				'|endsolid[^\\r\\n]*' +
				'|solid(?:[ \\t]([^\\r\\n]+))?',
				'g'
			);

			let patternNormal = null;
			let patternVertex = null;

			const initialCapacity = Math.max( 1024, Math.floor( data.length / 180 ) * 9 );
			let vertices = new Float32Array( initialCapacity );
			let normals = new Float32Array( initialCapacity );
			let offset = 0;

			const groupNames = [];
			let groupCount = 0;
			let startVertex = 0;
			let faceCounter = 0;
			let inSolid = false;
			let nx = 0, ny = 0, nz = 0;

			let result;

			while ( ( result = pattern.exec( data ) ) !== null ) {

				if ( result[ 1 ] !== undefined ) {

					if ( ! inSolid ) continue;

					if ( offset + 9 > vertices.length ) {

						vertices = growFloat32Array( vertices, offset + 9 );
						normals = growFloat32Array( normals, offset + 9 );

					}

					nx = parseFloat( result[ 1 ] );
					ny = parseFloat( result[ 2 ] );
					nz = parseFloat( result[ 3 ] );

					vertices[ offset ] = parseFloat( result[ 4 ] );
					vertices[ offset + 1 ] = parseFloat( result[ 5 ] );
					vertices[ offset + 2 ] = parseFloat( result[ 6 ] );
					vertices[ offset + 3 ] = parseFloat( result[ 7 ] );
					vertices[ offset + 4 ] = parseFloat( result[ 8 ] );
					vertices[ offset + 5 ] = parseFloat( result[ 9 ] );
					vertices[ offset + 6 ] = parseFloat( result[ 10 ] );
					vertices[ offset + 7 ] = parseFloat( result[ 11 ] );
					vertices[ offset + 8 ] = parseFloat( result[ 12 ] );

					normals[ offset ] = nx;
					normals[ offset + 1 ] = ny;
					normals[ offset + 2 ] = nz;
					normals[ offset + 3 ] = nx;
					normals[ offset + 4 ] = ny;
					normals[ offset + 5 ] = nz;
					normals[ offset + 6 ] = nx;
					normals[ offset + 7 ] = ny;
					normals[ offset + 8 ] = nz;

					offset += 9;
					faceCounter ++;

				} else if ( result[ 13 ] !== undefined ) {

					if ( ! inSolid ) continue;

					if ( patternNormal === null ) {

						patternNormal = new RegExp( 'normal' + patternFloat + patternFloat + patternFloat, 'g' );
						patternVertex = new RegExp( 'vertex' + patternFloat + patternFloat + patternFloat, 'g' );

					}

					const text = result[ 13 ];
					let normalCountPerFace = 0;
					let vertexCountPerFace = 0;
					let match;

					patternNormal.lastIndex = 0;

					while ( ( match = patternNormal.exec( text ) ) !== null ) {

						nx = parseFloat( match[ 1 ] );
						ny = parseFloat( match[ 2 ] );
						nz = parseFloat( match[ 3 ] );
						normalCountPerFace ++;

					}

					patternVertex.lastIndex = 0;

					while ( ( match = patternVertex.exec( text ) ) !== null ) {

						if ( offset + 3 > vertices.length ) {

							vertices = growFloat32Array( vertices, offset + 3 );
							normals = growFloat32Array( normals, offset + 3 );

						}

						vertices[ offset ] = parseFloat( match[ 1 ] );
						vertices[ offset + 1 ] = parseFloat( match[ 2 ] );
						vertices[ offset + 2 ] = parseFloat( match[ 3 ] );

						normals[ offset ] = nx;
						normals[ offset + 1 ] = ny;
						normals[ offset + 2 ] = nz;

						offset += 3;
						vertexCountPerFace ++;

					}

					// every face have to own ONE valid normal

					if ( normalCountPerFace !== 1 ) {

						console.error( 'THREE.STLLoader: Something isn\'t right with the normal of face number ' + faceCounter );

					}

					// each face have to own THREE valid vertices

					if ( vertexCountPerFace !== 3 ) {

						console.error( 'THREE.STLLoader: Something isn\'t right with the vertices of face number ' + faceCounter );

					}

					faceCounter ++;

				} else if ( result[ 0 ].charCodeAt( 0 ) === 115 /* 's' */ ) {

					if ( inSolid ) continue;

					inSolid = true;
					startVertex = offset / 3;
					groupNames.push( result[ 14 ] !== undefined ? result[ 14 ] : '' );

				} else {

					if ( ! inSolid ) continue;

					const endVertex = offset / 3;

					geometry.userData.groupNames = groupNames;
					geometry.addGroup( startVertex, endVertex - startVertex, groupCount );
					groupCount ++;
					inSolid = false;

				}

			}

			geometry.setAttribute( 'position', new BufferAttribute( trimFloat32Array( vertices, offset ), 3 ) );
			geometry.setAttribute( 'normal', new BufferAttribute( trimFloat32Array( normals, offset ), 3 ) );

			return geometry;

		}

		function ensureString( buffer ) {

			if ( typeof buffer !== 'string' ) {

				return new TextDecoder().decode( buffer );

			}

			return buffer;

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

		const isString = typeof data === 'string';
		const header = isString ? ensureBinary( data.slice( 0, 84 ) ) : data;

		if ( isBinary( header, isString ? data.length : data.byteLength ) ) {

			return parseBinary( isString ? ensureBinary( data ) : data );

		} else {

			return parseASCII( ensureString( data ) );

		}

	}

}

export { STLLoader };
