import { Box3, StorageBufferAttribute, Vector4 } from 'three/webgpu';
import { vec2, storage, uniform, uniformArray } from 'three/tsl';

import { MeshoptClusterizer } from '../libs/meshopt_clusterizer.module.js';
import { MeshoptSimplifier } from '../libs/meshopt_simplifier.module.js';

/**
 * Utilities to process geometries into clusters (meshlets) of 64 triangles with a chain of simplified
 * levels of detail, used by the meshlet drawing pipelines.
 *
 * @module MeshletGeometryUtils
 * @three_import import * as MeshletGeometryUtils from 'three/addons/utils/MeshletGeometryUtils.js';
 */

/**
 * The number of triangles of a meshlet. Meshlets are padded with degenerate triangles to this size.
 *
 * @type {number}
 * @constant
 */
export const MESHLET_SIZE = 64;

/**
 * The vec4 elements of the data of a cluster: the bounding sphere, the normal cone, and for the cluster hierarchy
 * the sphere and the error of the cluster and the sphere and the error of its parents ( see createMeshlets() ):
 * [ center, radius ], [ cone axis, cutoff ], [ center, radius ], [ center, radius ], [ error, parent error, 0, 0 ].
 *
 * @type {number}
 * @constant
 */
export const CHUNK_STRIDE = 5;

/**
 * The error of the clusters without parents, the roots of the cluster hierarchy.
 *
 * @type {number}
 * @constant
 */
export const ROOT_ERROR = 3.0e38;

/**
 * Resolves when the meshoptimizer modules are ready to process geometries.
 *
 * @type {Promise}
 */
export const ready = Promise.all( [ MeshoptClusterizer.ready, MeshoptSimplifier.ready ] );

// simplified levels of detail. levels beyond the first may collapse edges across attribute seams
// ( Permissive ): faceted geometries like buildings have seams at every hard edge, which would
// otherwise block the simplification. small disconnected parts are removed if the error allows it ( Prune )

const LOD_TARGETS = [
	{ ratio: 1.0, error: 0.0, weights: [ 0.25, 0.25, 0.25, 0.5, 0.5 ], flags: [] },
	{ ratio: 0.55, error: 0.004, weights: [ 0.2, 0.2, 0.2, 0.35, 0.35 ], flags: [ 'RegularizeLight', 'Permissive', 'Prune' ] },
	{ ratio: 0.25, error: 0.015, weights: [ 0.12, 0.12, 0.12, 0.2, 0.2 ], flags: [ 'RegularizeLight', 'Permissive', 'Prune' ] },
	{ ratio: 0.1, error: 0.05, weights: [ 0.08, 0.08, 0.08, 0.12, 0.12 ], flags: [ 'RegularizeLight', 'Permissive', 'Prune' ] },
	{ ratio: 0.04, error: 0.14, weights: [ 0.04, 0.04, 0.04, 0.06, 0.06 ], flags: [ 'Regularize', 'Permissive', 'Prune' ] },
	{ ratio: 0.015, error: 0.3, weights: [ 0.02, 0.02, 0.02, 0.03, 0.03 ], flags: [ 'Regularize', 'Permissive', 'Prune' ] }
];

/**
 * The maximum number of levels of detail of a geometry.
 *
 * @type {number}
 * @constant
 */
export const MAX_LODS = LOD_TARGETS.length;

// a level which removes less than 15% of the triangles of the previous level is simplified again without
// preserving the topology, allowing a larger error

const MIN_LOD_REDUCTION = 0.85;
const SLOPPY_ERROR_SCALE = 4;

// a level which keeps less than 80% of the surface of the full detail is simplified again with half the error,
// up to three times. a mesh too coarse to reach the triangle target of a level is simplified up to its error,
// and parts smaller than that error collapse entirely: the separate limbs of a low-poly character would vanish
// while its error still projects to a few pixels

const MIN_LOD_AREA = 0.8;
const MAX_LOD_RETRIES = 3;

// the cluster hierarchy: groups of clusters are simplified to half of their triangles with their borders locked,
// so the clusters of different levels of neighboring groups match. a group which keeps more triangles stops there.
// the locked borders of small groups block the simplification, their errors grow much faster than their triangles shrink

const GROUP_SIZE = 16;
const MAX_HIERARCHY_LEVELS = 24;
const GROUP_SEARCH = 16;

// open surfaces like foliage cards collapse without a quadric error, the clusters of a group would vanish while their
// error is small. the geometries with more boundary edges keep the chain of levels, whose errors are of the whole level

const OPEN_BOUNDARY_RATIO = 0.4;

// the clusters are drawn by pulling the vertices with their global index, so the vertices per cluster are
// not limited by a local vertex buffer. faceted geometries share few vertices between triangles, a limit of
// 64 vertices would end meshlets at ~32 triangles and pad the rest with degenerate triangles

