import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DynamicDrawUsage,
	Mesh,
	Sphere,
	Vector3
} from 'three';

const _color = new Color();
const _cellEdges = new Int32Array( 12 );
const _boundingRadius = Math.sqrt( 3 );
const _inv3 = 1.0 / 3.0;

function createDynamicAttribute( array, itemSize ) {

	const attribute = new BufferAttribute( array, itemSize );
	attribute.setUsage( DynamicDrawUsage );
	return attribute;

}

function markAttributeUpdated( attribute, count ) {

	attribute.clearUpdateRanges();
	attribute.addUpdateRange( 0, count );
	attribute.needsUpdate = true;

}

function resolveBallColor( ballx, bally, ballz, colors, target ) {

	if ( colors !== undefined && colors !== null ) {

		if ( colors.isColor === true ) return colors;

		if ( Array.isArray( colors ) ) {

			return target.setRGB(
				Math.min( Math.abs( colors[ 0 ] ), 1 ),
				Math.min( Math.abs( colors[ 1 ] ), 1 ),
				Math.min( Math.abs( colors[ 2 ] ), 1 )
			);

		}

		try {

			return target.set( colors );

		} catch ( _ ) {

			// fall back to position-based color

		}

	}

	return target.setRGB( ballx, bally, ballz );

}

function ensureNormal( field, q, yd, zd, xy, slice, stamps, stamp ) {

	const n = xy * 3;

	if ( stamps[ xy ] !== stamp ) {

		stamps[ xy ] = stamp;

		let nx = field[ q - 1 ] - field[ q + 1 ];
		let ny = field[ q - yd ] - field[ q + yd ];
		let nz = field[ q - zd ] - field[ q + zd ];

		const lenSq = nx * nx + ny * ny + nz * nz;

		if ( lenSq > 0 ) {

			const invLen = 1.0 / Math.sqrt( lenSq );
			nx *= invLen;
			ny *= invLen;
			nz *= invLen;

		}

		slice[ n ] = nx;
		slice[ n + 1 ] = ny;
		slice[ n + 2 ] = nz;

	}

	return n;

}

function packWord32( field, b, isol ) {

	return (
		( field[ b ] < isol ) | ( ( field[ b + 1 ] < isol ) << 1 ) | ( ( field[ b + 2 ] < isol ) << 2 ) | ( ( field[ b + 3 ] < isol ) << 3 ) |
		( ( field[ b + 4 ] < isol ) << 4 ) | ( ( field[ b + 5 ] < isol ) << 5 ) | ( ( field[ b + 6 ] < isol ) << 6 ) | ( ( field[ b + 7 ] < isol ) << 7 ) |
		( ( field[ b + 8 ] < isol ) << 8 ) | ( ( field[ b + 9 ] < isol ) << 9 ) | ( ( field[ b + 10 ] < isol ) << 10 ) | ( ( field[ b + 11 ] < isol ) << 11 ) |
		( ( field[ b + 12 ] < isol ) << 12 ) | ( ( field[ b + 13 ] < isol ) << 13 ) | ( ( field[ b + 14 ] < isol ) << 14 ) | ( ( field[ b + 15 ] < isol ) << 15 ) |
		( ( field[ b + 16 ] < isol ) << 16 ) | ( ( field[ b + 17 ] < isol ) << 17 ) | ( ( field[ b + 18 ] < isol ) << 18 ) | ( ( field[ b + 19 ] < isol ) << 19 ) |
		( ( field[ b + 20 ] < isol ) << 20 ) | ( ( field[ b + 21 ] < isol ) << 21 ) | ( ( field[ b + 22 ] < isol ) << 22 ) | ( ( field[ b + 23 ] < isol ) << 23 ) |
		( ( field[ b + 24 ] < isol ) << 24 ) | ( ( field[ b + 25 ] < isol ) << 25 ) | ( ( field[ b + 26 ] < isol ) << 26 ) | ( ( field[ b + 27 ] < isol ) << 27 ) |
		( ( field[ b + 28 ] < isol ) << 28 ) | ( ( field[ b + 29 ] < isol ) << 29 ) | ( ( field[ b + 30 ] < isol ) << 30 ) | ( ( field[ b + 31 ] < isol ) << 31 )
	);

}

/**
 * A marching cubes implementation.
 *
 * Based on: {@link http://webglsamples.org/blob/blob.html}
 *
 * @augments Mesh
 * @three_import import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js';
 */
class MarchingCubes extends Mesh {

	/**
	 * Constructs a new marching cubes instance.
	 *
	 * @param {number} resolution - The effect's resolution.
	 * @param {Material} material - The cube's material.
	 * @param {boolean} [enableUvs=false] - Whether texture coordinates should be generated or not.
	 * @param {boolean} [enableColors=false] - Whether vertex colors should be generated or not.
	 * @param {number} [maxPolyCount=10000] - The maximum number of triangles in the geometry buffers.
	 */
	constructor( resolution, material, enableUvs = false, enableColors = false, maxPolyCount = 10000 ) {

		const geometry = new BufferGeometry();
		geometry.boundingSphere = new Sphere( new Vector3(), _boundingRadius );
		geometry.setDrawRange( 0, 0 );

		super( geometry, material );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isMarchingCubes = true;

		/**
		 * The isosurface threshold.
		 *
		 * @type {number}
		 * @default 80
		 */
		this.isolation = 80.0;

		this.resolution = 0;
		this.size = 0;
		this.size2 = 0;
		this.size3 = 0;
		this.halfsize = 0;
		this.delta = 0;
		this.yd = 0;
		this.zd = 0;

		this.field = new Float32Array( 0 );
		this.palette = null;

		const maxIndexCount = maxPolyCount * 3;
		const maxVertexCount = maxPolyCount * 3;
		const IndexArray = maxVertexCount >= 65535 ? Uint32Array : Uint16Array;

		this.indexArray = new IndexArray( maxIndexCount );
		this.positionArray = new Float32Array( maxVertexCount * 3 );
		this.normalArray = new Float32Array( maxVertexCount * 3 );
		this.uvArray = null;
		this.colorArray = null;

		geometry.setIndex( createDynamicAttribute( this.indexArray, 1 ) );
		geometry.setAttribute( 'position', createDynamicAttribute( this.positionArray, 3 ) );
		geometry.setAttribute( 'normal', createDynamicAttribute( this.normalArray, 3 ) );

		this._enableUvs = false;
		this._enableColors = false;

		this._maxIndexCount = maxIndexCount;
		this._maxVertexCount = maxVertexCount;

		this._vertexCount = 0;
		this._indexCount = 0;
		this._overflow = false;

		this._paletteWeight = null;
		this._paletteDirty = false;
		this._planeValues = new Float32Array( 0 );

		// 2-slice working buffers reused across frames to avoid O(n^3) caches

		this._wordsPerRow = 0;
		this._bits0 = new Uint32Array( 0 );
		this._bits1 = new Uint32Array( 0 );
		this._packedSliceOr = 0;
		this._packedSliceAnd = - 1;

		this._edgeX0 = new Int32Array( 0 );
		this._edgeX1 = new Int32Array( 0 );
		this._edgeY0 = new Int32Array( 0 );
		this._edgeY1 = new Int32Array( 0 );
		this._edgeZ0 = new Int32Array( 0 );

		this._normalSlice0 = new Float32Array( 0 );
		this._normalSlice1 = new Float32Array( 0 );
		this._normalStamp0 = new Int32Array( 0 );
		this._normalStamp1 = new Int32Array( 0 );
		this._stamp = 0;
		this._stamp0 = 0;
		this._stamp1 = 0;

		this._blurBuffer = null;
		this._blurRow0 = null;
		this._blurRow1 = null;

		this.init( resolution );

		this.enableUvs = enableUvs;
		this.enableColors = enableColors;

	}

