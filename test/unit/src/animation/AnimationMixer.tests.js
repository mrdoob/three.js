import { AnimationMixer } from '../../../../src/animation/AnimationMixer.js';
import { LoopPingPong, LoopRepeat } from '../../../../src/constants.js';

import { EventDispatcher } from '../../../../src/core/EventDispatcher.js';
import { AnimationClip } from '../../../../src/animation/AnimationClip.js';
import { VectorKeyframeTrack } from '../../../../src/animation/tracks/VectorKeyframeTrack.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { zero3, one3, two3 } from '../../utils/math-constants.js';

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

		QUnit.test( 'setTime resets the loop count', ( assert ) => {

			const obj = new Object3D();
			const mixer = new AnimationMixer( obj );
			const clip = getClips( zero3, one3, one3, one3, 1 )[ 1 ];
			const action = mixer.clipAction( clip ).setLoop( LoopPingPong, Infinity ).play();

			mixer.setTime( 1.5 );
			assert.strictEqual( obj.position.x, 0.5, 'Samples the reverse loop.' );
			mixer.setTime( 0.25 );
			assert.strictEqual( obj.position.x, 0.25, 'Seeks back into the forward loop.' );
			mixer.setTime( 0 );
			assert.strictEqual( obj.position.x, 0, 'Seeks to the start of the clip.' );

			action.reset().setLoop( LoopRepeat, 2 );
			action.clampWhenFinished = true;
			mixer.update( 1 );
			mixer.update( 1 );
			assert.true( action.paused, 'The first playback finishes after two loops.' );

			action.paused = false;
			mixer.setTime( 0 );
			mixer.update( 1 );
			assert.false( action.paused, 'The replay continues after its first loop.' );
			mixer.update( 1 );
			assert.true( action.paused, 'The replay finishes after two loops.' );

		} );

		QUnit.test( 'getRoot', ( assert ) => {

			const obj = new Object3D();
			const animMixer = new AnimationMixer( obj );
			assert.strictEqual( obj, animMixer.getRoot(), 'Get original root object' );

		} );

	} );

} );
