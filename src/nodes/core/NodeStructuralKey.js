import AttributeNode from './AttributeNode.js';
import ConstNode from './ConstNode.js';
import { getValueType, isOverriddenNode } from './NodeUtils.js';
import MathNode from '../math/MathNode.js';
import OperatorNode from '../math/OperatorNode.js';
import ConvertNode from '../utils/ConvertNode.js';
import JoinNode from '../utils/JoinNode.js';
import SetNode from '../utils/SetNode.js';
import SplitNode from '../utils/SplitNode.js';

// The code of these nodes is fully defined by their properties and children. All other nodes might
// reference external state (e.g. uniforms or functions) and are identified by their cache key.

const _structuralNodes = /*@__PURE__*/ new Set( [ AttributeNode, ConstNode, ConvertNode, JoinNode, MathNode, OperatorNode, SetNode, SplitNode ] );
const _ignoredProperties = /*@__PURE__*/ new Set( [ 'id', 'version', 'stackTrace' ] );

/**
 * Returns the own properties of the given node as a string.
 *
 * @private
 * @param {Node} node - The node.
 * @return {?string} The properties. `null` if the node can't be described by its properties.
 */
function getPropertiesKey( node ) {

	if ( _structuralNodes.has( node.constructor ) === false || node._inspectorNode !== null || isOverriddenNode( node ) ) return null;

	let key = node.type;

	if ( node._attributeName !== undefined ) key += ';attributeName=' + JSON.stringify( node._attributeName );

	for ( const property of Object.keys( node ) ) {

		if ( property.charCodeAt( 0 ) === 95 || _ignoredProperties.has( property ) ) continue;

		const value = node[ property ];

		let valueKey;

		if ( value === null || value === undefined || typeof value === 'boolean' ) {

			valueKey = String( value );

		} else if ( typeof value === 'number' ) {

			valueKey = Object.is( value, - 0 ) ? '-0' : String( value );

		} else if ( typeof value === 'string' ) {

			valueKey = JSON.stringify( value );

		} else if ( value.isNode === true || ( Array.isArray( value ) && value.every( child => child && child.isNode === true ) ) ) {

			continue; // represented by the children

		} else if ( typeof value.toArray === 'function' && getValueType( value ) !== null ) {

			valueKey = getValueType( value ) + '[' + value.toArray().join() + ']';

		} else {

			return null;

		}

		key += ';' + property + '=' + valueKey;

	}

	return key;

}

/**
 * Returns a key that is equal for node graphs which generate the same code, even if
 * they are made of different node instances.
 *
 * @private
 * @param {Node} node - The root node.
 * @param {Map<Node, number>} visited - The nodes that are already part of the key.
 * @return {string} The structural key.
 */
export function getStructuralKey( node, visited ) {

	// nodes that are used multiple times are generated once so the topology is part of the key

	const index = visited.get( node );

	if ( index !== undefined ) return '#' + index;

	visited.set( node, visited.size );

	const properties = getPropertiesKey( node );

	let key = properties !== null ? properties : '@' + node.customCacheKey();

	for ( const { property, index, childNode } of node._getChildren() ) {

		key += ',' + property + ( index !== undefined ? '.' + index : '' ) + ':' + getStructuralKey( childNode, visited );

	}

	return '(' + key + ')';

}