	/**
	 * Whether texture coordinates should be generated or not.
	 *
	 * @type {boolean}
	 * @default false
	 */
	get enableUvs() {

		return this._enableUvs;

	}

	set enableUvs( value ) {

		this._enableUvs = Boolean( value );

		if ( this._enableUvs && this.uvArray === null ) {

			this.uvArray = new Float32Array( this._maxVertexCount * 2 );
			this.geometry.setAttribute( 'uv', createDynamicAttribute( this.uvArray, 2 ) );

		}

	}

	/**
	 * Whether vertex colors should be generated or not.
	 *
	 * @type {boolean}
	 * @default false
	 */
	get enableColors() {

		return this._enableColors;

	}

	set enableColors( value ) {

		this._enableColors = Boolean( value );

		if ( this._enableColors ) {

			if ( this.colorArray === null ) {

				this.colorArray = new Float32Array( this._maxVertexCount * 3 );
				this.geometry.setAttribute( 'color', createDynamicAttribute( this.colorArray, 3 ) );

			}

			if ( this.palette === null && this.size3 > 0 ) {

				this.palette = new Float32Array( this.size3 * 3 );
				this._paletteWeight = new Float32Array( this.size3 );

			}

		}

	}

	/**
	 * Initializes or resizes the scalar field and working slices for the given resolution.
	 *
	 * @param {number} resolution - The voxel grid resolution along each axis.
	 */
	init( resolution ) {

		if ( resolution === this.resolution && this.size3 > 0 ) {

			this.reset();
			this.geometry.setDrawRange( 0, 0 );
			return;

		}

		const size = resolution;
		const size2 = size * size;
		const size3 = size2 * size;

		this.resolution = size;
		this.size = size;
		this.size2 = size2;
		this.size3 = size3;
		this.halfsize = size * 0.5;

		this.delta = size > 0 ? 2.0 / size : 0;
		this.yd = size;
		this.zd = size2;

		this.field = new Float32Array( size3 );
		this._planeValues = new Float32Array( size );

		if ( this._enableColors && size3 > 0 ) {

			this.palette = new Float32Array( size3 * 3 );
			this._paletteWeight = new Float32Array( size3 );

		} else {

			this.palette = null;
			this._paletteWeight = null;

		}

		this._paletteDirty = false;

		const activeCount = Math.max( 0, size - 2 );
		const wordsPerRow = ( activeCount + 31 ) >>> 5;
		// extra trailing zero word avoids branching on the cross-word shift
		const bitsLength = activeCount * ( wordsPerRow + 1 );

		this._wordsPerRow = wordsPerRow;
		this._bits0 = new Uint32Array( bitsLength );
		this._bits1 = new Uint32Array( bitsLength );

		this._edgeX0 = new Int32Array( size2 );
		this._edgeX1 = new Int32Array( size2 );
		this._edgeY0 = new Int32Array( size2 );
		this._edgeY1 = new Int32Array( size2 );
		this._edgeZ0 = new Int32Array( size2 );

		this._normalSlice0 = new Float32Array( size2 * 3 );
		this._normalSlice1 = new Float32Array( size2 * 3 );
		this._normalStamp0 = new Int32Array( size2 );
		this._normalStamp1 = new Int32Array( size2 );
		this._stamp = 0;

		this._blurBuffer = null;
		this._blurRow0 = null;
		this._blurRow1 = null;

		this._vertexCount = 0;
		this._indexCount = 0;
		this.geometry.setDrawRange( 0, 0 );

	}

	/**
	 * Adds a reciprocal ball (nice and blobby) that, to be fast, fades to zero after
	 * a fixed distance, determined by strength and subtract.
	 *
	 * @param {number} ballx - The x-coordinate of the ball.
	 * @param {number} bally - The y-coordinate of the ball.
	 * @param {number} ballz - The z-coordinate of the ball.
	 * @param {number} strength - The strength factor.
	 * @param {number} subtract - The subtract factor.
	 * @param {Color} colors - The color.
	 */
	addBall( ballx, bally, ballz, strength, subtract, colors ) {

		if ( strength === 0 || subtract <= 0 ) return;

		const sign = Math.sign( strength );
		const absStrength = Math.abs( strength );

		// solve absStrength / (1e-6 + r^2) - subtract = 0
		const radiusSq = absStrength / subtract;
		const maxD2 = radiusSq - 0.000001;

		if ( maxD2 <= 0 ) return;

		const size = this.size;
		const size2 = this.size2;
		const invSize = 1.0 / size;
		const radiusNorm = Math.sqrt( radiusSq );
		const radius = size * radiusNorm;

		const xs = ballx * size;
		const ys = bally * size;
		const zs = ballz * size;

		// keep the outer 1-voxel apron at zero so central-difference normals stay in bounds
		const minX = Math.max( 1, Math.floor( xs - radius ) );
		const maxX = Math.min( size - 1, Math.ceil( xs + radius ) );
		const minY = Math.max( 1, Math.floor( ys - radius ) );
		const maxY = Math.min( size - 1, Math.ceil( ys + radius ) );
		const minZ = Math.max( 1, Math.floor( zs - radius ) );
		const maxZ = Math.min( size - 1, Math.ceil( zs + radius ) );

		if ( minX >= maxX || minY >= maxY || minZ >= maxZ ) return;

		const field = this.field;
		const useColor = this._enableColors && sign > 0;
		const signedSubtract = subtract * sign;

		let cr = 0;
		let cg = 0;
		let cb = 0;
		let invRadiusNorm = 0;
		let palette = null;
		let weights = null;

		if ( useColor ) {

			const ballColor = resolveBallColor( ballx, bally, ballz, colors, _color );
			cr = ballColor.r;
			cg = ballColor.g;
			cb = ballColor.b;
			invRadiusNorm = 1.0 / radiusNorm;
			palette = this.palette;
			weights = this._paletteWeight;
			this._paletteDirty = true;

		}

		for ( let z = minZ; z < maxZ; z ++ ) {

			const fz = z * invSize - ballz;
			const fz2 = fz * fz;
			const remZ = maxD2 - fz2;
			if ( remZ <= 0 ) continue;

			const zOffset = z * size2;

			for ( let y = minY; y < maxY; y ++ ) {

				const fy = y * invSize - bally;
				const fy2 = fy * fy;
				const remY = remZ - fy2;
				if ( remY <= 0 ) continue;

				const dx = Math.sqrt( remY );
				const xStart = Math.max( minX, Math.floor( ( ballx - dx ) * size ) );
				const xEnd = Math.min( maxX, Math.ceil( ( ballx + dx ) * size ) );
				const yOffset = zOffset + y * size;
				const fy2fz2 = fy2 + fz2;

				if ( useColor ) {

					for ( let x = xStart; x < xEnd; x ++ ) {

						const fx = x * invSize - ballx;
						const d2 = fx * fx + fy2fz2;

						if ( d2 < maxD2 ) {

							const index = yOffset + x;
							field[ index ] += absStrength / ( 0.000001 + d2 ) - subtract;

							// quintic fade: http://www.geisswerks.com/ryan/BLOBS/blobs.html
							const ratio = Math.sqrt( d2 ) * invRadiusNorm;
							const contrib = 1.0 - ratio * ratio * ratio * ( ratio * ( ratio * 6.0 - 15.0 ) + 10.0 );
							const p = index * 3;
							palette[ p ] += cr * contrib;
							palette[ p + 1 ] += cg * contrib;
							palette[ p + 2 ] += cb * contrib;
							weights[ index ] += contrib;

						}

					}

				} else {

					for ( let x = xStart; x < xEnd; x ++ ) {

						const fx = x * invSize - ballx;
						const d2 = fx * fx + fy2fz2;

						if ( d2 < maxD2 ) {

							field[ yOffset + x ] += strength / ( 0.000001 + d2 ) - signedSubtract;

						}

					}

				}

			}

		}

	}

