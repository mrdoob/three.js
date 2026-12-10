import { AnimationMixer } from '../../../../src/animation/AnimationMixer.js';

import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';
import { AnimationClip } from '../../../../src/animation/AnimationClip.js';
import { VectorKeyframeTrack } from '../../../../src/animation/tracks/VectorKeyframeTrack.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { zero3, one3, two3 } from '../../utils/math-constants.js';
import { InterpolateDiscrete, InterpolateLinear, InterpolateSmooth, LoopPingPong, LoopRepeat } from '../../../../src/constants.js';

function getClips( pos1, pos2, scale1, scale2, dur ) {

	const clips = [];

	let track = new VectorKeyframeTrack( '.scale', [ 0, dur ], [ scale1.x, scale1.y, scale1.z, scale2.x, scale2.y, scale2.z ] );
	clips.push( new AnimationClip( 'scale', dur, [ track ] ) );

	track = new VectorKeyframeTrack( '.position', [ 0, dur ], [ pos1.x, pos1.y, pos1.z, pos2.x, pos2.y, pos2.z ] );
	clips.push( new AnimationClip( 'position', dur, [ track ] ) );

	return clips;

}

export default QUnit.module( 'Animation', () => {

	QUnit.module( 'AnimationMixer', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new AnimationMixer();
			assert.strictEqual(
				object instanceof EventDispatcher, true,
				'AnimationMixer extends from EventDispatcher'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new AnimationMixer();
			assert.ok( object, 'Can instantiate a AnimationMixer.' );

		} );

		// PUBLIC

		QUnit.test( 'stopAllAction', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			const clips = getClips( zero3, one3, two3, one3, 1 );
			const actionA = animMixer.clipAction( clips[ 0 ] );
			const actionB = animMixer.clipAction( clips[ 1 ] );

			actionA.play();
			actionB.play();
			animMixer.update( 0.1 );
			animMixer.stopAllAction();

			assert.ok(
				! actionA.isRunning() &&
				! actionB.isRunning(),
				'All actions stopped' );
			assert.ok(
				obj.position.x == 0 &&
				obj.position.y == 0 &&
				obj.position.z == 0,
				'Position reset as expected'
			);
			assert.ok(
				obj.scale.x == 1 &&
				obj.scale.y == 1 &&
				obj.scale.z == 1,
				'Scale reset as expected'
			);

		} );

		QUnit.test( 'setTime', ( assert ) => {

			const clip = getClips( zero3, one3, one3, one3, 1 )[ 1 ];

			const cases = [
				{ name: 'LoopRepeat', loop: LoopRepeat, repetitions: Infinity, poses: [[ 2.5, 0.5 ], [ 0.25, 0.25 ], [ 1.75, 0.75 ], [ 0, 0 ]] },
				{ name: 'LoopRepeat x2', loop: LoopRepeat, repetitions: 2, poses: [[ 1.5, 0.5 ], [ 1.5, 0.5 ], [ 0.25, 0.25 ]] },
				{ name: 'LoopPingPong', loop: LoopPingPong, repetitions: Infinity, poses: [[ 1.5, 0.5 ], [ 0.25, 0.25 ], [ 3.75, 0.25 ], [ 0, 0 ]] }
			];

			for ( const { name, loop, repetitions, poses } of cases ) {

				const obj = new Object3D();
				const animMixer = new AnimationMixer( obj );
				animMixer.clipAction( clip ).setLoop( loop, repetitions ).play();

				for ( const [ time, x ] of poses ) {

					assert.strictEqual( animMixer.setTime( time ), animMixer, `${ name }: setTime( ${ time } ) returns the mixer` );
					assert.strictEqual( animMixer.time, time, `${ name }: mixer time is ${ time }` );
					assert.strictEqual( obj.position.x, x, `${ name }: pose at ${ time } is ${ x }` );

				}

			}

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			animMixer.clipAction( clip ).play();
			animMixer.timeScale = 0.5;
			animMixer.setTime( 1.5 );

			assert.strictEqual( animMixer.time, 0.75, 'Mixer time is scaled by timeScale' );
			assert.strictEqual( obj.position.x, 0.75, 'Pose is evaluated at the scaled time' );

			const track = new VectorKeyframeTrack( '.position', [ 0, 0.25, 0.5, 0.75, 1 ], [ 0, 0, 0, 1, 2, 3, - 1, 0, 1, 2, - 2, 0, 0, 0, 0 ] );
			const times = [ 0.1, 1.1, 1.9, 0.9, 1.6, 0.4, 1.2 ];

			const interpolations = [
				{ name: 'InterpolateDiscrete', interpolation: InterpolateDiscrete },
				{ name: 'InterpolateLinear', interpolation: InterpolateLinear },
				{ name: 'InterpolateSmooth', interpolation: InterpolateSmooth }
			];

			for ( const { name: interpolationName, interpolation } of interpolations ) {

				const historyClip = new AnimationClip( 'position', 1, [ track.clone().setInterpolation( interpolation ) ] );

				for ( const { name, loop, repetitions } of cases ) {

					const obj = new Object3D();
					const animMixer = new AnimationMixer( obj );
					animMixer.clipAction( historyClip ).setLoop( loop, repetitions ).play();

					for ( const time of times ) {

						const refObj = new Object3D();
						const refMixer = new AnimationMixer( refObj );
						refMixer.clipAction( historyClip ).setLoop( loop, repetitions ).play();
						refMixer.setTime( time );

						animMixer.setTime( time );

						assert.ok( obj.position.equals( refObj.position ), `${ interpolationName }, ${ name }: pose at ${ time } does not depend on previous calls` );

					}

				}

			}

		} );

		QUnit.test( 'getRoot', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			assert.strictEqual( obj, animMixer.getRoot(), 'Get original root object' );

		} );

	} );

} );
