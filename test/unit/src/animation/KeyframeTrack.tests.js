import { describe, test } from 'vitest';
import { assert } from '../../utils/test-utils.js';

import { NumberKeyframeTrack } from '../../../../src/animation/tracks/NumberKeyframeTrack.js';

import { KeyframeTrack } from '../../../../src/animation/KeyframeTrack.js';
import { InterpolateBezier } from '../../../../src/constants.js';
import { CONSOLE_LEVEL } from '../../utils/console-wrapper.js';

describe( 'Animation', () => {

	describe( 'KeyframeTrack', () => {

		const parameters = {
			name: '.material.opacity',
			times: [ 0, 1 ],
			values: [ 0, 0.5 ],
			interpolation: NumberKeyframeTrack.DefaultInterpolation
		};

		// INHERITANCE
		test( 'Extending', () => {

			const object = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values );
			assert.strictEqual(
				object instanceof KeyframeTrack, true,
				'NumberKeyframeTrack extends from KeyframeTrack'
			);

		} );

		// INSTANCING
		test( 'Instancing', () => {

			// name, times, values
			const object = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values );
			assert.ok( object, 'Can instantiate a NumberKeyframeTrack.' );

			// name, times, values, interpolation
			const object_all = new NumberKeyframeTrack( parameters.name, parameters.times, parameters.values, parameters.interpolation );
			assert.ok( object_all, 'Can instantiate a NumberKeyframeTrack with name, times, values, interpolation.' );

		} );

		// PROPERTIES

		// PROPERTIES - PROTOTYPE

		// PUBLIC

		test( 'shift', () => {

			const track = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, 1 ], InterpolateBezier );
			track.settings = {
				inTangents: new Float32Array( [ - 0.5, 0, 0.5, 1 ] ),
				outTangents: new Float32Array( [ 0.5, 0, 1.5, 1 ] )
			};

			track.shift( 2 );

			assert.smartEqual( Array.from( track.settings.inTangents ), [ 1.5, 0, 2.5, 1 ] );
			assert.smartEqual( Array.from( track.settings.outTangents ), [ 2.5, 0, 3.5, 1 ] );
			assert.strictEqual( track.createInterpolant().evaluate( 2.5 )[ 0 ], 0.5, 'Shifted curve keeps its shape.' );

		} );

		test( 'trim', () => {

			const track = new NumberKeyframeTrack( '.material.opacity', [ 0, 1, 2 ], [ 0, 10, 20 ], InterpolateBezier );
			track.settings = {
				inTangents: new Float32Array( [ - 0.5, - 100, 0.75, 9, 1.75, 19 ] ),
				outTangents: new Float32Array( [ 0.25, - 100, 1.25, 19, 2.5, 100 ] )
			};

			assert.strictEqual( track.createInterpolant().evaluate( 1.5 )[ 0 ], 18 );

			track.trim( 1, 2 );

			assert.smartEqual( Array.from( track.times ), [ 1, 2 ] );
			assert.smartEqual( Array.from( track.values ), [ 10, 20 ] );
			assert.smartEqual( Array.from( track.settings.inTangents ), [ 0.75, 9, 1.75, 19 ] );
			assert.smartEqual( Array.from( track.settings.outTangents ), [ 1.25, 19, 2.5, 100 ] );
			assert.strictEqual( track.createInterpolant().evaluate( 1.5 )[ 0 ], 18, 'Trimmed curve keeps its shape.' );

		} );

		test( 'validate', () => {

			const validTrack = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, 0.5 ] );
			const invalidTrack = new NumberKeyframeTrack( '.material.opacity', [ 0, 1 ], [ 0, NaN ] );

			assert.ok( validTrack.validate() );

			console.level = CONSOLE_LEVEL.OFF;
			assert.notOk( invalidTrack.validate() );
			console.level = CONSOLE_LEVEL.DEFAULT;

		} );

		test( 'optimize', () => {

			const track = new NumberKeyframeTrack( '.material.opacity', [ 0, 1, 2, 3, 4 ], [ 0, 0, 0, 0, 1 ] );

			assert.equal( track.values.length, 5 );

			track.optimize();

			assert.smartEqual( Array.from( track.times ), [ 0, 3, 4 ] );
			assert.smartEqual( Array.from( track.values ), [ 0, 0, 1 ] );

		} );

	} );

} );
