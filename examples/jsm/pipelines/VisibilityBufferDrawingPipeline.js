import {
	StorageBufferAttribute,
	IndirectStorageBufferAttribute,
	IndexNode,
	FrontSide,
	Mesh,
	BoxGeometry
} from 'three/webgpu';

import {
	Fn, If, Loop, vec2, uvec2, ivec2, vec3, vec4, mat3, uint, float, int, min, max, floor, ceil, select, struct, transformNormal, floatBitsToUint, uintBitsToFloat,
	storage, uniform, instanceIndex, vertexIndex, screenCoordinate, varyingProperty,
	positionGeometry, cameraViewMatrix, cameraProjectionMatrix, normalize, context, overrideNodes, instanceIndex as materialInstanceIndex,
	positionLocal, positionWorld, positionWorldDirection, positionView, positionViewDirection,
	normalLocal, normalViewGeometry, normalWorldGeometry, tangentViewFrame, bitangentViewFrame, modelWorldMatrix, modelViewMatrix, modelPosition, atomicMax, atomicStoreMax, atomicAdd, atomicStore, atomicLoad, atomicExchange,
	workgroupArray, workgroupBarrier
} from 'three/tsl';

import { MeshletDrawingPipeline, MeshletBatch, cacheAttributes, createDebugMaterial, createDrawMaterial, createOcclusion, getQueueCapacity, CULLED, LOD_MASK } from './MeshletDrawingPipeline.js';
import { MESHLET_SIZE } from '../utils/MeshletGeometryUtils.js';

// the subpixel precision of the software rasterizer, the precision of the hardware rasterizers

const SUBPIXEL_SCALE = 256;

let _resolveGeometry = null;

// the instance index of the resolve boxes and the hardware clusters, a distinct node from the instance index of materials,
// which is replaced by the index of the instance in its instanced mesh

const drawInstanceIndex = /*@__PURE__*/ new IndexNode( IndexNode.INSTANCE );

// the corners of a triangle deformed by the position node of the material, see deformTriangle()

const DeformedTriangle = /*@__PURE__*/ struct( { positions: 'mat3', normals: 'mat3' }, 'DeformedTriangle' );

const edgeFunction = /*@__PURE__*/ Fn( ( [ a, b, c ] ) => {

	return c.y.sub( a.y ).mul( b.x.sub( a.x ) ).sub( c.x.sub( a.x ).mul( b.y.sub( a.y ) ) );

} );

/**
 * Returns the positions and the normals of the corners of a triangle deformed by the position node of the material, in
 * the space of the object: the node is evaluated per corner with the position, the normal and the attributes of the
 * vertex, and the position and the normal transformed by the instance matrix, like the regular instancing of node
 * materials. The normal assigned to `normalLocal` by the position node is the normal of the corner.
 *
 * @private
 * @param {Node<vec3>} positionNode - The position node of the material.
 * @param {Object} vertex - The functions reading the position, the normal and the attributes of a vertex.
 * @param {Array<Node<uint>>} corners - The addresses of the vertices of the corners.
 * @param {Node<mat4>} instanceMatrix - The instance matrix, identity for objects which are not instanced meshes.
 * @param {Node<uint>} instance - The instance index of the material.
 * @return {Node} The deformed positions and normals, one column per corner, see DeformedTriangle.
 */
function deformTriangle( positionNode, { position, normal, vertexUv, hasAttribute, attribute }, corners, instanceMatrix, instance ) {

	return Fn( () => {

		const address = uint( 0 ).toVar();
		const cornerNormal = vec3( 0 ).toVar();
		const positions = [ vec3( 0 ).toVar(), vec3( 0 ).toVar(), vec3( 0 ).toVar() ];
		const normals = [ vec3( 0 ).toVar(), vec3( 0 ).toVar(), vec3( 0 ).toVar() ];

		const geometryPosition = position( address );
		const geometryNormal = normal( address );

		const getAttribute = cacheAttributes( ( name ) => {

			if ( name === 'position' ) return geometryPosition;
			if ( name === 'normal' ) return geometryNormal;
			if ( name === 'uv' ) return vertexUv( address );

			return hasAttribute( name ) ? attribute( name, address ) : null;

		} );

		const deformed = context( positionNode.overrideNodes( [
			[ positionLocal, instanceMatrix.mul( vec4( geometryPosition, 1.0 ) ).xyz ],
			[ normalLocal, cornerNormal ],
			[ instanceIndex, instance ]
		] ), { getAttribute } );

		// the node is built once, in the loop over the corners

		Loop( { start: 0, end: 3, type: 'int' }, ( { i } ) => {

			address.assign( select( i.equal( 0 ), corners[ 0 ], select( i.equal( 1 ), corners[ 1 ], corners[ 2 ] ) ) );
			cornerNormal.assign( transformNormal( geometryNormal, instanceMatrix ) );

			const value = vec3( deformed ).toVar();

			If( i.equal( 0 ), () => {

				positions[ 0 ].assign( value );
				normals[ 0 ].assign( cornerNormal );

			} ).ElseIf( i.equal( 1 ), () => {

				positions[ 1 ].assign( value );
				normals[ 1 ].assign( cornerNormal );

			} ).Else( () => {

				positions[ 2 ].assign( value );
				normals[ 2 ].assign( cornerNormal );

			} );

		} );

		return DeformedTriangle( mat3( positions[ 0 ], positions[ 1 ], positions[ 2 ] ), mat3( normals[ 0 ], normals[ 1 ], normals[ 2 ] ) );

	} )();

}

/**
 * Returns a context which feeds the surface of the merged object covering the current fragment into
 * the material graph: position and normal in local, world and view space, the model matrices, the
 * instance index and the first uv channel. The nodes of the material evaluate the merged object instead of the drawing mesh.
 * If a uv gradient is given, textures sampled with the first uv channel use it instead of the hardware
 * derivatives, which are invalid if neighbor fragments belong to other triangles. The same applies to
 * the tangent frame of normal maps without precomputed tangents. Other attributes of the geometry are
 * provided by the given attribute function. The surface only exists in the fragment stage, so the nodes
 * are overridden in the fragment stage and the varyings derived from them are evaluated there as well.
 *
 * @private
 * @param {Object} surface - The reconstructed surface.
 * @return {ContextNode} The context node.
 */