const MAX_MESHLET_VERTICES = MESHLET_SIZE * 3;

// returns the components of a vec4 node used by an attribute of the given item size

const swizzle = ( node, itemSize ) => itemSize === 1 ? node.x : itemSize === 2 ? node.xy : itemSize === 3 ? node.xyz : node;

// returns the surface area of the given triangles

function getArea( indices, positions ) {

	let area = 0;

	for ( let i = 0; i < indices.length; i += 3 ) {

		const a = indices[ i ] * 3, b = indices[ i + 1 ] * 3, c = indices[ i + 2 ] * 3;
		const ux = positions[ b ] - positions[ a ], uy = positions[ b + 1 ] - positions[ a + 1 ], uz = positions[ b + 2 ] - positions[ a + 2 ];
		const vx = positions[ c ] - positions[ a ], vy = positions[ c + 1 ] - positions[ a + 1 ], vz = positions[ c + 2 ] - positions[ a + 2 ];

		area += Math.hypot( uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx );

	}

	return area / 2;

}

/**
 * Builds meshlets of 64 triangles and a chain of simplified levels of detail for the given geometry.
 * Identical vertices are welded first and all levels index the same vertices. The vertex data is
 * interleaved into one storage buffer and accessed through the returned functions.
 *
 * With `hierarchy`, the levels of detail are a hierarchy of clusters instead of a chain of levels: groups of
 * neighboring clusters are simplified with their shared borders locked, so each region of a large geometry
 * selects its own level without cracks. All clusters of the hierarchy form one level, each cluster stores its
 * error and the error of its parents, see CHUNK_STRIDE.
 *
 * @param {BufferGeometry} geometry - The geometry, with position and normal attributes.
 * @param {?Object} [group=null] - An optional material group whose triangles are processed independently.
 * @param {Object} [options] - The options.
 * @param {boolean} [options.hierarchy=false] - Whether the levels of detail are a hierarchy of clusters.
 * @return {Object} The meshlet data.
 */