	/**
	 * Adds a plane along the x-axis.
	 *
	 * @param {number} strength - The strength factor.
	 * @param {number} subtract - The subtract factor.
	 */
	addPlaneX( strength, subtract ) {

		const count = this._computePlaneValues( strength, subtract );
		if ( count === 0 ) return;

		const size = this.size;
		const size2 = this.size2;
		const field = this.field;
		const values = this._planeValues;

		for ( let z = 0; z < size; z ++ ) {

			const zOffset = z * size2;

			for ( let y = 0; y < size; y ++ ) {

				const base = zOffset + y * size;

				for ( let x = 0; x < count; x ++ ) field[ base + x ] += values[ x ];

			}

		}

	}

	/**
	 * Adds a plane along the y-axis.
	 *
	 * @param {number} strength - The strength factor.
	 * @param {number} subtract - The subtract factor.
	 */
	addPlaneY( strength, subtract ) {

		const count = this._computePlaneValues( strength, subtract );
		if ( count === 0 ) return;

		const size = this.size;
		const size2 = this.size2;
		const field = this.field;
		const values = this._planeValues;

		for ( let z = 0; z < size; z ++ ) {

			const zOffset = z * size2;

			for ( let y = 0; y < count; y ++ ) {

				const val = values[ y ];
				const base = zOffset + y * size;

				for ( let x = 0; x < size; x ++ ) field[ base + x ] += val;

			}

		}

	}

	/**
	 * Adds a plane along the z-axis.
	 *
	 * @param {number} strength - The strength factor.
	 * @param {number} subtract - The subtract factor.
	 */
	addPlaneZ( strength, subtract ) {

		const count = this._computePlaneValues( strength, subtract );
		if ( count === 0 ) return;

		const size2 = this.size2;
		const field = this.field;
		const values = this._planeValues;

		for ( let z = 0; z < count; z ++ ) {

			const val = values[ z ];
			const start = z * size2;
			const end = start + size2;

			for ( let i = start; i < end; i ++ ) field[ i ] += val;

		}

	}

	/**
	 * Sets the cell value for the given coordinates.
	 *
	 * @param {number} x - The x value.
	 * @param {number} y - The y value.
	 * @param {number} z - The z value.
	 * @param {number} value - The value to set.
	 */
	setCell( x, y, z, value ) {

		this.field[ this.size2 * z + this.size * y + x ] = value;

	}

	/**
	 * Returns the cell value for the given coordinates.
	 *
	 * @param {number} x - The x value.
	 * @param {number} y - The y value.
	 * @param {number} z - The z value.
	 * @return {number} The value.
	 */
	getCell( x, y, z ) {

		return this.field[ this.size2 * z + this.size * y + x ];

	}

	/**
	 * Applies a symmetric 3x3x3 box blur blended with the original field by the given intensity.
	 *
	 * @param {number} [intensity=1] - The intensity of the blur.
	 */
	blur( intensity = 1 ) {

		const size = this.size;
		if ( size <= 1 || intensity === 0 ) return;

		const size2 = this.size2;
		const last = size - 1;
		const field = this.field;

		if ( this._blurBuffer === null ) {

			this._blurBuffer = new Float32Array( this.size3 );
			this._blurRow0 = new Float32Array( size );
			this._blurRow1 = new Float32Array( size );

		}

		const tmp = this._blurBuffer;
		let row0 = this._blurRow0;
		let row1 = this._blurRow1;

		// pass 1: blur along X (field -> tmp)

		for ( let z = 0; z < size; z ++ ) {

			const zOffset = z * size2;

			for ( let y = 0; y < size; y ++ ) {

				const base = zOffset + y * size;
				tmp[ base ] = ( field[ base ] + field[ base + 1 ] ) * 0.5;

				for ( let x = 1; x < last; x ++ ) {

					const i = base + x;
					tmp[ i ] = ( field[ i - 1 ] + field[ i ] + field[ i + 1 ] ) * _inv3;

				}

				tmp[ base + last ] = ( field[ base + last - 1 ] + field[ base + last ] ) * 0.5;

			}

		}

		// pass 2: blur along Y in-place in tmp using two rolling row buffers

		for ( let z = 0; z < size; z ++ ) {

			const sliceBase = z * size2;

			for ( let x = 0; x < size; x ++ ) {

				const c = tmp[ sliceBase + x ];
				row0[ x ] = c;
				tmp[ sliceBase + x ] = ( c + tmp[ sliceBase + size + x ] ) * 0.5;

			}

			for ( let y = 1; y < last; y ++ ) {

				const curr = sliceBase + y * size;
				const next = curr + size;

				for ( let x = 0; x < size; x ++ ) {

					const c = tmp[ curr + x ];
					row1[ x ] = c;
					tmp[ curr + x ] = ( row0[ x ] + c + tmp[ next + x ] ) * _inv3;

				}

				const swap = row0;
				row0 = row1;
				row1 = swap;

			}

			const lastRow = sliceBase + last * size;

			for ( let x = 0; x < size; x ++ ) {

				tmp[ lastRow + x ] = ( row0[ x ] + tmp[ lastRow + x ] ) * 0.5;

			}

		}

		// pass 3: blur along Z and blend back into field

		for ( let z = 0; z < size; z ++ ) {

			const curr = z * size2;

			if ( z > 0 && z < last ) {

				const prev = curr - size2;
				const next = curr + size2;

				if ( intensity === 1 ) {

					for ( let i = 0; i < size2; i ++ ) field[ curr + i ] = ( tmp[ prev + i ] + tmp[ curr + i ] + tmp[ next + i ] ) * _inv3;

				} else {

					for ( let i = 0; i < size2; i ++ ) field[ curr + i ] += intensity * ( ( tmp[ prev + i ] + tmp[ curr + i ] + tmp[ next + i ] ) * _inv3 - field[ curr + i ] );

				}

			} else {

				const neighbor = curr + ( z === 0 ? size2 : - size2 );

				if ( intensity === 1 ) {

					for ( let i = 0; i < size2; i ++ ) field[ curr + i ] = ( tmp[ curr + i ] + tmp[ neighbor + i ] ) * 0.5;

				} else {

					for ( let i = 0; i < size2; i ++ ) field[ curr + i ] += intensity * ( ( tmp[ curr + i ] + tmp[ neighbor + i ] ) * 0.5 - field[ curr + i ] );

				}

			}

		}

	}

	/**
	 * Resets the effect.
	 */
	reset() {

		this.field.fill( 0 );

		if ( this.palette !== null && ( this._enableColors || this._paletteDirty ) ) {

			this.palette.fill( 0 );
			this._paletteWeight.fill( 0 );
			this._paletteDirty = false;

		}

	}

