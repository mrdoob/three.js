import { AnimationClip } from '../../../../src/animation/AnimationClip.js';
import * as AnimationUtils from '../../../../src/animation/AnimationUtils.js';
import { NumberKeyframeTrack } from '../../../../src/animation/tracks/NumberKeyframeTrack.js';

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'AnimationUtils', () => {

		QUnit.test( 'subclip', ( assert ) => {

			// one keyframe per frame at 30 fps, value = frame number
			const times = [], values = [];

			for ( let frame = 0; frame <= 60; frame ++ ) {

				times.push( frame / 30 );
				values.push( frame );

			}

			const clip = new AnimationClip( 'clip', - 1, [ new NumberKeyframeTrack( '.x', times, values ) ] );

			// 17 / 30 and 29 / 30 stored as Float32 are a little below the whole frame
			const sub = AnimationUtils.subclip( clip, 'sub', 17, 29, 30 );
			const subValues = Array.from( sub.tracks[ 0 ].values );

			assert.strictEqual( subValues[ 0 ], 17, 'starts at the start frame' );
			assert.strictEqual( subValues[ subValues.length - 1 ], 28, 'ends before the end frame' );
			assert.strictEqual( subValues.length, 12, 'keeps frames 17 to 28' );

		} );

	} );

} );
