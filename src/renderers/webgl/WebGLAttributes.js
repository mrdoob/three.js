function WebGLAttributes( gl ) {

	const buffers = new WeakMap();

	// the buffer attributes with a dispose listener, see update()

	const tracked = new Set();
	const registry = new FinalizationRegistry( ( ref ) => tracked.delete( ref ) );

	function createBuffer( attribute, bufferType, buffer = gl.createBuffer() ) {

		const array = attribute.array;
		const usage = attribute.usage;
		const size = array.byteLength;

		gl.bindBuffer( bufferType, buffer );
		gl.bufferData( bufferType, array, usage );

		attribute.onUploadCallback();

		let type;

		if ( array instanceof Float32Array ) {

			type = gl.FLOAT;

		} else if ( typeof Float16Array !== 'undefined' && array instanceof Float16Array ) {

			type = gl.HALF_FLOAT;

		} else if ( array instanceof Uint16Array ) {

			type = gl.UNSIGNED_SHORT;

		} else if ( array instanceof Int16Array ) {

			type = gl.SHORT;

		} else if ( array instanceof Uint32Array ) {

			type = gl.UNSIGNED_INT;

		} else if ( array instanceof Int32Array ) {

			type = gl.INT;

		} else if ( array instanceof Int8Array ) {

			type = gl.BYTE;

		} else if ( array instanceof Uint8Array ) {

			type = gl.UNSIGNED_BYTE;

		} else if ( array instanceof Uint8ClampedArray ) {

			type = gl.UNSIGNED_BYTE;

		} else {

			throw new Error( 'THREE.WebGLAttributes: Unsupported buffer data format: ' + array );

		}

		return {
			buffer: buffer,
			type: type,
			bytesPerElement: array.BYTES_PER_ELEMENT,
			version: attribute.version,
			size: size,
			ref: null
		};

	}

	function updateBuffer( buffer, attribute, bufferType ) {

		const array = attribute.array;
		const updateRanges = attribute.updateRanges;

		gl.bindBuffer( bufferType, buffer );

		if ( updateRanges.length === 0 ) {

			// Not using update ranges
			gl.bufferSubData( bufferType, 0, array );

		} else {

			// Before applying update ranges, we merge any adjacent / overlapping
			// ranges to reduce load on `gl.bufferSubData`. Empirically, this has led
			// to performance improvements for applications which make heavy use of
			// update ranges. Likely due to GPU command overhead.
			//
			// Note that to reduce garbage collection between frames, we merge the
			// update ranges in-place. This is safe because this method will clear the
			// update ranges once updated.

			updateRanges.sort( ( a, b ) => a.start - b.start );

			// To merge the update ranges in-place, we work from left to right in the
			// existing updateRanges array, merging ranges. This may result in a final
			// array which is smaller than the original. This index tracks the last
			// index representing a merged range, any data after this index can be
			// trimmed once the merge algorithm is completed.
			let mergeIndex = 0;

			for ( let i = 1; i < updateRanges.length; i ++ ) {

				const previousRange = updateRanges[ mergeIndex ];
				const range = updateRanges[ i ];

				// We add one here to merge adjacent ranges. This is safe because ranges
				// operate over positive integers.
				if ( range.start <= previousRange.start + previousRange.count + 1 ) {

					previousRange.count = Math.max(
						previousRange.count,
						range.start + range.count - previousRange.start
					);

				} else {

					++ mergeIndex;
					updateRanges[ mergeIndex ] = range;

				}

			}

			// Trim the array to only contain the merged ranges.
			updateRanges.length = mergeIndex + 1;

			for ( let i = 0, l = updateRanges.length; i < l; i ++ ) {

				const range = updateRanges[ i ];

				gl.bufferSubData( bufferType, range.start * array.BYTES_PER_ELEMENT,
					array, range.start, range.count );

			}

			attribute.clearUpdateRanges();

		}

		attribute.onUploadCallback();

	}

	//

	function get( attribute ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		return buffers.get( attribute );

	}

	function remove( attribute ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		const data = buffers.get( attribute );

		if ( data ) {

			gl.deleteBuffer( data.buffer );

			buffers.delete( attribute );

			if ( data.ref ) {

				attribute.removeEventListener( 'dispose', onAttributeDispose );

				tracked.delete( data.ref );
				registry.unregister( data.ref );

			}

		}

	}

	function onAttributeDispose( event ) {

		const data = buffers.get( event.target );

		if ( data === undefined || data.version === - 1 ) return;

		// The vertex arrays still refer to the buffer, so only its storage is released. The data is uploaded
		// to the same buffer again if the attribute is used after it was disposed of, see update().

		gl.bindBuffer( gl.COPY_WRITE_BUFFER, data.buffer );
		gl.bufferData( gl.COPY_WRITE_BUFFER, 0, gl.STATIC_DRAW );
		gl.bindBuffer( gl.COPY_WRITE_BUFFER, null );

		data.version = - 1;

	}

	function update( attribute, bufferType ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		if ( attribute.isGLBufferAttribute ) {

			const cached = buffers.get( attribute );

			if ( ! cached || cached.version < attribute.version ) {

				buffers.set( attribute, {
					buffer: attribute.buffer,
					type: attribute.type,
					bytesPerElement: attribute.elementSize,
					version: attribute.version
				} );

			}

			return;

		}

		const data = buffers.get( attribute );

		if ( data === undefined ) {

			const created = createBuffer( attribute, bufferType );

			buffers.set( attribute, created );

			// interleaved buffers and GLBufferAttributes are no event dispatchers

			if ( attribute.isBufferAttribute === true ) {

				attribute.addEventListener( 'dispose', onAttributeDispose );

				created.ref = new WeakRef( attribute );

				tracked.add( created.ref );
				registry.register( attribute, created.ref, created.ref );

			}

		} else if ( data.version < attribute.version ) {

			if ( data.version === - 1 ) {

				// the attribute was disposed of

				const uploaded = createBuffer( attribute, bufferType, data.buffer );

				uploaded.ref = data.ref;

				buffers.set( attribute, uploaded );

				return;

			}

			if ( data.size !== attribute.array.byteLength ) {

				throw new Error( 'THREE.WebGLAttributes: The size of the buffer attribute\'s array buffer does not match the original size. Resizing buffer attributes is not supported.' );

			}

			updateBuffer( data.buffer, attribute, bufferType );

			data.version = attribute.version;

		}

	}

	function dispose() {

		for ( const ref of tracked ) {

			const attribute = ref.deref();

			if ( attribute !== undefined ) remove( attribute ); else tracked.delete( ref );

		}

	}

	return {

		get: get,
		remove: remove,
		update: update,
		dispose: dispose

	};

}


export { WebGLAttributes };