function createSurfaceContext( { localPosition, localNormal, worldPosition, worldNormal, uv, uvGradient = null, tangentFrame = null, matrixWorld, instance, attribute } ) {

	const viewPosition = cameraViewMatrix.mul( vec4( worldPosition, 1.0 ) ).xyz;

	const overrides = [
		[ materialInstanceIndex, instance ],
		[ positionLocal, localPosition ],
		[ positionWorld, worldPosition ],
		[ positionWorldDirection, normalize( matrixWorld.mul( vec4( localPosition, 0.0 ) ).xyz ) ],
		[ positionView, viewPosition ],
		[ positionViewDirection, viewPosition.negate().normalize() ],
		[ normalLocal, normalize( localNormal ) ],
		[ normalWorldGeometry, normalize( worldNormal ) ],
		[ normalViewGeometry, cameraViewMatrix.mul( vec4( worldNormal, 0.0 ) ).xyz.normalize() ],
		[ modelWorldMatrix, matrixWorld ],
		[ modelViewMatrix, cameraViewMatrix.mul( matrixWorld ) ],
		[ modelPosition, matrixWorld.mul( vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz ]
	];

	if ( tangentFrame !== null ) overrides.push( [ tangentViewFrame, tangentFrame[ 0 ] ], [ bitangentViewFrame, tangentFrame[ 1 ] ] );

	const surfaceAttribute = cacheAttributes( ( name ) => name === 'uv' ? uv : attribute( name ) );

	const getAttribute = ( name, builder ) => {

		// the position and the normal of the geometry are reconstructed per fragment, the vertex stage of the resolve draws its box

		if ( builder.shaderStage !== 'fragment' && ( name === 'position' || name === 'normal' ) ) return null;

		return surfaceAttribute( name, builder );

	};

	return overrideNodes( overrides, context( {
		getAttribute,
		getTextureGradient: uvGradient !== null ? () => uvGradient : null
	} ), 'fragment' );

}

/**
 * Creates the visibility buffers of a view, shared by all batches of a render list, and the compute
 * node clearing them. The instances of all batches share one index range, each batch owns a slice.
 *
 * @private
 * @param {number} width - The width of the view in pixels.
 * @param {number} height - The height of the view in pixels.
 * @param {boolean} atomic64 - Whether to update depth and payload together.
 * @return {Object} The view.
 */
function createView( width, height, atomic64 ) {

	const pixels = width * height;

	// the depth of the pixels, zero if not covered, and the payload of the triangles: the triangle in its cluster and the
	// work item of the cluster in the queues of the culling. only the payloads of the covered pixels are read

	const type = atomic64 ? 'uvec2' : 'uint';
	const size = atomic64 ? 2 : 1;
	const screenDepthAttribute = new StorageBufferAttribute( new Uint32Array( pixels * size ), size );
	const screenPayloadAttribute = atomic64 ? null : new StorageBufferAttribute( new Uint32Array( pixels ), 1 );

	const screenDepth = storage( screenDepthAttribute, type );

	const computeClear = Fn( () => {

		screenDepth.element( instanceIndex ).assign( atomic64 ? uvec2( 0 ) : uint( 0 ) );

	} )().compute( pixels, [ 256 ] ).setName( 'VisibilityBufferDrawingPipeline Clear' );

	return {
		width,
		height,
		atomic64,
		screenDepthAtomic: storage( screenDepthAttribute, type ).toAtomic(),
		screenDepthRead: storage( screenDepthAttribute, type ).toReadOnly(),
		screenPayload: atomic64 ? null : storage( screenPayloadAttribute, 'uint' ),
		screenPayloadRead: atomic64 ? null : storage( screenPayloadAttribute, 'uint' ).toReadOnly(),
		computeClear,
		dispose() {

			computeClear.dispose();
			screenDepthAttribute.dispose();
			if ( screenPayloadAttribute !== null ) screenPayloadAttribute.dispose();

		}
	};

}


/**
 * A batch drawing the visible clusters into a visibility buffer: a compute shader rasterizes the small
 * triangles in software and queues the large ones for the hardware rasterizer. A resolve draws the bounding
 * box of each object and shades the fragments whose visible triangle belongs to the object.
 *
 * @private
 * @augments MeshletBatch
 */
class VisibilityBufferBatch extends MeshletBatch {

	/**
	 * Creates the software rasterizer, the hardware path of the large triangles and the resolve.
	 *
	 * @param {Object} shared - The nodes and resources of the batch.
	 */
	setupDraw( shared ) {

		const {
			createAttribute, clusters, material, renderer, receiveShadow, debug,
			position, normal, vertexUv, hasAttribute, attribute, indexBuffer, instanceWorld, instanceMvp, objectWorld, instanceLocal, instanceData,
			workQueue, workQueueCountRead, maxWorkItems, projScreenMatrix, viewSize, farDepth
		} = shared;

		// the position node of the material is evaluated per corner of the triangles by the software rasterizer and by the
		// resolve. the world matrices of the culling approximate the deformation, the real ones are the matrices of the
		// objects. the instance index of the material is the index of the instance in its instanced mesh

		const deformed = this.deformed;
		const vertex = { position, normal, vertexUv, hasAttribute, attribute };
		const stride = this.instanceDataStride;

		const deformCorners = ( corners, instId ) => deformTriangle( material.positionNode, vertex, corners, instanceLocal.element( instId ), uint( instanceData.element( instId.mul( stride ) ).x ) );

		this.maxRasterSize = uniform( 8, 'int' );

		const maxRasterSize = this.maxRasterSize;

		// the work items of the batch start at its offset in the queues of the culling

		const queueOffset = this.rangeNodes.queueOffset;

		// visibility buffers shared by all batches of the view

		const { atomic64, screenDepthAtomic, screenDepthRead, screenPayload, screenPayloadRead } = this.view;

		const dispatchAttribute = createAttribute( new Uint32Array( 3 ), 3, IndirectStorageBufferAttribute );
		const dispatchBuffer = storage( dispatchAttribute, 'uint' );

		// the clusters with a triangle larger than the maximum raster size or crossing the near plane are drawn by the hardware
		// rasterizer: the counter followed by the work items of the clusters. they are work items of the batch, so the list has
		// the capacity of its queue, see relocate()

		this.hardwareCapacity = this.queueCapacity;

		const hardwareCapacity = this.hardwareCapacity;

		const hwClustersAttribute = createAttribute( new Uint32Array( 1 + hardwareCapacity ), 1 );
		const hwClustersAtomic = storage( hwClustersAttribute, 'uint' ).toAtomic();
		const hwClustersRead = storage( hwClustersAttribute, 'uint' ).toReadOnly();

		const hwDrawAttribute = createAttribute( new Uint32Array( 4 ), 4, IndirectStorageBufferAttribute );
		const hwDrawBuffer = storage( hwDrawAttribute, 'uint' );

		// indirect dispatch arguments, split into 2D if exceeding 65535 workgroups

		const computeDispatch = Fn( () => {

			const workgroups = min( workQueueCountRead.element( 0 ), maxWorkItems );
			const maxDimension = uint( 65535 );

			dispatchBuffer.element( 0 ).assign( min( workgroups, maxDimension ) );
			dispatchBuffer.element( 1 ).assign( workgroups.add( maxDimension ).sub( 1 ).div( maxDimension ) );
			dispatchBuffer.element( 2 ).assign( 1 );

		} )().compute( 1 ).setName( 'VisibilityBufferDrawingPipeline Dispatch' );

		// software rasterizer — one workgroup per cluster, one thread per triangle

		const computeRasterize = Fn( () => {

			const hardwareCluster = workgroupArray( 'uint', 1 ).toAtomic();

			const item = instanceIndex.div( MESHLET_SIZE );
			const triangle = instanceIndex.mod( MESHLET_SIZE );
			const workItem = workQueue.element( item );
			const instId = workItem.x;
			const lodTriangle = workItem.w.mul( MESHLET_SIZE ).add( triangle );
			const megaTriangleIndex = workItem.y.add( lodTriangle );
			const indexOffset = megaTriangleIndex.mul( 3 );

			// the work item of the cluster in the queues of the culling and the triangle in the cluster

			const payload = queueOffset.add( item ).mul( MESHLET_SIZE ).add( triangle );

			const corners = [ indexBuffer.element( indexOffset ), indexBuffer.element( indexOffset.add( 1 ) ), indexBuffer.element( indexOffset.add( 2 ) ) ];

			let p0, p1, p2;

			if ( deformed === true ) {

				const deformedPositions = deformCorners( corners, instId ).get( 'positions' );
				const mvp = projScreenMatrix.mul( objectWorld.element( instId ) ).toVar();

				p0 = mvp.mul( vec4( deformedPositions.element( 0 ), 1.0 ) );
				p1 = mvp.mul( vec4( deformedPositions.element( 1 ), 1.0 ) );
				p2 = mvp.mul( vec4( deformedPositions.element( 2 ), 1.0 ) );

			} else {

				const mvp = instanceMvp.element( instId );

				p0 = mvp.mul( vec4( position( corners[ 0 ] ), 1.0 ) );
				p1 = mvp.mul( vec4( position( corners[ 1 ] ), 1.0 ) );
				p2 = mvp.mul( vec4( position( corners[ 2 ] ), 1.0 ) );

			}

			// the triangle is rasterized in software ( 1 ), its cluster by the hardware rasterizer ( 2 ), or it isn't visible ( 0 )

			const mode = uint( 0 ).toVar();

			const ndc0 = vec3( 0 ).toVar();
			const ndc1 = vec3( 0 ).toVar();
			const ndc2 = vec3( 0 ).toVar();
			const v0 = ivec2( 0 ).toVar();
			const v1 = ivec2( 0 ).toVar();
			const v2 = ivec2( 0 ).toVar();
			const area = int( 0 ).toVar();
			const startX = int( 0 ).toVar();
			const endX = int( 0 ).toVar();
			const startY = int( 0 ).toVar();
			const endY = int( 0 ).toVar();

			const w = viewSize.x;
			const h = viewSize.y;

			If( item.lessThan( min( workQueueCountRead.element( 0 ), maxWorkItems ) ).and( lodTriangle.lessThan( workItem.z ) ), () => {

				// triangles crossing the near plane need clipping, so they go to the hardware rasterizer

				If( p0.w.greaterThan( 0.0 ).and( p1.w.greaterThan( 0.0 ) ).and( p2.w.greaterThan( 0.0 ) ), () => {

					// the depth is the distance to the far plane by the w of the clip position: the z of the clip position doesn't
					// separate distant surfaces, and neither do depths close to one

					ndc0.assign( vec3( p0.xy.div( p0.w ), farDepth.x.add( farDepth.y.div( p0.w ) ) ) );
					ndc1.assign( vec3( p1.xy.div( p1.w ), farDepth.x.add( farDepth.y.div( p1.w ) ) ) );
					ndc2.assign( vec3( p2.xy.div( p2.w ), farDepth.x.add( farDepth.y.div( p2.w ) ) ) );

					// back-face culling

					If( edgeFunction( ndc0, ndc1, ndc2 ).greaterThan( 0.0 ), () => {

						const ndcMinX = min( ndc0.x, min( ndc1.x, ndc2.x ) );
						const ndcMaxX = max( ndc0.x, max( ndc1.x, ndc2.x ) );
						const ndcMinY = min( ndc0.y, min( ndc1.y, ndc2.y ) );
						const ndcMaxY = max( ndc0.y, max( ndc1.y, ndc2.y ) );

						If( ndcMaxX.greaterThan( - 1.0 ).and( ndcMinX.lessThan( 1.0 ) ).and( ndcMaxY.greaterThan( - 1.0 ) ).and( ndcMinY.lessThan( 1.0 ) ), () => {

							const viewport = vec2( w, h );
							const s0 = ndc0.xy.add( 1.0 ).mul( 0.5 ).mul( viewport ).toVar();
							const s1 = ndc1.xy.add( 1.0 ).mul( 0.5 ).mul( viewport ).toVar();
							const s2 = ndc2.xy.add( 1.0 ).mul( 0.5 ).mul( viewport ).toVar();
							const sMin = min( s0, min( s1, s2 ) ).toVar();
							const sMax = max( s0, max( s1, s2 ) ).toVar();

							If( floor( max( vec2( 0.0 ), sMin ) ).lessThanEqual( floor( min( viewport.sub( 1.0 ), sMax ) ) ).all(), () => {

								// the size of the whole triangle, also off the screen: its edges are evaluated with integers

								const size = sMax.sub( sMin );

								If( max( size.x, size.y ).lessThanEqual( float( maxRasterSize ) ), () => {

									// the corners snap to the subpixels and the edges are evaluated with integers, like the hardware rasterizer:
									// the triangles sharing an edge cover each pixel once, also if one of them is drawn by the hardware

									const f0 = floor( s0.mul( SUBPIXEL_SCALE ).add( 0.5 ) ).toVar();
									const f1 = floor( s1.mul( SUBPIXEL_SCALE ).add( 0.5 ) ).toVar();
									const f2 = floor( s2.mul( SUBPIXEL_SCALE ).add( 0.5 ) ).toVar();

									v0.assign( ivec2( f0 ) );
									v1.assign( ivec2( f1 ) );
									v2.assign( ivec2( f2 ) );
									area.assign( edgeFunction( v0, v1, v2 ) );

									// the pixels whose centers are within the bounds of the triangle, none for most triangles smaller than a pixel

									const first = max( vec2( 0.0 ), ceil( min( f0, min( f1, f2 ) ).sub( SUBPIXEL_SCALE / 2 ).div( SUBPIXEL_SCALE ) ) );
									const last = min( viewport.sub( 1.0 ), floor( max( f0, max( f1, f2 ) ).sub( SUBPIXEL_SCALE / 2 ).div( SUBPIXEL_SCALE ) ) );

									startX.assign( int( first.x ) );
									startY.assign( int( first.y ) );
									endX.assign( int( last.x ) );
									endY.assign( int( last.y ) );

									If( area.greaterThan( 0 ).and( startX.lessThanEqual( endX ) ).and( startY.lessThanEqual( endY ) ), () => {

										mode.assign( 1 );

									} );

								} ).Else( () => {

									mode.assign( 2 );

								} );

							} );

						} );

					} );

				} ).ElseIf( p0.w.greaterThan( 0.0 ).or( p1.w.greaterThan( 0.0 ) ).or( p2.w.greaterThan( 0.0 ) ), () => {

					mode.assign( 2 );

				} );

			} );

			// a cluster with a large triangle is drawn by the hardware rasterizer entirely, its first thread adds it to the list

			If( mode.equal( 2 ), () => {

				atomicStore( hardwareCluster.element( 0 ), uint( 1 ) );

			} );

			workgroupBarrier();

			const hardware = atomicLoad( hardwareCluster.element( 0 ) ).notEqual( 0 );

			If( hardware.and( triangle.equal( 0 ) ), () => {

				const index = atomicAdd( hwClustersAtomic.element( 0 ), 1 );

				If( index.lessThan( hardwareCapacity ), () => {

					atomicStore( hwClustersAtomic.element( index.add( 1 ) ), item );

				} );

			} );

			const software = hardware.not().and( mode.equal( 1 ) ).toVar();
			const writtenMin = atomic64 ? null : ivec2( 65536 ).toVar();
			const writtenMax = atomic64 ? null : ivec2( - 1 ).toVar();

			const rasterize = ( phase ) => {

				If( software, () => {

					const stepX_w0 = v1.y.sub( v2.y ).mul( SUBPIXEL_SCALE ).toVar();
					const stepY_w0 = v2.x.sub( v1.x ).mul( SUBPIXEL_SCALE ).toVar();
					const stepX_w1 = v2.y.sub( v0.y ).mul( SUBPIXEL_SCALE ).toVar();
					const stepY_w1 = v0.x.sub( v2.x ).mul( SUBPIXEL_SCALE ).toVar();
					const stepX_w2 = v0.y.sub( v1.y ).mul( SUBPIXEL_SCALE ).toVar();
					const stepY_w2 = v1.x.sub( v0.x ).mul( SUBPIXEL_SCALE ).toVar();

					// top-left rule: a pixel center on an edge belongs to the triangle on the right of the edge or below it on
					// the screen, whose rows are flipped here

					const min0 = stepX_w0.greaterThan( 0 ).or( stepX_w0.equal( 0 ).and( stepY_w0.lessThan( 0 ) ) ).select( int( 0 ), int( 1 ) ).toVar();
					const min1 = stepX_w1.greaterThan( 0 ).or( stepX_w1.equal( 0 ).and( stepY_w1.lessThan( 0 ) ) ).select( int( 0 ), int( 1 ) ).toVar();
					const min2 = stepX_w2.greaterThan( 0 ).or( stepX_w2.equal( 0 ).and( stepY_w2.lessThan( 0 ) ) ).select( int( 0 ), int( 1 ) ).toVar();

					const pStart = ivec2( startX, startY ).mul( SUBPIXEL_SCALE ).add( SUBPIXEL_SCALE / 2 );

					const row_w0 = edgeFunction( v1, v2, pStart ).toVar();
					const row_w1 = edgeFunction( v2, v0, pStart ).toVar();
					const row_w2 = edgeFunction( v0, v1, pStart ).toVar();

					const invArea = float( 1.0 ).div( float( area ) ).toVar();
					const z0 = ndc0.z.mul( invArea ).toVar();
					const z1 = ndc1.z.mul( invArea ).toVar();
					const z2 = ndc2.z.mul( invArea ).toVar();

					Loop( { name: 'y', type: 'int', start: startY, end: endY, condition: '<=' }, ( { y } ) => {

						const w0 = row_w0.toVar();
						const w1 = row_w1.toVar();
						const w2 = row_w2.toVar();

						Loop( { name: 'x', type: 'int', start: startX, end: endX, condition: '<=' }, ( { x } ) => {

							If( w0.greaterThanEqual( min0 ).and( w1.greaterThanEqual( min1 ) ).and( w2.greaterThanEqual( min2 ) ), () => {

								// the bits of positive floats are ordered like their values, closer triangles have a larger depth

								const z = float( w0 ).mul( z0 ).add( float( w1 ).mul( z1 ) ).add( float( w2 ).mul( z2 ) ).toVar();
								const depth = floatBitsToUint( z );
								const pixelIndex = uint( y ).mul( uint( w ) ).add( uint( x ) );

								If( z.greaterThan( 0.0 ).and( z.lessThanEqual( 1.0 ) ), () => {

									// One unsigned maximum selects the largest depth (high word) and its full work item payload.

									if ( atomic64 ) {

										atomicStoreMax( screenDepthAtomic.element( pixelIndex ), uvec2( payload, depth ) );
										return;

									}

									// in the second visit, the maximum doesn't change the depth written in the first visit or by a closer
									// triangle, a faster atomic load

									const closest = atomicMax( screenDepthAtomic.element( pixelIndex ), depth ).toVar();

									If( phase.equal( 0 ), () => {

										If( closest.equal( 0 ), () => {

											screenPayload.element( pixelIndex ).assign( payload );

										} ).ElseIf( closest.lessThan( depth ), () => {

											writtenMin.assign( min( writtenMin, ivec2( x, y ) ) );
											writtenMax.assign( max( writtenMax, ivec2( x, y ) ) );

										} );

									} ).ElseIf( closest.equal( depth ), () => {

										screenPayload.element( pixelIndex ).assign( payload );

									} );

								} );

							} );

							w0.addAssign( stepX_w0 );
							w1.addAssign( stepX_w1 );
							w2.addAssign( stepX_w2 );

						} );

						row_w0.addAssign( stepY_w0 );
						row_w1.addAssign( stepY_w1 );
						row_w2.addAssign( stepY_w2 );

					} );

				} );

			};

			if ( atomic64 ) {

				rasterize( null );

			} else {

				// the depth test and the payload don't fit into one atomic word. a triangle which writes the depth of an empty pixel
				// writes its payload at once: a farther triangle can only write its payload after it if it wrote its depth before.
				// the other pixels whose depth the triangle has written are visited again when all triangles of the cluster have
				// written their depths, and the triangles which are still the closest write their payload. a closer triangle of
				// another cluster overwrites the payload after its own depth. the payload is only stored and not atomic: the
				// atomic functions lock the memory, also to load, and loads which aren't atomic can miss the stores of other threads

				Loop( { name: 'phase', type: 'int', start: 0, end: 2 }, ( { phase } ) => {

					rasterize( phase );

					workgroupBarrier();

					software.assign( software.and( writtenMax.x.greaterThanEqual( 0 ) ) );
					startX.assign( writtenMin.x );
					startY.assign( writtenMin.y );
					endX.assign( writtenMax.x );
					endY.assign( writtenMax.y );

				} );

			}

		} )().compute( dispatchAttribute ).setName( 'VisibilityBufferDrawingPipeline Rasterize' );

		// indirect draw arguments of the hardware clusters

		const computeHWArgs = Fn( () => {

			hwDrawBuffer.element( 0 ).assign( uint( MESHLET_SIZE * 3 ) );
			hwDrawBuffer.element( 1 ).assign( min( atomicExchange( hwClustersAtomic.element( 0 ), uint( 0 ) ), uint( hardwareCapacity ) ) );
			hwDrawBuffer.element( 2 ).assign( uint( 0 ) );
			hwDrawBuffer.element( 3 ).assign( uint( 0 ) );

		} )().compute( 1 ).setName( 'VisibilityBufferDrawingPipeline HW Args' );


		this.computeNodes.push( computeDispatch, computeRasterize, computeHWArgs );

		// hardware path — the clusters with large triangles, one draw instance per cluster like the draws of the base pipeline

		const hwWorkItem = workQueue.element( hwClustersRead.element( drawInstanceIndex.add( 1 ) ) );

		this.hwMesh = this.createPulledMesh( hwDrawAttribute, {
			instance: hwWorkItem.x,
			triangle: hwWorkItem.y.add( hwWorkItem.w.mul( MESHLET_SIZE ) ).add( vertexIndex.div( 3 ) ),
			corner: vertexIndex.mod( 3 )
		}, shared );

		// resolve — shades the visibility buffer through the material graph

		// the resolve draws the bounding box of each object, so every fragment is only shaded by the box of
		// the object visible in it — a fullscreen resolve would run the material for the whole screen per batch.
		// the back faces cover the object even if the camera is inside its box. the winding of the box is
		// reversed instead of using BackSide, which would negate the normals of the material.

		if ( _resolveGeometry === null ) {

			_resolveGeometry = new BoxGeometry();

			const index = _resolveGeometry.index;

			for ( let i = 0; i < index.count; i += 3 ) {

				const b = index.getX( i + 1 );

				index.setX( i + 1, index.getX( i + 2 ) );
				index.setX( i + 2, b );

			}

		}

		const vResolveInstance = varyingProperty( 'uint', 'vVisibilityBufferInstance' );

		// the boxes of many objects cost more vertices than the pixels of the screen, and deformations which can't be bounded
		// have no box: one fullscreen quad resolves the batch instead, see update(). the faces of the box at -z and +z cover
		// the screen, the winding culls one of them, the other faces have no area

		this.fullscreen = uniform( 0 );

		const fullscreen = this.fullscreen.greaterThan( 0 );
		const fullscreenPosition = vec4( positionGeometry.xy.mul( 4.0 ), 0.0, 1.0 );

		const boxMin = uniform( clusters.boundingBox.min.clone() );
		const boxSize = uniform( clusters.boundingBox.max.clone().sub( clusters.boundingBox.min ) );

		// the boxes of the objects not drawn in this projection, culled or replaced by their impostor, collapse

		const culled = this.culling.instanceRecordRead.element( this.rangeNodes.objectOffset.add( drawInstanceIndex ) ).y.bitAnd( LOD_MASK ).equal( CULLED );

		const resolveVertex = Fn( () => {

			vResolveInstance.assign( drawInstanceIndex );

			if ( deformed === true ) {

				// the box of the deformed positions: the world matrix of the culling approximates the deformation, the box
				// grows by the margin of the deformation. deformations which can't be bounded are resolved fullscreen

				const bounds = this.culling.instanceBounds.element( this.rangeNodes.dataOffset.add( drawInstanceIndex ) );
				const margin = bounds.x.div( bounds.w.abs() );
				const boxPosition = positionGeometry.add( 0.5 ).mul( boxSize.add( margin.mul( 2 ) ) ).add( boxMin.sub( margin ) );
				const clipPosition = cameraProjectionMatrix.mul( cameraViewMatrix ).mul( instanceWorld.element( drawInstanceIndex ) ).mul( vec4( boxPosition, 1.0 ) );

				return select( fullscreen, fullscreenPosition, select( culled, vec4( 0 ), clipPosition ) );

			}

			const boxPosition = positionGeometry.add( 0.5 ).mul( boxSize ).add( boxMin );

			return select( fullscreen, fullscreenPosition, select( culled, vec4( 0 ), cameraProjectionMatrix.mul( cameraViewMatrix ).mul( instanceWorld.element( drawInstanceIndex ) ).mul( vec4( boxPosition, 1.0 ) ) ) );

		} )();

		// the rasterizer addresses the screen bottom-up, screenCoordinate is top-down

		const flippedY = viewSize.y.sub( screenCoordinate.y );
		const pixelIndex = uint( flippedY ).mul( uint( viewSize.x ) ).add( uint( screenCoordinate.x ) );

		const pixel = screenDepthRead.element( pixelIndex );
		const payload = atomic64 ? pixel.x : screenPayloadRead.element( pixelIndex );

		// the work item of the cluster visible in the fragment, in the range of the batch if it belongs to the batch. the fullscreen
		// resolve shades the fragments of all objects of the batch, the box the fragments of its object

		const item = payload.div( MESHLET_SIZE ).sub( queueOffset );
		const workItem = workQueue.element( item );
		const ownedByBatch = item.lessThan( min( workQueueCountRead.element( 0 ), maxWorkItems ) );
		const instId = workItem.x;
		const ownedByBox = ownedByBatch.and( fullscreen.or( instId.equal( vResolveInstance ) ) );
		const megaTriangleIndex = workItem.y.add( workItem.w.mul( MESHLET_SIZE ) ).add( payload.mod( MESHLET_SIZE ) );

		// the index of the instance in its instanced mesh, like the instance index of the material in the regular draws

		const instanceIndexNode = shared.instanced === true ? uint( instanceData.element( instId.mul( stride ) ).x ) : uint( 0 );

		const i0 = indexBuffer.element( megaTriangleIndex.mul( 3 ) );
		const i1 = indexBuffer.element( megaTriangleIndex.mul( 3 ).add( 1 ) );
		const i2 = indexBuffer.element( megaTriangleIndex.mul( 3 ).add( 2 ) );

		let matrixWorld, l0, l1, l2, n0, n1, n2;

		if ( deformed === true ) {

			const deformedTriangle = deformCorners( [ i0, i1, i2 ], instId );
			const deformedPositions = deformedTriangle.get( 'positions' );
			const deformedNormals = deformedTriangle.get( 'normals' );

			matrixWorld = objectWorld.element( instId );

			l0 = deformedPositions.element( 0 );
			l1 = deformedPositions.element( 1 );
			l2 = deformedPositions.element( 2 );

			n0 = deformedNormals.element( 0 );
			n1 = deformedNormals.element( 1 );
			n2 = deformedNormals.element( 2 );

		} else {

			matrixWorld = instanceWorld.element( instId );

			l0 = position( i0 );
			l1 = position( i1 );
			l2 = position( i2 );

			n0 = normal( i0 );
			n1 = normal( i1 );
			n2 = normal( i2 );

		}

		const p0 = projScreenMatrix.mul( matrixWorld ).mul( vec4( l0, 1.0 ) );
		const p1 = projScreenMatrix.mul( matrixWorld ).mul( vec4( l1, 1.0 ) );
		const p2 = projScreenMatrix.mul( matrixWorld ).mul( vec4( l2, 1.0 ) );

		const screenScale = vec2( viewSize.x, viewSize.y );
		const s0 = p0.xy.div( p0.w ).add( 1.0 ).mul( 0.5 ).mul( screenScale );
		const s1 = p1.xy.div( p1.w ).add( 1.0 ).mul( 0.5 ).mul( screenScale );
		const s2 = p2.xy.div( p2.w ).add( 1.0 ).mul( 0.5 ).mul( screenScale );

		const p = vec2( screenCoordinate.x, flippedY );

		// perspective correct barycentrics from the edge functions weighted by the inverse clip w

		const e0 = edgeFunction( s1, s2, p );
		const e1 = edgeFunction( s2, s0, p );
		const e2 = edgeFunction( s0, s1, p );

		const q0 = float( 1.0 ).div( p0.w );
		const q1 = float( 1.0 ).div( p1.w );
		const q2 = float( 1.0 ).div( p2.w );

		const sum = e0.mul( q0 ).add( e1.mul( q1 ) ).add( e2.mul( q2 ) );
		const safeSum = sum.equal( 0.0 ).select( 1.0, sum );

		const interpolate = ( a0, a1, a2 ) => a0.mul( e0.mul( q0 ) ).add( a1.mul( e1.mul( q1 ) ) ).add( a2.mul( e2.mul( q2 ) ) ).div( safeSum );

		// analytic screen-space derivatives, neighbor fragments can belong to other triangles —
		// the derivatives of the edge functions along the screen x and y axes, with the same
		// orientation as the hardware derivatives

		const dx = ( a0, a1, a2, value ) => derivative( a0, a1, a2, value, s2.y.sub( s1.y ), s0.y.sub( s2.y ), s1.y.sub( s0.y ) );
		const dy = ( a0, a1, a2, value ) => derivative( a0, a1, a2, value, s1.x.sub( s2.x ), s2.x.sub( s0.x ), s0.x.sub( s1.x ) );

		const derivative = ( a0, a1, a2, value, d0, d1, d2 ) => d0.mul( q0 ).mul( a0.sub( value ) ).add( d1.mul( q1 ).mul( a1.sub( value ) ) ).add( d2.mul( q2 ).mul( a2.sub( value ) ) ).div( safeSum );

		const uv0 = vertexUv( i0 );
		const uv1 = vertexUv( i1 );
		const uv2 = vertexUv( i2 );

		const uv = interpolate( uv0, uv1, uv2 );
		const uvDx = dx( uv0, uv1, uv2, uv );
		const uvDy = dy( uv0, uv1, uv2, uv );

		const localPosition = interpolate( l0, l1, l2 );
		const localNormal = interpolate( n0, n1, n2 );
		const worldPosition = matrixWorld.mul( vec4( localPosition, 1.0 ) ).xyz;
		const worldNormal = matrixWorld.mul( vec4( localNormal, 0.0 ) ).xyz;

		// tangent frame of normal maps from the analytic derivatives, see TangentUtils

		const modelView = cameraViewMatrix.mul( matrixWorld );

		const v0 = modelView.mul( vec4( l0, 1.0 ) ).xyz;
		const v1 = modelView.mul( vec4( l1, 1.0 ) ).xyz;
		const v2 = modelView.mul( vec4( l2, 1.0 ) ).xyz;

		const viewPosition = interpolate( v0, v1, v2 );
		const viewNormal = cameraViewMatrix.mul( vec4( worldNormal, 0.0 ) ).xyz.normalize();

		const q1perp = dy( v0, v1, v2, viewPosition ).cross( viewNormal );
		const q0perp = viewNormal.cross( dx( v0, v1, v2, viewPosition ) );

		const tangent = q1perp.mul( uvDx.x ).add( q0perp.mul( uvDy.x ) );
		const bitangent = q1perp.mul( uvDx.y ).add( q0perp.mul( uvDy.y ) );

		const det = tangent.dot( tangent ).max( bitangent.dot( bitangent ) );
		const frameScale = det.equal( 0.0 ).select( 0.0, det.inverseSqrt() );

		// the distance to the far plane, zero means not covered

		const depth = atomic64 ? pixel.y : pixel;

		const createResolveMaterial = ( vertexNode, owned ) => {

			let resolveMaterial;

			if ( debug === true ) {

				resolveMaterial = createDebugMaterial( megaTriangleIndex.div( MESHLET_SIZE ), instId );

			} else {

				resolveMaterial = createDrawMaterial( material, renderer );
				resolveMaterial.positionNode = null;
				resolveMaterial.receivedShadowPositionNode = worldPosition;
				resolveMaterial.contextNode = createSurfaceContext( {
					localPosition,
					localNormal,
					worldPosition,
					worldNormal,
					uv,
					uvGradient: [ uvDx, uvDy ],
					tangentFrame: [ tangent.mul( frameScale ), bitangent.mul( frameScale ) ],
					matrixWorld,
					instance: instanceIndexNode,
					attribute: ( name ) => {

						// the position and the normal of the geometry, before the position node

						if ( name === 'position' ) return interpolate( position( i0 ), position( i1 ), position( i2 ) );
						if ( name === 'normal' ) return interpolate( normal( i0 ), normal( i1 ), normal( i2 ) );

						return hasAttribute( name ) ? interpolate( attribute( name, i0 ), attribute( name, i1 ), attribute( name, i2 ) ) : null;

					}
				} );

			}

			resolveMaterial.vertexNode = vertexNode;
			resolveMaterial.depthNode = float( 1.0 ).sub( uintBitsToFloat( depth ) );
			resolveMaterial.maskNode = depth.notEqual( uint( 0 ) ).and( owned );

			return resolveMaterial;

		};

		this.resolveMesh = new Mesh( _resolveGeometry, createResolveMaterial( resolveVertex, ownedByBox ) );
		this.resolveMesh.frustumCulled = false;
		this.resolveMesh.receiveShadow = receiveShadow;

		this.meshes.push( this.resolveMesh, this.hwMesh );

	}

	relocate() {

		// the list of the hardware clusters has the capacity of the queue when the batch was created, the batch is created
		// again for a larger queue or a much smaller one

		const queueCapacity = getQueueCapacity( this.capacity, this.maxPairChunks, this.queueBudget );

		if ( queueCapacity > this.hardwareCapacity || queueCapacity * 4 < this.hardwareCapacity ) return false;

		return super.relocate();

	}

	update( ...parameters ) {

		super.update( ...parameters );

		const pipeline = parameters[ 1 ];

		this.maxRasterSize.value = pipeline.maxRasterSize;

		// one box per object, or one fullscreen quad if the vertices of the boxes outnumber the pixels

		const fullscreen = ( this.unbounded !== null && this.unbounded.value > 0 ) || this.count * _resolveGeometry.index.count > this.view.width * this.view.height;

		this.fullscreen.value = fullscreen ? 1 : 0;
		this.resolveMesh.count = fullscreen ? 1 : this.count;

	}

}

/**
 * A meshlet drawing pipeline with a hybrid rasterizer. Like {@link MeshletDrawingPipeline}, compute shaders select the
 * level of detail and cull objects and clusters, but the visible clusters are rasterized into a visibility
 * buffer: small triangles in software by a compute shader, large triangles by the hardware rasterizer. A
 * resolve pass shades the visibility buffer with the material of the meshes: its node graph is evaluated on
 * the reconstructed surface (position, normal, model matrices and the attributes of the geometry) with
 * analytic derivatives, so custom nodes, lights, shadows and the environment work as usual and the meshes
 * depth test against other objects.
 *
 * The visibility buffer stores the visible cluster and the triangle in the cluster, so the geometries and the objects
 * of any size are drawn. Alpha-tested materials ( the software rasterizer doesn't evaluate the material ), double sided
 * materials and impostors are drawn by the hardware pipeline of {@link MeshletDrawingPipeline}. Objects drawn as impostors don't resolve their box. The resolve only writes the color, so render calls with MRT, like the
 * velocity of TRAA, draw all clusters with the hardware pipeline. The position node of the material is evaluated
 * per corner of the triangles by the software rasterizer and by the resolve.
 * With `renderer.reversedDepthBuffer` enabled, all clusters are drawn with the hardware pipeline.
 *
 * ```js
 * renderer.drawingPipeline = new VisibilityBufferDrawingPipeline();
 * ```
 *
 * This class is experimental and its interface might change.
 *
 * @augments MeshletDrawingPipeline
 */
class VisibilityBufferDrawingPipeline extends MeshletDrawingPipeline {

	/**
	 * Constructs a new visibility buffer drawing pipeline.
	 *
	 * @param {Object} [parameters] - The configuration parameter.
	 * @param {number} [parameters.lodThreshold=1] - The projected error in pixels below which a simpler level of detail is selected.
	 * @param {number} [parameters.lodTransition=0] - The fraction of `lodThreshold` over which adjacent levels of detail crossfade with a screen-door dither mask.
	 * Only the clusters drawn by the hardware rasterizer crossfade, the levels of the software rasterizer switch at once.
	 * @param {number} [parameters.transitionScreenRadius=0] - The radius in pixels below which the levels of detail of objects switch without a transition, `0` crossfades all objects.
	 * @param {number} [parameters.shadowLodThreshold=1] - The projected error in shadow map texels below which a simpler level of detail is selected for shadow casters.
	 * @param {number} [parameters.maxRasterSize=8] - The maximum screen-space size in pixels of triangles rasterized in software.
	 * @param {boolean} [parameters.debug=false] - Whether the clusters should be shown with a flat color each instead of the material.
	 * @param {boolean} [parameters.occlusionCulling=true] - Whether the clusters hidden by other clusters should be culled.
	 * @param {boolean} [parameters.atomic64=false] - Whether to store depth and payload with one atomic operation on supported devices.
	 * @param {boolean} [parameters.dag=false] - Whether the levels of detail of the geometries are a DAG of meshlet groups, so each region selects its own level.
	 */
	constructor( { lodThreshold, lodTransition, transitionScreenRadius, shadowLodThreshold, maxRasterSize = 8, debug, occlusionCulling, dag, atomic64 = false } = {} ) {

		super( { lodThreshold, lodTransition, transitionScreenRadius, shadowLodThreshold, debug, occlusionCulling, dag } );

		this._hardware = false;

		/**
		 * The maximum screen-space size in pixels of triangles rasterized in software.
		 * Larger triangles are drawn by the hardware rasterizer. The software rasterizer
		 * loops over the pixels of a triangle in one thread, so it only pays off for small
		 * triangles.
		 *
		 * @type {number}
		 * @default 8
		 */
		this.maxRasterSize = maxRasterSize;

		/**
		 * Whether new views use one atomic update for depth and payload. Falls back to separate buffers
		 * without the `atomic-vec2u-min-max` feature or if the combined buffer exceeds the binding limit.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.atomic64 = atomic64;

	}

	updateView( record, width, height ) {

		// shadow passes are drawn by the hardware rasterizer of the base pipeline

		if ( this._shadowPass === true ) return null;

		// the resolve only writes the color and the software rasterizer doesn't apply the deformation of the render call:
		// render calls with MRT or deformed positions draw all clusters with the hardware rasterizer
		// the software rasterizer's depth packing also assumes standard depth

		const hardware = this.renderer.reversedDepthBuffer === true || this.renderer.getMRT() !== null || this._boundsNode !== null;

		if ( record.view !== null && record.view.hardware !== hardware ) {

			record.view.dispose();
			record.view = null;

		}

		this._hardware = hardware;

		return super.updateView( record, width, height );

	}

	_isSupportedMaterial( material ) {

		// the software rasterizer doesn't discard fragments

		// the resolve doesn't write the MRT outputs of the material

		if ( material.isNodeMaterial === true && ( ( material.maskNode !== null && material.maskNode !== undefined ) || ( material.mrtNode !== null && material.mrtNode !== undefined ) ) ) return false;

		return super._isSupportedMaterial( material );

	}

	_canMergeLevels() {

		// the resolve shades a batch with one material, the levels of LOD objects are drawn as separate objects

		return false;

	}

	_usesDepthPrepass() {

		// the resolve shades every pixel once, the large triangles of the hardware path are drawn directly

		return false;

	}

	createView( width, height, occlusion ) {

		if ( this._hardware === true ) {

			const view = super.createView( width, height, occlusion );

			if ( view !== null ) view.hardware = true;

			return view;

		}

		const atomic64 = this.atomic64 === true && this.renderer.hasFeature( 'atomic-vec2u-min-max' ) && width * height * 8 <= this._getMaxBindingSize();
		const view = createView( width, height, atomic64 );
		view.hardware = false;
		const disposeBuffers = view.dispose;

		view.occlusion = occlusion === true ? createOcclusion( width, height ) : null;
		view.dispose = () => {

			disposeBuffers();

			if ( view.occlusion !== null ) view.occlusion.dispose();

		};

		return view;

	}

	/**
	 * The batches of the software rasterizer index the triangles of one geometry, each geometry has its own batches.
	 *
	 * @param {Object} clusters - The cluster data of the geometry.
	 * @return {Object} The key.
	 */
	_getBatchKey( clusters ) {

		return clusters;

	}

	_usesMvp( view ) {

		// the software rasterizer of the main view reads the view projections of the world matrices, shadow passes and
		// hardware views are drawn by the base pipeline

		return this._shadowPass === false && view !== null && view.hardware === false;

	}

	createBatch( entry, capacity, view, culling ) {

		// the instances of instanced meshes are drawn as objects, their world matrices are computed on the GPU. the resolve
		// doesn't read the instanced attributes of the geometry and the instance colors, these instanced meshes are drawn by the hardware rasterizer

		// the software rasterizer doesn't evaluate the alpha of alpha-tested materials

		// double sided materials have no back faces to cull, the resolve doesn't flip their normals

		if ( this._shadowPass === true || entry.clusters.isImpostor === true || ( entry.instanced === true && ( entry.clusters.instancedAttributes.length > 0 || entry.instanceColor === true ) ) ||
			entry.material.alphaTest > 0 || entry.material.side !== FrontSide || view === null || view.hardware === true ) return super.createBatch( entry, capacity, view, culling );

		const source = entry.source !== null ? entry.source.batch : null;

		return new VisibilityBufferBatch( entry.clusters, entry.material, entry.receiveShadow, capacity, this.renderer, culling, { debug: this.debug, view, instanced: entry.instanced, source, queueBudget: entry.queueBudget, maxChunks: entry.maxChunks, maxPairChunks: entry.maxPairChunks, pool: this._geometryPool, impostor: entry.impostor } );

	}

}

export { VisibilityBufferDrawingPipeline };
