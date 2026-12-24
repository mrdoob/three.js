import { StorageBufferAttribute } from 'three/webgpu';
import { Fn, If, invocationLocalIndex, countTrailingZeros, Loop, workgroupArray, subgroupSize, workgroupBarrier, workgroupId, uint, select, invocationSubgroupIndex, dot, uvec4, vec4, float, subgroupAdd, array, subgroupShuffle, subgroupInclusiveAdd, subgroupBroadcast, subgroupIndex, storage, int, ivec4 } from 'three/tsl';

const divRoundUp = ( size, part_size ) => {

	return Math.floor( ( size + part_size - 1 ) / part_size );

};

const intType = { type: 'int', vecType: 'ivec4', scalarNode: int, vectorNode: ivec4 };
const uintType = { type: 'uint', vecType: 'uvec4', scalarNode: uint, vectorNode: uvec4 };
const floatType = { type: 'float', vecType: 'vec4', scalarNode: float, vectorNode: vec4 };

const typeFromArray = new Map( [
	[ Int8Array, intType ],
	[ Int16Array, intType ],
	[ Int32Array, intType ],
	[ Uint8Array, uintType ],
	[ Uint16Array, uintType ],
	[ Uint32Array, uintType ],
	[ Float32Array, floatType ]
] );

/**
	* A reusable GPU Prefix Sum which runs the most optimal prefix sum algorithm for the target device.
	* By default, this class will run an inclusive prefix sum on the GPU. Currently, prefix sums are
	* limited to one-dimensional data buffers ('float', 'int', 'uint') and will run either a serial or a reduce/scan prefix
	* sum depending on the capabilities of the client device.
	*/
export class PrefixSum {

	/**
	 * @param {StorageBufferAttribute} inputAttribute - The data buffer to sum.
	 * @param {Object} [options={}] - Options that modify the behavior of the prefix sum.
	 * @param {StorageBufferAttribute} [options.outputAttribute] - The attribute the prefix sum is written into.
	 * Defaults to a new attribute matching the size and type of the input.
	 * @param {boolean} [options.isInclusive=true] - A flag determining whether to execute an exclusive prefix sum instead of the default inclusive prefix sum.
	 * @param {number} [options.workPerInvocation=4] - The number of vec4 elements read per invocation.
	 * @param {number} [options.workgroupSize=64] - The workgroup size of the compute shaders.
	 */
	constructor( inputAttribute, options = {} ) {

		const TypedArray = inputAttribute.array.constructor;
		this._internalOutputAttribute = options.outputAttribute === undefined;
		const outputAttribute = this._internalOutputAttribute
			? new StorageBufferAttribute( new inputAttribute.array.constructor( inputAttribute.array.length ), 1 )
			: options.outputAttribute;

		const typeInformation = typeFromArray.get( TypedArray );

		/**
		 * The type of each individual data element.
		 *
		 * @type {string}
		 */
		this.type = typeInformation.type;

		/**
		 * The corresponding vector type for the prefix sum's scalar type.
		 *
		 * @type {string}
		 */
		this.vecType = typeInformation.vecType;

		// Create corresponding nodes for the data types

		this._scalarNode = typeInformation.scalarNode;
		this._vectorNode = typeInformation.vectorNode;

		/**
		 * The size of the data.
		 *
		 * @type {number}
		 */
		this.count = inputAttribute.array.length;

		/**
		 * A flag designating whether the module will execute an exclusive or inclusive prefix sum.
		 *
		 * @type {number}
		 */
		this.isInclusive = options.isInclusive !== undefined ? options.isInclusive : true;

		/**
		 * The number of 4-dimensional vectors needed to fully represent the data in the data buffer.
		 *
		 * @type {number}
		 */
		this.vecCount = divRoundUp( this.count, 4 );

		/**
		 * The number of 4-dimensional vectors that will be read from global storage in each invocation of the reduction/downsweep step.
		 * Defaults to 4.
		 *
		 * @type {number}
		*/
		this.workPerInvocation = options.workPerInvocation ? options.workPerInvocation : 4;

		/**
		 * The number of unvectorized values to be read from the reduction buffer in each invocation of the spine/scan step.
		 * Derived from workPerInvocation and thus defaults to 16.
		 *
		 * @type {number}
		*/
		this.unvectorizedWorkPerInvocation = this.workPerInvocation * 4;

		/**
		 * The workgroup size of the compute shaders executed during the prefix sum.
		 * If no workgroupSize is defined, the workgroupSize defaults to the minimumn between the number of elements in the
		 * data buffer and 64.
		 *
		 * @type {number}
		*/
		this.workgroupSize = options.workgroupSize !== undefined ? options.workgroupSize : 64;

		/**
		 * The maximum number of elements that will be read by an individual workgroup in the reduction step.
		 * Calculated as the number of invocations in the workgroup by the work per invocation by VEC4_SIZE
		 *
		 * @type {number}
		*/
		this.partitionSize = this.workgroupSize * this.unvectorizedWorkPerInvocation;

		/**
		 * The number of workgroups needed to properly execute the reduction and downsweepsteps.
		 * Calculated as the number of partitions within the count of elements.
		 *
		 * @type {number}
		*/
		this.numWorkgroups = divRoundUp( this.count, this.partitionSize );

		/**
		 * The number of invocations dispatched in each step of the prefix sum.
		 *
		 * @type {number}
		*/
		this.dispatchSize = this.numWorkgroups * this.workgroupSize;

		/**
		 * A function that takes a renderer and either runs a prefix sum or uses the renderer
		 * information to determine which prefix sum to run.
		 *
		 * @type {function(Renderer):void}
		*/
		this.compute = this._computeInitial;

		const reductionAttribute = new StorageBufferAttribute( new TypedArray( this.numWorkgroups ), 1 );

		this._storageBuffers = {};
		this._computeFunctions = {};
		this._utilityNodes = {};

		this._createStorageBuffers( inputAttribute, outputAttribute, reductionAttribute );
		this._createUtilityNodes();
		this._createComputeFunctions();

	}

