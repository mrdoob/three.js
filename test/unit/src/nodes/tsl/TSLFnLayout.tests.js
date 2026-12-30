import { describe } from 'vitest';

import { Fn, float, glslFn, sampler, texture, uniform, vec2, wgslFn } from 'three/tsl';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { gpuTest } from './gpu-test-utils.js';

// The code of a Fn() with a layout is shared by the shaders of a backend. Uniforms and
// textures that the function reads are declared and named per shader, so each of the
// shaders below has to get its own working copy of the function.

const scale = uniform( 3 );
const offset = uniform( 0.5 );

const scaleByUniforms = Fn( ( [ x ] ) => x.mul( scale ).add( offset ) ).setLayout( {
	name: 'scaleByUniforms',
	type: 'float',
	inputs: [ { name: 'x', type: 'float' } ]
} );

const lookup = new DataTexture( new Uint8Array( [ 51, 102, 153, 255 ] ), 1, 1 );
lookup.needsUpdate = true;

const sampleLookup = Fn( ( [ p ] ) => texture( lookup, p ).level( 0 ).x ).setLayout( {
	name: 'sampleLookup',
	type: 'float',
	inputs: [ { name: 'p', type: 'vec2' } ]
} );

const doubleWGSL = wgslFn( 'fn doubleValue( x : f32 ) -> f32 { return x * 2.0; }' );
const doubleGLSL = glslFn( 'float doubleValue( float x ) { return x * 2.0; }' );

const callNative = Fn( ( [ x ], builder ) => {

	const double = builder.renderer.backend.isWebGPUBackend === true ? doubleWGSL : doubleGLSL;

	return double( { x } ).add( 1 );

}, { x: 'float', return: 'float' } );

// lookup uses NearestFilter, the default of data textures

const sampleNativeWGSL = wgslFn( 'fn sampleNative( map : texture_2d<f32>, mapSampler : sampler, p : vec2f ) -> f32 { return textureSampleLevel( map, mapSampler, p, 0.0 ).x; }' );
const sampleNativeGLSL = glslFn( 'float sampleNative( sampler2D map, vec2 p ) { return textureLod( map, p, 0.0 ).x; }' );

const callSampleNative = Fn( ( [ p ], builder ) => {

	const map = texture( lookup );

	if ( builder.renderer.backend.isWebGPUBackend !== true ) return sampleNativeGLSL( { map, p } );

	return sampleNativeWGSL( { map, mapSampler: sampler( map ), p } );

} );

describe( 'Nodes', () => {

	describe( 'TSL', () => {

		describe( 'Fn() layouts', () => {

			gpuTest( 'A layout function reads uniforms', ( { assert } ) => {

				assert.closeAbs( scaleByUniforms( float( 2 ) ), float( 6.5 ), 1e-6, '2 * 3 + 0.5' );

			} );

			gpuTest( 'A layout function reads uniforms in another shader', ( { assert } ) => {

				// a uniform of this shader only, so the shared uniforms are numbered differently than in the first shader

				const other = uniform( 7 );

				assert.closeAbs( float( 1 ).mul( other ), float( 7 ), 1e-6, 'the uniform of this shader' );
				assert.closeAbs( scaleByUniforms( float( 4 ) ), float( 12.5 ), 1e-6, '4 * 3 + 0.5' );

			} );

			gpuTest( 'A layout function samples a texture', ( { assert } ) => {

				assert.closeAbs( sampleLookup( vec2( 0.5 ) ), float( 0.2 ), 1e-3, 'red channel of the texel' );

			} );

			gpuTest( 'A layout function samples a texture in another shader', ( { assert } ) => {

				assert.closeAbs( scaleByUniforms( float( 0 ) ), float( 0.5 ), 1e-6, 'the uniforms come first in this shader' );
				assert.closeAbs( sampleLookup( vec2( 0.5 ) ), float( 0.2 ), 1e-3, 'red channel of the texel' );

			} );

			gpuTest( 'A native function samples a texture with NearestFilter', ( { assert } ) => {

				assert.closeAbs( callSampleNative( vec2( 0.5 ) ), float( 0.2 ), 1e-3, 'red channel of the texel' );

			} );

			gpuTest( 'A layout function calls a native function', ( { assert } ) => {

				assert.closeAbs( callNative( float( 2 ) ), float( 5 ), 1e-6, '2 * 2 + 1' );

			} );

			gpuTest( 'A layout function calls a native function in another shader', ( { assert } ) => {

				assert.closeAbs( callNative( float( 3 ) ), float( 7 ), 1e-6, '3 * 2 + 1' );

			} );

		} );

	} );

} );
