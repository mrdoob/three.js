import { Interpolant } from '../../../../src/math/Interpolant.js';
import { LinearInterpolant } from '../../../../src/math/interpolants/LinearInterpolant.js';
import { CubicInterpolant } from '../../../../src/math/interpolants/CubicInterpolant.js';
import { WrapAroundEnding, ZeroSlopeEnding } from '../../../../src/constants.js';

export default QUnit.module( 'Maths', () => {

	QUnit.module( 'Interpolant', () => {

		// Since this is an abstract base class, we have to make it concrete in order
		// to QUnit.test its functionality...

		class Mock extends Interpolant {

			constructor( parameterPositions, sampleValues, sampleSize, resultBuffer ) {

				super( parameterPositions, sampleValues, sampleSize, resultBuffer );

			}

		}

		Mock.prototype.intervalChanged_ = function intervalChanged( i1, t0, t1 ) {

			if ( Mock.calls !== null ) {

				Mock.calls.push( {
					func: 'intervalChanged',
					args: [ i1, t0, t1 ]
				} );

			}

		};

		Mock.prototype.interpolate_ = function interpolate( i1, t0, t, t1 ) {

			if ( Mock.calls !== null ) {

				Mock.calls.push( {
					func: 'interpolate',
					args: [ i1, t0, t, t1 ]
				} );

			}

			return this.copySampleValue_( i1 - 1 );

		};

		// Call capturing facility

		Mock.calls = null;

		// The seek of Interpolant.evaluate() when it read the parameter positions out of range, as a reference

		function evaluateReference( t ) {

			const pp = this.parameterPositions;
			let i1 = this._cachedIndex,
				t1 = pp[ i1 ],
				t0 = pp[ i1 - 1 ];

			validate_interval: {

				seek: {

					let right;

					linear_scan: {

						//- See http://jsperf.com/comparison-to-undefined/3
						//- slower code:
						//-
						//- 				if ( t >= t1 || t1 === undefined ) {
						forward_scan: if ( ! ( t < t1 ) ) {

							for ( let giveUpAt = i1 + 2; ; ) {

								if ( t1 === undefined ) {

									if ( t < t0 ) break forward_scan;

									// after end

									i1 = pp.length;
									this._cachedIndex = i1;
									return this.copySampleValue_( i1 - 1 );

								}

								if ( i1 === giveUpAt ) break; // this loop

								t0 = t1;
								t1 = pp[ ++ i1 ];

								if ( t < t1 ) {

									// we have arrived at the sought interval
									break seek;

								}

							}

							// prepare binary search on the right side of the index
							right = pp.length;
							break linear_scan;

						}

						//- slower code:
						//-					if ( t < t0 || t0 === undefined ) {
						if ( ! ( t >= t0 ) ) {

							// looping?

							const t1global = pp[ 1 ];

							if ( t < t1global ) {

								i1 = 2; // + 1, using the scan for the details
								t0 = t1global;

							}

							// linear reverse scan

							for ( let giveUpAt = i1 - 2; ; ) {

								if ( t0 === undefined ) {

									// before start

									this._cachedIndex = 0;
									return this.copySampleValue_( 0 );

								}

								if ( i1 === giveUpAt ) break; // this loop

								t1 = t0;
								t0 = pp[ -- i1 - 1 ];

								if ( t >= t0 ) {

									// we have arrived at the sought interval
									break seek;

								}

							}

							// prepare binary search on the left side of the index
							right = i1;
							i1 = 0;
							break linear_scan;

						}

						// the interval is valid

						break validate_interval;

					} // linear scan

					// binary search

					while ( i1 < right ) {

						const mid = ( i1 + right ) >>> 1;

						if ( t < pp[ mid ] ) {

							right = mid;

						} else {

							i1 = mid + 1;

						}

					}

					t1 = pp[ i1 ];
					t0 = pp[ i1 - 1 ];

					// check boundary cases, again

					if ( t0 === undefined ) {

						this._cachedIndex = 0;
						return this.copySampleValue_( 0 );

					}

					if ( t1 === undefined ) {

						i1 = pp.length;
						this._cachedIndex = i1;
						return this.copySampleValue_( i1 - 1 );

					}

				} // seek

				this._cachedIndex = i1;

				this.intervalChanged_( i1, t0, t1 );

			} // validate_interval

			return this.interpolate_( i1, t0, t, t1 );

		}

		// Tests

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const interpolant = new Mock( null, [ 1, 11, 2, 22, 3, 33 ], 2, [] );
			assert.strictEqual(
				interpolant instanceof Interpolant, true,
				'Mock extends from Interpolant'
			);

		} );

		// PRIVATE
		QUnit.test( 'copySampleValue_', ( assert ) => {

			const interpolant = new Mock( null, [ 1, 11, 2, 22, 3, 33 ], 2, [] );

			assert.deepEqual( interpolant.copySampleValue_( 0 ), [ 1, 11 ], 'sample fetch (0)' );
			assert.deepEqual( interpolant.copySampleValue_( 1 ), [ 2, 22 ], 'sample fetch (1)' );
			assert.deepEqual( interpolant.copySampleValue_( 2 ), [ 3, 33 ], 'first sample (2)' );

		} );

		QUnit.test( 'evaluate -> intervalChanged_ / interpolate_', ( assert ) => {

			let actual, expect;

			const interpolant = new Mock( [ 11, 22, 33, 44, 55, 66, 77, 88, 99 ], null, 0, null );

			Mock.calls = [];
			interpolant.evaluate( 11 );

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 1, 11, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 11, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 12 ); // same interval

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 12, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 1, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 22 ); // step forward

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 2, 22, 33 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 2, 22, 22, 33 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2 );

			Mock.calls = [];
			interpolant.evaluate( 21 ); // step back

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 1, 11, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 21, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 20 ); // same interval

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 20, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 1, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 43 ); // two steps forward

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 3, 33, 44 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 3, 33, 43, 44 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 12 ); // two steps back

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 1, 11, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 12, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 77 ); // random access

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 7, 77, 88 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 7, 77, 77, 88 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 80 ); // same interval

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'interpolate',
				args: [ 7, 77, 80, 88 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 1, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 36 ); // random access

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 3, 33, 44 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 3, 33, 36, 44 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 24 ); // fast reset / loop (2nd)

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 2, 22, 33 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 2, 22, 24, 33 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

			Mock.calls = [];
			interpolant.evaluate( 16 ); // fast reset / loop (2nd)

			actual = Mock.calls[ 0 ];
			expect = {
				func: 'intervalChanged',
				args: [ 1, 11, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			actual = Mock.calls[ 1 ];
			expect = {
				func: 'interpolate',
				args: [ 1, 11, 16, 22 ]
			};
			assert.deepEqual( actual, expect, JSON.stringify( expect ) );

			assert.ok( Mock.calls.length === 2, 'no further calls' );

		} );

		QUnit.test( 'evaluate matches the reference implementation', ( assert ) => {

			let seed = 1;
			const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;

			const same = ( a, b ) => a.length === b.length && a.every( ( value, i ) => Object.is( value, b[ i ] ) );

			// records the intervals of the evaluations, next to the results

			const record = ( Class ) => class extends Class {

				constructor( ...args ) {

					super( ...args );

					this.calls = [];

				}

				intervalChanged_( i1, t0, t1 ) {

					this.calls.push( 0, i1, t0, t1 );

					return super.intervalChanged_( i1, t0, t1 );

				}

				interpolate_( i1, t0, t, t1 ) {

					this.calls.push( 1, i1, t0, t, t1 );

					return super.interpolate_( i1, t0, t, t1 );

				}

			};

			let evaluations = 0;
			let differences = 0;

			for ( const Class of [ Mock, LinearInterpolant, CubicInterpolant ].map( record ) ) {

				for ( let c = 0; c < 300; c ++ ) {

					// from no position up to eight, some of them are equal
					const count = c % 9;
					const times = [];
					const values = [];
					let time = random() * 2 - 1;

					for ( let i = 0; i < count; i ++ ) {

						times.push( time );
						values.push( random(), random() );
						time += random() < 0.2 ? 0 : random();

					}

					const positions = [ Array, Float32Array, Float64Array ][ c % 3 ].from( times );
					const samples = Float64Array.from( values );

					const actual = new Class( positions, samples, 2, new Float64Array( 2 ) );
					const expected = new Class( positions, samples, 2, new Float64Array( 2 ) );

					actual._cachedIndex = expected._cachedIndex = Math.floor( random() * ( count + 1 ) );
					actual.settings = expected.settings = c % 2 === 0 ? null : { endingStart: WrapAroundEnding, endingEnd: ZeroSlopeEnding };

					let t = 0;

					for ( let i = 0; i < 24; i ++ ) {

						let query = t;
						const r = random();

						if ( r < 0.15 && count > 0 ) {

							// exactly on a position
							query = t = positions[ Math.floor( random() * count ) ];

						} else if ( r < 0.25 ) {

							query = [ NaN, Infinity, - Infinity, - 0 ][ Math.floor( random() * 4 ) ];

						} else if ( r < 0.6 ) {

							// a small step
							query = t += ( random() - 0.5 ) * 0.5;

						} else {

							// random access, also before the first and after the last position
							query = t = ( random() * 2 - 1 ) * ( count + 1 );

						}

						const result = Array.from( actual.evaluate( query ) );
						const reference = Array.from( evaluateReference.call( expected, query ) );

						evaluations ++;

						if ( ! same( result, reference ) || ! same( actual.calls, expected.calls ) || actual._cachedIndex !== expected._cachedIndex ) differences ++;

					}

				}

			}

			assert.strictEqual( evaluations, 21600, 'evaluated' );
			assert.strictEqual( differences, 0, 'all results, intervals and cached indices are the same as with the reference' );

		} );

		QUnit.test( 'evaluate does not read the parameter positions out of range', ( assert ) => {

			// the position out of range is undefined, so the interval can not be kept as numbers by the engine

			let outOfRange = 0;

			const positions = new Proxy( new Float32Array( [ 0, 1, 2, 3, 4 ] ), {

				get( target, property ) {

					if ( typeof property === 'string' && /^-?\d+$/.test( property ) ) {

						const index = Number( property );

						if ( index < 0 || index >= target.length ) outOfRange ++;

					}

					return Reflect.get( target, property );

				}

			} );

			const interpolant = new Mock( positions, new Float32Array( 10 ), 2, new Float32Array( 2 ) );

			// forward, backward, random access, before the first and after the last position
			for ( const t of [ 0, 0.5, 1.5, 2.5, 3.5, 4.5, 3.5, 2.5, 0.5, - 1, 2, 10, 1, - 1 ] ) interpolant.evaluate( t );

			assert.strictEqual( outOfRange, 0, 'no position is read out of range' );

		} );

	} );

} );