	_createStorageBuffers( inputAttribute, outputAttribute, reductionAttribute ) {

		const { type, vecType, vecCount, count } = this;

		this._storageBuffers.dataBuffer = storage( inputAttribute, vecType, vecCount ).setName( 'PrefixSumInputVec' );
		this._storageBuffers.unvectorizedDataBuffer = storage( inputAttribute, type, count ).setName( 'PrefixSumInput' );
		this._storageBuffers.outputBuffer = storage( outputAttribute, vecType, vecCount ).setName( 'PrefixSumOutputVec' );
		this._storageBuffers.unvectorizedOutputBuffer = storage( outputAttribute, type, count ).setName( 'PrefixSumOutput' );
		this._storageBuffers.reductionBuffer = storage( reductionAttribute, type, this.numWorkgroups ).setName( 'PrefixSumReduction' );

	}

	_createUtilityNodes() {

		this._utilityNodes.subgroupReductionArray = workgroupArray( this.type, Math.ceil( this.workgroupSize / 4 ) );
		this._utilityNodes.workgroupOffset = workgroupId.x.mul( uint( this.workgroupSize ).mul( this.workPerInvocation ) ).toVar( 'workgroupOffset' );
		this._utilityNodes.subgroupOffset = subgroupIndex.mul( subgroupSize ).mul( this.workPerInvocation ).toVar( 'subgroupOffset' );
		this._utilityNodes.unvectorizedSubgroupOffset = subgroupIndex.mul( subgroupSize ).mul( this.unvectorizedWorkPerInvocation ).toVar( 'unvectorizedSubgroupOffset' );
		this._utilityNodes.subgroupSizeLog = countTrailingZeros( subgroupSize ).toVar( 'subgroupSizeLog' );
		this._utilityNodes.spineSize = uint( this.workgroupSize ).shiftRight( this._utilityNodes.subgroupSizeLog ).toVar( 'spineSize' );
		this._utilityNodes.spineSizeLog = countTrailingZeros( this._utilityNodes.spineSize ).toVar( 'spineSizeLog' );
		this._utilityNodes.subgroupAlignedSize = this._getSubgroupAlignedSize();

	}