	/**
	 * Updates the effect.
	 */
	update() {

		const size = this.size;
		const geometry = this.geometry;

		if ( size < 4 ) {

			geometry.setDrawRange( 0, 0 );
			return;

		}

		if ( this._stamp > 0x3fffffff - size ) {

			this._normalStamp0.fill( 0 );
			this._normalStamp1.fill( 0 );
			this._stamp = 0;

		}

		this._vertexCount = 0;
		this._indexCount = 0;
		this._overflow = false;

		const size2 = this.size2;
		const smin2 = size - 2;
		const cellCount = size - 3;
		const cellWords = ( cellCount + 31 ) >>> 5;
		const cellRem = cellCount & 31;
		const lastCellMask = cellRem === 0 ? - 1 : ( ( 0xffffffff >>> ( 32 - cellRem ) ) | 0 );
		const wordsStride = this._wordsPerRow + 1;
		const delta = this.delta;

		let bits0 = this._bits0;
		let bits1 = this._bits1;

		this._packSlice( 1, bits0 );
		let slice0Or = this._packedSliceOr;
		let slice0And = this._packedSliceAnd;
		this._stamp0 = ++ this._stamp;

		outer: for ( let z = 1; z < smin2; z ++ ) {

			this._packSlice( z + 1, bits1 );
			const slice1Or = this._packedSliceOr;
			const slice1And = this._packedSliceAnd;
			this._stamp1 = ++ this._stamp;

			if ( ( slice0Or | slice1Or ) !== 0 && ( slice0And & slice1And ) !== - 1 ) {

				const zOffset = z * size2;
				const fz = z * delta - 1.0;

				for ( let y = 1; y < smin2; y ++ ) {

					const r0 = ( y - 1 ) * wordsStride;
					const r1 = r0 + wordsStride;
					const xyRow = y * size;
					const yOffset = zOffset + xyRow;
					const fy = y * delta - 1.0;

					for ( let w = 0; w < cellWords; w ++ ) {

						const a0 = bits0[ r0 + w ];
						const b0 = bits0[ r1 + w ];
						const c0 = bits1[ r0 + w ];
						const d0 = bits1[ r1 + w ];

						const a1 = ( a0 >>> 1 ) | ( bits0[ r0 + w + 1 ] << 31 );
						const b1 = ( b0 >>> 1 ) | ( bits0[ r1 + w + 1 ] << 31 );
						const c1 = ( c0 >>> 1 ) | ( bits1[ r0 + w + 1 ] << 31 );
						const d1 = ( d0 >>> 1 ) | ( bits1[ r1 + w + 1 ] << 31 );

						const any1 = a0 | b0 | c0 | d0 | a1 | b1 | c1 | d1;
						const all1 = a0 & b0 & c0 & d0 & a1 & b1 & c1 & d1;
						const mask = w === cellWords - 1 ? lastCellMask : - 1;
						let active = any1 & ~ all1 & mask;

						if ( active === 0 ) continue;

						const xBase = ( w << 5 ) + 1;

						while ( active !== 0 ) {

							const lsb = active & - active;
							const k = 31 - Math.clz32( lsb );
							active ^= lsb;

							const cubeindex =
								( ( a0 >>> k ) & 1 ) |
								( ( ( a1 >>> k ) & 1 ) << 1 ) |
								( ( ( b1 >>> k ) & 1 ) << 2 ) |
								( ( ( b0 >>> k ) & 1 ) << 3 ) |
								( ( ( c0 >>> k ) & 1 ) << 4 ) |
								( ( ( c1 >>> k ) & 1 ) << 5 ) |
								( ( ( d1 >>> k ) & 1 ) << 6 ) |
								( ( ( d0 >>> k ) & 1 ) << 7 );

							const x = xBase + k;

							if ( ! this._polygonizeCell( x, y, z, x * delta - 1.0, fy, fz, yOffset + x, xyRow + x, cubeindex ) ) {

								break outer;

							}

						}

					}

				}

			}

			// advance rolling 2-slice buffers

			const swapBits = bits0;
			bits0 = bits1;
			bits1 = swapBits;
			slice0Or = slice1Or;
			slice0And = slice1And;

			this._swapSlices();

		}

		this._bits0 = bits0;
		this._bits1 = bits1;

		const indexCount = this._indexCount;
		const vertexCount = this._vertexCount;

		geometry.setDrawRange( 0, indexCount );

		if ( indexCount > 0 ) {

			markAttributeUpdated( geometry.index, indexCount );
			markAttributeUpdated( geometry.getAttribute( 'position' ), vertexCount * 3 );
			markAttributeUpdated( geometry.getAttribute( 'normal' ), vertexCount * 3 );

			if ( this._enableUvs ) markAttributeUpdated( geometry.getAttribute( 'uv' ), vertexCount * 2 );
			if ( this._enableColors ) markAttributeUpdated( geometry.getAttribute( 'color' ), vertexCount * 3 );

		}

		if ( this._overflow ) {

			console.warn( 'THREE.MarchingCubes: Geometry buffers too small for rendering. Please create an instance with a higher poly count.' );

		}

	}

	_swapSlices() {

		const edgeX = this._edgeX0;
		this._edgeX0 = this._edgeX1;
		this._edgeX1 = edgeX;

		const edgeY = this._edgeY0;
		this._edgeY0 = this._edgeY1;
		this._edgeY1 = edgeY;

		const normalSlice = this._normalSlice0;
		this._normalSlice0 = this._normalSlice1;
		this._normalSlice1 = normalSlice;

		const normalStamp = this._normalStamp0;
		this._normalStamp0 = this._normalStamp1;
		this._normalStamp1 = normalStamp;

		this._stamp0 = this._stamp1;

	}

	_computePlaneValues( strength, subtract ) {

		if ( strength <= 0 || subtract <= 0 ) return 0;

		const size = this.size;
		const invSize = 1.0 / size;
		const values = this._planeValues;
		const limit = Math.min( Math.ceil( size * Math.sqrt( strength / subtract ) ), size );
		let count = 0;

		for ( let i = 0; i < limit; i ++ ) {

			const d = i * invSize;
			const val = strength / ( 0.0001 + d * d ) - subtract;

			if ( val <= 0 ) break;

			values[ count ++ ] = val;

		}

		return count;

	}

	_packSlice( z, targetBits ) {

		const field = this.field;
		const size = this.size;
		const count = size - 2;
		const wordsStride = this._wordsPerRow + 1;
		const fullWords = count >>> 5;
		const rem = count & 31;
		const padMask = rem === 0 ? 0 : ~ ( ( 0xffffffff >>> ( 32 - rem ) ) | 0 );
		const isol = this.isolation;
		const zOffset = z * this.size2;

		let sliceOr = 0;
		let sliceAnd = - 1;

		for ( let y = 1; y <= count; y ++ ) {

			const rowBase = zOffset + y * size + 1;
			const bitBase = ( y - 1 ) * wordsStride;

			for ( let w = 0; w < fullWords; w ++ ) {

				const word = packWord32( field, rowBase + ( w << 5 ), isol );
				targetBits[ bitBase + w ] = word;
				sliceOr |= word;
				sliceAnd &= word;

			}

			if ( rem > 0 ) {

				const b = rowBase + ( fullWords << 5 );
				let word = 0;

				for ( let i = 0; i < rem; i ++ ) {

					if ( field[ b + i ] < isol ) word |= 1 << i;

				}

				targetBits[ bitBase + fullWords ] = word;
				sliceOr |= word;
				sliceAnd &= word | padMask;

			}

		}

		this._packedSliceOr = sliceOr;
		this._packedSliceAnd = sliceAnd;

	}

