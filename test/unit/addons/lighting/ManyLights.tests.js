import { Vector3 } from 'three/webgpu';
import { Fn, attributeArray, uniform, vec3, vec4 } from 'three/tsl';
import { ManyLights } from '../../../../examples/jsm/lighting/ManyLights.js';
import { rawComputeTest } from '../../src/nodes/tsl/gpu-raw-test-utils.js';

const options = {
	min: new Vector3( - 2, - 2, - 2 ),
	max: new Vector3( 2, 2, 2 ),
	count: 10000,
	emitter: () => ( { position: vec3( 0 ), intensity: vec3( 1 ) } )
};

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'ManyLights', () => {

		QUnit.test( 'rejects invalid volumes, light parameters and oversized storage before allocation', assert => {

			for ( const count of [ 0, 1.5, Infinity, - 1, 2 ** 32 ] ) {

				assert.throws( () => new ManyLights( { ...options, count } ) );

			}

			for ( const max of [ new Vector3( - 2, 0, 0 ), new Vector3( 1, NaN, 2 ), new Vector3( 300, 300, 300 ), new Vector3( 1, 1, 800 ) ] ) {

				assert.throws( () => new ManyLights( { ...options, max } ), RangeError );

			}

			assert.throws( () => new ManyLights( { ...options, spacing: 0 } ), RangeError );
			assert.throws( () => new ManyLights( { ...options, radius: 0.1 } ), RangeError );
			assert.throws( () => new ManyLights( { ...options, maxIntensity: Infinity } ), RangeError );

		} );

		QUnit.test( 'many emitters share one fixed allocation across frames', assert => {

			const lights = new ManyLights( options );
			const batches = [];
			const renderer = { compute: passes => batches.push( passes ) };
			lights.update( renderer );
			lights.update( renderer );
			assert.strictEqual( batches[ 0 ], batches[ 1 ] );
			assert.deepEqual( batches[ 0 ].map( pass => pass.count ), [ 50000, 125 ], 'clip the Z dispatch to the volume' );
			assert.strictEqual( lights._sums.value.array.byteLength, 125 * 48 );
			assert.deepEqual( lights._atlas.image, { width: 5, height: 5, depth: 15 } );
			assert.ok( lights.irradiance().isNode );

			let released = 0;

			for ( const resource of [ ...batches[ 0 ], lights._atlas, lights._sums.value ] ) {

				resource.addEventListener( 'dispose', () => released ++ );

			}

			lights.dispose();
			assert.strictEqual( released, 4 );

		} );

		rawComputeTest( 'opposing colors, overlapping emitters, trilinear sampling and clearing a moving field', {}, async ( { assert, renderer } ) => {

			if ( ! renderer.backend.isWebGPUBackend ) {

				assert.ok( true, 'SKIPPED: atomics require native WebGPU' );
				return;

			}

			const offset = uniform( 0 );
			const lights = new ManyLights( {
				...options,
				count: 1024,
				emitter: i => {

					const above = i.lessThan( 512 );
					return {
						position: vec3( offset, above.select( 1, - 1 ), 0 ),
						intensity: above.select( vec3( 1, 0, 0 ), vec3( 0, 0, 1 ) )
					};

				}
			} );

			const results = attributeArray( 5, 'vec4' );
			const sample = Fn( () => {

				const up = vec3( 0, 1, 0 );
				const write = ( i, x, n ) => results.element( i ).assign( vec4( lights.irradiance( vec3( x, 0, 0 ), n ), 1 ) );
				write( 0, 0, up );
				write( 1, 0, up.negate() );
				write( 2, 0.5, up );
				write( 3, 1, up );
				write( 4, 3, up );

			} )().compute( 1 );

			async function read() {

				lights.update( renderer );
				renderer.compute( sample );
				return new Float32Array( await renderer.getArrayBufferAsync( results.value ) );

			}

			try {

				const data = await read();
				const front = 512 * ( 1 - 1 / 256 ) ** 2 / 1.5 * ( 0.25 + 0.5 / Math.sqrt( 1.5 ) );
				assert.ok( Math.abs( data[ 0 ] - front ) < 0.25, 'all 512 red lamps reach the upward face' );
				assert.ok( Math.abs( data[ 6 ] - front ) < 0.25, 'all 512 blue lamps reach the downward face' );
				assert.strictEqual( data[ 1 ] + data[ 2 ] + data[ 4 ] + data[ 5 ], 0, 'no cross-channel bleed' );
				assert.ok( Math.abs( data[ 8 ] - ( data[ 0 ] + data[ 12 ] ) / 2 ) < 0.25, 'subcell interpolation' );
				assert.strictEqual( data[ 16 ], 0, 'outside remains dark' );
				offset.value = - 10;
				const moved = await read();
				assert.strictEqual( moved[ 0 ] + moved[ 6 ], 0, 'no retained light' );
				offset.value = 0;
				assert.deepEqual( await read(), data, 'reproducible after moving back' );

			} finally {

				sample.dispose();
				results.value.dispose();
				lights.dispose();

			}

		} );

	} );

} );