	_getSubgroupAlignedSize() {

		const { spineSizeLog, subgroupSizeLog } = this._utilityNodes;

		return uint( 1 ).shiftLeft(
			(
				spineSizeLog.add( subgroupSizeLog ).sub( 1 )
			).div(
				subgroupSizeLog
			).mul(
				subgroupSizeLog
			)
		).toVar( 'subgroupAlignedSize' );

	}

	_createComputeFunctions() {

		this._computeFunctions.reduceFn = this._getReduceFn();
		this._computeFunctions.spineScanShortFn = this._getSpineScanShortFn();
		this._computeFunctions.spineScanLongFn = this._getSpineScanLongFn();
		this._computeFunctions.downsweepFn = this._getDownsweepFn();
		this._computeFunctions.singleThreadPrefixFn = this._getSingleThreadPrefixFn();

	}

	_subgroupAlignedSizeBlock( subgroupAlignedSize, subgroupAllignedBlockCallback ) {

		Loop( { start: subgroupSize, end: subgroupAlignedSize, condition: '<=', name: 'j', type: 'uint', update: '<<= subgroupSizeLog' }, ( { j } ) => {

			subgroupAllignedBlockCallback( j );

		} );

	}

	_getSpineAlignedSize() {

		const { numWorkgroups, partitionSize } = this;

		const SPINE_PARTITION_SIZE = uint( partitionSize ).toVar( 'spinePartitionSize' );

		const spineAlignedSize = ( SPINE_PARTITION_SIZE.add( numWorkgroups ).sub( 1 ) ).toVar( 'spineAlignedSize' );
		spineAlignedSize.divAssign( SPINE_PARTITION_SIZE );
		spineAlignedSize.mulAssign( SPINE_PARTITION_SIZE );

		return spineAlignedSize;

	}

	_getSpineAlignedBlock( spineAlignedSize, spineAlignedBlockCallback ) {

		Loop( { start: 0, end: spineAlignedSize, condition: '<', name: 'j', type: 'uint', update: '+= spinePartitionSize' }, ( { j } ) => {

			spineAlignedBlockCallback( j );

		} );

	}

	_workPerInvocationLoop( callback ) {

		const { workPerInvocation } = this;

		Loop( { start: uint( 0 ), end: workPerInvocation, type: 'uint', condition: '<', name: 'currentSubgroupInBlock' }, ( { currentSubgroupInBlock } ) => {

			callback( currentSubgroupInBlock );

		} );

	}

	_workPerInvocationBlock( workgroupCallback, lastWorkgroupCallback ) {

		const { numWorkgroups } = this;

		If( workgroupId.x.lessThan( uint( numWorkgroups ).sub( 1 ) ), () => {

			this._workPerInvocationLoop( workgroupCallback );

		} );

		If( workgroupId.x.equal( uint( numWorkgroups ).sub( 1 ) ), () => {

			this._workPerInvocationLoop( lastWorkgroupCallback );

		} );

	}

	_getSingleThreadPrefixFn() {

		const { unvectorizedDataBuffer, unvectorizedOutputBuffer } = this._storageBuffers;
		const { count, isInclusive, _scalarNode } = this;

		return Fn( () => {

			const sum = _scalarNode( 0 ).toVar( 'sum' );

			Loop( { start: 0, end: count, type: 'uint', name: 'i', condition: '<' }, ( { i } ) => {

				const value = unvectorizedDataBuffer.element( i );

				if ( isInclusive ) {

					sum.addAssign( value );

				}

				unvectorizedOutputBuffer.element( i ).assign( sum );

				if ( ! isInclusive ) {

					sum.addAssign( value );

				}

			} );

		} )().compute( 1 ).setName( 'Prefix Sum / Single Thread' );

	}

