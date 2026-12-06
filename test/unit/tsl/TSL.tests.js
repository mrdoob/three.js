import { Fn, float, wgslFn, glslFn } from '../../../src/Three.TSL.js';
import { cases } from './cases.js';
import { builders, generateCode, normalizeCode } from './code.js';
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

			QUnit.test( 'void native function calls', ( assert ) => {

				const actual = generateCode( () => Fn( () => {

					const mark = language === 'wgsl' ? wgslFn( 'fn nativeMark() -> void { }' ) : glslFn( 'void nativeMark() { }' );

					mark().toStack();
					mark().toStack();

					return float( 4 );

				} )(), language );

				assert.strictEqual( ( actual.match( /\bnativeMark\s*\(\s*\)\s*;/g ) || [] ).length, 2, 'both calls are emitted as statements' );

			} );

			QUnit.test( 'void layout function calls', ( assert ) => {

				const actual = generateCode( () => Fn( () => {

					const mark = Fn( () => {}, 'void' ).setLayout( { name: 'layoutMark', type: 'void', inputs: [] } );

					mark();
					mark();

					return float( 4 );

				} )(), language );

				assert.strictEqual( ( actual.match( /\blayoutMark\s*\(\s*\)\s*;/g ) || [] ).length, 2, 'both calls are emitted as statements' );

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

		} );

	}

} );
