import { describe } from 'vitest';

import {
	cross, dot, float, hash, length, normalize, orthonormalBasis, select, sqrt, vec3, vec4
} from 'three/tsl';
import { gpuFuzzTest, gpuTest } from './gpu-test-utils.js';

// Asserts that tangent, bitangent and normal form a right-handed orthonormal basis.
function assertOrthonormal( assert, normal, message ) {

	const TBN = orthonormalBasis( normal );
	const tangent = TBN[ 0 ];
	const bitangent = TBN[ 1 ];

	assert.closeAbs( vec4( length( tangent ), length( bitangent ), dot( tangent, normal ), dot( bitangent, normal ) ), vec4( 1, 1, 0, 0 ), 1e-5, `${ message }: unit length and perpendicular to the normal` );
	assert.closeAbs( vec4( cross( tangent, bitangent ), dot( tangent, bitangent ) ), vec4( normal, 0 ), 1e-5, `${ message }: perpendicular and right-handed` );

}

describe( 'Nodes', () => {

	describe( 'TSL', () => {

		describe( 'orthonormalBasis()', () => {

			gpuTest( 'orthonormalBasis() matches the expected frame on the axes and in both hemispheres', ( { assert } ) => {

				const x = Math.sqrt( 3 ) / 2;
				const frames = [
					[[ 1, 0, 0 ], [ 0, 0, - 1 ], [ 0, 1, 0 ]],
					[[ - 1, 0, 0 ], [ 0, 0, 1 ], [ 0, 1, 0 ]],
					[[ 0, 1, 0 ], [ 1, 0, 0 ], [ 0, 0, - 1 ]],
					[[ 0, - 1, 0 ], [ 1, 0, 0 ], [ 0, 0, 1 ]],
					[[ 0, 0, 1 ], [ 1, 0, 0 ], [ 0, 1, 0 ]],
					[[ 0, 0, - 1 ], [ 1, 0, 0 ], [ 0, - 1, 0 ]],
					[[ x, 0, 0.5 ], [ 0.5, 0, - x ], [ 0, 1, 0 ]],
					[[ x, 0, - 0.5 ], [ 0.5, 0, x ], [ 0, - 1, 0 ]]
				];

				for ( const [ n, t, b ] of frames ) {

					const TBN = orthonormalBasis( vec3( ...n ) );
					const tangent = TBN[ 0 ];
					const bitangent = TBN[ 1 ];

					assert.closeAbs( tangent, vec3( ...t ), 1e-5, `tangent of (${ n.map( ( v ) => v.toFixed( 4 ) ) })` );
					assert.closeAbs( bitangent, vec3( ...b ), 1e-5, `bitangent of (${ n.map( ( v ) => v.toFixed( 4 ) ) })` );

				}

			} );

			gpuFuzzTest( 'orthonormalBasis() is orthonormal for random directions', 1024, ( { instanceIndex, assert } ) => {

				const seed = instanceIndex.toFloat();
				const normal = normalize( vec3( hash( seed.add( 1 ) ), hash( seed.add( 5000 ) ), hash( seed.add( 9000 ) ) ).sub( 0.5 ) );

				assertOrthonormal( assert, normal, 'random direction' );

			}, { maxSitesPerInstance: 2 } );

			gpuFuzzTest( 'orthonormalBasis() is orthonormal for directions near both poles', 1024, ( { instanceIndex, assert } ) => {

				const seed = instanceIndex.toFloat();
				const z = float( 1 ).sub( hash( seed.add( 1 ) ).mul( 0.002 ) );
				const r = sqrt( float( 1 ).sub( z.mul( z ) ) );
				const angle = hash( seed.add( 5000 ) ).mul( Math.PI * 2 );
				const side = select( hash( seed.add( 9000 ) ).lessThan( 0.5 ), float( 1 ), float( - 1 ) );
				const normal = vec3( r.mul( angle.cos() ), r.mul( angle.sin() ), z.mul( side ) );

				assertOrthonormal( assert, normal, 'near-pole direction' );

			}, { maxSitesPerInstance: 2 } );

			gpuFuzzTest( 'orthonormalBasis() is orthonormal on both sides of the equator', 1024, ( { instanceIndex, assert } ) => {

				const seed = instanceIndex.toFloat();
				const z = hash( seed.add( 1 ) ).sub( 0.5 ).mul( 0.0002 );
				const r = sqrt( float( 1 ).sub( z.mul( z ) ) );
				const angle = hash( seed.add( 5000 ) ).mul( Math.PI * 2 );
				const normal = vec3( r.mul( angle.cos() ), r.mul( angle.sin() ), z );

				assertOrthonormal( assert, normal, 'near-equator direction' );

			}, { maxSitesPerInstance: 2 } );

		} );

	} );

} );
