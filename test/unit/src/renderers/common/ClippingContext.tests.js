import { assert, describe, test } from 'vitest';

import { ArrayCamera } from '../../../../../src/cameras/ArrayCamera.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Plane } from '../../../../../src/math/Plane.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';
import { ClippingGroup } from '../../../../../src/objects/ClippingGroup.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import ClippingContext from '../../../../../src/renderers/common/ClippingContext.js';

function createGroup( ...constants ) {

	const group = new ClippingGroup();
	group.clippingPlanes = constants.map( constant => new Plane( new Vector3( 1, 0, 0 ), constant ) );

	return group;

}

function getConstants( planes ) {

	return planes.map( plane => plane.w );

}

function distance( point, plane ) {

	return point.x * plane.x + point.y * plane.y + point.z * plane.z - plane.w;

}

describe( 'Renderers', () => {

	describe( 'Common', () => {

		describe( 'ClippingContext', () => {

			test( 'updateGlobal', () => {

				const scene = new Scene();
				const root = new ClippingContext();

				const parent = new ClippingGroup();
				parent.clippingPlanes = [ new Plane( new Vector3( 1, 2, 3 ).normalize(), - 2 ) ];

				const child = new ClippingGroup();
				child.clipIntersection = true;
				child.clippingPlanes = [ new Plane( new Vector3( - 2, 1, 1 ).normalize(), 3 ) ];

				const worldPoint = new Vector3( 4, - 1, 2 );

				// ArrayCamera: planes are shared by all sub-cameras, so they must stay in world space.

				const arrayCamera = new ArrayCamera();
				arrayCamera.position.set( 8, - 4, 3 );
				arrayCamera.rotation.set( 0.4, 0.7, - 0.2 );
				arrayCamera.updateMatrixWorld();

				root.updateGlobal( scene, arrayCamera );
				const context = root.getGroupContext( parent ).getGroupContext( child );

				assert.ok( Math.abs( distance( worldPoint, context.unionPlanes[ 0 ] ) + parent.clippingPlanes[ 0 ].distanceToPoint( worldPoint ) ) < 1e-12, 'ArrayCamera union planes are in world space' );
				assert.ok( Math.abs( distance( worldPoint, context.intersectionPlanes[ 0 ] ) + child.clippingPlanes[ 0 ].distanceToPoint( worldPoint ) ) < 1e-12, 'ArrayCamera intersection planes are in world space' );

				// Ordinary camera: planes are in view space.

				const camera = new PerspectiveCamera();
				camera.position.set( - 3, 7, 5 );
				camera.rotation.set( 0.5, - 0.6, 0.2 );
				camera.updateMatrixWorld();

				root.updateGlobal( scene, camera );
				const viewPoint = worldPoint.clone().applyMatrix4( camera.matrixWorldInverse );

				assert.strictEqual( root.getGroupContext( parent ).getGroupContext( child ), context, 'group contexts are reused when switching cameras' );
				assert.ok( Math.abs( distance( viewPoint, context.unionPlanes[ 0 ] ) + parent.clippingPlanes[ 0 ].distanceToPoint( worldPoint ) ) < 1e-12, 'union planes are in view space' );
				assert.ok( Math.abs( distance( viewPoint, context.intersectionPlanes[ 0 ] ) + child.clippingPlanes[ 0 ].distanceToPoint( worldPoint ) ) < 1e-12, 'intersection planes are in view space' );

			} );

			test( 'update', () => {

				const root = new ClippingContext();
				root.updateGlobal( new Scene(), new PerspectiveCamera() );

				const parentA = createGroup( 1 );
				const parentB = createGroup( 2 );
				const child = createGroup( 3 );

				const context = root.getGroupContext( parentA ).getGroupContext( child );
				const { unionPlanes, intersectionPlanes, cacheKey } = context;

				assert.deepEqual( getConstants( unionPlanes ), [ 1, 3 ], 'planes of the parent are inherited' );

				// different parent with the same version

				assert.strictEqual( root.getGroupContext( parentB ).version, root.getGroupContext( parentA ).version, 'parents have the same version' );

				root.getGroupContext( parentB ).getGroupContext( child );

				assert.deepEqual( getConstants( context.unionPlanes ), [ 2, 3 ], 'planes of the new parent are used' );
				assert.strictEqual( context.unionPlanes, unionPlanes, 'union planes array is reused' );
				assert.strictEqual( context.intersectionPlanes, intersectionPlanes, 'intersection planes array is reused' );
				assert.strictEqual( context.cacheKey, cacheKey, 'cache key does not change for the same number of planes' );

				// plane added to the parent

				parentB.clippingPlanes.push( new Plane( new Vector3( 1, 0, 0 ), 4 ) );
				root.getGroupContext( parentB ).getGroupContext( child );

				assert.deepEqual( getConstants( context.unionPlanes ), [ 2, 4, 3 ], 'planes added to the parent are inherited' );
				assert.notStrictEqual( context.cacheKey, cacheKey, 'cache key changes with the number of planes' );

			} );

			test( 'getGroupContext', () => {

				const root = new ClippingContext();
				root.updateGlobal( new Scene(), new PerspectiveCamera() );

				const parent = createGroup( 1 );
				const child = createGroup();

				const parentContext = root.getGroupContext( parent );

				assert.notStrictEqual( parentContext, root, 'group with planes has its own context' );
				assert.strictEqual( parentContext.getGroupContext( child ), parentContext, 'group without planes uses the parent context' );

				parent.clipIntersection = true;
				parent.clippingPlanes = [];

				assert.strictEqual( root.getGroupContext( parent ), root, 'group with removed planes uses the parent context' );

			} );

		} );

	} );

} );
