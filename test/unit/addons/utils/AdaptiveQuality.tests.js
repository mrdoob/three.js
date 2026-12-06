import { AdaptiveQuality } from '../../../../examples/jsm/utils/AdaptiveQuality.js';

function sample( quality, duration, from, to, step = 20 ) {

	for ( let time = from; time < to; time += step ) {

		quality.update( duration, time );

	}

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Utils', () => {

		QUnit.module( 'AdaptiveQuality', () => {

			QUnit.test( 'sustained pressure lowers one level and allows resources to settle', ( assert ) => {

				const quality = new AdaptiveQuality( 4, { targetTime: 16 } );
				const changes = [];
				quality.addEventListener( 'change', ( event ) => {

					changes.push( { level: event.level, previousLevel: event.previousLevel, reason: event.reason, duration: event.duration } );

				} );

				sample( quality, 40, 0, 1500 );
				assert.strictEqual( quality.level, 3, 'No change during warmup and short pressure' );
				sample( quality, 40, 1500, 1700 );
				assert.strictEqual( quality.level, 2, 'Lowers exactly one level' );
				assert.deepEqual( changes, [ { level: 2, previousLevel: 3, reason: 'over-budget', duration: 40 } ], 'Explains the change' );

				sample( quality, 40, 1700, 2500 );
				assert.strictEqual( quality.level, 2, 'Does not react to reallocation or compilation immediately after a change' );

			} );

			QUnit.test( 'recovery requires longer sustained headroom', ( assert ) => {

				const quality = new AdaptiveQuality( 3, { level: 1, targetTime: 16 } );
				let reason;
				quality.addEventListener( 'change', ( event ) => reason = event.reason );

				sample( quality, 8, 0, 4000 );
				assert.strictEqual( quality.level, 1, 'Short headroom does not upgrade' );
				sample( quality, 8, 4000, 4200 );
				assert.strictEqual( quality.level, 2, 'Upgrades after sustained headroom' );
				assert.strictEqual( reason, 'headroom', 'Explains the recovery' );
				sample( quality, 8, 4200, 10000 );
				assert.strictEqual( quality.level, 2, 'Never exceeds the highest level' );

			} );

			QUnit.test( 'isolated spikes and interrupted pressure do not lower quality', ( assert ) => {

				const quality = new AdaptiveQuality( 3, { targetTime: 16 } );

				sample( quality, 16, 0, 1500 );
				quality.update( 1000, 1500 );
				sample( quality, 16, 1520, 2200 );
				assert.strictEqual( quality.level, 2, 'Rejects an isolated long frame' );

				for ( let time = 2200; time < 4600; time += 600 ) {

					sample( quality, 30, time, time + 300 );
					sample( quality, 16, time + 300, time + 600 );

				}

				assert.strictEqual( quality.level, 2, 'Neutral intervals break up pressure instead of accumulating it' );

			} );

			QUnit.test( 'a delayed sample cannot establish sustained pressure', ( assert ) => {

				const quality = new AdaptiveQuality( 3, { targetTime: 16 } );
				sample( quality, 30, 0, 1100 );
				quality.update( 30, 10000 );
				assert.strictEqual( quality.level, 2, 'Elapsed wall time alone is insufficient' );
				sample( quality, 30, 10020, 10100 );
				assert.strictEqual( quality.level, 1, 'Several confirming samples allow the decrease' );

			} );

			QUnit.test( 'manual changes, budget changes and reset discard old evidence', ( assert ) => {

				const quality = new AdaptiveQuality( 4, { targetTime: 16 } );
				sample( quality, 30, 0, 1500 );
				quality.setLevel( 1 );
				sample( quality, 30, 1500, 2000 );
				assert.strictEqual( quality.level, 1, 'A manual level starts a fresh settling period' );

				quality.targetTime = 40;
				sample( quality, 30, 2000, 5000 );
				assert.strictEqual( quality.level, 1, 'The new budget replaces earlier pressure' );

				quality.targetTime = 16;
				sample( quality, 30, 5000, 6500 );
				quality.reset();
				sample( quality, 30, 6500, 7500 );
				assert.strictEqual( quality.level, 1, 'Reset preserves the level but discards evidence' );
				sample( quality, 30, 7500, 8500 );
				assert.strictEqual( quality.level, 0, 'Fresh sustained pressure can reach the minimum' );
				sample( quality, 30, 8500, 15000 );
				assert.strictEqual( quality.level, 0, 'Never goes below the minimum' );

			} );

			QUnit.test( 'invalid budgets, levels and measurements fail explicitly', ( assert ) => {

				assert.throws( () => new AdaptiveQuality( 0 ), /levelCount/ );
				assert.throws( () => new AdaptiveQuality( 2, { level: 2 } ), /level/ );
				assert.throws( () => new AdaptiveQuality( 2, { targetTime: 0 } ), /targetTime/ );

				const quality = new AdaptiveQuality( 3 );
				for ( const value of [ NaN, Infinity, - 1, 0, null ] ) {

					assert.throws( () => quality.update( value, 0 ), /duration/, `Rejects ${value}` );

				}

				assert.throws( () => quality.setLevel( 1.5 ), /level/ );
				assert.throws( () => quality.setLevel( - 1 ), /level/ );
				assert.throws( () => quality.setLevel( 3 ), /level/ );
				assert.throws( () => quality.targetTime = NaN, /targetTime/ );
				quality.update( 16, 10 );
				assert.throws( () => quality.update( 16, 9 ), /monotonic/ );
				assert.throws( () => quality.update( 16, Infinity ), /monotonic/ );
				assert.strictEqual( quality.level, 2, 'Invalid input does not change the level' );

			} );

		} );

	} );

} );
