import CodeNode from './CodeNode.js';
import { nodeProxyConstructor } from '../tsl/TSLCore.js';

/**
 * This class represents a native shader function. It can be used to implement
 * certain aspects of a node material with native shader code. There are two predefined
 * TSL functions for easier usage.
 *
 * - `wgslFn`: Creates a WGSL function node.
 * - `glslFn`: Creates a GLSL function node.
 *
 * A basic example with one include looks like so:
 *
 * ```js
 * const desaturateWGSLFn = wgslFn( `
 *	fn desaturate( color:vec3<f32> ) -> vec3<f32> {
 *		let lum = vec3<f32>( 0.299, 0.587, 0.114 );
 *		return vec3<f32>( dot( lum, color ) );
 *	}`
 *);
 * const someWGSLFn = wgslFn( `
 *	fn someFn( color:vec3<f32> ) -> vec3<f32> {
 * 		return desaturate( color );
 * 	}
 * `, [ desaturateWGSLFn ] );
 * material.colorNode = someWGSLFn( { color: texture( map ) } );
 *```
 * @augments CodeNode
 */
class FunctionNode extends CodeNode {

	static get type() {

		return 'FunctionNode';

	}

	/**
	 * Constructs a new function node.
	 *
	 * @param {string} [code=''] - The native code.
	 * @param {Array<Node>} [includes=[]] - An array of includes.
	 * @param {('js'|'wgsl'|'glsl')} [language=''] - The used language.
	 */
	constructor( code = '', includes = [], language = '' ) {

		super( code, includes, language );

		/**
		 * Whether the function is pure, see {@link FunctionNode#isPure}. It is `null` if the code of
		 * the function is not analyzed.
		 *
		 * @private
		 * @type {?boolean}
		 * @default null
		 */
		this._pure = null;

	}

	/**
	 * Whether the function only computes its return value, so its calls are dead code if their values are not read.
	 * The node builder analyzes the code of a TSL function with layout when it generates it, see {@link NodeBuilder#buildFunctionNode},
	 * the code of a native function is not analyzed, so it can have side effects.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {boolean} Whether the function is pure.
	 */
	isPure( /*builder*/ ) {

		return this._pure === true;

	}

	/**
	 * Returns the type of this function node.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {string} The type.
	 */
	generateNodeType( builder ) {

		return this.getNodeFunction( builder ).type;

	}

	/**
	 * Returns the type of a member of this function node.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @param {string} name - The name of the member.
	 * @return {string} The type of the member.
	 */
	getMemberType( builder, name ) {

		const type = this.getNodeType( builder );

		const structType = builder.getStructTypeNode( type );

		return structType.getMemberType( builder, name );

	}

	/**
	 * Returns the inputs of this function node.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {Array<NodeFunctionInput>} The inputs.
	 */
	getInputs( builder ) {

		return this.getNodeFunction( builder ).inputs;

	}

	/**
	 * Returns the node function for this function node.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {NodeFunction} The node function.
	 */
	getNodeFunction( builder ) {

		const nodeData = builder.getDataFromNode( this );

		let nodeFunction = nodeData.nodeFunction;

		if ( nodeFunction === undefined ) {

			nodeFunction = builder.parser.parseFunction( this.code );

			nodeData.nodeFunction = nodeFunction;

		}

		return nodeFunction;

	}

	generate( builder, output ) {

		const nodeFunction = this.getNodeFunction( builder );
		const nodeData = builder.getDataFromNode( this );

		const type = nodeFunction.type;

		let propertyName = nodeData.functionPropertyName;

		if ( propertyName === undefined ) {

			// The function code is generated once per builder and shader stage,
			// further calls only need the function name.

			const name = nodeFunction.name;
			const nodeCode = builder.getCodeFromNode( this, type );

			if ( name !== '' ) {

				// use a custom property name

				nodeCode.name = name;

				builder.registerDeclaration( nodeCode );

			}

			propertyName = builder.getPropertyName( nodeCode );

			nodeCode.code = nodeFunction.getCode( propertyName ) + '\n';

			nodeData.functionPropertyName = propertyName;

		}

		builder.addCode( this );

		if ( output === 'property' ) {

			return propertyName;

		} else {

			return builder.format( `${ propertyName }()`, type, output );

		}

	}

}

export default FunctionNode;

const nativeFn = ( code, includes = [], language = '' ) => {

	const functionNode = new FunctionNode( code, includes, language );

	// a call is declared where it was created if it is assigned later, a call whose value is not used is a statement
	const fn = ( ...params ) => functionNode.call( ...params ).toAssignable();

	return nodeProxyConstructor( fn, functionNode );

};

export const glslFn = ( code, includes ) => nativeFn( code, includes, 'glsl' );
export const wgslFn = ( code, includes ) => nativeFn( code, includes, 'wgsl' );
