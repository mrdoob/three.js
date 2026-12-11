/**
 * {@link NodeBuilder} is going to create instances of this class during the build process
 * of nodes. They represent the final shader variables that are going to be generated
 * by the builder. A dictionary of node variables is maintained in {@link NodeBuilder#vars} for
 * this purpose.
 */
class NodeVar {

	/**
	 * Constructs a new node variable.
	 *
	 * @param {string} name - The name of the variable.
	 * @param {string} type - The type of the variable.
	 * @param {boolean} [readOnly=false] - The read-only flag.
	 * @param {?number} [count=null] - The size.
	 * @param {boolean} [local=false] - Whether the variable is declared locally in the flow.
	 * @param {?string} [addressSpace=null] - The address space of the variable.
	 */
	constructor( name, type, readOnly = false, count = null, local = false, addressSpace = null ) {

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isNodeVar = true;

		/**
		 * The name of the variable.
		 *
		 * @type {string}
		 */
		this.name = name;

		/**
		 * The type of the variable.
		 *
		 * @type {string}
		 */
		this.type = type;

		/**
		 *  The read-only flag.
		 *
		 * @type {boolean}
		 */
		this.readOnly = readOnly;

		/**
		 * Whether the variable is declared locally in the flow.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.local = local;

		/**
		 * The size.
		 *
		 * @type {?number}
		 */
		this.count = count;

		/**
		 * The address space of the variable, e.g. `'private'`. A variable with an address
		 * space is declared in module scope. By default the builder defines where it is declared.
		 *
		 * @type {?string}
		 * @default null
		 */
		this.addressSpace = addressSpace;

	}

}

export default NodeVar;