	_getReduceFn() {

		const { reductionBuffer, dataBuffer } = this._storageBuffers;
		const { vecCount, _scalarNode, _vectorNode } = this;
		const { subgroupSizeLog, subgroupReductionArray, subgroupOffset, workgroupOffset, spineSize, subgroupAlignedSize } = this._utilityNodes;

		return Fn( () => {

			const threadSubgroupOffset = subgroupOffset.add( invocationSubgroupIndex ).toVar( 'threadSubgroupOffset' );
			const startThreadBase = threadSubgroupOffset.add( workgroupOffset ).toVar( 'startThreadBase' );
			const startThread = startThreadBase.toVar( 'startThread' );
			const subgroupReduction = _scalarNode( 0 );

			this._workPerInvocationBlock( () => {

				const val = dataBuffer.element( startThread );
				subgroupReduction.addAssign( dot( _vectorNode( 1 ), val ) );
				startThread.addAssign( subgroupSize );

			}, () => {

				const val = select( startThread.lessThan( uint( vecCount ) ), dataBuffer.element( startThread ), _vectorNode( 0 ) ).uniformFlow();
				subgroupReduction.addAssign( dot( val, _vectorNode( 1 ) ) );
				startThread.addAssign( subgroupSize );

			} );

			subgroupReduction.assign( subgroupAdd( subgroupReduction ) );

			If( invocationSubgroupIndex.equal( uint( 0 ) ), () => {

				subgroupReductionArray.element( subgroupIndex ).assign( subgroupReduction );

			} );

			workgroupBarrier();

			const offset = uint( 0 );

			this._subgroupAlignedSizeBlock( subgroupAlignedSize, () => {

				const subgroupIndex = ( ( invocationLocalIndex.add( 1 ) ).shiftLeft( offset ) ).sub( 1 );
				const isValidSubgroupIndex = subgroupIndex.lessThan( spineSize ).toVar( 'isValidSubgroupIndex' );

				const t = subgroupAdd(
					select(
						isValidSubgroupIndex,
						subgroupReductionArray.element( subgroupIndex ),
						_scalarNode( 0 )
					).uniformFlow()
				).toVar( 't' );

				If( isValidSubgroupIndex, () => {

					subgroupReductionArray.element( subgroupIndex ).assign( t );

				} );

				workgroupBarrier();

				offset.addAssign( subgroupSizeLog );

			} );

			If( invocationLocalIndex.equal( uint( 0 ) ), () => {

				const reducedWorkgroupSum = subgroupReductionArray.element( uint( spineSize ).sub( 1 ) );
				reductionBuffer.element( workgroupId.x ).assign( reducedWorkgroupSum );

			} );

		} )().compute( this.dispatchSize, [ this.workgroupSize ] ).setName( 'Prefix Sum / Reduce' );

	}

	_maskLowerBits( inputNode, maskNode ) {

		return ( inputNode.shiftRight( maskNode ) ).shiftLeft( maskNode );

	}

	_getSpineScanShortFn() {

		const { reductionBuffer } = this._storageBuffers;

		return Fn( () => {

			reductionBuffer.element( invocationSubgroupIndex ).assign( subgroupInclusiveAdd( reductionBuffer.element( invocationSubgroupIndex ) ) );

		} )().compute( this.numWorkgroups, [ this.numWorkgroups ] ).setName( 'Prefix Sum / Spine Scan Short' );

	}

	// Subgroup size agnostic scan of subgroup reduction
	_subgroupScanReductionBlock( getIndexOffsetFunction = null ) {

		const { subgroupReductionArray, subgroupSizeLog, spineSize, subgroupAlignedSize } = this._utilityNodes;
		const { _scalarNode } = this;

		workgroupBarrier();


		const offset0 = uint( 0 ).toVar();
		const offset1 = uint( 0 ).toVar();

		this._subgroupAlignedSizeBlock( subgroupAlignedSize, ( j ) => {

			const isValidSubgroupIndex = j.notEqual( subgroupSize );
			const indexOffset = getIndexOffsetFunction ? getIndexOffsetFunction( isValidSubgroupIndex ) : offset0;

			const i0 = (
				( invocationLocalIndex.add( offset0 ) ).shiftLeft( offset1 )
			).sub( indexOffset );

			const pred0 = i0.lessThan( spineSize );

			const t0 = subgroupInclusiveAdd(
				select( pred0, subgroupReductionArray.element( i0 ), _scalarNode( 0 ) ).uniformFlow()
			).toVar();

			If( pred0, () => {

				subgroupReductionArray.element( i0 ).assign( t0 );

			} );

			workgroupBarrier();

			If( isValidSubgroupIndex, () => {

				const rShift = j.shiftRight( subgroupSizeLog );
				const i1 = invocationLocalIndex.add( rShift );
				If( ( i1.bitAnd( j.sub( 1 ) ) ).greaterThanEqual( rShift ), () => {

					const pred1 = i1.lessThan( spineSize );
					const t1 = select(
						pred1,
						subgroupReductionArray.element( this._maskLowerBits( i1, offset1 ).sub( 1 ) ),
						_scalarNode( 0 )
					).uniformFlow();

					If(
						pred1.and(
							( i1.add( 1 ) ).bitAnd( rShift.sub( 1 ) ).notEqual( uint( 0 ) ) )
						, () => {

							subgroupReductionArray.element( i1 ).addAssign( t1 );

						}
					);

				} );

			} ).Else( () => {

				offset0.addAssign( 1 );

			} );

			offset1.addAssign( subgroupSizeLog );

		} );

		workgroupBarrier();

	}