export function createMeshlets( geometry, group = null, { hierarchy = false } = {} ) {

	const positionAttribute = geometry.attributes.position;
	const normalAttribute = geometry.attributes.normal;
	const uvAttribute = geometry.attributes.uv;
	const sourceCount = positionAttribute.count;
	const indexCount = geometry.index !== null ? geometry.index.count : sourceCount;
	const start = group !== null ? group.start : 0;
	const count = group !== null ? Math.floor( Math.min( group.count, indexCount - start ) / 3 ) * 3 : indexCount;
	const referenced = group !== null ? new Uint8Array( sourceCount ) : null;

	if ( referenced !== null ) {

		for ( let i = start; i < start + count; i ++ ) referenced[ geometry.index !== null ? geometry.index.getX( i ) : i ] = 1;

	}

	// other attributes are reconstructed per fragment as well, e.g. for custom material nodes

	const extras = Object.keys( geometry.attributes )
		.filter( ( name ) => name !== 'position' && name !== 'normal' && name !== 'uv' && geometry.attributes[ name ].isInstancedBufferAttribute !== true && geometry.attributes[ name ].itemSize <= 4 )
		.map( ( name ) => ( { name, attribute: geometry.attributes[ name ] } ) );

	// weld identical vertices, so the clusters share vertices and the simplifier can collapse edges —
	// non-indexed geometries would otherwise produce clusters of ~21 triangles and no levels of detail

	// the vertices are compared by their values, hashed by the bits of the values ( -0 is stored as 0 )

	const keyAttributes = [ positionAttribute, normalAttribute ];

	if ( uvAttribute !== undefined ) keyAttributes.push( uvAttribute );

	for ( const { attribute } of extras ) keyAttributes.push( attribute );

	// Two vertices at the same position in the base pose can move apart in a morph target.

	const morphPositions = geometry.morphAttributes.position || [];
	const morphNormals = geometry.morphAttributes.normal || [];
	const morphCount = morphPositions.length;

	for ( const target of morphPositions ) keyAttributes.push( target );
	for ( const target of morphNormals ) keyAttributes.push( target );

	const keySize = keyAttributes.reduce( ( size, attribute ) => size + attribute.itemSize, 0 );
	const keys = new Float32Array( sourceCount * keySize );
	const keyBits = new Uint32Array( keys.buffer );

	const tableSize = 2 ** Math.ceil( Math.log2( sourceCount * 2 + 1 ) );
	const table = new Int32Array( tableSize ).fill( - 1 );

	const remap = new Uint32Array( sourceCount );
	const sources = [];

	for ( let i = 0; i < sourceCount; i ++ ) {

		if ( referenced !== null && referenced[ i ] === 0 ) continue;

		const offset = i * keySize;

		let k = offset;

		for ( const attribute of keyAttributes ) {

			for ( let c = 0; c < attribute.itemSize; c ++ ) keys[ k ++ ] = attribute.getComponent( i, c ) + 0;

		}

		let hash = 2166136261;

		for ( let c = offset; c < k; c ++ ) hash = Math.imul( hash ^ keyBits[ c ], 16777619 );

		let slot = ( hash >>> 0 ) & ( tableSize - 1 );
		let index = - 1;

		while ( table[ slot ] !== - 1 ) {

			const other = sources[ table[ slot ] ] * keySize;

			let c = 0;

			while ( c < keySize && keys[ other + c ] === keys[ offset + c ] ) c ++;

			if ( c === keySize ) {

				index = table[ slot ];
				break;

			}

			slot = ( slot + 1 ) & ( tableSize - 1 );

		}

		if ( index === - 1 ) {

			index = sources.length;
			sources.push( i );
			table[ slot ] = index;

		}

		remap[ i ] = index;

	}

	const vertexCount = sources.length;

	const positions = new Float32Array( vertexCount * 3 );
	const simplifierAttributes = new Float32Array( vertexCount * 5 );

	// all vertex data is interleaved into one buffer to stay within the storage buffer limit per shader stage:
	// [ position.xyz, uv.x ], [ normal.xyz, uv.y ] and one vec4 per other attribute

	const morphOffset = 2 + extras.length;
	const stride = morphOffset + morphCount + morphNormals.length;
	let morphRadius = 0;
	const vertexArray = new Float32Array( vertexCount * stride * 4 );

	for ( let i = 0; i < vertexCount; i ++ ) {

		const source = sources[ i ];

		for ( let e = 0; e < extras.length; e ++ ) {

			const attribute = extras[ e ].attribute;

			for ( let c = 0; c < attribute.itemSize; c ++ ) vertexArray[ ( i * stride + 2 + e ) * 4 + c ] = attribute.getComponent( source, c );

		}

		const x = positionAttribute.getX( source ), y = positionAttribute.getY( source ), z = positionAttribute.getZ( source );
		const nx = normalAttribute.getX( source ), ny = normalAttribute.getY( source ), nz = normalAttribute.getZ( source );
		const u = uvAttribute !== undefined ? uvAttribute.getX( source ) : 0;
		const v = uvAttribute !== undefined ? uvAttribute.getY( source ) : 0;

		// Pack deltas even for absolute targets. For influences in [-1, 1] the sum of their lengths
		// bounds the displacement of this vertex, including simultaneous targets.

		let reach = 0;

		for ( let j = 0; j < morphCount + morphNormals.length; j ++ ) {

			const isPosition = j < morphCount;
			const target = isPosition ? morphPositions[ j ] : morphNormals[ j - morphCount ];
			const offset = ( i * stride + morphOffset + j ) * 4;
			const relative = geometry.morphTargetsRelative;

			vertexArray[ offset ] = target.getX( source ) - ( relative ? 0 : isPosition ? x : nx );
			vertexArray[ offset + 1 ] = target.getY( source ) - ( relative ? 0 : isPosition ? y : ny );
			vertexArray[ offset + 2 ] = target.getZ( source ) - ( relative ? 0 : isPosition ? z : nz );

			if ( isPosition ) reach += Math.hypot( vertexArray[ offset ], vertexArray[ offset + 1 ], vertexArray[ offset + 2 ] );

		}

		morphRadius = Math.max( morphRadius, reach );

		positions[ i * 3 + 0 ] = x;
		positions[ i * 3 + 1 ] = y;
		positions[ i * 3 + 2 ] = z;

		simplifierAttributes[ i * 5 + 0 ] = nx;
		simplifierAttributes[ i * 5 + 1 ] = ny;
		simplifierAttributes[ i * 5 + 2 ] = nz;
		simplifierAttributes[ i * 5 + 3 ] = u;
		simplifierAttributes[ i * 5 + 4 ] = v;

		vertexArray.set( [ x, y, z, u, nx, ny, nz, v ], i * stride * 4 );

	}

	const sourceIndices = new Uint32Array( count );

	for ( let i = 0; i < sourceIndices.length; i ++ ) {

		sourceIndices[ i ] = remap[ geometry.index !== null ? geometry.index.getX( start + i ) : start + i ];

	}

	const sourceScale = MeshoptSimplifier.getScale( positions, 3 );

	if ( geometry.boundingSphere === null ) geometry.computeBoundingSphere();
	if ( geometry.boundingBox === null ) geometry.computeBoundingBox();

	// the bounding sphere of a group is centered like the sphere of the geometry, so the groups of an object share
	// the bounds of their instances, and only its radius is fitted to the triangles of the group

	const boundingBox = group !== null ? new Box3().setFromArray( positions ) : geometry.boundingBox.clone();
	const boundingSphere = geometry.boundingSphere.clone();

	if ( group !== null ) {

		const center = boundingSphere.center;

		let radiusSq = 0;

		for ( let i = 0; i < positions.length; i += 3 ) {

			const dx = positions[ i ] - center.x, dy = positions[ i + 1 ] - center.y, dz = positions[ i + 2 ] - center.z;

			radiusSq = Math.max( radiusSq, dx * dx + dy * dy + dz * dz );

		}

		boundingSphere.radius = Math.sqrt( radiusSq );

	}

	boundingSphere.radius += morphRadius;
	boundingBox.expandByScalar( morphRadius );

	// A moving limb can be far from its bind-pose cluster. Select one level from the bounds of the
	// animated object instead of comparing individual regions using their undeformed positions.

	const animated = geometry.attributes.skinIndex !== undefined || morphCount > 0;

	// the levels: arrays of clusters with the vertices of their triangles and their bounds

	hierarchy = hierarchy === true && ! animated && getBoundaryRatio( sourceIndices, positions ) <= OPEN_BOUNDARY_RATIO;

	const lods = hierarchy === true
		? buildBands( buildHierarchy( sourceIndices, positions, simplifierAttributes, boundingSphere ) )
		: buildLevels( sourceIndices, positions, simplifierAttributes, sourceScale, animated );

	let totalChunks = 0;

	for ( const lod of lods ) {

		lod.numChunks = lod.clusters.length;
		lod.numTriangles = lod.numChunks * MESHLET_SIZE;
		totalChunks += lod.numChunks;

	}

	const totalTriangles = totalChunks * MESHLET_SIZE;

	const indexArray = new Uint32Array( totalTriangles * 3 );

	// the data of each cluster, interleaved to save storage buffer bindings, see CHUNK_STRIDE

	const chunkArray = new Float32Array( totalChunks * CHUNK_STRIDE * 4 );

	let chunkOffset = 0;
	let triangleOffset = 0;

	for ( const lod of lods ) {

		lod.chunkStart = chunkOffset;
		lod.triangleStart = triangleOffset;

		for ( let m = 0; m < lod.numChunks; m ++ ) {

			const cluster = lod.clusters[ m ];
			const triangles = cluster.triangles;
			const triangleCount = triangles.length / 3;

			// pad to exactly 64 triangles with degenerate triangles

			for ( let t = 0; t < MESHLET_SIZE; t ++ ) {

				const triangle = triangleOffset + m * MESHLET_SIZE + t;

				for ( let k = 0; k < 3; k ++ ) {

					indexArray[ triangle * 3 + k ] = t < triangleCount ? triangles[ t * 3 + k ] : triangles[ 0 ];

				}

			}

			const bound = cluster.bounds;
			const base = chunkOffset * CHUNK_STRIDE * 4;

			// the bounding sphere and the normal cone of the triangles, the cutoff is 1 if the cone is too wide to cull the cluster

			chunkArray.set( [ bound.centerX, bound.centerY, bound.centerZ, bound.radius + morphRadius, bound.coneAxisX, bound.coneAxisY, bound.coneAxisZ, morphCount > 0 ? 1 : bound.coneCutoff ], base );

			if ( cluster.sphere !== undefined ) {

				chunkArray.set( cluster.sphere, base + 8 );
				chunkArray.set( cluster.parentSphere, base + 12 );
				chunkArray[ base + 16 ] = cluster.error;
				chunkArray[ base + 17 ] = cluster.parentError;

			}

			chunkOffset ++;

		}

		triangleOffset += lod.numTriangles;

	}


	// per-geometry values are uniforms, so the batches of all geometries share their shaders and pipelines

	const vertexBuffer = storage( new StorageBufferAttribute( vertexArray, 4 ), 'vec4' ).toReadOnly();
	const strideNode = uniform( stride, 'uint' );
	const element = ( vertex, offset ) => vertexBuffer.element( vertex.mul( strideNode ).add( offset ) );

	const chunkBuffer = storage( new StorageBufferAttribute( chunkArray, 4 ), 'vec4' ).toReadOnly();

	const lodOffsets = LOD_TARGETS.map( ( target, i ) => {

		const lod = lods[ i ];

		// the bands of a hierarchy store the smallest error of their clusters and the largest error of their parents

		if ( lod === undefined ) return new Vector4();

		return hierarchy === true ? new Vector4( lod.triangleStart, lod.numTriangles, lod.error, lod.parentError ) : new Vector4( lod.triangleStart, lod.numTriangles, lod.chunkStart, lod.error );

	} );

	const attributes = new Map( extras.map( ( { name, attribute }, e ) => [ name, { offset: 2 + e, itemSize: attribute.itemSize } ] ) );

	const instancedAttributes = Object.keys( geometry.attributes )
		.filter( ( name ) => geometry.attributes[ name ].isInstancedBufferAttribute === true && geometry.attributes[ name ].itemSize <= 4 )
		.map( ( name ) => ( { name, itemSize: geometry.attributes[ name ].itemSize } ) );

	// geometries with the same layout of the vertex data and the instanced attributes can share a draw

	const layoutKey = extras.map( ( { name, attribute } ) => name + ':' + attribute.itemSize ).join( ',' ) + '|' +
		instancedAttributes.map( ( { name, itemSize } ) => name + ':' + itemSize ).join( ',' ) + '|' + morphCount + ':' + morphNormals.length;

	return {
		position: ( vertex ) => element( vertex, 0 ).xyz,
		normal: ( vertex ) => element( vertex, 1 ).xyz,
		uv: ( vertex ) => vec2( element( vertex, 0 ).w, element( vertex, 1 ).w ),
		hasAttribute: ( name ) => attributes.has( name ),
		attribute: ( name, vertex ) => swizzle( element( vertex, attributes.get( name ).offset ), attributes.get( name ).itemSize ),
		indexBuffer: storage( new StorageBufferAttribute( indexArray, 1 ), 'uint' ).toReadOnly(),
		chunkBounds: ( chunk ) => chunkBuffer.element( chunk.mul( CHUNK_STRIDE ) ),
		chunkCone: ( chunk ) => chunkBuffer.element( chunk.mul( CHUNK_STRIDE ).add( 1 ) ),
		chunkArray,
		chunkCount: totalChunks,
		lodOffsets: uniformArray( lodOffsets, 'vec4' ),
		lodOffsetValues: lodOffsets,
		lodTriangleEnds: lods.map( ( lod ) => lod.triangleStart + lod.numTriangles ),
		lodCount: lods.length,
		hierarchy,
		maxChunks: hierarchy === true ? totalChunks : lods[ 0 ].numChunks,
		instancedAttributes,
		// the raw data, for pools of the data of several geometries: the interleaved vertices ( vec4 elements, stride
		// elements per vertex ), the vertex indices of the triangles and the offsets of the other attributes
		vertexArray,
		stride,
		indexArray,
		attributeLayout: attributes,
		morphCount,
		morphOffset,
		morphNormals: morphNormals.length > 0,
		layoutKey,
		geometry,
		boundingSphere,
		boundingBox
	};

}

