import { Vector3 } from 'three/webgpu';
import { Fn, attributeArray, instanceIndex, uniform, vec3, vec4 } from 'three/tsl';
import { LightBins } from '../../../../examples/jsm/lighting/LightBins.js';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

const options = {
	min: new Vector3( 0, 0, 0 ),
	max: new Vector3( 2, 1, 1 ),
	spacing: 1,
	count: 1000000,
	emitter: () => ( { position: vec3( 0 ), intensity: vec3( 1 ) } )
};

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'LightBins', () => {

		QUnit.test( 'rejects invalid bounds, emitter counts and storage allocations', assert => {

			for ( const count of [ 0, 1.5, - 1, 0x1000001 ] ) {

				assert.throws( () => new LightBins( { ...options, count } ), TypeError );

			}

			assert.throws( () => new LightBins( { ...options, emitter: null } ), TypeError );
			assert.throws( () => new LightBins( { ...options, max: options.min } ), RangeError );
			assert.throws( () => new LightBins( { ...options, spacing: 0.001 } ), RangeError );
			assert.throws( () => new LightBins( { ...options, maxIntensity: NaN } ), RangeError );

		} );

		QUnit.test( 'bounds storage by cell count, reuses both passes and releases resources', assert => {

			const bins = new LightBins( { ...options, spacing: 0.75 } );
			const batches = [];
			const renderer = { compute: passes => batches.push( passes ) };
			bins.update( renderer );
			bins.update( renderer );
			assert.strictEqual( bins.count, 12 );
			assert.strictEqual( batches[ 0 ], batches[ 1 ] );
			assert.deepEqual( batches[ 0 ].map( pass => pass.count ), [ 1000000, 12 ] );
			assert.strictEqual( bins._sums.value.array.byteLength, 12 * 24 );
			assert.strictEqual( bins._output.value.array.byteLength, 12 * 32 );

			let released = 0;

			for ( const resource of [ ...batches[ 0 ], bins._sums.value, bins._output.value ] ) {

				resource.addEventListener( 'dispose', () => released ++ );

			}

			bins.dispose();
			assert.strictEqual( released, 4 );

		} );

		rawComputeTest( 'merges overlapping lights by energy and clears moving, clipped and vacated cells', {}, async ( { assert, renderer } ) => {

			if ( ! renderer.backend.isWebGPUBackend ) {

				assert.ok( true, 'SKIPPED: atomics require native WebGPU' );
				return;

			}

			const offset = uniform( 0 );
			const bins = new LightBins( {
				...options,
				count: 1024,
				maxIntensity: 3,
				emitter: i => {

					const red = i.lessThan( 512 );
					return {
						position: vec3( offset.add( red.select( 0.25, 0.75 ) ), 0.5, 0.5 ),
						intensity: red.select( vec3( 1, - 1, 0 ), vec3( 0, 0, 4 ) )
					};

				}
			} );
			const results = attributeArray( bins.count, 'vec4' );
			const emitter = bins.emitter;
			const sample = Fn( () => {

				const light = emitter( instanceIndex );
				results.element( instanceIndex ).assign( vec4( light.intensity, light.position.x ) );

			} )().compute( bins.count );

			async function read( x ) {

				offset.value = x;
				bins.update( renderer );
				renderer.compute( sample );
				return new Float32Array( await renderer.getArrayBufferAsync( results.value ) );

			}

			try {

				const first = await read( 0 );
				assert.ok( Math.abs( first[ 0 ] - 512 ) < 0.01 );
				assert.strictEqual( first[ 1 ], 0 );
				assert.ok( Math.abs( first[ 2 ] - 1536 ) < 0.01 );
				assert.ok( Math.abs( first[ 3 ] - 0.625 ) < 0.001, 'weighted centroid' );
				const moved = await read( 1 );
				assert.strictEqual( moved[ 0 ] + moved[ 1 ] + moved[ 2 ], 0 );
				assert.ok( Math.abs( moved[ 7 ] - 1.625 ) < 0.001 );
				const edge = await read( 1.25 );
				assert.strictEqual( edge[ 6 ], 0, 'upper bound excluded' );
				assert.ok( Math.abs( edge[ 4 ] - 512 ) < 0.01 );
				assert.deepEqual( await read( 0 ), first );

			} finally {

				sample.dispose();
				results.value.dispose();
				bins.dispose();

			}

		} );

	} );

} );
