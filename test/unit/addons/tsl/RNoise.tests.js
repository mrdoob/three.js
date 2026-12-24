import { assert, describe, test } from 'vitest';

import { float, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { rSequence, R1_STEPS, R2_STEPS, R3_STEPS, R4_STEPS } from '../../../../examples/jsm/tsl/utils/RNoise.js';
import { gpuTest } from '../../src/nodes/tsl/gpu-test-utils.js';

const stepTables = [ R1_STEPS, R2_STEPS, R3_STEPS, R4_STEPS ];
const outputTypes = [ float, vec2, vec3, vec4 ];

function referenceSteps( dimensions ) {

	// Solve phi^(d + 1) = phi + 1 independently of the exported tables.
	let low = 1, high = 2;
	for ( let i = 0; i < 53; i ++ ) {

		const mid = ( low + high ) / 2;
		if ( mid ** ( dimensions + 1 ) > mid + 1 ) high = mid;
		else low = mid;

	}

	const phi = ( low + high ) / 2;
	return Array.from( { length: dimensions }, ( _, component ) => Math.round( 2 ** 32 / phi ** ( component + 1 ) ) );

}

function referenceSample( index, step ) {

	const product = BigInt.asUintN( 32, BigInt( index ) * BigInt( step ) );
	return Number( product / 256n ) / 2 ** 24;

}

describe( 'Addons', () => {

	describe( 'TSL', () => {

		describe( 'RNoise', () => {

			test( 'R1 through R4 steps are rounded generalized golden-ratio powers', () => {

				for ( let dimensions = 1; dimensions <= 4; dimensions ++ ) {

					assert.deepEqual( stepTables[ dimensions - 1 ], referenceSteps( dimensions ), `R${ dimensions } steps` );

				}

			} );

			gpuTest( 'rSequence() matches R1 through R4 fixed-point samples at large indices', ( { assert } ) => {

				// 0xebb34377 times the R1 step wraps to 0xffffffff. Converting
				// that product directly to f32 would round the sample to 1.
				const indices = [ 2 ** 20 + 1, 2 ** 24, 2 ** 24 + 1, 0x7fffffff, 0x80000000, 0xebb34377, 0xfffffffe, 0xffffffff ];

				for ( let dimensions = 1; dimensions <= 4; dimensions ++ ) {

					const steps = referenceSteps( dimensions );
					const outputType = outputTypes[ dimensions - 1 ];
					for ( const index of indices ) {

						const expected = outputType( ...steps.map( ( step ) => referenceSample( index, step ) ) );
						assert.eq( rSequence( uniform( index, 'uint' ), dimensions ), expected, `R${ dimensions } at index ${ index }` );

					}

				}

			} );

		} );

	} );

} );