// returns the clusters of the triangles of the given indices, with the vertices of their triangles and their bounds

function buildClusters( indices, positions ) {

	const meshlets = MeshoptClusterizer.buildMeshlets( indices, positions, 3, MAX_MESHLET_VERTICES, MESHLET_SIZE, 0.25 );
	const bounds = MeshoptClusterizer.computeMeshletBounds( meshlets, positions, 3 );
	const clusters = [];

	for ( let m = 0; m < meshlets.meshletCount; m ++ ) {

		const meshlet = MeshoptClusterizer.extractMeshlet( meshlets, m );
		const triangles = new Uint32Array( meshlet.triangles.length );

		for ( let i = 0; i < triangles.length; i ++ ) triangles[ i ] = meshlet.vertices[ meshlet.triangles[ i ] ];

		clusters.push( { triangles, bounds: bounds[ m ] } );

	}

	return clusters;

}

// the chain of simplified levels of the whole geometry

function buildLevels( sourceIndices, positions, simplifierAttributes, sourceScale, animated ) {

	const sourceArea = animated ? getArea( sourceIndices, positions ) : 0;

	const lods = [];

	let indices = sourceIndices;
	let previousError = 0;

	for ( let i = 0; i < LOD_TARGETS.length; i ++ ) {

		let error = 0;

		if ( i > 0 ) {

			const target = LOD_TARGETS[ i ];

			// pruning can reduce a level below the target of the next one

			const targetIndexCount = Math.min( indices.length, Math.max( 3, Math.floor( sourceIndices.length * target.ratio / 3 ) * 3 ) );

			let simplified;

			for ( let retry = 0, targetError = target.error; ; retry ++, targetError /= 2 ) {

				simplified = MeshoptSimplifier.simplifyWithAttributes( indices, positions, 3, simplifierAttributes, 5, target.weights, null, targetIndexCount, targetError, target.flags );

				// if the topology blocks the simplification, the level is simplified without preserving it. the
				// error of the level grows accordingly, so the level is only selected if it isn't noticeable

				if ( indices.length > targetIndexCount && simplified[ 0 ].length > indices.length * MIN_LOD_REDUCTION ) {

					const sloppy = MeshoptSimplifier.simplifySloppy( indices, positions, 3, null, targetIndexCount, targetError * SLOPPY_ERROR_SCALE );

					if ( sloppy[ 0 ].length >= 3 && sloppy[ 0 ].length < simplified[ 0 ].length ) simplified = sloppy;

				}

				if ( ! animated || retry === MAX_LOD_RETRIES || getArea( simplified[ 0 ], positions ) >= sourceArea * MIN_LOD_AREA ) break;

			}

			if ( simplified[ 0 ].length >= 3 ) {

				indices = simplified[ 0 ];
				error = previousError + simplified[ 1 ] * sourceScale;

			} else {

				error = previousError;

			}

		}

		previousError = error;

		lods.push( { clusters: buildClusters( indices, positions ), error } );

	}

	return lods;

}