	_polygonizeCell( x, y, z, fx, fy, fz, q0, xy0, cubeindex ) {

		const bits = edgeTable[ cubeindex ];
		const yd = this.yd;
		const zd = this.zd;
		const d = this.delta;

		const fx2 = fx + d;
		const fy2 = fy + d;
		const fz2 = fz + d;

		const q1 = q0 + 1;
		const q2 = q0 + yd;
		const q3 = q1 + yd;
		const q4 = q0 + zd;
		const q5 = q1 + zd;
		const q6 = q2 + zd;

		const xy1 = xy0 + 1;
		const xy2 = xy0 + yd;
		const xy3 = xy1 + yd;

		const hasX = x > 1;
		const hasY = y > 1;
		const hasZ = z > 1;

		const edgeX0 = this._edgeX0;
		const edgeX1 = this._edgeX1;
		const edgeY0 = this._edgeY0;
		const edgeY1 = this._edgeY1;
		const edgeZ0 = this._edgeZ0;

		// reuse vertices already emitted by earlier (x - 1), (y - 1), or (z - 1) cells

		if ( bits & 1 ) _cellEdges[ 0 ] = ( hasY || hasZ ) ? edgeX0[ xy0 ] : ( edgeX0[ xy0 ] = this._emitEdge( q0, xy0, fx, fy, fz, 0, false ) );
		if ( bits & 2 ) _cellEdges[ 1 ] = hasZ ? edgeY0[ xy1 ] : ( edgeY0[ xy1 ] = this._emitEdge( q1, xy1, fx2, fy, fz, 1, false ) );
		if ( bits & 4 ) _cellEdges[ 2 ] = hasZ ? edgeX0[ xy2 ] : ( edgeX0[ xy2 ] = this._emitEdge( q2, xy2, fx, fy2, fz, 0, false ) );
		if ( bits & 8 ) _cellEdges[ 3 ] = ( hasX || hasZ ) ? edgeY0[ xy0 ] : ( edgeY0[ xy0 ] = this._emitEdge( q0, xy0, fx, fy, fz, 1, false ) );

		if ( bits & 16 ) _cellEdges[ 4 ] = hasY ? edgeX1[ xy0 ] : ( edgeX1[ xy0 ] = this._emitEdge( q4, xy0, fx, fy, fz2, 0, true ) );
		if ( bits & 32 ) _cellEdges[ 5 ] = edgeY1[ xy1 ] = this._emitEdge( q5, xy1, fx2, fy, fz2, 1, true );
		if ( bits & 64 ) _cellEdges[ 6 ] = edgeX1[ xy2 ] = this._emitEdge( q6, xy2, fx, fy2, fz2, 0, true );
		if ( bits & 128 ) _cellEdges[ 7 ] = hasX ? edgeY1[ xy0 ] : ( edgeY1[ xy0 ] = this._emitEdge( q4, xy0, fx, fy, fz2, 1, true ) );

		if ( bits & 256 ) _cellEdges[ 8 ] = ( hasX || hasY ) ? edgeZ0[ xy0 ] : ( edgeZ0[ xy0 ] = this._emitEdge( q0, xy0, fx, fy, fz, 2, false ) );
		if ( bits & 512 ) _cellEdges[ 9 ] = hasY ? edgeZ0[ xy1 ] : ( edgeZ0[ xy1 ] = this._emitEdge( q1, xy1, fx2, fy, fz, 2, false ) );
		if ( bits & 1024 ) _cellEdges[ 10 ] = edgeZ0[ xy3 ] = this._emitEdge( q3, xy3, fx2, fy2, fz, 2, false );
		if ( bits & 2048 ) _cellEdges[ 11 ] = hasX ? edgeZ0[ xy2 ] : ( edgeZ0[ xy2 ] = this._emitEdge( q2, xy2, fx, fy2, fz, 2, false ) );

		if ( this._overflow ) return false;

		const indexArray = this.indexArray;
		const maxIndexCount = this._maxIndexCount;
		const triOffset = cubeindex << 4;
		let indexCount = this._indexCount;

		for ( let i = 0; triTable[ triOffset + i ] !== - 1; i += 3 ) {

			if ( indexCount + 3 > maxIndexCount ) {

				this._indexCount = indexCount;
				this._overflow = true;
				return false;

			}

			indexArray[ indexCount ] = _cellEdges[ triTable[ triOffset + i ] ];
			indexArray[ indexCount + 1 ] = _cellEdges[ triTable[ triOffset + i + 1 ] ];
			indexArray[ indexCount + 2 ] = _cellEdges[ triTable[ triOffset + i + 2 ] ];
			indexCount += 3;

		}

		this._indexCount = indexCount;
		return true;

	}

	_emitEdge( q1, xy1, px, py, pz, axis, upper ) {

		const vertexIndex = this._vertexCount;

		if ( vertexIndex >= this._maxVertexCount ) {

			this._overflow = true;
			return - 1;

		}

		this._vertexCount = vertexIndex + 1;

		const yd = this.yd;
		const zd = this.zd;
		const delta = this.delta;
		const field = this.field;

		const isZ = axis === 2;
		const stride = axis === 0 ? 1 : yd;
		const q2 = q1 + ( isZ ? zd : stride );
		const xy2 = isZ ? xy1 : xy1 + stride;

		const v1 = field[ q1 ];
		const mu = ( this.isolation - v1 ) / ( field[ q2 ] - v1 );

		const vx = axis === 0 ? px + mu * delta : px;
		const vy = axis === 1 ? py + mu * delta : py;
		const vz = isZ ? pz + mu * delta : pz;

		const c = vertexIndex * 3;
		const positionArray = this.positionArray;
		positionArray[ c ] = vx;
		positionArray[ c + 1 ] = vy;
		positionArray[ c + 2 ] = vz;

		const useUpper1 = ! isZ && upper;
		const useUpper2 = isZ || upper;
		const nSlice1 = useUpper1 ? this._normalSlice1 : this._normalSlice0;
		const nSlice2 = useUpper2 ? this._normalSlice1 : this._normalSlice0;

		const n1 = ensureNormal( field, q1, yd, zd, xy1, nSlice1, useUpper1 ? this._normalStamp1 : this._normalStamp0, useUpper1 ? this._stamp1 : this._stamp0 );
		const n2 = ensureNormal( field, q2, yd, zd, xy2, nSlice2, useUpper2 ? this._normalStamp1 : this._normalStamp0, useUpper2 ? this._stamp1 : this._stamp0 );

		let nx = nSlice1[ n1 ] + ( nSlice2[ n2 ] - nSlice1[ n1 ] ) * mu;
		let ny = nSlice1[ n1 + 1 ] + ( nSlice2[ n2 + 1 ] - nSlice1[ n1 + 1 ] ) * mu;
		let nz = nSlice1[ n1 + 2 ] + ( nSlice2[ n2 + 2 ] - nSlice1[ n1 + 2 ] ) * mu;

		const lenSq = nx * nx + ny * ny + nz * nz;

		if ( lenSq > 0 ) {

			const invLen = 1.0 / Math.sqrt( lenSq );
			nx *= invLen;
			ny *= invLen;
			nz *= invLen;

		}

		const normalArray = this.normalArray;
		normalArray[ c ] = nx;
		normalArray[ c + 1 ] = ny;
		normalArray[ c + 2 ] = nz;

		if ( this._enableUvs ) {

			const u = vertexIndex * 2;
			this.uvArray[ u ] = vx;
			this.uvArray[ u + 1 ] = vz;

		}

		if ( this._enableColors ) {

			const palette = this.palette;
			const weights = this._paletteWeight;
			const w1 = weights[ q1 ];
			const w2 = weights[ q2 ];
			const invW1 = w1 > 1.0 ? 1.0 / w1 : 1.0;
			const invW2 = w2 > 1.0 ? 1.0 / w2 : 1.0;
			const p1 = q1 * 3;
			const p2 = q2 * 3;

			const r1 = palette[ p1 ] * invW1;
			const g1 = palette[ p1 + 1 ] * invW1;
			const b1 = palette[ p1 + 2 ] * invW1;

			const colorArray = this.colorArray;
			colorArray[ c ] = r1 + ( palette[ p2 ] * invW2 - r1 ) * mu;
			colorArray[ c + 1 ] = g1 + ( palette[ p2 + 1 ] * invW2 - g1 ) * mu;
			colorArray[ c + 2 ] = b1 + ( palette[ p2 + 2 ] * invW2 - b1 ) * mu;

		}

		return vertexIndex;

	}

}

/////////////////////////////////////
// Marching cubes lookup tables
/////////////////////////////////////