	_getSpineScanLongFn() {

		const { reductionBuffer } = this._storageBuffers;
		const { subgroupReductionArray, unvectorizedSubgroupOffset, spineSize } = this._utilityNodes;
		const { unvectorizedWorkPerInvocation, _scalarNode } = this;

		return Fn( () => {

			const spineAlignedSize = this._getSpineAlignedSize();

			const t_scan = array( this.type, 16 ).toVar();
			const previousReduction = _scalarNode( 0 ).toVar( 'previousReduction' );
			const s_offset = unvectorizedSubgroupOffset.add( invocationSubgroupIndex ).toVar( 's_offset' );

			this._getSpineAlignedBlock( spineAlignedSize, ( devOffset ) => {

				const reducedWorkgroupIndex = s_offset.add( devOffset );

				Loop( { start: uint( 0 ), end: uint( unvectorizedWorkPerInvocation ), type: 'uint', condition: '<', name: 'k' }, ( { k } ) => {

					If( reducedWorkgroupIndex.lessThan( this.numWorkgroups ), () => {

						t_scan.element( k ).assign( reductionBuffer.element( reducedWorkgroupIndex ) );

					} );

					reducedWorkgroupIndex.addAssign( subgroupSize );

				} );

				const prev = _scalarNode( 0 ).toVar( 'prev' );
				Loop( { start: uint( 0 ), end: uint( unvectorizedWorkPerInvocation ), type: 'uint', condition: '<', update: '+= 1u', name: 'k' }, ( { k } ) => {

					const tScanElement = t_scan.element( k );

					tScanElement.assign( subgroupInclusiveAdd( tScanElement ).add( prev ) );
					prev.assign( subgroupShuffle( tScanElement, subgroupSize.sub( 1 ) ) );

				} );

				If( invocationSubgroupIndex.equal( subgroupSize.sub( 1 ) ), () => {

					subgroupReductionArray.element( subgroupIndex ).assign( prev );

				} );

				this._subgroupScanReductionBlock(
					( isValidSubgroupIndex ) => select( isValidSubgroupIndex, uint( 1 ), uint( 0 ) ).uniformFlow(),
				);

				const lastSubgroupReduction = select(
					subgroupIndex.notEqual( 0 ),
					subgroupReductionArray.element( subgroupIndex.sub( 1 ) ),
					_scalarNode( 0 )
				).uniformFlow();

				const newPrev = lastSubgroupReduction.add( previousReduction );
				const i = s_offset.add( devOffset );

				Loop( { start: uint( 0 ), end: uint( unvectorizedWorkPerInvocation ), type: 'uint', condition: '<', name: 'k' }, ( { k } ) => {

					If( i.lessThan( this.numWorkgroups ), () => {

						reductionBuffer.element( i ).assign( t_scan.element( k ).add( newPrev ) );

					} );

					i.addAssign( subgroupSize );


				} );

				// Carry the total of this spine block into the next one. The last valid entry of the
				// scanned subgroup reductions is at spineSize - 1 (wg_reduce[ local_spine_size - 1u ] in rts.wgsl).
				previousReduction.addAssign( subgroupBroadcast( subgroupReductionArray.element( spineSize.sub( 1 ) ), uint( 0 ) ) );
				workgroupBarrier();

			} );

		} )().compute( this.numWorkgroups, [ this.workgroupSize ] ).setName( 'Prefix Sum / Spine Scan Long' );

	}