// the index of the position of each vertex: the welded vertices are split by normals and uvs, the vertices of a seam
// share their position

function getPositionIds( positions ) {

	const ids = new Map();
	const position = new Uint32Array( positions.length / 3 );
	const bits = new Uint32Array( positions.buffer, positions.byteOffset, positions.length );

	for ( let v = 0; v < position.length; v ++ ) {

		const key = bits[ v * 3 ] + ',' + bits[ v * 3 + 1 ] + ',' + bits[ v * 3 + 2 ];
		let id = ids.get( key );

		if ( id === undefined ) {

			id = ids.size;
			ids.set( key, id );

		}

		position[ v ] = id;

	}

	return { position, count: ids.size };

}

// the fraction of the edges used by one triangle only, by position: high for open surfaces like foliage cards

function getBoundaryRatio( indices, positions ) {

	const { position, count } = getPositionIds( positions );

	const edges = new Map();

	for ( let i = 0; i < indices.length; i += 3 ) {

		for ( let k = 0; k < 3; k ++ ) {

			const a = position[ indices[ i + k ] ], b = position[ indices[ i + ( k + 1 ) % 3 ] ];
			const key = Math.min( a, b ) * count + Math.max( a, b );

			edges.set( key, ( edges.get( key ) || 0 ) + 1 );

		}

	}

	let boundary = 0;

	for ( const count of edges.values() ) if ( count === 1 ) boundary ++;

	return boundary / Math.max( 1, edges.size );

}

