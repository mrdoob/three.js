import {
	cross, dot, float, hash, length, normalize, orthonormalBasis, select, sqrt, vec3, vec4
} from 'three/tsl';
import { gpuFuzzTest, gpuTest } from './gpu-test-utils.js';

// Reference transliteration of orthonormalBasis() in MathUtils.js.
function orthonormalBasisJS( n ) {

	const up = Math.abs( n[ 2 ] ) < 0.999 ? [ 0, 0, 1 ] : [ 1, 0, 0 ];
	const crossJS = ( a, b ) => [ a[ 1 ] * b[ 2 ] - a[ 2 ] * b[ 1 ], a[ 2 ] * b[ 0 ] - a[ 0 ] * b[ 2 ], a[ 0 ] * b[ 1 ] - a[ 1 ] * b[ 0 ] ];
	const t = crossJS( up, n );
	const l = Math.hypot( ...t );
	const tangent = t.map( ( v ) => v / l );

	return [ tangent, crossJS( n, tangent ) ];

}

function normalizeJS( v ) {

	const l = Math.hypot( ...v );
	return v.map( ( c ) => c / l );

}

// Asserts that tangent, bitangent and normal form a right-handed orthonormal basis.
function assertOrthonormal( assert, normal, message ) {

	const [ tangent, bitangent ] = orthonormalBasis( normal );

	assert.closeAbs( vec4( length( tangent ), length( bitangent ), dot( tangent, normal ), dot( bitangent, normal ) ), vec4( 1, 1, 0, 0 ), 1e-5, `${ message }: unit length and perpendicular to the normal` );
	assert.closeAbs( vec4( cross( tangent, bitangent ), dot( tangent, bitangent ) ), vec4( normal, 0 ), 1e-5, `${ message }: perpendicular and right-handed` );

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'orthonormalBasis()', () => {

			gpuTest( 'orthonormalBasis() matches its formula on the axes and around the 0.999 switch', ( { assert } ) => {

				const normals = [
					[ 1, 0, 0 ], [ - 1, 0, 0 ],
					[ 0, 1, 0 ], [ 0, - 1, 0 ],
					[ 0, 0, 1 ], [ 0, 0, - 1 ],
					[ Math.sqrt( 1 - 0.9989 ** 2 ), 0, 0.9989 ], // just below the switch, uses +Z as up
					[ 0, Math.sqrt( 1 - 0.9991 ** 2 ), - 0.9991 ], // just above the switch, uses +X as up
					normalizeJS( [ 1e-4, 0, 1 ] ),
					normalizeJS( [ 1, 1, 1 ] )
				];

				for ( const n of normals ) {

					const [ t, b ] = orthonormalBasisJS( n );
					const [ tangent, bitangent ] = orthonormalBasis( vec3( ...n ) );

					assert.closeAbs( tangent, vec3( ...t ), 1e-5, `tangent of (${ n.map( ( v ) => v.toFixed( 4 ) ) })` );
					assert.closeAbs( bitangent, vec3( ...b ), 1e-5, `bitangent of (${ n.map( ( v ) => v.toFixed( 4 ) ) })` );

				}

			} );

			gpuTest( 'orthonormalBasis() is orthonormal on the axes, including the poles that need the fallback axis', ( { assert } ) => {

				assertOrthonormal( assert, vec3( 1, 0, 0 ), '+X' );
				assertOrthonormal( assert, vec3( 0, - 1, 0 ), '-Y' );
				assertOrthonormal( assert, vec3( 0, 0, 1 ), '+Z' );
				assertOrthonormal( assert, vec3( 0, 0, - 1 ), '-Z' );

			} );

			gpuFuzzTest( 'orthonormalBasis() is orthonormal for random directions', 1024, ( { instanceIndex, assert } ) => {

				const seed = instanceIndex.toFloat();
				const normal = normalize( vec3( hash( seed.add( 1 ) ), hash( seed.add( 5000 ) ), hash( seed.add( 9000 ) ) ).sub( 0.5 ) );

				assertOrthonormal( assert, normal, 'random direction' );

			}, { maxSitesPerInstance: 2 } );

			gpuFuzzTest( 'orthonormalBasis() is orthonormal for directions near the poles, on both sides of the switch', 1024, ( { instanceIndex, assert } ) => {

				// |z| in [0.998, 1], straddling the 0.999 switch, in random azimuths at both poles.
				const seed = instanceIndex.toFloat();
				const z = float( 1 ).sub( hash( seed.add( 1 ) ).mul( 0.002 ) );
				const r = sqrt( float( 1 ).sub( z.mul( z ) ) );
				const angle = hash( seed.add( 5000 ) ).mul( Math.PI * 2 );
				const side = select( hash( seed.add( 9000 ) ).lessThan( 0.5 ), float( 1 ), float( - 1 ) );
				const normal = vec3( r.mul( angle.cos() ), r.mul( angle.sin() ), z.mul( side ) );

				assertOrthonormal( assert, normal, 'near-pole direction' );

			}, { maxSitesPerInstance: 2 } );

		} );

	} );

} );
