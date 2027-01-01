import { afterEach, assert, describe, test } from 'vitest';

import { Vector2 } from 'three';
import { HTMLMesh } from '../../../../examples/jsm/interactive/HTMLMesh.js';
import { GUI } from '../../../../examples/jsm/libs/lil-gui.module.min.js';

const EVENT_TYPES = [ 'pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'click' ];
const PRESS = [ 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click' ];
const MOVE = [ 'pointermove', 'mousemove' ];

const LEFT = new Vector2( 0.25, 0.5 );
const RIGHT = new Vector2( 0.75, 0.5 );

const disposables = [];

function createPage( options ) {

	// Two buttons side by side, each covers one half of the page.

	const dom = document.createElement( 'div' );
	dom.style.cssText = 'position: fixed; left: 0; top: 0; width: 200px; height: 100px;';

	const [ left, right ] = [ 0, 100 ].map( x => {

		const button = document.createElement( 'button' );
		button.style.cssText = `position: absolute; left: ${ x }px; top: 0; width: 100px; height: 100px;`;
		dom.appendChild( button );

		return button;

	} );

	document.body.appendChild( dom );

	const mesh = new HTMLMesh( dom, options );

	disposables.push( () => {

		mesh.dispose();
		dom.remove();

	} );

	return { mesh, dom, left, right };

}

function record( element ) {

	const events = [];

	for ( const type of EVENT_TYPES ) {

		element.addEventListener( type, ( event ) => events.push( event ) );

	}

	return events;

}

function dispatch( mesh, types, data ) {

	for ( const type of types ) mesh.dispatchEvent( { type, data } );

}

function testSlider( options ) {

	const parameters = { value: 0 };
	const gui = new GUI( { width: 300 } );
	const controller = gui.add( parameters, 'value', 0, 1 );
	const mesh = new HTMLMesh( gui.domElement, options );

	const page = gui.domElement.getBoundingClientRect();
	const slider = controller.domElement.querySelector( '.slider' ).getBoundingClientRect();

	const at = ( position ) => new Vector2(
		( slider.left + slider.width * position - page.left ) / page.width,
		( slider.top + slider.height / 2 - page.top ) / page.height
	);

	dispatch( mesh, [ 'pointerdown', 'mousedown' ], at( 0.25 ) );
	assert.closeTo( parameters.value, 0.25, 0.02 );

	dispatch( mesh, MOVE, at( 0.75 ) );
	assert.closeTo( parameters.value, 0.75, 0.02 );

	dispatch( mesh, [ 'pointerup', 'mouseup', 'click' ], at( 0.75 ) );
	dispatch( mesh, MOVE, at( 0.5 ) );
	assert.closeTo( parameters.value, 0.75, 0.02, 'the slider is released' );

	mesh.dispose();
	gui.destroy();

}

const getTypes = events => events.map( event => event.type );

describe( 'Addons', () => {

	describe( 'Interactive', () => {

		describe( 'HTMLMesh', () => {

			afterEach( () => {

				while ( disposables.length > 0 ) disposables.pop()();

			} );

			test( 'dispatches pointer and mouse events once each', () => {

				const { mesh, left, right } = createPage();
				const leftEvents = record( left );
				const rightEvents = record( right );

				dispatch( mesh, [ ...MOVE, ...PRESS ], LEFT );

				assert.deepEqual( getTypes( leftEvents ), [ ...MOVE, ...PRESS ] );
				assert.deepEqual( getTypes( rightEvents ), [] );

			} );

			test( 'events have the matching class, position and button state', () => {

				const { mesh, left } = createPage();
				const events = record( left );

				dispatch( mesh, [ ...MOVE, 'pointerdown', 'mousedown', ...MOVE, 'pointerup', 'mouseup', 'click' ], LEFT );

				for ( const event of events ) {

					assert.strictEqual( event instanceof PointerEvent, event.type.startsWith( 'pointer' ), event.type );
					assert.strictEqual( event.clientX, 50 );
					assert.strictEqual( event.clientY, 50 );

				}

				assert.deepEqual( events.map( event => event.buttons ), [ 0, 0, 1, 1, 1, 1, 0, 0, 0 ] );
				assert.isTrue( events[ 0 ].isPrimary );

			} );

			test( 'preventDefault() on pointerdown suppresses the mouse events but not the click', () => {

				const { mesh, left } = createPage();
				const events = record( left );
				left.addEventListener( 'pointerdown', event => event.preventDefault(), { once: true } );

				dispatch( mesh, [ 'pointerdown', 'mousedown', ...MOVE, 'pointerup', 'mouseup', 'click' ], LEFT );
				assert.deepEqual( getTypes( events ), [ 'pointerdown', 'pointermove', 'pointerup', 'click' ] );

				// The next move and press are not affected

				events.length = 0;
				dispatch( mesh, [ ...MOVE, ...PRESS ], LEFT );
				assert.deepEqual( getTypes( events ), [ ...MOVE, ...PRESS ] );

			} );

			test( 'preventDefault() is reset by the next press if the release was missed', () => {

				const { mesh, left } = createPage();
				const events = record( left );
				left.addEventListener( 'pointerdown', event => event.preventDefault(), { once: true } );

				dispatch( mesh, [ 'pointerdown', 'mousedown' ], LEFT );

				events.length = 0;
				dispatch( mesh, PRESS, LEFT );
				assert.deepEqual( getTypes( events ), PRESS );

			} );

			test( 'preventDefault() on other events does not suppress mouse events', () => {

				const { mesh, left } = createPage();
				const events = record( left );
				left.addEventListener( 'pointermove', event => event.preventDefault() );
				left.addEventListener( 'pointerup', event => event.preventDefault() );

				dispatch( mesh, [ ...MOVE, ...PRESS ], LEFT );
				assert.deepEqual( getTypes( events ), [ ...MOVE, ...PRESS ] );

			} );

			test( 'click is only dispatched to elements the press started on', () => {

				const { mesh, dom, left, right } = createPage();
				const leftEvents = record( left );
				const rightEvents = record( right );
				const domEvents = record( dom );

				dispatch( mesh, [ 'pointerdown', 'mousedown' ], LEFT );
				dispatch( mesh, [ 'pointerup', 'mouseup', 'click' ], RIGHT );

				assert.notInclude( getTypes( leftEvents ), 'click' );
				assert.notInclude( getTypes( rightEvents ), 'click' );
				assert.include( getTypes( domEvents ), 'click', 'the common ancestor is clicked, like in a browser' );

			} );

			test( 'click works without a preceding press', () => {

				const { mesh, left } = createPage();
				const events = record( left );

				dispatch( mesh, [ 'click' ], LEFT );
				assert.deepEqual( getTypes( events ), [ 'click' ] );

			} );

			test( 'lil-gui sliders can be dragged', () => testSlider() );

			test( 'legacyEvents only dispatches mouse events', () => {

				const { mesh, left } = createPage( { legacyEvents: true } );
				const events = record( left );
				left.addEventListener( 'mousedown', event => event.preventDefault() );

				dispatch( mesh, [ ...MOVE, ...PRESS ], LEFT );

				assert.deepEqual( getTypes( events ), [ 'mousemove', 'mousedown', 'mouseup', 'click' ] );
				assert.isTrue( events.every( event => event.cancelable === false ) );

			} );

			test( 'lil-gui sliders can be dragged with legacyEvents', () => testSlider( { legacyEvents: true } ) );

			test( 'dispose() removes all event listeners', () => {

				const { mesh, left } = createPage();
				const events = record( left );

				mesh.dispose();
				dispatch( mesh, [ ...MOVE, ...PRESS ], LEFT );

				assert.deepEqual( events, [] );

			} );

		} );

	} );

} );
