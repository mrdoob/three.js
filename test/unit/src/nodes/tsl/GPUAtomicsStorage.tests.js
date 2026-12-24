import {
	Fn, If, Loop, Break, instanceIndex, instancedArray,
	atomicAdd, atomicSub, atomicMax, atomicMin, atomicAnd, atomicOr, atomicXor,
	atomicLoad, atomicStore, atomicCompareExchangeWeak,
	uint, shiftLeft, bitNot
} from 'three/tsl';
import { rawComputeTest, readIntBuffer, readUintBuffer } from './gpu-raw-test-utils.js';

// Coverage for every `atomicFunc()`-family op (AtomicFunctionNode.js) on a
// *storage* buffer (`instancedArray(...).toAtomic()`) -- as opposed to
// mrdoob/three.js#34428's `workgroupArray(...).toAtomic()`, which is scoped
// to a single workgroup. A storage buffer is visible to *every* invocation
// across *every* workgroup in the dispatch, so these tests deliberately
// spread invocations across several workgroups (`workgroupSize` far smaller
// than `dispatchCount`) to exercise cross-workgroup atomicity, not just
// within-workgroup atomicity (already covered separately for the workgroup
// case).
//
// Each op that needs a specific starting value (`Sub`/`Max`/`Min`/`And`/`Or`/
// `Xor`) is seeded with its own small "init" compute dispatch first, awaited
// (`computeAsync`) before the "op" dispatch runs, so the two never race each
// other -- only the op dispatch's *own* invocations are racing, which is
// exactly what's under test.
//
// Reading the buffer back afterwards uses the raw storage bytes directly
// (`getArrayBufferAsync` -- see `readUintBuffer`), not a further
// `atomicLoad()` kernel: `atomic<u32>` has the same in-memory layout as
// plain `u32`, atomics are a WGSL type-checking construct, not a different
// storage format, so a host-side readback after all GPU work has completed
// is exactly the final value.

const WORKGROUP_SIZE = 8;

function makeCounter() {

	return instancedArray( 1, 'uint' ).toAtomic();

}

