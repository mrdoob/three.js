import { StorageBufferAttribute, DynamicDrawUsage } from 'three/webgpu';
import { Fn, atomicAdd, atomicStore, instanceIndex, storage, uint } from 'three/tsl';
import { PrefixSum } from './PrefixSum.js';

/**
 * A reusable GPU counting sort.
 *
 * This computes a stable-ish permutation of the integers `[0, count)` that orders them by an
 * arbitrary, user supplied `uint` key ("bin") in the range `[0, binCount)`. It is a good fit for
 * approximate ordering of large element counts (hundreds of thousands to millions) where an exact
 * comparison sort such as a bitonic sort (see {@link BitonicSort}) would be too slow: a counting
 * sort only requires a fixed number of passes (reset, histogram, prefix sum, scatter) regardless of
 * `count`, at the cost of only being accurate to the resolution of `binCount` - elements that land
 * in the same bin end up in an unspecified relative order.
 *
 * This class does not compute the sort key itself. Instead, a TSL function is supplied via
 * {@link CountingSort#setBinNode} that maps the current `instanceIndex` to a bin, and an equivalent
 * plain JavaScript function can be supplied to {@link CountingSort#computeCPU} for platforms without
 * compute shader support (e.g. the WebGL backend of {@link WebGPURenderer}).
 *
 * ```js
 * const sort = new CountingSort( count, { binCount: 4096 } );
 * sort.setBinNode( () => {
 *
 * 	// return a `Node<uint>` bin index for `instanceIndex`, e.g. derived from a depth value.
 *
 * } );
 *
 * sort.compute( renderer );
 *
 * // `sort.orderRead` now holds a storage buffer of `count` indices, ordered by bin.
 * ```
 *
 * @three_import import { CountingSort } from 'three/addons/gpgpu/CountingSort.js';
 */
class CountingSort {

	/**
	 * Constructs a new counting sort.
	 *
	 * @param {number} count - The number of elements to sort.
	 * @param {Object} [options={}] - Options that modify the counting sort.
	 * @param {number} [options.binCount=4096] - The number of bins/buckets the sort key is quantized into. Larger values improve sort accuracy at the cost of a longer (but still single-pass) prefix sum.
	 * @param {number} [options.workgroupSize=256] - The workgroup size of the compute shaders executed during the sort.
	 */
	constructor( count, { binCount = 4096, workgroupSize = 256 } = {} ) {

		this._count = 0;

		/**
		 * The number of bins/buckets the sort key is quantized into.
		 *
		 * @type {number}
		 */
		this.binCount = binCount;

		/**
		 * The workgroup size of the compute shaders executed during the sort.
		 *
		 * @type {number}
		 */
		this.workgroupSize = workgroupSize;

		this._capacity = 0;

		// The prefix sum accesses the bins as vec4s, so their number is rounded up to a multiple of 4.
		const paddedBinCount = Math.ceil( binCount / 4 ) * 4;
		const histogramAttribute = new StorageBufferAttribute( new Uint32Array( paddedBinCount ), 1, Uint32Array );
		const offsetAttribute = new StorageBufferAttribute( new Uint32Array( paddedBinCount ), 1, Uint32Array );

		/**
		 * An atomic storage node used to accumulate the per-bin histogram.
		 *
		 * @type {StorageBufferNode}
		 */
		this.histogramAtomic = storage( histogramAttribute, 'uint' ).toAtomic();

		/**
		 * An atomic storage node used both for the exclusive prefix sum of the histogram and, during
		 * the scatter pass, as a per-bin write cursor.
		 *
		 * @type {StorageBufferNode}
		 */
		this.offsetAtomic = storage( offsetAttribute, 'uint' ).toAtomic();

		/**
		 * The prefix sum turning the histogram into the per-bin write offsets. It is handed the raw
		 * attributes rather than the atomic storage nodes above so that it can build its own vectorized
		 * view of them.
		 *
		 * @private
		 * @type {PrefixSum}
		 */
		this._prefixSum = new PrefixSum( histogramAttribute, {
			outputAttribute: offsetAttribute,
			isInclusive: false,
			workgroupSize
		} );

		// order/bin buffers are sized by `count` - built once against 1-element
		// placeholders and resized in place by `_resizeOrderBuffers` as `count` changes.
		this.orderAttribute = new StorageBufferAttribute( new Uint32Array( 1 ), 1, Uint32Array );
		this._binAttribute = new StorageBufferAttribute( new Uint32Array( 1 ), 1, Uint32Array );

		/**
		 * A read-only storage node for the sorted order buffer.
		 *
		 * @type {StorageBufferNode}
		 */
		this.orderRead = storage( this.orderAttribute, 'uint' ).toReadOnly();

		/**
		 * A writable storage node for the sorted order buffer.
		 *
		 * @type {StorageBufferNode}
		 */
		this.orderWrite = storage( this.orderAttribute, 'uint' );

		/**
		 * A read-only storage node holding each element's bin, computed during the histogram pass.
		 *
		 * @type {StorageBufferNode}
		 */
		this.binRead = storage( this._binAttribute, 'uint' ).toReadOnly();

		/**
		 * A writable storage node holding each element's bin.
		 *
		 * @type {StorageBufferNode}
		 */
		this.binWrite = storage( this._binAttribute, 'uint' );

		this._webGLBuffersEnabled = false;

		this._cpuBins = new Uint32Array( 0 );
		this._cpuCounts = new Uint32Array( binCount );
		this._cpuOffsets = new Uint32Array( binCount );

		this._resetNode = null;
		this._histogramNode = null;
		this._scatterNode = null;

		this.count = count;

	}