	_getDownsweepFn() {

		const { dataBuffer, reductionBuffer, unvectorizedOutputBuffer } = this._storageBuffers;
		const { subgroupOffset, workgroupOffset, subgroupReductionArray } = this._utilityNodes;
		const { workPerInvocation, vecCount, isInclusive, _scalarNode, _vectorNode } = this;

		const outputIndexOffset = isInclusive ? 0 : 1;

		return Fn( () => {

			const threadSubgroupOffset = subgroupOffset.add( invocationSubgroupIndex );
			const startThreadBase = threadSubgroupOffset.add( workgroupOffset );
			const startThread = startThreadBase.toVar();
			const vec4FilledWithZeroArray = [];

			for ( let i = 0; i < workPerInvocation; i ++ ) {

				vec4FilledWithZeroArray.push( _vectorNode( 0 ) );

			}

			const tScan = array( vec4FilledWithZeroArray ).toVar();

			const getVectorData = ( currentSubgroupInBlock ) => {

				const scanIn = dataBuffer.element( startThread );
				const currentTScanElement = tScan.element( currentSubgroupInBlock );

				currentTScanElement.assign( scanIn );
				currentTScanElement.y.addAssign( currentTScanElement.x );
				currentTScanElement.z.addAssign( currentTScanElement.y );
				currentTScanElement.w.addAssign( currentTScanElement.z );

				startThread.addAssign( subgroupSize );

			};

			this._workPerInvocationBlock( ( currentSubgroupInBlock ) => {

				getVectorData( currentSubgroupInBlock );

			}, ( currentSubgroupInBlock ) => {

				If( startThread.lessThan( uint( vecCount ) ), () => {

					getVectorData( currentSubgroupInBlock );

				} );

			} );

			const prev = _scalarNode( 0 ).toVar();
			const laneMask = subgroupSize.sub( 1 ).toVar( 'laneMask' );
			const clockwiseShift = ( invocationSubgroupIndex.add( laneMask ) ).bitAnd( laneMask ).toVar( 'clockwiseShift' );

			this._workPerInvocationLoop( ( currentSubgroupInBlock ) => {

				// previous greatest accumulated value
				const prevAccGreatestValue = subgroupShuffle(
					subgroupInclusiveAdd( tScan.element( currentSubgroupInBlock ).w ),
					clockwiseShift
				).toVar( 'prevAccGreatestValue' );

				const isNotInvocationSubgroupIndex0 = invocationSubgroupIndex.notEqual( uint( 0 ) );
				const addEle = prev.add( select( isNotInvocationSubgroupIndex0, prevAccGreatestValue, _vectorNode( 0 ) ).uniformFlow() );

				tScan.element( currentSubgroupInBlock ).addAssign( addEle );
				prev.addAssign( subgroupBroadcast( prevAccGreatestValue, uint( 0 ) ) );

			} );

			If( invocationSubgroupIndex.equal( uint( 0 ) ), () => {

				subgroupReductionArray.element( subgroupIndex ).assign( prev );

			} );

			this._subgroupScanReductionBlock();

			const spineScanWorkgroupReduction = select(
				workgroupId.x.notEqual( uint( 0 ) ),
				reductionBuffer.element( workgroupId.x.sub( 1 ) ),
				_scalarNode( 0 )
			).uniformFlow();

			const downsweepSubgroupReduction = select(
				subgroupIndex.notEqual( 0 ),
				subgroupReductionArray.element( subgroupIndex.sub( 1 ) ),
				_scalarNode( 0 )
			).uniformFlow();

			prev.assign( spineScanWorkgroupReduction.add( downsweepSubgroupReduction ) );
			startThread.assign( startThreadBase );

			const writeSweepValue = ( currentSubgroupInBlock ) => {

				const outputIndex = startThread.mul( 4 ).add( uint( outputIndexOffset ) ).toVar();
				const outputValueToWrite = tScan.element( currentSubgroupInBlock ).add( prev ).toVar();

				// i.e If the sort is exclusive
				if ( outputIndexOffset > 0 ) {

					unvectorizedOutputBuffer.element( outputIndex ).assign( outputValueToWrite.x );
					unvectorizedOutputBuffer.element( outputIndex.add( 1 ) ).assign( outputValueToWrite.y );
					unvectorizedOutputBuffer.element( outputIndex.add( 2 ) ).assign( outputValueToWrite.z );

					// Ensure out of bounds write doesn't happen on last invocation
					// We can be sure that this only happens on the last invocation
					// since the write indices are determined by the startThread,
					// whose value only ever reaches the end on last workgroup -> last subgroup -> last invoke of subgroup
					If( outputIndex.lessThan( this.count - 1 ), () => {

						unvectorizedOutputBuffer.element( outputIndex.add( 3 ) ).assign( outputValueToWrite.w );

					} );


				} else {

					// No need to worry about overwrites for inclusive
					unvectorizedOutputBuffer.element( outputIndex ).assign( outputValueToWrite.x );
					unvectorizedOutputBuffer.element( outputIndex.add( 1 ) ).assign( outputValueToWrite.y );
					unvectorizedOutputBuffer.element( outputIndex.add( 2 ) ).assign( outputValueToWrite.z );
					unvectorizedOutputBuffer.element( outputIndex.add( 3 ) ).assign( outputValueToWrite.w );

				}

				startThread.addAssign( subgroupSize );

			};

			this._workPerInvocationBlock( writeSweepValue, ( currentSubgroupInBlock ) => {

				If( startThread.lessThan( uint( vecCount ) ), () => {

					writeSweepValue( currentSubgroupInBlock );

				} );

			} );

			// If there is an output offset, append additional code to the downsweep
			// shader ensuring invocation 0 zeros out all data in the range [0-outputIndexOffset]
			if ( outputIndexOffset > 0 ) {

				workgroupBarrier();

				If( workgroupId.x.equal( uint( 0 ) ).and( invocationLocalIndex.equal( uint( 0 ) ) ), () => {

					Loop( { start: 0, end: outputIndexOffset, type: 'uint', condition: '<', name: 'x' }, ( { x } ) => {

						unvectorizedOutputBuffer.element( x ).assign( _scalarNode( 0 ) );

					} );

				} );

			}

		} )().compute( this.dispatchSize, [ this.workgroupSize ] ).setName( 'Prefix Sum / Downsweep' );

	}

