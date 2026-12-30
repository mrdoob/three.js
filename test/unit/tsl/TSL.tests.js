import { readFile } from 'node:fs/promises';
import { assert, beforeAll, describe, expect, test } from 'vitest';

import { Fn, float, glslFn, mod, packUnorm4x8, vec4, wgslFn } from '../../../src/Three.TSL.js';
import { cases } from './cases.js';
import { builders, createRenderer, generateCode, normalizeCode } from './code.js';
import { parseReferences } from './references.js';

describe( 'TSL', () => {

	for ( const language of Object.keys( builders ) ) {

		describe( language.toUpperCase(), () => {

			let references;

			beforeAll( async () => {

				const url = new URL( `./reference.${ language }`, import.meta.url );
				references = parseReferences( await readFile( url, 'utf8' ) );

			} );

			for ( const [ name, createNode ] of Object.entries( cases ) ) {

				test( name, () => {

					expect( references.has( name ), `Missing reference: ${ name }. Run npm run make-tsl-reference.` ).toBe( true );
					expect( normalizeCode( generateCode( createNode, language ) ) ).toBe( references.get( name ) );

				} );

			}

			test( 'Layout functions generate the same code in every shader', () => {

				// The code of a Fn() with a layout is built by the first shader and then shared. The functions it calls
				// must be declared by every shader, in the same order. Otherwise equal materials do not share a pipeline.

				const layout = { x: 'float', return: 'float' };

				const native = language === 'wgsl'
					? wgslFn( 'fn native( x : f32 ) -> f32 { return x * 2.0; }' )
					: glslFn( 'float native( float x ) { return x * 2.0; }' );

				// mod() needs a helper function in WGSL, packUnorm4x8() in GLSL

				const first = Fn( ( [ x ] ) => x.mul( 2 ), layout );
				const inner = Fn( ( [ x ] ) => mod( x, 3 ).add( float( packUnorm4x8( vec4( x ) ) ) ), layout );
				const outer = Fn( ( [ x ] ) => inner( x ).add( native( { x } ) ), layout );

				const renderer = createRenderer( language );
				const createNode = () => first( float( 1 ) ).add( outer( float( 2 ) ) );

				const code = generateCode( createNode, language, renderer );

				assert.ok( /\bnative\b[^;]*\{/.test( code ), 'The native function is declared' );
				assert.strictEqual( generateCode( createNode, language, renderer ), code, 'The second shader has the same code' );

			} );

		} );

	}

} );