// the smallest sphere found containing the given spheres ( x, y, z, radius )

function mergeSpheres( spheres ) {

	let [ x, y, z, r ] = spheres[ 0 ];

	for ( let i = 1; i < spheres.length; i ++ ) {

		const [ sx, sy, sz, sr ] = spheres[ i ];
		const dx = sx - x, dy = sy - y, dz = sz - z;
		const d = Math.sqrt( dx * dx + dy * dy + dz * dz );

		if ( d + sr <= r ) continue;

		if ( d + r <= sr ) {

			x = sx; y = sy; z = sz; r = sr;
			continue;

		}

		const radius = ( d + r + sr ) / 2;
		const t = ( radius - r ) / d;

		x += dx * t; y += dy * t; z += dz * t;
		r = radius;

	}

	return [ x, y, z, r ];

}

// groups of about GROUP_SIZE clusters: the clusters sharing the most vertices, and the nearest clusters for
// disconnected parts like the leaves of plants. the vertices are shared by position, so the groups cross the seams
// of the attributes, which would be locked as their borders at every level otherwise

function groupClusters( clusters, positionIds ) {

	const count = clusters.length;
	const centers = clusters.map( ( cluster ) => cluster.sphere );

	// the clusters of each vertex

	const vertexClusters = new Map();

	for ( let c = 0; c < count; c ++ ) {

		const triangles = clusters[ c ].triangles;

		for ( let i = 0; i < triangles.length; i ++ ) {

			const v = positionIds[ triangles[ i ] ];
			let list = vertexClusters.get( v );

			if ( list === undefined ) vertexClusters.set( v, list = [] );
			if ( list[ list.length - 1 ] !== c ) list.push( c );

		}

	}

	// the number of shared vertices of the neighbors of each cluster

	const neighbors = Array.from( { length: count }, () => new Map() );

	for ( const list of vertexClusters.values() ) {

		for ( let i = 0; i < list.length; i ++ ) {

			for ( let j = i + 1; j < list.length; j ++ ) {

				const a = list[ i ], b = list[ j ];

				neighbors[ a ].set( b, ( neighbors[ a ].get( b ) || 0 ) + 1 );
				neighbors[ b ].set( a, ( neighbors[ b ].get( a ) || 0 ) + 1 );

			}

		}

	}

	// the clusters in a spatial order, the seeds of the groups and the nearest clusters of disconnected parts

	let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = - Infinity, maxY = - Infinity, maxZ = - Infinity;

	for ( const [ x, y, z ] of centers ) {

		minX = Math.min( minX, x ); minY = Math.min( minY, y ); minZ = Math.min( minZ, z );
		maxX = Math.max( maxX, x ); maxY = Math.max( maxY, y ); maxZ = Math.max( maxZ, z );

	}

	const extent = Math.max( maxX - minX, maxY - minY, maxZ - minZ, 1e-9 );

	const morton = ( x, y, z ) => {

		const part = ( v ) => {

			v = Math.min( 1023, Math.max( 0, Math.floor( v * 1023 ) ) );
			v = ( v | ( v << 16 ) ) & 0x030000FF;
			v = ( v | ( v << 8 ) ) & 0x0300F00F;
			v = ( v | ( v << 4 ) ) & 0x030C30C3;
			v = ( v | ( v << 2 ) ) & 0x09249249;
			return v;

		};

		return part( ( x - minX ) / extent ) | ( part( ( y - minY ) / extent ) << 1 ) | ( part( ( z - minZ ) / extent ) << 2 );

	};

	const order = centers.map( ( [ x, y, z ], c ) => [ morton( x, y, z ), c ] ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( entry ) => entry[ 1 ] );
	const position = new Int32Array( count );

	for ( let i = 0; i < count; i ++ ) position[ order[ i ] ] = i;

	const assigned = new Uint8Array( count );
	const groups = [];

	let cursor = 0;

	for ( const seed of order ) {

		if ( assigned[ seed ] === 1 ) continue;

		const group = [ seed ];
		const weights = new Map();

		assigned[ seed ] = 1;

		const addNeighbors = ( c ) => {

			for ( const [ n, w ] of neighbors[ c ] ) if ( assigned[ n ] === 0 ) weights.set( n, ( weights.get( n ) || 0 ) + w );

		};

		addNeighbors( seed );

		while ( group.length < GROUP_SIZE ) {

			let best = - 1, bestWeight = 0;

			for ( const [ n, w ] of weights ) {

				if ( assigned[ n ] === 0 && w > bestWeight ) {

					best = n;
					bestWeight = w;

				}

			}

			if ( best === - 1 ) {

				// no connected cluster left: the nearest of the next unassigned clusters in the spatial order

				const [ sx, sy, sz ] = centers[ seed ];

				let bestDistance = Infinity;

				while ( cursor < count && assigned[ order[ cursor ] ] === 1 ) cursor ++;

				for ( let i = cursor, found = 0; i < count && found < GROUP_SEARCH; i ++ ) {

					const c = order[ i ];

					if ( assigned[ c ] === 1 ) continue;

					found ++;

					const [ x, y, z ] = centers[ c ];
					const d = ( x - sx ) ** 2 + ( y - sy ) ** 2 + ( z - sz ) ** 2;

					if ( d < bestDistance ) {

						bestDistance = d;
						best = c;

					}

				}

				if ( best === - 1 ) break;

			}

			assigned[ best ] = 1;
			weights.delete( best );
			group.push( best );
			addNeighbors( best );

		}

		groups.push( group );

	}

	return groups;

}

