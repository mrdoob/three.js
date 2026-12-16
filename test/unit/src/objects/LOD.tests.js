import { Object3D } from '../../../../src/core/Object3D.js';
import { Raycaster } from '../../../../src/core/Raycaster.js';
import { LOD } from '../../../../src/objects/LOD.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';

export default QUnit.module( 'Objects', () => {

	QUnit.module( 'LOD', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( ( lod instanceof Object3D ), true, 'LOD extends from Object3D' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new LOD();
			assert.ok(
				object.type === 'LOD',
				'LOD.type should be LOD'
			);

		} );

		QUnit.test( 'levels', ( assert ) => {

			const lod = new LOD();
			const levels = lod.levels;

			assert.strictEqual( Array.isArray( levels ), true, 'LOD.levels is of type array.' );
			assert.strictEqual( levels.length, 0, 'LOD.levels is empty by default.' );

		} );

		QUnit.test( 'autoUpdate', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( lod.autoUpdate, true, 'LOD.autoUpdate is of type boolean and true by default.' );

		} );

		// PUBLIC
		QUnit.test( 'isLOD', ( assert ) => {

			const lod = new LOD();

			assert.strictEqual( lod.isLOD, true, '.isLOD property is defined.' );

		} );

		QUnit.test( 'copy', ( assert ) => {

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

		QUnit.test( 'copy replaces existing levels', ( assert ) => {

			const source = new LOD();
			const high = new Object3D();
			const low = new Object3D();

			high.name = 'high';
			low.name = 'low';
			source.addLevel( high, 0, 0.05 );
			source.addLevel( low, 100, 0.1 );

			const target = new LOD();
			const obsolete = new Object3D();
			const unrelated = new Object3D();
			const levels = target.levels;

			target.addLevel( obsolete, 50 );
			target.add( unrelated );
			target.copy( source );

			assert.strictEqual( target.levels, levels, 'The levels array is retained.' );
			assert.strictEqual( target.levels.length, 2, 'Only the source levels are copied.' );
			assert.strictEqual( obsolete.parent, null, 'The obsolete level object is detached.' );
			assert.strictEqual( unrelated.parent, target, 'Unrelated children are retained.' );
			assert.strictEqual( target.children.length, 3, 'The children contain the copied levels and unrelated child.' );
			assert.strictEqual( target.getObjectForDistance( 75 ).name, 'high', 'Distance selection uses a copied source level.' );
			assert.deepEqual( target.levels.map( level => level.distance ), [ 0, 100 ], 'The source distances are copied.' );
			assert.deepEqual( target.levels.map( level => level.hysteresis ), [ 0.05, 0.1 ], 'The source hysteresis is copied.' );
			assert.notStrictEqual( target.levels[ 0 ].object, high, 'The high detail level is cloned.' );
			assert.strictEqual( high.parent, source, 'The original high detail level stays in the source.' );
			assert.strictEqual( low.parent, source, 'The original low detail level stays in the source.' );

			const previousObjects = target.levels.map( level => level.object );
			target.copy( source );

			assert.strictEqual( target.levels.length, 2, 'Repeated copying does not add duplicate levels.' );
			assert.strictEqual( target.children.length, 3, 'Repeated copying does not add duplicate children.' );
			assert.ok( previousObjects.every( object => object.parent === null ), 'Previously copied level objects are detached.' );
			assert.strictEqual( unrelated.parent, target, 'Repeated copying retains unrelated children.' );
			assert.strictEqual( source.levels.length, 2, 'Copying does not change the source levels.' );

		} );

		QUnit.test( 'copy from an empty LOD', ( assert ) => {

			const target = new LOD();
			const obsolete = new Object3D();
			const unrelated = new Object3D();
			const levels = target.levels;

			target.addLevel( obsolete, 50 );
			target.add( unrelated );
			target.copy( new LOD() );

			assert.strictEqual( target.levels, levels, 'The levels array is retained.' );
			assert.strictEqual( target.levels.length, 0, 'The target has no levels after copying an empty LOD.' );
			assert.strictEqual( target.getObjectForDistance( 75 ), null, 'No obsolete level remains selectable.' );
			assert.strictEqual( obsolete.parent, null, 'The obsolete level object is detached.' );
			assert.strictEqual( unrelated.parent, target, 'Unrelated children are retained.' );
			assert.deepEqual( target.children, [ unrelated ], 'Only the unrelated child remains.' );

		} );

		QUnit.test( 'addLevel', ( assert ) => {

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

		QUnit.test( 'getObjectForDistance', ( assert ) => {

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

		QUnit.test( 'update with transition', ( assert ) => {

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

		QUnit.test( 'raycast', ( assert ) => {

			const lod = new LOD();
			const raycaster = new Raycaster();
			const intersections = [];

			lod.raycast( raycaster, intersections );

			assert.strictEqual( intersections.length, 0, 'Does not fail if raycasting is used with a LOD object without levels.' );

		} );

	} );

} );
