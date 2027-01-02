import Node from '../core/Node.js';
import { nodeProxy } from '../tsl/TSLCore.js';
import { error } from '../../utils.js';

/**
 * `AtomicFunctionNode` represents any function that can operate on atomic variable types
 * within a shader. In an atomic function, any modification to an atomic variable will
 * occur as an indivisible step with a defined order relative to other modifications.
 * Accordingly, even if multiple atomic functions are modifying an atomic variable at once
 * atomic operations will not interfere with each other.
 *
 * This node can only be used with a WebGPU backend.
 *
 * @augments Node
 */
class AtomicFunctionNode extends Node {

	static get type() {

		return 'AtomicFunctionNode';

	}

	/**
	 * Constructs a new atomic function node.
	 *
	 * @param {string} method - The signature of the atomic function to construct.
	 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
	 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
	 * @param {?Node<uint|int>} [compareNode=null] - The value the atomic variable is compared with.
	 */
	constructor( method, pointerNode, valueNode, compareNode = null ) {

		super( 'uint' );

		/**
		 * The signature of the atomic function to construct.
		 *
		 * @type {string}
		 */
		this.method = method;

		/**
		 * An atomic variable or element of an atomic buffer.
		 *
		 * @type {Node}
		 */
		this.pointerNode = pointerNode;

		/**
		 * A value that modifies the atomic variable.
		 *
		 * @type {Node}
		 */
		this.valueNode = valueNode;

		/**
		 * The value the atomic variable is compared with.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.compareNode = compareNode;

		/**
		 * Creates a list of the parents for this node for detecting if the node needs to return a value.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.parents = true;

	}

	isCacheable( /*builder*/ ) {

		return false;

	}

	/**
	 * Overwrites the default implementation to return the type of
	 * the pointer node.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {string} The input type.
	 */
	getInputType( builder ) {

		return this.pointerNode.getNodeType( builder );

	}

	/**
	 * Overwritten since the node type is inferred from the input type.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {string} The node type.
	 */
	generateNodeType( builder ) {

		return this.getInputType( builder );

	}

	/**
	 * Overwritten since a compare-exchange returns a struct.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @param {string} name - The name of the member.
	 * @return {string} The type of the member.
	 */
	getMemberType( builder, name ) {

		if ( this.method === AtomicFunctionNode.ATOMIC_COMPARE_EXCHANGE_WEAK ) {

			if ( name === 'old_value' ) return this.getInputType( builder );
			if ( name === 'exchanged' ) return 'bool';

		}

		return super.getMemberType( builder, name );

	}

	/**
	 * Overwritten since WGSL names the `oldValue` member of a compare-exchange `old_value`.
	 *
	 * @param {string} name - The name of the member.
	 * @return {MemberNode} The member node.
	 */
	get( name ) {

		return super.get( name === 'oldValue' ? 'old_value' : name );

	}

	generate( builder ) {

		const method = this.method;

		if ( builder.shaderStage === 'vertex' ) {

			error( `TSL: "${this.method}" is not supported in the vertex stage.` );

		}

		const properties = builder.getNodeProperties( this );
		const parents = properties.parents;

		const type = this.getNodeType( builder );
		const inputType = this.getInputType( builder );

		const a = this.pointerNode;
		const b = this.valueNode;
		const c = this.compareNode;

		const isStoreMinMax = method === AtomicFunctionNode.ATOMIC_STORE_MAX || method === AtomicFunctionNode.ATOMIC_STORE_MIN;

		if ( isStoreMinMax ) builder.enableAtomicVec2uMinMax();

		const params = [];

		params.push( `&${ a.build( builder, inputType ) }` );

		if ( c !== null ) {

			params.push( c.build( builder, inputType ) );

		}

		if ( b !== null ) {

			params.push( b.build( builder, inputType ) );


		}

		const methodSnippet = `${ builder.getMethod( method, type ) }( ${ params.join( ', ' ) } )`;
		const isVoid = isStoreMinMax || ( parents ? ( parents.length === 1 && parents[ 0 ].isStackNode === true ) : false );

		if ( isVoid ) {

			builder.addLineFlowCode( methodSnippet, this );

		} else {

			// The result is stored in a constant, declared in the block where the operation is generated.
			const nodeVar = builder.getVarFromNode( this, null, type, undefined, true, true );
			const propertyName = builder.getPropertyName( nodeVar );

			builder.addLineFlowCode( `${ builder.generateLetStatement( type, propertyName ) } = ${ methodSnippet }`, this );

			return propertyName;

		}

	}

	static get ATOMIC_LOAD() {

		return 'atomicLoad';

	}

	static get ATOMIC_STORE() {

		return 'atomicStore';

	}

	static get ATOMIC_ADD() {

		return 'atomicAdd';

	}

	static get ATOMIC_SUB() {

		return 'atomicSub';

	}

	static get ATOMIC_MAX() {

		return 'atomicMax';

	}

	static get ATOMIC_MIN() {

		return 'atomicMin';

	}

	static get ATOMIC_STORE_MAX() {

		return 'atomicStoreMax';

	}