async function seed( renderer, counter, value ) {

	const kernel = Fn( () => {

		atomicStore( counter.element( uint( 0 ) ), uint( value ) );

	} )().compute( 1 );

	await renderer.computeAsync( kernel );

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'storage buffer atomics', () => {

			rawComputeTest( 'atomicAdd: concurrent adds across multiple workgroups sum exactly once each', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 64; // 8 workgroups of WORKGROUP_SIZE
				const counter = makeCounter();

				const kernel = Fn( () => {

					atomicAdd( counter.element( uint( 0 ) ), uint( 1 ) );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ], dispatchCount, `expected ${ dispatchCount } (one add per invocation, across ${ dispatchCount / WORKGROUP_SIZE } workgroups)` );

			} );

			rawComputeTest( 'atomicSub: concurrent subs across multiple workgroups drain exactly once each', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 64;
				const counter = makeCounter();

				await seed( renderer, counter, dispatchCount );

				const kernel = Fn( () => {

					atomicSub( counter.element( uint( 0 ) ), uint( 1 ) );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ], 0, 'expected 0 (one sub per invocation, draining the seeded count exactly)' );

			} );

			rawComputeTest( 'atomicMax: concurrent max across multiple workgroups converges to the true maximum', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 37; // deliberately not a multiple of WORKGROUP_SIZE
				const counter = makeCounter();

				await seed( renderer, counter, 0 );

				const kernel = Fn( () => {

					atomicMax( counter.element( uint( 0 ) ), instanceIndex );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ], dispatchCount - 1, `expected ${ dispatchCount - 1 } (the largest instanceIndex)` );

			} );

			rawComputeTest( 'atomicMin: concurrent min across multiple workgroups converges to the true minimum', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 37;
				const counter = makeCounter();

				await seed( renderer, counter, 0xffffffff );

				const kernel = Fn( () => {

					atomicMin( counter.element( uint( 0 ) ), instanceIndex );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ], 0, 'expected 0 (the smallest instanceIndex)' );

			} );

			rawComputeTest( 'atomicAnd: each invocation clears one distinct bit, all clears land', {}, async ( { assert, renderer } ) => {

				// 32 invocations, each clearing a different one of the 32 bits --
				// only passes if every single invocation's AND actually took
				// effect (a lost update would leave a stray 1 bit set).
				const dispatchCount = 32;
				const counter = makeCounter();

				await seed( renderer, counter, 0xffffffff );

				const kernel = Fn( () => {

					const bit = shiftLeft( uint( 1 ), instanceIndex );
					atomicAnd( counter.element( uint( 0 ) ), bitNot( bit ) );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ], 0, 'expected 0x00000000 (every one of the 32 bits cleared exactly once)' );

			} );

			rawComputeTest( 'atomicOr: each invocation sets one distinct bit, all sets land', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 32;
				const counter = makeCounter();

				await seed( renderer, counter, 0 );

				const kernel = Fn( () => {

					const bit = shiftLeft( uint( 1 ), instanceIndex );
					atomicOr( counter.element( uint( 0 ) ), bit );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ] >>> 0, 0xffffffff, 'expected 0xffffffff (every one of the 32 bits set exactly once)' );

			} );

			rawComputeTest( 'atomicXor: each invocation flips one distinct bit, all flips land', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 32;
				const counter = makeCounter();

				await seed( renderer, counter, 0 );

				const kernel = Fn( () => {

					const bit = shiftLeft( uint( 1 ), instanceIndex );
					atomicXor( counter.element( uint( 0 ) ), bit );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, counter );
				assert.strictEqual( data[ 0 ] >>> 0, 0xffffffff, 'expected 0xffffffff (every one of the 32 bits toggled from 0 to 1 exactly once)' );

			} );

			rawComputeTest( 'atomicCompareExchangeWeak: only one invocation claims an empty slot across workgroups', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 2 * WORKGROUP_SIZE;
				const slot = makeCounter();
				const previous = instancedArray( dispatchCount, 'uint' );
				const exchanged = instancedArray( dispatchCount, 'uint' );

				const kernel = Fn( () => {

					const key = instanceIndex.add( uint( 1 ) );

					// Retry only spurious failures, with a bound to avoid hanging the GPU.
					Loop( 16, () => {

						const result = atomicCompareExchangeWeak( slot.element( 0 ), 0, key );
						const oldValue = result.get( 'old_value' );
						const success = result.get( 'exchanged' );

						previous.element( instanceIndex ).assign( oldValue );
						exchanged.element( instanceIndex ).assign( uint( success ) );

						If( success.or( oldValue.notEqual( 0 ) ), () => {

							Break();

						} );

					} );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const [ owner ] = await readUintBuffer( renderer, slot );
				const values = await readUintBuffer( renderer, previous );
				const flags = await readUintBuffer( renderer, exchanged );

				assert.ok( owner >= 1 && owner <= dispatchCount, 'the slot contains a valid key' );
				assert.ok( flags.every( ( flag, i ) => flag === ( i + 1 === owner ? 1 : 0 ) ), 'only the owner exchanged' );
				assert.ok( values.every( ( value, i ) => value === ( i + 1 === owner ? 0 : owner ) ), 'only the owner saw an empty slot' );

			} );

			rawComputeTest( 'atomicCompareExchangeWeak: signed mismatch returns the old value and leaves storage unchanged', {}, async ( { assert, renderer } ) => {

				const slot = instancedArray( 1, 'int' ).toAtomic();
				const output = instancedArray( 2, 'int' );

				const kernel = Fn( () => {

					atomicStore( slot.element( 0 ), - 7 );
					const result = atomicCompareExchangeWeak( slot.element( 0 ), - 3, 42 );

					output.element( 0 ).assign( result.get( 'old_value' ) );
					output.element( 1 ).assign( result.get( 'exchanged' ).select( 1, - 1 ) );

				} )().compute( 1 );

				await renderer.computeAsync( kernel );

				const data = await readIntBuffer( renderer, output );
				const [ value ] = await readIntBuffer( renderer, slot );
				assert.strictEqual( data[ 0 ], - 7, 'old_value preserves the negative integer' );
				assert.strictEqual( data[ 1 ], - 1, 'exchanged is false' );
				assert.strictEqual( value, - 7, 'the replacement was not stored' );

			} );

			rawComputeTest( 'atomicStore + atomicLoad: a store from one dispatch is visible to a later dispatch\'s loads', {}, async ( { assert, renderer } ) => {

				const dispatchCount = 16;
				const counter = makeCounter();
				const output = instancedArray( dispatchCount, 'uint' );

				await seed( renderer, counter, 424242 );

				const kernel = Fn( () => {

					output.element( instanceIndex ).assign( atomicLoad( counter.element( uint( 0 ) ) ) );

				} )().compute( dispatchCount, [ WORKGROUP_SIZE ] );

				await renderer.computeAsync( kernel );

				const data = await readUintBuffer( renderer, output );

				for ( let i = 0; i < dispatchCount; i ++ ) {

					assert.strictEqual( data[ i ], 424242, `invocation ${ i }: atomicLoad should read back the earlier atomicStore's value` );

				}

			} );

		} );

	} );

} );
