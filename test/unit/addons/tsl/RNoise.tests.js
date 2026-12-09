import { Vector2 } from 'three';
import { float, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bindAnalyticNoise, rSequence, R1_STEPS, R2_STEPS, R3_STEPS, R4_STEPS } from '../../../../examples/jsm/tsl/utils/RNoise.js';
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

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'RNoise', () => {

			QUnit.test( 'R1 through R4 steps are rounded generalized golden-ratio powers', ( assert ) => {

				for ( let dimensions = 1; dimensions <= 4; dimensions ++ ) {

					assert.deepEqual( stepTables[ dimensions - 1 ], referenceSteps( dimensions ), `R${ dimensions } steps` );

				}

			} );

			gpuTest( 'rSequence() matches uint32 fixed-point samples for R1 through R4', ( { assert } ) => {

				// 0xebb34377 times the R1 step wraps to 0xffffffff. Converting
				// that product directly to f32 would round the sample to 1.
				const indices = [ 0, 1, 2, 2 ** 20 + 1, 2 ** 24, 2 ** 24 + 1, 0x7fffffff, 0x80000000, 0xebb34377, 0xfffffffe, 0xffffffff ];

				for ( let dimensions = 1; dimensions <= 4; dimensions ++ ) {

					const steps = referenceSteps( dimensions );
					const outputType = outputTypes[ dimensions - 1 ];
					for ( const index of indices ) {

						const expected = outputType( ...steps.map( ( step ) => referenceSample( index, step ) ) );
						assert.eq( rSequence( uniform( index, 'uint' ), dimensions ), expected, `R${ dimensions } at index ${ index }` );

					}

				}

			} );

			gpuTest( 'bindAnalyticNoise() shifts by the seeded R2 offset at large indices', ( { assert } ) => {

				const steps = referenceSteps( 2 );
				const tileSize = 32;
				for ( const [ width, height, seed ] of [[ 64, 128, 0 ], [ 128, 64, 47 ]] ) {

					const resolution = uniform( new Vector2( width, height ) );
					const noise = seed === 0 ? bindAnalyticNoise( resolution ) : bindAnalyticNoise( resolution, seed );

					for ( const frame of [ 0, 2 ** 20 + 1, 2 ** 24, 2 ** 24 + 1 ] ) {

						const x = 31, y = 29;
						const [ shiftX, shiftY ] = steps.map( ( step ) => Math.floor( referenceSample( frame + seed, step ) * tileSize ) );
						const shiftedX = ( x + shiftX ) % tileSize;
						const shiftedY = ( y + shiftY ) % tileSize;

						const uv = uniform( new Vector2( ( x + 0.5 ) / width, ( y + 0.5 ) / height ) );
						const shiftedUV = uniform( new Vector2( ( shiftedX + 0.5 ) / width, ( shiftedY + 0.5 ) / height ) );

						// Cancel the seed in the temporal index so the reference
						// samples the shifted pixel with zero shader offset.
						const actual = noise( uv, uniform( frame, 'int' ) );
						const expected = noise( shiftedUV, uniform( - seed, 'int' ) );
						assert.eq( actual, expected, `seed ${ seed } at frame ${ frame }` );

					}

				}

			} );

		} );

	} );

} );