	static get ATOMIC_STORE_MIN() {

		return 'atomicStoreMin';

	}

	static get ATOMIC_AND() {

		return 'atomicAnd';

	}

	static get ATOMIC_OR() {

		return 'atomicOr';

	}

	static get ATOMIC_XOR() {

		return 'atomicXor';

	}

	static get ATOMIC_EXCHANGE() {

		return 'atomicExchange';

	}

	static get ATOMIC_COMPARE_EXCHANGE_WEAK() {

		return 'atomicCompareExchangeWeak';

	}

}

export default AtomicFunctionNode;

/**
 * TSL function for creating an atomic function node.
 *
 * @tsl
 * @function
 * @param {string} method - The signature of the atomic function to construct.
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @param {?Node<uint|int>} [compareNode=null] - The value the atomic variable is compared with.
 * @returns {AtomicFunctionNode}
 */
const atomicNode = /*@__PURE__*/ nodeProxy( AtomicFunctionNode );

/**
 * TSL function for appending an atomic function call into the programmatic flow of a compute shader.
 *
 * @tsl
 * @function
 * @param {string} method - The signature of the atomic function to construct.
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @param {?Node<uint|int>} [compareNode=null] - The value the atomic variable is compared with.
 * @returns {AtomicFunctionNode}
 */
export const atomicFunc = ( method, pointerNode, valueNode, compareNode = null ) => {

	return atomicNode( method, pointerNode, valueNode, compareNode ).toStack();

};

/**
 * Loads the value stored in the atomic variable.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @returns {AtomicFunctionNode}
 */
export const atomicLoad = ( pointerNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_LOAD, pointerNode, null );

/**
 * Stores a value in the atomic variable.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicStore = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_STORE, pointerNode, valueNode );

/**
 * Increments the value stored in the atomic variable
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicAdd = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_ADD, pointerNode, valueNode );

/**
 * Decrements the value stored in the atomic variable
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicSub = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_SUB, pointerNode, valueNode );

/**
 * Stores, in an atomic variable, the maximum between its current value and a parameter
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicMax = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_MAX, pointerNode, valueNode );

/**
 * Stores, in an atomic variable, the minimum between its current value and a parameter
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicMin = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_MIN, pointerNode, valueNode );

/**
 * Stores, in an `atomic<vec2u>` variable, the maximum between its current value and a parameter,
 * both compared as 64-bit unsigned integers with `x` as the low and `y` as the high 32 bits.
 * Unlike {@link atomicMax}, it returns nothing. Requires the `atomic-vec2u-min-max` feature.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An `atomic<vec2u>` variable or element of an atomic buffer.
 * @param {Node<uvec2>} valueNode - The value that mutates the atomic variable.
 */
export const atomicStoreMax = ( pointerNode, valueNode ) => {

	atomicFunc( AtomicFunctionNode.ATOMIC_STORE_MAX, pointerNode, valueNode );

};

/**
 * Stores, in an `atomic<vec2u>` variable, the minimum between its current value and a parameter,
 * both compared as 64-bit unsigned integers with `x` as the low and `y` as the high 32 bits.
 * Unlike {@link atomicMin}, it returns nothing. Requires the `atomic-vec2u-min-max` feature.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An `atomic<vec2u>` variable or element of an atomic buffer.
 * @param {Node<uvec2>} valueNode - The value that mutates the atomic variable.
 */
export const atomicStoreMin = ( pointerNode, valueNode ) => {

	atomicFunc( AtomicFunctionNode.ATOMIC_STORE_MIN, pointerNode, valueNode );

};

/**
 * Stores, in an atomic variable, the bitwise AND of its value with a parameter
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicAnd = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_AND, pointerNode, valueNode );

/**
 * Stores, in an atomic variable, the bitwise OR of its value with a parameter
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicOr = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_OR, pointerNode, valueNode );

/**
 * Stores, in an atomic variable, the bitwise XOR of its value with a parameter
 * and returns the value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicXor = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_XOR, pointerNode, valueNode );

/**
 * Stores a value in the atomic variable and returns the original
 * value stored in the atomic variable before the operation.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicExchange = ( pointerNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_EXCHANGE, pointerNode, valueNode );

/**
 * Stores a value in the atomic variable if its current value equals the compare value.
 *
 * Returns a struct with the members `oldValue`, the value stored before the operation, and `exchanged`,
 * whether the value was stored. Read them with `get()`; the struct itself can not be stored with `toVar()`.
 * The exchange may fail spuriously, so `exchanged` can be `false` even if `oldValue` equals the compare value.
 *
 * @tsl
 * @function
 * @param {Node} pointerNode - An atomic variable or element of an atomic buffer.
 * @param {Node<uint|int>} compareNode - The value the atomic variable is compared with.
 * @param {Node<uint|int>} valueNode - The value that mutates the atomic variable.
 * @returns {AtomicFunctionNode}
 */
export const atomicCompareExchangeWeak = ( pointerNode, compareNode, valueNode ) => atomicFunc( AtomicFunctionNode.ATOMIC_COMPARE_EXCHANGE_WEAK, pointerNode, valueNode, compareNode );
