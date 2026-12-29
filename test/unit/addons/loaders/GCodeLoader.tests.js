import { assert, describe, test } from 'vitest';

import { GCodeLoader } from '../../../../examples/jsm/loaders/GCodeLoader.js';

// Returns the points of the extruded path of the given G-code.
function getPath( ...lines ) {

	const object = new GCodeLoader().parse( lines.join( '\n' ) );
	const position = object.children[ 0 ].geometry.attributes.position;
	const points = [];

	for ( let i = 0; i < position.count; i ++ ) {

		points.push( [ position.getX( i ), position.getY( i ), position.getZ( i ) ] );

	}

	return points;

}

function getLength( points ) {

	let length = 0;

	for ( let i = 0; i < points.length; i += 2 ) {

		const [ a, b ] = [ points[ i ], points[ i + 1 ] ];
		length += Math.hypot( b[ 0 ] - a[ 0 ], b[ 1 ] - a[ 1 ], b[ 2 ] - a[ 2 ] );

	}

	return length;

}

function assertPoint( actual, expected ) {

	expected.forEach( ( value, i ) => assert.closeTo( actual[ i ], value, 1e-4 ) );

}

describe( 'Addons', () => {

	describe( 'Loaders', () => {

		describe( 'GCodeLoader', () => {

			test( 'G2 and G3 with a center offset', () => {

				const clockwise = getPath( 'G1 X10 Y0', 'G2 X0 Y-10 I-10 J0 E1' );
				const counterclockwise = getPath( 'G1 X10 Y0', 'G3 X0 Y-10 I-10 J0 E1' );

				for ( const points of [ clockwise, counterclockwise ] ) {

					assertPoint( points[ 0 ], [ 10, 0, 0 ] );
					assertPoint( points[ points.length - 1 ], [ 0, - 10, 0 ] );
					points.forEach( point => assert.closeTo( Math.hypot( point[ 0 ], point[ 1 ] ), 10, 1e-4 ) );

				}

				assert.closeTo( getLength( clockwise ), 5 * Math.PI, 0.01, 'quarter circle' );
				assert.closeTo( getLength( counterclockwise ), 15 * Math.PI, 0.02, 'three quarters of a circle' );

			} );

			test( 'G2 and G3 with a radius', () => {

				const center = ( points ) => {

					const [ x, y ] = points[ Math.floor( points.length / 4 ) * 2 ];
					return [ x, y, 0 ];

				};

				const start = 'G1 X10 Y0';

				assertPoint( center( getPath( start, 'G2 X-10 Y0 R10 E1' ) ), [ 0, - 10, 0 ] );
				assertPoint( center( getPath( start, 'G3 X-10 Y0 R10 E1' ) ), [ 0, 10, 0 ] );

				assert.closeTo( getLength( getPath( start, 'G2 X0 Y-10 R10 E1' ) ), 5 * Math.PI, 0.01 );
				assert.closeTo( getLength( getPath( start, 'G3 X0 Y10 R10 E1' ) ), 5 * Math.PI, 0.01 );
				assert.closeTo( getLength( getPath( start, 'G2 X0 Y-10 R-10 E1' ) ), 15 * Math.PI, 0.02 );
				assert.closeTo( getLength( getPath( start, 'G3 X0 Y10 R-10 E1' ) ), 15 * Math.PI, 0.02 );

			} );

			test( 'G2 and G3 with identical start and end point', () => {

				const points = getPath( 'G1 X10 Y0 Z1', 'G2 I-10 Z2 E1' );

				assertPoint( points[ 0 ], [ 10, 0, 1 ] );
				assertPoint( points[ points.length - 1 ], [ 10, 0, 2 ] );
				assert.closeTo( getLength( points ), Math.hypot( 20 * Math.PI, 1 ), 0.03, 'one turn of a helix' );

			} );

			test( 'G2 and G3 with relative positioning', () => {

				const points = getPath( 'G1 X10 Y0', 'G91', 'G3 X-10 Y10 I-10 E1', 'G1 X5 E1' );

				assertPoint( points[ points.length - 3 ], [ 0, 10, 0 ] );
				assertPoint( points[ points.length - 1 ], [ 5, 10, 0 ] );

			} );

			test( 'G1 after an arc starts at the end of the arc', () => {

				const points = getPath( 'G1 X10 Y0', 'G3 X0 Y10 I-10 J0 E1', 'G1 X-5 Y10 E2' );

				assertPoint( points[ points.length - 2 ], [ 0, 10, 0 ] );
				assertPoint( points[ points.length - 1 ], [ - 5, 10, 0 ] );

			} );

		} );

	} );

} );
