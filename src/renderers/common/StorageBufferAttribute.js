import { BufferAttribute } from '../../core/BufferAttribute.js';

/**
 * This special type of buffer attribute is intended for compute shaders.
 * In earlier three.js versions it was only possible to update attribute data
 * on the CPU via JavaScript and then upload the data to the GPU. With the
 * new material system and renderer it is now possible to use compute shaders
 * to compute the data for an attribute more efficiently on the GPU.
 *
 * The idea is to create an instance of this class and provide it as an input
 * to {@link StorageBufferNode}.
 *
 * Note: This type of buffer attribute can only be used with `WebGPURenderer`.
 *
 * @augments BufferAttribute
 */
class StorageBufferAttribute extends BufferAttribute {

	/**
	 * Constructs a new storage buffer attribute.
	 *
	 * @param {number|TypedArray} count - The item count. It is also valid to pass a typed array as an argument.
	 * `typeClass` is then ignored but `itemSize` is still required.
	 * @param {number} itemSize - The item size.
	 * @param {TypedArray.constructor} [typeClass=Float32Array] - A typed array constructor.
	 */
	constructor( count, itemSize, typeClass = Float32Array ) {

		const array = ArrayBuffer.isView( count ) ? count : new typeClass( count * itemSize );

		super( array, itemSize );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isStorageBufferAttribute = true;

		/**
		 * Whether this attribute has no CPU-side data to upload.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default false
		 */
		this.isGPUOnly = false;

	}

	copy( source ) {

		super.copy( source );
		this.isGPUOnly = source.isGPUOnly === true;

		return this;

	}

	/**
	 * Serializes a CPU-backed storage buffer attribute.
	 * GPU-only attributes cannot be serialized because their data are not stored in the attribute.
	 *
	 * @return {Object} A JSON object representing the attribute.
	 */
	toJSON() {

		if ( this.isGPUOnly ) {

			throw new Error( 'THREE.StorageBufferAttribute: GPU-only attributes cannot be serialized.' );

		}

		return super.toJSON();

	}

	/**
	 * Creates a zero-initialized storage buffer without a CPU-side copy. For
	 * WebGPU only. Use a compute shader to modify the buffer and
	 * {@link Renderer#getArrayBufferAsync} to read it back. The empty typed
	 * array only carries the element type; CPU-side attribute reads and writes
	 * are not supported, and the attribute cannot be serialized.
	 *
	 * @param {number} count - The number of items.
	 * @param {number} itemSize - The number of elements per item.
	 * @param {TypedArray.constructor} [typeClass=Float32Array] - The typed array constructor.
	 * @return {StorageBufferAttribute} The storage buffer attribute.
	 */
	static createGPUOnly( count, itemSize, typeClass = Float32Array ) {

		if ( ! Number.isSafeInteger( count ) || count < 0 || ! Number.isSafeInteger( itemSize ) || itemSize < 1 ) {

			throw new RangeError( 'THREE.StorageBufferAttribute: Invalid GPU-only buffer dimensions.' );

		}

		const attribute = new StorageBufferAttribute( new typeClass( 0 ), itemSize );
		attribute.count = count;
		attribute.isGPUOnly = true;

		return attribute;

	}

}

export default StorageBufferAttribute;
