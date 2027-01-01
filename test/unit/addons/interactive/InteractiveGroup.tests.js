import { assert, describe, test } from 'vitest';

import { Group, Mesh, MeshBasicMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { InteractiveGroup } from '../../../../examples/jsm/interactive/InteractiveGroup.js';

const EVENT_TYPES = [ 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click' ];

function createScene() {

	// The plane is one unit in front of the origin, where the camera and the controllers are.

	const group = new InteractiveGroup();
	const mesh = new Mesh( new PlaneGeometry( 1, 1 ), new MeshBasicMaterial() );
	mesh.position.z = - 1;
	group.add( mesh );
	group.updateMatrixWorld( true );

	const events = [];

	for ( const type of EVENT_TYPES ) {

		mesh.addEventListener( type, ( event ) => events.push( event.type ) );

	}

	return { group, mesh, events };

}

function createController( group ) {

	const controller = new Group();
	group.listenToXRControllerEvents( controller );

	return controller;

}

function dispatch( controller, ...types ) {

	for ( const type of types ) controller.dispatchEvent( { type } );

}

describe( 'Addons', () => {

	describe( 'Interactive', () => {

		describe( 'InteractiveGroup', () => {

			test( 'XR press dispatches each event once and in browser order', () => {

				const { group, events } = createScene();
				const controller = createController( group );

				dispatch( controller, 'selectstart', 'select', 'selectend' );

				assert.deepEqual( events, [ 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click' ] );

			} );

			test( 'XR move dispatches pointer and mouse events', () => {

				const { group, events } = createScene();
				const controller = createController( group );

				dispatch( controller, 'move' );

				assert.deepEqual( events, [ 'pointermove', 'mousemove' ] );

			} );

			test( 'XR events carry the flipped uv of the intersection', () => {

				const { group, mesh } = createScene();
				const controller = createController( group );
				const points = [];

				mesh.addEventListener( 'pointerdown', ( event ) => points.push( event.data.clone() ) );
				mesh.addEventListener( 'mousedown', ( event ) => points.push( event.data.clone() ) );

				controller.position.set( 0.25, 0.25, 0 );
				controller.updateMatrixWorld( true );

				dispatch( controller, 'selectstart' );

				assert.strictEqual( points.length, 2 );

				for ( const point of points ) {

					assert.closeTo( point.x, 0.75, 1e-6 );
					assert.closeTo( point.y, 0.25, 1e-6 );

				}

			} );

			test( 'cancelled XR press does not click', () => {

				const { group, events } = createScene();
				const controller = createController( group );

				dispatch( controller, 'selectstart', 'selectend' );

				assert.deepEqual( events, [ 'pointerdown', 'mousedown', 'pointerup', 'mouseup' ] );

			} );

			test( 'XR press clicks only if it is released on the object', () => {

				const { group, events } = createScene();
				const controller = createController( group );

				dispatch( controller, 'selectstart', 'select' );

				controller.position.x = 10;
				controller.updateMatrixWorld( true );

				dispatch( controller, 'selectend' );

				controller.position.x = 0;
				controller.updateMatrixWorld( true );

				dispatch( controller, 'selectstart', 'selectend' );

				assert.notInclude( events, 'click' );

			} );

			test( 'XR press does not click if it starts and ends on different objects', () => {

				const { group, mesh, events } = createScene();
				const controller = createController( group );

				const other = new Mesh( mesh.geometry, mesh.material );
				other.position.set( 2, 0, - 1 );
				other.addEventListener( 'pointerup', () => events.push( 'other pointerup' ) );
				other.addEventListener( 'click', () => events.push( 'other click' ) );
				group.add( other );
				group.updateMatrixWorld( true );

				dispatch( controller, 'selectstart' );

				controller.position.x = 2;
				controller.updateMatrixWorld( true );

				dispatch( controller, 'select', 'selectend' );

				assert.deepEqual( events, [ 'pointerdown', 'mousedown', 'other pointerup' ] );

			} );

			test( 'controllers keep separate select states', () => {

				const { group, events } = createScene();
				const controller1 = createController( group );
				const controller2 = createController( group );

				dispatch( controller1, 'selectstart', 'select' );
				dispatch( controller2, 'selectstart', 'selectend' );

				assert.notInclude( events, 'click' );

				dispatch( controller1, 'selectend' );

				assert.strictEqual( events.filter( type => type === 'click' ).length, 1 );

			} );

			test( 'disconnect() stops XR events and forgets pending selects', () => {

				const { group, events } = createScene();
				const controller = createController( group );

				dispatch( controller, 'selectstart', 'select' );

				group.disconnect();
				events.length = 0;

				dispatch( controller, 'move', 'selectend' );
				assert.deepEqual( events, [] );

				group.listenToXRControllerEvents( controller );

				dispatch( controller, 'selectend' );
				assert.deepEqual( events, [ 'pointerup', 'mouseup' ] );

			} );

			test( 'DOM events are forwarded once each', () => {

				const { group, events } = createScene();
				const camera = new PerspectiveCamera();
				const canvas = document.createElement( 'canvas' );

				document.body.appendChild( canvas );
				group.listenToPointerEvents( { domElement: canvas }, camera );

				const rect = canvas.getBoundingClientRect();
				const clientX = rect.left + rect.width / 2;
				const clientY = rect.top + rect.height / 2;

				const types = [ 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click' ];

				for ( const type of types ) {

					canvas.dispatchEvent( new MouseEvent( type, { clientX, clientY } ) );

				}

				assert.deepEqual( events, types );

				group.disconnect();
				canvas.remove();

			} );

		} );

	} );

} );