	_handleSubgroupInfo( renderer ) {

		const device = renderer.backend.device;
		if ( ! device || ! device.adapterInfo || ! device.adapterInfo.subgroupMinSize ) {

			return false;

		}

		this._computeFunctions.spineScanFn = this.numWorkgroups <= device.adapterInfo.subgroupMinSize
			? this._computeFunctions.spineScanShortFn
			: this._computeFunctions.spineScanLongFn;

		return true;

	}

	_computeInitial( renderer ) {

		if ( renderer.hasFeature( 'subgroups' ) ) {

			const hasParsedSubgroupInfo = this._handleSubgroupInfo( renderer );
			if ( hasParsedSubgroupInfo ) {

				this._computeWithSubgroups( renderer );
				this.compute = this._computeWithSubgroups;
				return;

			}

		}

		this._computeWithSingleInvocation( renderer );
		this.compute = this._computeWithSingleInvocation;

	}

	_computeWithSingleInvocation( renderer ) {

		renderer.compute( this._computeFunctions.singleThreadPrefixFn );

	}

	_computeWithSubgroups( renderer ) {

		renderer.compute( [
			this._computeFunctions.reduceFn,
			this._computeFunctions.spineScanFn,
			this._computeFunctions.downsweepFn
		] );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance.
	 */
	dispose() {

		const { reductionBuffer, outputBuffer } = this._storageBuffers;
		const { reduceFn, spineScanShortFn, spineScanLongFn, downsweepFn, singleThreadPrefixFn } = this._computeFunctions;

		reductionBuffer.dispose();
		if ( this._internalOutputAttribute ) outputBuffer.value.dispose();

		reduceFn.dispose();
		spineScanShortFn.dispose();
		spineScanLongFn.dispose();
		downsweepFn.dispose();
		singleThreadPrefixFn.dispose();

	}

}