// the hierarchy of clusters: each level groups the clusters of the previous one, simplifies each group to half
// of its triangles with the vertices shared with other groups locked, and splits the result into new clusters. the
// clusters of a group store the sphere and the error of the group as the sphere and the error of their parents, the new
// clusters store them as their own: the parents are drawn instead of the clusters of the group once their error is small
// enough on the screen. the errors grow and the spheres contain the spheres of the children, so the choice is consistent

function buildHierarchy( sourceIndices, positions, simplifierAttributes, boundingSphere ) {

	const vertexCount = positions.length / 3;
	const all = [];

	// the culling of the objects selects the bands by the distances of a sphere with twice the radius of the geometry,
	// the largest sphere of a group. the merged spheres of large groups can exceed it

	const { center, radius } = boundingSphere;
	const largestSphere = [ center.x, center.y, center.z, radius * 2 ];

	let current = buildClusters( sourceIndices, positions );

	for ( const cluster of current ) {

		const b = cluster.bounds;

		cluster.sphere = [ b.centerX, b.centerY, b.centerZ, b.radius ];
		cluster.error = 0;
		cluster.level = 0;

	}

	// the borders of the groups are found by position, so the vertices of a seam crossing a border are locked on both sides

	const { position, count: positionCount } = getPositionIds( positions );

	const groupOf = new Int32Array( positionCount );
	const locked = new Uint8Array( positionCount );
	const local = new Int32Array( vertexCount ).fill( - 1 );

	for ( let level = 0; level < MAX_HIERARCHY_LEVELS && current.length > 1; level ++ ) {

		const groups = groupClusters( current, position );

		// the vertices shared by several groups are locked

		groupOf.fill( - 1 );
		locked.fill( 0 );

		for ( let g = 0; g < groups.length; g ++ ) {

			for ( const c of groups[ g ] ) {

				const triangles = current[ c ].triangles;

				for ( let i = 0; i < triangles.length; i ++ ) {

					const v = position[ triangles[ i ] ];

					if ( groupOf[ v ] === - 1 ) groupOf[ v ] = g;
					else if ( groupOf[ v ] !== g ) locked[ v ] = 1;

				}

			}

		}

		const target = LOD_TARGETS[ Math.min( level + 1, LOD_TARGETS.length - 1 ) ];
		const next = [];

		let simplifiedGroups = 0;

		for ( const group of groups ) {

			const children = group.map( ( c ) => current[ c ] );
			const triangleCount = children.reduce( ( sum, cluster ) => sum + cluster.triangles.length / 3, 0 );

			// the vertices of the group in a compact local buffer, the simplifier and the clusterizer scale with the vertices

			const vertices = [];
			const indices = new Uint32Array( triangleCount * 3 );

			let k = 0;

			for ( const cluster of children ) {

				for ( let i = 0; i < cluster.triangles.length; i ++ ) {

					const v = cluster.triangles[ i ];

					if ( local[ v ] === - 1 ) {

						local[ v ] = vertices.length;
						vertices.push( v );

					}

					indices[ k ++ ] = local[ v ];

				}

			}

			const localPositions = new Float32Array( vertices.length * 3 );
			const localAttributes = new Float32Array( vertices.length * 5 );
			const localLocked = new Uint8Array( vertices.length );

			for ( let i = 0; i < vertices.length; i ++ ) {

				const v = vertices[ i ];

				localPositions.set( positions.subarray( v * 3, v * 3 + 3 ), i * 3 );
				localAttributes.set( simplifierAttributes.subarray( v * 5, v * 5 + 5 ), i * 5 );
				localLocked[ i ] = locked[ position[ v ] ];
				local[ v ] = - 1;

			}

			const targetIndexCount = Math.floor( triangleCount / 2 ) * 3;
			const [ simplified, simplifyError ] = MeshoptSimplifier.simplifyWithAttributes( indices, localPositions, 3, localAttributes, 5, target.weights, localLocked, targetIndexCount, Number.MAX_VALUE, [ 'ErrorAbsolute', 'Permissive' ] );

			// the clusters of a group whose locked borders block the simplification are grouped again with other
			// neighbors at the next level. roots below the top would keep their bands in the culling at every distance

			if ( simplified.length === 0 || simplified.length > indices.length * MIN_LOD_REDUCTION ) {

				next.push( ...children );

				continue;

			}

			simplifiedGroups ++;

			let sphere = mergeSpheres( children.map( ( cluster ) => cluster.sphere ) );

			if ( Math.hypot( sphere[ 0 ] - center.x, sphere[ 1 ] - center.y, sphere[ 2 ] - center.z ) + sphere[ 3 ] > largestSphere[ 3 ] ) sphere = largestSphere;
			const error = simplifyError + Math.max( ...children.map( ( cluster ) => cluster.error ) );

			for ( const cluster of children ) {

				cluster.parentSphere = sphere;
				cluster.parentError = error;
				cluster.added = true;
				all.push( cluster );

			}

			for ( const cluster of buildClusters( simplified, localPositions ) ) {

				for ( let i = 0; i < cluster.triangles.length; i ++ ) cluster.triangles[ i ] = vertices[ cluster.triangles[ i ] ];

				cluster.sphere = sphere;
				cluster.error = error;
				cluster.level = level + 1;
				next.push( cluster );

			}

		}

		if ( simplifiedGroups === 0 ) break;

		current = next;

	}

	for ( const cluster of current ) {

		if ( cluster.added !== true ) all.push( cluster );

	}

	// the roots are drawn once their error is small enough, whatever the distance

	for ( const cluster of all ) {

		if ( cluster.parentError === undefined ) {

			cluster.parentSphere = cluster.sphere;
			cluster.parentError = ROOT_ERROR;

		}

	}

	return all;

}