// These tables are straight from Paul Bourke's page:
// http://paulbourke.net/geometry/polygonise/
// who in turn got them from Cory Gene Bloyd.

const edgeTable = new Uint16Array( [
	0x0, 0x109, 0x203, 0x30a, 0x406, 0x50f, 0x605, 0x70c,
	0x80c, 0x905, 0xa0f, 0xb06, 0xc0a, 0xd03, 0xe09, 0xf00,
	0x190, 0x99, 0x393, 0x29a, 0x596, 0x49f, 0x795, 0x69c,
	0x99c, 0x895, 0xb9f, 0xa96, 0xd9a, 0xc93, 0xf99, 0xe90,
	0x230, 0x339, 0x33, 0x13a, 0x636, 0x73f, 0x435, 0x53c,
	0xa3c, 0xb35, 0x83f, 0x936, 0xe3a, 0xf33, 0xc39, 0xd30,
	0x3a0, 0x2a9, 0x1a3, 0xaa, 0x7a6, 0x6af, 0x5a5, 0x4ac,
	0xbac, 0xaa5, 0x9af, 0x8a6, 0xfaa, 0xea3, 0xda9, 0xca0,
	0x460, 0x569, 0x663, 0x76a, 0x66, 0x16f, 0x265, 0x36c,
	0xc6c, 0xd65, 0xe6f, 0xf66, 0x86a, 0x963, 0xa69, 0xb60,
	0x5f0, 0x4f9, 0x7f3, 0x6fa, 0x1f6, 0xff, 0x3f5, 0x2fc,
	0xdfc, 0xcf5, 0xfff, 0xef6, 0x9fa, 0x8f3, 0xbf9, 0xaf0,
	0x650, 0x759, 0x453, 0x55a, 0x256, 0x35f, 0x55, 0x15c,
	0xe5c, 0xf55, 0xc5f, 0xd56, 0xa5a, 0xb53, 0x859, 0x950,
	0x7c0, 0x6c9, 0x5c3, 0x4ca, 0x3c6, 0x2cf, 0x1c5, 0xcc,
	0xfcc, 0xec5, 0xdcf, 0xcc6, 0xbca, 0xac3, 0x9c9, 0x8c0,
	0x8c0, 0x9c9, 0xac3, 0xbca, 0xcc6, 0xdcf, 0xec5, 0xfcc,
	0xcc, 0x1c5, 0x2cf, 0x3c6, 0x4ca, 0x5c3, 0x6c9, 0x7c0,
	0x950, 0x859, 0xb53, 0xa5a, 0xd56, 0xc5f, 0xf55, 0xe5c,
	0x15c, 0x55, 0x35f, 0x256, 0x55a, 0x453, 0x759, 0x650,
	0xaf0, 0xbf9, 0x8f3, 0x9fa, 0xef6, 0xfff, 0xcf5, 0xdfc,
	0x2fc, 0x3f5, 0xff, 0x1f6, 0x6fa, 0x7f3, 0x4f9, 0x5f0,
	0xb60, 0xa69, 0x963, 0x86a, 0xf66, 0xe6f, 0xd65, 0xc6c,
	0x36c, 0x265, 0x16f, 0x66, 0x76a, 0x663, 0x569, 0x460,
	0xca0, 0xda9, 0xea3, 0xfaa, 0x8a6, 0x9af, 0xaa5, 0xbac,
	0x4ac, 0x5a5, 0x6af, 0x7a6, 0xaa, 0x1a3, 0x2a9, 0x3a0,
	0xd30, 0xc39, 0xf33, 0xe3a, 0x936, 0x83f, 0xb35, 0xa3c,
	0x53c, 0x435, 0x73f, 0x636, 0x13a, 0x33, 0x339, 0x230,
	0xe90, 0xf99, 0xc93, 0xd9a, 0xa96, 0xb9f, 0x895, 0x99c,
	0x69c, 0x795, 0x49f, 0x596, 0x29a, 0x393, 0x99, 0x190,
	0xf00, 0xe09, 0xd03, 0xc0a, 0xb06, 0xa0f, 0x905, 0x80c,
	0x70c, 0x605, 0x50f, 0x406, 0x30a, 0x203, 0x109, 0x0 ] );

