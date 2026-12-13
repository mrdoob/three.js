import { Fn, float, glslFn, mod, packUnorm4x8, vec4, wgslFn } from '../../../src/Three.TSL.js';
import { cases } from './cases.js';
import { builders, createRenderer, generateCode, normalizeCode } from './code.js';
import { parseReferences } from './references.js';

QUnit.module( 'TSL', () => {

	for ( const language of Object.keys( builders ) ) {

		QUnit.module( language.toUpperCase(), ( hooks ) => {

			let references;

			hooks.before( async () => {

				const url = new URL( `./reference.${ language }`, import.meta.url );
				const response = await fetch( url );
				if ( ! response.ok ) throw new Error( `Missing reference.${ language }. Run npm run make-tsl-reference to generate references.` );
				references = parseReferences( await response.text() );

			} );

			for ( const [ name, createNode ] of Object.entries( cases ) ) {

				QUnit.test( name, ( assert ) => {

					const actual = generateCode( createNode, language );

					assert.ok( references.has( name ), `Reference exists: ${ name }. Run npm run make-tsl-reference to generate references.` );

					if ( references.has( name ) ) {

						assert.strictEqual( normalizeCode( actual ), references.get( name ), 'Generated code matches the reference' );

					}

				} );

			}

			QUnit.test( 'Layout functions generate the same code in every shader', ( assert ) => {

				// The code of a Fn() with a layout is built by the first shader and then shared. The functions it calls
				// must be declared by every shader, in the same order. Otherwise equal materials do not share a pipeline.

				const layout = ( name ) => ( { name, type: 'float', inputs: [ { name: 'x', type: 'float' } ] } );

				const native = language === 'wgsl'
					? wgslFn( 'fn native( x : f32 ) -> f32 { return x * 2.0; }' )
					: glslFn( 'float native( float x ) { return x * 2.0; }' );

				// mod() needs a helper function in WGSL, packUnorm4x8() in GLSL

				const first = Fn( ( [ x ] ) => x.mul( 2 ) ).setLayout( layout( 'first' ) );
				const inner = Fn( ( [ x ] ) => mod( x, 3 ).add( float( packUnorm4x8( vec4( x ) ) ) ) ).setLayout( layout( 'inner' ) );
				const outer = Fn( ( [ x ] ) => inner( x ).add( native( { x } ) ) ).setLayout( layout( 'outer' ) );

				const renderer = createRenderer( language );
				const createNode = () => first( float( 1 ) ).add( outer( float( 2 ) ) );

				const code = generateCode( createNode, language, renderer );

				assert.ok( /\bnative\b[^;]*\{/.test( code ), 'The native function is declared' );
				assert.strictEqual( generateCode( createNode, language, renderer ), code, 'The second shader has the same code' );

			} );

		} );

	}

} );