// the clusters of the hierarchy sorted by their level, in at most MAX_LODS bands of consecutive levels. the culling of
// the objects draws only the bands whose clusters can be selected at the distances of the object

function buildBands( clusters ) {

	const levelCount = clusters.reduce( ( max, cluster ) => Math.max( max, cluster.level + 1 ), 0 );
	const bandCount = Math.min( levelCount, LOD_TARGETS.length );
	const bands = Array.from( { length: bandCount }, () => ( { clusters: [], error: Infinity, parentError: 0 } ) );
	const sizes = new Array( bandCount ).fill( 0 );

	for ( const cluster of clusters ) sizes[ Math.min( bandCount - 1, Math.floor( cluster.level * bandCount / levelCount ) ) ] ++;

	// the bands have the sizes of the levels, but hold the clusters sorted by the errors of their parents: the clusters
	// an object can select at its distances are consecutive, also those of the groups simplified at a later level

	const sorted = [ ...clusters ].sort( ( a, b ) => a.parentError - b.parentError );

	let index = 0;

	for ( const cluster of sorted ) {

		while ( bands[ index ].clusters.length === sizes[ index ] ) index ++;

		const band = bands[ index ];

		band.clusters.push( cluster );
		band.error = Math.min( band.error, cluster.error );
		band.parentError = Math.max( band.parentError, cluster.parentError );

	}

	return bands.filter( ( band ) => band.clusters.length > 0 );

}
