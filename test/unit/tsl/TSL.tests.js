import { cases } from './cases.js';
import { builders, generateCode, normalizeCode } from './code.js';
import { parseReferences } from './references.js';
import { BufferAttribute } from '../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../src/core/BufferGeometry.js';
import { WebGLCoordinateSystem, WebGPUCoordinateSystem } from '../../../src/constants.js';
import { Fn, struct, uniform, vec3 } from '../../../src/Three.TSL.js';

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

			function createBuilder() {

				const coordinateSystem = language === 'glsl' ? WebGLCoordinateSystem : WebGPUCoordinateSystem;
				const renderer = {
					backend: { utils: { getTextureSampleData: () => ( { primarySamples: 1 } ) } },
					coordinateSystem,
					debug: { diagnostics: { keywords: false } },
					getRenderTarget: () => null
				};
				const geometry = new BufferGeometry();
				geometry.setAttribute( 'uv', new BufferAttribute( new Float32Array( 2 ), 2 ) );

				return new builders[ language ]( { geometry }, renderer );

			}

			QUnit.test( 'struct parameter resolved across vertex and fragment stages', ( assert ) => {

				const builder = createBuilder();

				const Params = struct( { tint: 'vec3', scale: 'float' }, 'Params' );
				const params = Params( uniform( vec3( 1, 0.5, 0.25 ) ), uniform( 1 ) );

				const tinted = Fn( ( [ p ] ) => p.get( 'tint' ).mul( p.get( 'scale' ) ) ).setLayout( {
					name: 'tinted',
					type: 'vec3',
					inputs: [ { name: 'p', type: 'Params' } ]
				} );

				const errors = [];
				const originalError = console.error;
				console.error = ( ...args ) => errors.push( args.join( ' ' ) );

				try {

					builder.setShaderStage( 'vertex' );
					builder.flowStagesNode( params.get( 'tint' ) );

					builder.setShaderStage( 'fragment' );
					builder.flowStagesNode( tinted( params ) );

				} finally {

					console.error = originalError;

				}

				const codes = builder.getCodes( 'fragment' );
				const structs = builder.getStructs( 'fragment' );
				const expectedVec3 = language === 'glsl' ? 'vec3( p.scale )' : 'vec3<f32>( p.scale )';

				assert.strictEqual( errors.length, 0, 'No errors logged when resolving struct parameter across stages' );
				assert.ok( codes.includes( `p.tint * ${ expectedVec3 }` ), 'Member types resolved accurately in function body' );
				assert.strictEqual( ( structs.match( /struct Params/g ) || [] ).length, 1, 'Struct Params declared once in fragment stage' );

			} );

			QUnit.test( 'nested struct parameter resolved across stages in dependency order', ( assert ) => {

				const builder = createBuilder();

				const Inner = struct( { gain: 'float' }, 'Inner' );
				const Outer = struct( { inner: 'Inner', tint: 'vec3' }, 'Outer' );
				const outer = Outer( Inner( uniform( 2 ) ), uniform( vec3( 1, 0, 0 ) ) );

				const useOuter = Fn( ( [ o ] ) => o.get( 'tint' ).mul( o.get( 'inner' ).get( 'gain' ) ) ).setLayout( {
					name: 'useOuter',
					type: 'vec3',
					inputs: [ { name: 'o', type: 'Outer' } ]
				} );

				const errors = [];
				const originalError = console.error;
				console.error = ( ...args ) => errors.push( args.join( ' ' ) );

				try {

					builder.setShaderStage( 'vertex' );
					builder.flowStagesNode( outer.get( 'tint' ) );

					builder.setShaderStage( 'fragment' );
					builder.flowStagesNode( useOuter( outer ) );

				} finally {

					console.error = originalError;

				}

				const structs = builder.getStructs( 'fragment' );
				const innerIdx = structs.indexOf( 'struct Inner' );
				const outerIdx = structs.indexOf( 'struct Outer' );

				assert.strictEqual( errors.length, 0, 'No errors logged for nested struct across stages' );
				assert.ok( innerIdx !== - 1 && outerIdx !== - 1 && innerIdx < outerIdx, 'Inner struct declared before Outer struct' );

			} );

			QUnit.test( 'unregistered struct parameter reports unregistered struct type', ( assert ) => {

				const builder = createBuilder();

				const badFn = Fn( ( [ x ] ) => x.get( 'foo' ) ).setLayout( {
					name: 'badFn',
					type: 'float',
					inputs: [ { name: 'x', type: 'NoSuchStruct' } ]
				} );

				const errors = [];
				const originalError = console.error;
				console.error = ( ...args ) => errors.push( args.join( ' ' ) );

				try {

					builder.setShaderStage( 'fragment' );
					builder.flowStagesNode( badFn( uniform( 1 ) ) );

				} finally {

					console.error = originalError;

				}

				assert.ok( errors.length > 0, 'Error logged for unregistered struct type' );
				assert.ok( errors[ 0 ].includes( 'Struct type "NoSuchStruct" is not registered for the "fragment" stage' ), 'Error message identifies unregistered struct type' );

			} );

		} );

	}

} );