const triTable = new Int8Array( [
	- 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 8, 3, 9, 8, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 2, 10, 0, 2, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 8, 3, 2, 10, 8, 10, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 11, 2, 8, 11, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 9, 0, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 11, 2, 1, 9, 11, 9, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 10, 1, 11, 10, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 10, 1, 0, 8, 10, 8, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 9, 0, 3, 11, 9, 11, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 3, 0, 7, 3, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 1, 9, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 1, 9, 4, 7, 1, 7, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 4, 7, 3, 0, 4, 1, 2, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 2, 10, 9, 0, 2, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 10, 9, 2, 9, 7, 2, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1,
	8, 4, 7, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 4, 7, 11, 2, 4, 2, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 0, 1, 8, 4, 7, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 7, 11, 9, 4, 11, 9, 11, 2, 9, 2, 1, - 1, - 1, - 1, - 1,
	3, 10, 1, 3, 11, 10, 7, 8, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 11, 10, 1, 4, 11, 1, 0, 4, 7, 11, 4, - 1, - 1, - 1, - 1,
	4, 7, 8, 9, 0, 11, 9, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1,
	4, 7, 11, 4, 11, 9, 9, 11, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 5, 4, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 5, 4, 1, 5, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 5, 4, 8, 3, 5, 3, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 0, 8, 1, 2, 10, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 2, 10, 5, 4, 2, 4, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 10, 5, 3, 2, 5, 3, 5, 4, 3, 4, 8, - 1, - 1, - 1, - 1,
	9, 5, 4, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 11, 2, 0, 8, 11, 4, 9, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 5, 4, 0, 1, 5, 2, 3, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 1, 5, 2, 5, 8, 2, 8, 11, 4, 8, 5, - 1, - 1, - 1, - 1,
	10, 3, 11, 10, 1, 3, 9, 5, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 9, 5, 0, 8, 1, 8, 10, 1, 8, 11, 10, - 1, - 1, - 1, - 1,
	5, 4, 0, 5, 0, 11, 5, 11, 10, 11, 0, 3, - 1, - 1, - 1, - 1,
	5, 4, 8, 5, 8, 10, 10, 8, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 7, 8, 5, 7, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 3, 0, 9, 5, 3, 5, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 7, 8, 0, 1, 7, 1, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 7, 8, 9, 5, 7, 10, 1, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 1, 2, 9, 5, 0, 5, 3, 0, 5, 7, 3, - 1, - 1, - 1, - 1,
	8, 0, 2, 8, 2, 5, 8, 5, 7, 10, 5, 2, - 1, - 1, - 1, - 1,
	2, 10, 5, 2, 5, 3, 3, 5, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 9, 5, 7, 8, 9, 3, 11, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 5, 7, 9, 7, 2, 9, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1,
	2, 3, 11, 0, 1, 8, 1, 7, 8, 1, 5, 7, - 1, - 1, - 1, - 1,
	11, 2, 1, 11, 1, 7, 7, 1, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 5, 8, 8, 5, 7, 10, 1, 3, 10, 3, 11, - 1, - 1, - 1, - 1,
	5, 7, 0, 5, 0, 9, 7, 11, 0, 1, 0, 10, 11, 10, 0, - 1,
	11, 10, 0, 11, 0, 3, 10, 5, 0, 8, 0, 7, 5, 7, 0, - 1,
	11, 10, 5, 7, 11, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 0, 1, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 8, 3, 1, 9, 8, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 6, 5, 2, 6, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 6, 5, 1, 2, 6, 3, 0, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 6, 5, 9, 0, 6, 0, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 9, 8, 5, 8, 2, 5, 2, 6, 3, 2, 8, - 1, - 1, - 1, - 1,
	2, 3, 11, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 0, 8, 11, 2, 0, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 1, 9, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 10, 6, 1, 9, 2, 9, 11, 2, 9, 8, 11, - 1, - 1, - 1, - 1,
	6, 3, 11, 6, 5, 3, 5, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 11, 0, 11, 5, 0, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1,
	3, 11, 6, 0, 3, 6, 0, 6, 5, 0, 5, 9, - 1, - 1, - 1, - 1,
	6, 5, 9, 6, 9, 11, 11, 9, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 10, 6, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 3, 0, 4, 7, 3, 6, 5, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 9, 0, 5, 10, 6, 8, 4, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 6, 5, 1, 9, 7, 1, 7, 3, 7, 9, 4, - 1, - 1, - 1, - 1,
	6, 1, 2, 6, 5, 1, 4, 7, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 5, 5, 2, 6, 3, 0, 4, 3, 4, 7, - 1, - 1, - 1, - 1,
	8, 4, 7, 9, 0, 5, 0, 6, 5, 0, 2, 6, - 1, - 1, - 1, - 1,
	7, 3, 9, 7, 9, 4, 3, 2, 9, 5, 9, 6, 2, 6, 9, - 1,
	3, 11, 2, 7, 8, 4, 10, 6, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 10, 6, 4, 7, 2, 4, 2, 0, 2, 7, 11, - 1, - 1, - 1, - 1,
	0, 1, 9, 4, 7, 8, 2, 3, 11, 5, 10, 6, - 1, - 1, - 1, - 1,
	9, 2, 1, 9, 11, 2, 9, 4, 11, 7, 11, 4, 5, 10, 6, - 1,
	8, 4, 7, 3, 11, 5, 3, 5, 1, 5, 11, 6, - 1, - 1, - 1, - 1,
	5, 1, 11, 5, 11, 6, 1, 0, 11, 7, 11, 4, 0, 4, 11, - 1,
	0, 5, 9, 0, 6, 5, 0, 3, 6, 11, 6, 3, 8, 4, 7, - 1,
	6, 5, 9, 6, 9, 11, 4, 7, 9, 7, 11, 9, - 1, - 1, - 1, - 1,
	10, 4, 9, 6, 4, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 10, 6, 4, 9, 10, 0, 8, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 0, 1, 10, 6, 0, 6, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 3, 1, 8, 1, 6, 8, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1,
	1, 4, 9, 1, 2, 4, 2, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 0, 8, 1, 2, 9, 2, 4, 9, 2, 6, 4, - 1, - 1, - 1, - 1,
	0, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 3, 2, 8, 2, 4, 4, 2, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 4, 9, 10, 6, 4, 11, 2, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 2, 2, 8, 11, 4, 9, 10, 4, 10, 6, - 1, - 1, - 1, - 1,
	3, 11, 2, 0, 1, 6, 0, 6, 4, 6, 1, 10, - 1, - 1, - 1, - 1,
	6, 4, 1, 6, 1, 10, 4, 8, 1, 2, 1, 11, 8, 11, 1, - 1,
	9, 6, 4, 9, 3, 6, 9, 1, 3, 11, 6, 3, - 1, - 1, - 1, - 1,
	8, 11, 1, 8, 1, 0, 11, 6, 1, 9, 1, 4, 6, 4, 1, - 1,
	3, 11, 6, 3, 6, 0, 0, 6, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	6, 4, 8, 11, 6, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 10, 6, 7, 8, 10, 8, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 7, 3, 0, 10, 7, 0, 9, 10, 6, 7, 10, - 1, - 1, - 1, - 1,
	10, 6, 7, 1, 10, 7, 1, 7, 8, 1, 8, 0, - 1, - 1, - 1, - 1,
	10, 6, 7, 10, 7, 1, 1, 7, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 6, 1, 6, 8, 1, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1,
	2, 6, 9, 2, 9, 1, 6, 7, 9, 0, 9, 3, 7, 3, 9, - 1,
	7, 8, 0, 7, 0, 6, 6, 0, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 3, 2, 6, 7, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 3, 11, 10, 6, 8, 10, 8, 9, 8, 6, 7, - 1, - 1, - 1, - 1,
	2, 0, 7, 2, 7, 11, 0, 9, 7, 6, 7, 10, 9, 10, 7, - 1,
	1, 8, 0, 1, 7, 8, 1, 10, 7, 6, 7, 10, 2, 3, 11, - 1,
	11, 2, 1, 11, 1, 7, 10, 6, 1, 6, 7, 1, - 1, - 1, - 1, - 1,
	8, 9, 6, 8, 6, 7, 9, 1, 6, 11, 6, 3, 1, 3, 6, - 1,
	0, 9, 1, 11, 6, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 8, 0, 7, 0, 6, 3, 11, 0, 11, 6, 0, - 1, - 1, - 1, - 1,
	7, 11, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 0, 8, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 1, 9, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 1, 9, 8, 3, 1, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 1, 2, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, 3, 0, 8, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 9, 0, 2, 10, 9, 6, 11, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	6, 11, 7, 2, 10, 3, 10, 8, 3, 10, 9, 8, - 1, - 1, - 1, - 1,
	7, 2, 3, 6, 2, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	7, 0, 8, 7, 6, 0, 6, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 7, 6, 2, 3, 7, 0, 1, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 6, 2, 1, 8, 6, 1, 9, 8, 8, 7, 6, - 1, - 1, - 1, - 1,
	10, 7, 6, 10, 1, 7, 1, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 7, 6, 1, 7, 10, 1, 8, 7, 1, 0, 8, - 1, - 1, - 1, - 1,
	0, 3, 7, 0, 7, 10, 0, 10, 9, 6, 10, 7, - 1, - 1, - 1, - 1,
	7, 6, 10, 7, 10, 8, 8, 10, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	6, 8, 4, 11, 8, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 6, 11, 3, 0, 6, 0, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 6, 11, 8, 4, 6, 9, 0, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 4, 6, 9, 6, 3, 9, 3, 1, 11, 3, 6, - 1, - 1, - 1, - 1,
	6, 8, 4, 6, 11, 8, 2, 10, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, 3, 0, 11, 0, 6, 11, 0, 4, 6, - 1, - 1, - 1, - 1,
	4, 11, 8, 4, 6, 11, 0, 2, 9, 2, 10, 9, - 1, - 1, - 1, - 1,
	10, 9, 3, 10, 3, 2, 9, 4, 3, 11, 3, 6, 4, 6, 3, - 1,
	8, 2, 3, 8, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 4, 2, 4, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 9, 0, 2, 3, 4, 2, 4, 6, 4, 3, 8, - 1, - 1, - 1, - 1,
	1, 9, 4, 1, 4, 2, 2, 4, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 1, 3, 8, 6, 1, 8, 4, 6, 6, 10, 1, - 1, - 1, - 1, - 1,
	10, 1, 0, 10, 0, 6, 6, 0, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 6, 3, 4, 3, 8, 6, 10, 3, 0, 3, 9, 10, 9, 3, - 1,
	10, 9, 4, 6, 10, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 9, 5, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, 4, 9, 5, 11, 7, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 0, 1, 5, 4, 0, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 7, 6, 8, 3, 4, 3, 5, 4, 3, 1, 5, - 1, - 1, - 1, - 1,
	9, 5, 4, 10, 1, 2, 7, 6, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	6, 11, 7, 1, 2, 10, 0, 8, 3, 4, 9, 5, - 1, - 1, - 1, - 1,
	7, 6, 11, 5, 4, 10, 4, 2, 10, 4, 0, 2, - 1, - 1, - 1, - 1,
	3, 4, 8, 3, 5, 4, 3, 2, 5, 10, 5, 2, 11, 7, 6, - 1,
	7, 2, 3, 7, 6, 2, 5, 4, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 5, 4, 0, 8, 6, 0, 6, 2, 6, 8, 7, - 1, - 1, - 1, - 1,
	3, 6, 2, 3, 7, 6, 1, 5, 0, 5, 4, 0, - 1, - 1, - 1, - 1,
	6, 2, 8, 6, 8, 7, 2, 1, 8, 4, 8, 5, 1, 5, 8, - 1,
	9, 5, 4, 10, 1, 6, 1, 7, 6, 1, 3, 7, - 1, - 1, - 1, - 1,
	1, 6, 10, 1, 7, 6, 1, 0, 7, 8, 7, 0, 9, 5, 4, - 1,
	4, 0, 10, 4, 10, 5, 0, 3, 10, 6, 10, 7, 3, 7, 10, - 1,
	7, 6, 10, 7, 10, 8, 5, 4, 10, 4, 8, 10, - 1, - 1, - 1, - 1,
	6, 9, 5, 6, 11, 9, 11, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 6, 11, 0, 6, 3, 0, 5, 6, 0, 9, 5, - 1, - 1, - 1, - 1,
	0, 11, 8, 0, 5, 11, 0, 1, 5, 5, 6, 11, - 1, - 1, - 1, - 1,
	6, 11, 3, 6, 3, 5, 5, 3, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 10, 9, 5, 11, 9, 11, 8, 11, 5, 6, - 1, - 1, - 1, - 1,
	0, 11, 3, 0, 6, 11, 0, 9, 6, 5, 6, 9, 1, 2, 10, - 1,
	11, 8, 5, 11, 5, 6, 8, 0, 5, 10, 5, 2, 0, 2, 5, - 1,
	6, 11, 3, 6, 3, 5, 2, 10, 3, 10, 5, 3, - 1, - 1, - 1, - 1,
	5, 8, 9, 5, 2, 8, 5, 6, 2, 3, 8, 2, - 1, - 1, - 1, - 1,
	9, 5, 6, 9, 6, 0, 0, 6, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 5, 8, 1, 8, 0, 5, 6, 8, 3, 8, 2, 6, 2, 8, - 1,
	1, 5, 6, 2, 1, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 3, 6, 1, 6, 10, 3, 8, 6, 5, 6, 9, 8, 9, 6, - 1,
	10, 1, 0, 10, 0, 6, 9, 5, 0, 5, 6, 0, - 1, - 1, - 1, - 1,
	0, 3, 8, 5, 6, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 5, 6, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 5, 10, 7, 5, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 5, 10, 11, 7, 5, 8, 3, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 11, 7, 5, 10, 11, 1, 9, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	10, 7, 5, 10, 11, 7, 9, 8, 1, 8, 3, 1, - 1, - 1, - 1, - 1,
	11, 1, 2, 11, 7, 1, 7, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, 1, 2, 7, 1, 7, 5, 7, 2, 11, - 1, - 1, - 1, - 1,
	9, 7, 5, 9, 2, 7, 9, 0, 2, 2, 11, 7, - 1, - 1, - 1, - 1,
	7, 5, 2, 7, 2, 11, 5, 9, 2, 3, 2, 8, 9, 8, 2, - 1,
	2, 5, 10, 2, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 2, 0, 8, 5, 2, 8, 7, 5, 10, 2, 5, - 1, - 1, - 1, - 1,
	9, 0, 1, 5, 10, 3, 5, 3, 7, 3, 10, 2, - 1, - 1, - 1, - 1,
	9, 8, 2, 9, 2, 1, 8, 7, 2, 10, 2, 5, 7, 5, 2, - 1,
	1, 3, 5, 3, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 7, 0, 7, 1, 1, 7, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 0, 3, 9, 3, 5, 5, 3, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 8, 7, 5, 9, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 8, 4, 5, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	5, 0, 4, 5, 11, 0, 5, 10, 11, 11, 3, 0, - 1, - 1, - 1, - 1,
	0, 1, 9, 8, 4, 10, 8, 10, 11, 10, 4, 5, - 1, - 1, - 1, - 1,
	10, 11, 4, 10, 4, 5, 11, 3, 4, 9, 4, 1, 3, 1, 4, - 1,
	2, 5, 1, 2, 8, 5, 2, 11, 8, 4, 5, 8, - 1, - 1, - 1, - 1,
	0, 4, 11, 0, 11, 3, 4, 5, 11, 2, 11, 1, 5, 1, 11, - 1,
	0, 2, 5, 0, 5, 9, 2, 11, 5, 4, 5, 8, 11, 8, 5, - 1,
	9, 4, 5, 2, 11, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 5, 10, 3, 5, 2, 3, 4, 5, 3, 8, 4, - 1, - 1, - 1, - 1,
	5, 10, 2, 5, 2, 4, 4, 2, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 10, 2, 3, 5, 10, 3, 8, 5, 4, 5, 8, 0, 1, 9, - 1,
	5, 10, 2, 5, 2, 4, 1, 9, 2, 9, 4, 2, - 1, - 1, - 1, - 1,
	8, 4, 5, 8, 5, 3, 3, 5, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 4, 5, 1, 0, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	8, 4, 5, 8, 5, 3, 9, 0, 5, 0, 3, 5, - 1, - 1, - 1, - 1,
	9, 4, 5, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 11, 7, 4, 9, 11, 9, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 8, 3, 4, 9, 7, 9, 11, 7, 9, 10, 11, - 1, - 1, - 1, - 1,
	1, 10, 11, 1, 11, 4, 1, 4, 0, 7, 4, 11, - 1, - 1, - 1, - 1,
	3, 1, 4, 3, 4, 8, 1, 10, 4, 7, 4, 11, 10, 11, 4, - 1,
	4, 11, 7, 9, 11, 4, 9, 2, 11, 9, 1, 2, - 1, - 1, - 1, - 1,
	9, 7, 4, 9, 11, 7, 9, 1, 11, 2, 11, 1, 0, 8, 3, - 1,
	11, 7, 4, 11, 4, 2, 2, 4, 0, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	11, 7, 4, 11, 4, 2, 8, 3, 4, 3, 2, 4, - 1, - 1, - 1, - 1,
	2, 9, 10, 2, 7, 9, 2, 3, 7, 7, 4, 9, - 1, - 1, - 1, - 1,
	9, 10, 7, 9, 7, 4, 10, 2, 7, 8, 7, 0, 2, 0, 7, - 1,
	3, 7, 10, 3, 10, 2, 7, 4, 10, 1, 10, 0, 4, 0, 10, - 1,
	1, 10, 2, 8, 7, 4, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 9, 1, 4, 1, 7, 7, 1, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 9, 1, 4, 1, 7, 0, 8, 1, 8, 7, 1, - 1, - 1, - 1, - 1,
	4, 0, 3, 7, 4, 3, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	4, 8, 7, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 10, 8, 10, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 0, 9, 3, 9, 11, 11, 9, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 1, 10, 0, 10, 8, 8, 10, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 1, 10, 11, 3, 10, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 2, 11, 1, 11, 9, 9, 11, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 0, 9, 3, 9, 11, 1, 2, 9, 2, 11, 9, - 1, - 1, - 1, - 1,
	0, 2, 11, 8, 0, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	3, 2, 11, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 3, 8, 2, 8, 10, 10, 8, 9, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	9, 10, 2, 0, 9, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	2, 3, 8, 2, 8, 10, 0, 1, 8, 1, 10, 8, - 1, - 1, - 1, - 1,
	1, 10, 2, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	1, 3, 8, 9, 1, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 9, 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	0, 3, 8, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1,
	- 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1, - 1 ] );

export { MarchingCubes, edgeTable, triTable };
