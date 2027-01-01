import { assert, describe, test } from 'vitest';

import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { LOD } from '../../../../src/objects/LOD.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';

describe( 'Objects', () => {

	describe( 'LOD', () => {

		// INHERITANCE
		test( 'Extending', () => {

			const lod = new LOD();

			assert.strictEqual( ( lod instanceof Object3D ), true, 'LOD extends from Object3D' );

		} );

		// PROPERTIES
		test( 'type', () => {

			const object = new LOD();
			assert.ok(
				object.type === 'LOD',
				'LOD.type should be LOD'
			);

		} );

		test( 'levels', () => {

			const lod = new LOD();
			const levels = lod.levels;

			assert.strictEqual( Array.isArray( levels ), true, 'LOD.levels is of type array.' );
			assert.strictEqual( levels.length, 0, 'LOD.levels is empty by default.' );

		} );

		test( 'autoUpdate', () => {

			const lod = new LOD();

			assert.strictEqual( lod.autoUpdate, true, 'LOD.autoUpdate is of type boolean and true by default.' );

		} );

		// PUBLIC
		test( 'isLOD', () => {

			const lod = new LOD();

			assert.strictEqual( lod.isLOD, true, '.isLOD property is defined.' );

		} );

		test( 'copy', () => {

			const lod1 = new LOD();
			const lod2 = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			lod1.addLevel( high, 5 );
			lod1.addLevel( mid, 25 );
			lod1.addLevel( low, 50 );

			lod1.autoUpdate = false;

			lod2.copy( lod1 );

			assert.strictEqual( lod2.autoUpdate, false, 'LOD.autoUpdate is correctly copied.' );
			assert.strictEqual( lod2.levels.length, 3, 'LOD.levels has the correct length after the copy.' );

		} );

		test( 'addLevel', () => {

			const lod = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			lod.addLevel( high, 5, 0.00 );
			lod.addLevel( mid, 25, 0.05 );
			lod.addLevel( low, 50, 0.10 );

			assert.strictEqual( lod.levels.length, 3, 'LOD.levels has the correct length.' );
			assert.deepEqual( lod.levels[ 0 ], { distance: 5, object: high, hysteresis: 0.00 }, 'First entry correct.' );
			assert.deepEqual( lod.levels[ 1 ], { distance: 25, object: mid, hysteresis: 0.05 }, 'Second entry correct.' );
			assert.deepEqual( lod.levels[ 2 ], { distance: 50, object: low, hysteresis: 0.10 }, 'Third entry correct.' );

		} );

		test( 'getObjectForDistance', () => {

			const lod = new LOD();

			const high = new Object3D();
			const mid = new Object3D();
			const low = new Object3D();

			assert.strictEqual( lod.getObjectForDistance( 5 ), null, 'Returns null if no LOD levels are defined.' );

			lod.addLevel( high, 5 );

			assert.strictEqual( lod.getObjectForDistance( 0 ), high, 'Returns always the same object if only one LOD level is defined.' );
			assert.strictEqual( lod.getObjectForDistance( 10 ), high, 'Returns always the same object if only one LOD level is defined.' );

			lod.addLevel( mid, 25 );
			lod.addLevel( low, 50 );

			assert.strictEqual( lod.getObjectForDistance( 0 ), high, 'Returns the high resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 10 ), high, 'Returns the high resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 25 ), mid, 'Returns the mid resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 50 ), low, 'Returns the low resolution object.' );
			assert.strictEqual( lod.getObjectForDistance( 60 ), low, 'Returns the low resolution object.' );

		} );

		test.each( [ 0, 10 ] )( 'removeLevel at distance %i resets the active index', ( distance ) => {

			const lod = new LOD();
			const camera = new PerspectiveCamera();
			lod.addLevel( new Object3D(), 0 );
			lod.addLevel( new Object3D(), 10 );

			camera.position.z = 20;
			camera.updateMatrixWorld();
			lod.update( camera );
			assert.strictEqual( lod.getCurrentLevel(), 1 );

			const remaining = lod.levels[ distance === 0 ? 1 : 0 ].object;
			remaining.visible = false;

			lod.addEventListener( 'childremoved', () => {

				assert.strictEqual( lod.getCurrentLevel(), 0 );

			} );

			lod.removeLevel( distance );
			assert.strictEqual( lod.getCurrentLevel(), 0 );
			assert.isFalse( remaining.visible );

			lod.update( camera );
			assert.strictEqual( lod.getCurrentLevel(), 0 );
			assert.isFalse( remaining.visible );

		} );

		test( 'removeLevel ends a transition before dispatching removed', () => {

			const lod = new LOD();
			const camera = new PerspectiveCamera();
			const far = new Object3D();
			lod.transition = true;
			lod.addLevel( new Object3D(), 0 );
			lod.addLevel( far, 10, 0.2 );

			camera.position.z = 9;
			camera.updateMatrixWorld();
			lod.update( camera );
			assert.strictEqual( lod.getTransitionProgress(), 0.5 );

			far.addEventListener( 'removed', () => {

				assert.strictEqual( lod.getTransitionProgress(), 0 );

			} );

			lod.removeLevel( 10 );
			assert.strictEqual( lod.getTransitionProgress(), 0 );

			lod.update( camera );
			assert.strictEqual( lod.getTransitionProgress(), 0 );

		} );

		test( 'update with transition', () => {

			const lod = new LOD();
			const camera = new PerspectiveCamera();

			const high = new Object3D();
			const low = new Object3D();

			lod.transition = true;
			lod.addLevel( high, 0 );
			lod.addLevel( low, 50, 0.2 ); // fades in from 40 to 50

			const updateAt = ( distance ) => {

				camera.position.set( 0, 0, distance );
				camera.updateMatrixWorld();
				lod.update( camera );

			};

			updateAt( 30 );

			assert.ok( high.visible && ! low.visible, 'Only the first level before the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0, 'No transition before the band.' );

			updateAt( 45 );

			assert.ok( high.visible && low.visible, 'Both levels in the transition.' );
			assert.strictEqual( lod.getCurrentLevel(), 0, 'The current level is the first one in the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0.5, 'The progress of the transition.' );

			updateAt( 60 );

			assert.ok( ! high.visible && low.visible, 'Only the second level after the transition.' );
			assert.strictEqual( lod.getTransitionProgress(), 0, 'No transition after the band.' );

		} );

		test( 'raycast', () => {

			const lod = new LOD();
			const raycaster = new Raycaster();
			const intersections = [];

			lod.raycast( raycaster, intersections );

			assert.strictEqual( intersections.length, 0, 'Does not fail if raycasting is used with a LOD object without levels.' );

		} );

	} );

} );
