import { GPUQuality } from '../../../../examples/jsm/scenes/chameleon/GPUQuality.js';

function fixture( supported = true ) {

	const state = { queries: 0, resets: 0, updates: [], resolve: null, reject: null };
	const renderer = {
		_initialized: true,
		hasFeature: () => supported,
		backend: {
			beginTimer() {

				state.queries ++;
				return {};

			},
			endTimer() {

				return new Promise( ( resolve, reject ) => {

					state.resolve = resolve;
					state.reject = reject;

				} );

			}
		}
	};
	state.quality = new GPUQuality( renderer, {
		update: ( duration, time ) => state.updates.push( [ duration, time ] ),
		reset: () => state.resets ++
	} );
	return state;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Scenes', () => {

		QUnit.module( 'GPUQuality', () => {

			QUnit.test( 'one outstanding readback feeds the captured frame timestamp', async ( assert ) => {

				const state = fixture();
				const quality = state.quality;
				quality.automatic = true;
				assert.true( quality.begin( 100 ), 'Starts a measurement' );
				const pending = quality.end();
				assert.false( quality.begin( 200 ), 'Later renders cannot queue unbounded readbacks' );
				assert.strictEqual( state.queries, 1, 'Only one backend timer was created' );
				state.resolve( { start: null, end: null, delta: 25 } );
				await pending;
				assert.deepEqual( state.updates, [[ 25, 100 ]], 'Uses GPU duration and sampling time, independent of readback latency' );
				assert.true( quality.begin( 300 ), 'Can sample again once the result arrives' );
				const next = quality.end();
				state.resolve( { delta: 12 } );
				await next;
				assert.strictEqual( quality.duration, 12, 'Retains the latest measured duration' );

			} );

			QUnit.test( 'manual mode measures without adapting and reset discards stale work', async ( assert ) => {

				const state = fixture();
				const quality = state.quality;
				quality.begin( 0 );
				let pending = quality.end();
				state.resolve( { delta: 20 } );
				await pending;
				assert.strictEqual( quality.duration, 20, 'Manual mode still reports GPU cost' );
				assert.deepEqual( state.updates, [], 'Manual mode leaves settings unchanged' );

				quality.automatic = true;
				quality.begin( 100 );
				pending = quality.end();
				quality.reset();
				assert.false( quality.begin( 200 ), 'Reset does not create a second outstanding query' );
				state.resolve( { delta: 1000 } );
				await pending;
				assert.strictEqual( quality.duration, null, 'Old settings cannot repopulate telemetry' );
				assert.deepEqual( state.updates, [], 'A result from before resize, visibility or mode changes cannot drive adaptation' );

			} );

			QUnit.test( 'unsupported, disjoint and empty timings cannot establish headroom', async ( assert ) => {

				const unsupported = fixture( false );
				assert.false( unsupported.quality.begin( 0 ), 'Unavailable timestamp queries leave rendering untimed' );
				assert.strictEqual( unsupported.queries, 0, 'Does not request unsupported GPU work' );

				const state = fixture();
				state.quality.automatic = true;
				for ( const result of [ null, { delta: 0 } ] ) {

					state.quality.begin( 100 );
					const pending = state.quality.end();
					state.resolve( result );
					await pending;
					assert.strictEqual( state.quality.duration, null, 'No cost is fabricated' );

				}

				assert.deepEqual( state.updates, [], 'Missing results never act as fast GPU samples' );
				assert.strictEqual( state.resets, 2, 'Measurement gaps break the previous evidence streak' );

			} );

			QUnit.test( 'readback failures and invalid measurements reach the error handler', async ( assert ) => {

				const state = fixture();
				state.quality.begin( 0 );
				let pending = state.quality.end();
				state.reject( new Error( 'Device lost' ) );
				await assert.rejects( pending, /Device lost/, 'Does not hide a rejected readback' );

				for ( const duration of [ NaN, Infinity, - 1 ] ) {

					assert.true( state.quality.begin( 100 ), 'The failed readback releases its slot' );
					pending = state.quality.end();
					state.resolve( { delta: duration } );
					await assert.rejects( pending, /invalid GPU timing/, 'Invalid backend data fails explicitly' );

				}

				assert.deepEqual( state.updates, [], 'No invalid sample reaches the policy' );

			} );

		} );

	} );

} );