	/**
	 * The number of elements to sort. Assigning a value different from what the order/bin
	 * buffers currently hold resizes them in place, to exactly fit the new value (see
	 * `_resizeOrderBuffers`), and updates the dispatch bounds of the compute kernels set up
	 * by {@link CountingSort#setBinNode}, if any - unlike constructing a new
	 * {@link CountingSort}, this never rebuilds those kernels.
	 *
	 * @type {number}
	 */
	get count() {

		return this._count;

	}

	set count( value ) {

		const capacity = Math.max( 1, value );

		if ( capacity !== this._capacity ) {

			this._resizeOrderBuffers( capacity );

		}

		this._count = value;

		if ( this._histogramNode !== null ) {

			this._histogramNode.count = value;
			this._scatterNode.count = value;

		}

	}

	// Reallocates the order/bin buffers to exactly fit `capacity` elements and repoints
	// `orderRead`/`orderWrite`/`binRead`/`binWrite` at them, without touching the
	// histogram/offset buffers (sized by `binCount`, which never changes) or any
	// compute kernel.
	_resizeOrderBuffers( capacity ) {

		const oldOrderAttribute = this.orderAttribute;
		const oldBinAttribute = this._binAttribute;

		const orderData = new Uint32Array( capacity );
		for ( let i = 0; i < capacity; i ++ ) orderData[ i ] = i;

		this.orderAttribute = new StorageBufferAttribute( orderData, 1, Uint32Array );
		this._binAttribute = new StorageBufferAttribute( new Uint32Array( capacity ), 1, Uint32Array );

		if ( this._webGLBuffersEnabled === true ) this.orderAttribute.setUsage( DynamicDrawUsage );

		this.orderRead.value = this.orderAttribute;
		this.orderWrite.value = this.orderAttribute;
		this.binRead.value = this._binAttribute;
		this.binWrite.value = this._binAttribute;

		this._cpuBins = new Uint32Array( capacity );
		this._capacity = capacity;

		oldOrderAttribute.dispose();
		oldBinAttribute.dispose();

	}

	/**
	 * Sets the TSL function used to compute the bin of the element currently referenced by
	 * `instanceIndex`, and (re)builds the compute nodes used by {@link CountingSort#compute}.
	 *
	 * @param {Function} binNode - A parameterless function returning a `Node<uint>` in `[0, binCount)`.
	 */
	setBinNode( binNode ) {

		const { binCount, workgroupSize, count } = this;

		this._resetNode = Fn( () => {

			atomicStore( this.histogramAtomic.element( instanceIndex ), uint( 0 ) );
			atomicStore( this.offsetAtomic.element( instanceIndex ), uint( 0 ) );

		} )().compute( binCount, [ workgroupSize ] ).setName( 'Counting Sort / Reset' );

		this._histogramNode = Fn( () => {

			const bin = binNode().toVar( 'bin' );

			this.binWrite.element( instanceIndex ).assign( bin );
			atomicAdd( this.histogramAtomic.element( bin ), uint( 1 ) );

		} )().compute( count, [ workgroupSize ] ).setName( 'Counting Sort / Histogram' );

		this._scatterNode = Fn( () => {

			const bin = this.binRead.element( instanceIndex ).toVar( 'bin' );
			const targetIndex = atomicAdd( this.offsetAtomic.element( bin ), uint( 1 ) ).toVar( 'targetIndex' );

			this.orderWrite.element( targetIndex ).assign( instanceIndex );

		} )().compute( count, [ workgroupSize ] ).setName( 'Counting Sort / Scatter' );

	}

	/**
	 * Executes a complete counting sort on the GPU, updating {@link CountingSort#orderRead}.
	 *
	 * @param {Renderer} renderer - The current scene's renderer.
	 */
	compute( renderer ) {

		renderer.compute( this._resetNode );
		renderer.compute( this._histogramNode );
		this._prefixSum.compute( renderer );
		renderer.compute( this._scatterNode );

	}

	/**
	 * Executes a complete counting sort on the CPU, updating {@link CountingSort#orderAttribute}.
	 * Intended as a fallback for backends without compute shader support.
	 *
	 * @param {Function} binFn - A function taking an element index and returning its bin (a plain number in `[0, binCount)`).
	 */
	computeCPU( binFn ) {

		const { count, binCount } = this;
		const order = this.orderAttribute.array;
		const bins = this._cpuBins;
		const counts = this._cpuCounts;
		const offsets = this._cpuOffsets;

		counts.fill( 0 );

		for ( let i = 0; i < count; i ++ ) {

			const bin = binFn( i );

			bins[ i ] = bin;
			counts[ bin ] ++;

		}

		let sum = 0;

		for ( let i = 0; i < binCount; i ++ ) {

			offsets[ i ] = sum;
			sum += counts[ i ];

		}

		for ( let i = 0; i < count; i ++ ) {

			order[ offsets[ bins[ i ] ] ++ ] = i;

		}

		this.orderAttribute.needsUpdate = true;

	}

	/**
	 * Enables the WebGL-specific storage buffer path (PBO + dynamic draw usage) for the order buffer.
	 * Only needed when {@link CountingSort#computeCPU} is used with the WebGL backend of {@link WebGPURenderer}.
	 */
	enableWebGLBuffers() {

		if ( this._webGLBuffersEnabled === true ) return;

		this.orderAttribute.setUsage( DynamicDrawUsage );
		this.orderRead.setPBO( true );

		this._webGLBuffersEnabled = true;

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever this instance is no longer used in your app. To change the number
	 * of elements to sort, assign {@link CountingSort#count} instead.
	 */
	dispose() {

		this.orderAttribute.dispose();
		this._binAttribute.dispose();
		this.histogramAtomic.value.dispose();
		this.offsetAtomic.value.dispose();

		this._prefixSum.dispose();

		if ( this._resetNode !== null ) this._resetNode.dispose();
		if ( this._histogramNode !== null ) this._histogramNode.dispose();
		if ( this._scatterNode !== null ) this._scatterNode.dispose();

	}

}

export { CountingSort };
