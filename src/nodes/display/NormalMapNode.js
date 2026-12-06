import Node from '../core/Node.js';

import { normalView, transformNormalToView } from '../accessors/Normal.js';
import { tangentView } from '../accessors/Tangent.js';
import { bitangentView } from '../accessors/Bitangent.js';
import { TBNViewMatrix } from '../accessors/AccessorsUtils.js';
import { textureMatrix } from '../accessors/TextureNode.js';
import { Fn, nodeProxy, vec3, mat3 } from '../tsl/TSLBase.js';

import { TangentSpaceNormalMap, ObjectSpaceNormalMap, NoNormalPacking, NormalRGPacking, NormalGAPacking } from '../../constants.js';
import { negateOnBackSide } from './FrontFacingNode.js';
import { unpackNormal } from '../utils/Packing.js';
import { error } from '../../utils.js';

const transformTBN = /*@__PURE__*/ Fn( ( [ matrix ] ) => {

	const tangent = tangentView.mul( matrix[ 0 ].x ).add( bitangentView.mul( matrix[ 1 ].x ) ).toVar();
	const bitangent = tangentView.mul( matrix[ 0 ].y ).add( bitangentView.mul( matrix[ 1 ].y ) ).toVar();

	const det = tangent.dot( tangent ).max( bitangent.dot( bitangent ) );
	const scale = det.equal( 0.0 ).select( 0.0, det.inverseSqrt() );

	return mat3( tangent.mul( scale ), bitangent.mul( scale ), normalView );

} );

/**
 * Returns the tangent space of a normal map. Without precomputed tangents, the tangent frame is derived from the
 * uv coordinates of the map, so it follows the texture transform of the map like in `WebGLRenderer`. The frame of the
 * geometry is derived from the uv coordinates without the transform and changes linearly with it.
 *
 * @private
 * @param {Node} node - The node that samples the normal map.
 * @param {NodeBuilder} builder - The current node builder.
 * @return {Node<mat3>} The tangent space matrix in view space.
 */
function getTBN( node, builder ) {

	if ( node.isMaterialReferenceNode === true ) {

		node.getNodeType( builder ); // creates the texture node behind the reference
		node = node.node;

	}

	if ( node.isTextureNode !== true || node.updateMatrix !== true || builder.geometry.hasAttribute( 'tangent' ) === true ) return TBNViewMatrix;

	return transformTBN( textureMatrix( node ) );

}

/**
 * This class can be used for applying normals maps to materials.
 *
 * ```js
 * material.normalNode = normalMap( texture( normalTex ) );
 * ```
 *
 * @augments Node
 */
class NormalMapNode extends Node {

	static get type() {

		return 'NormalMapNode';

	}

	/**
	 * Constructs a new normal map node.
	 *
	 * @param {Node<vec3>} node - Represents the normal map data.
	 * @param {?Node<vec2>} [scaleNode=null] - Controls the intensity of the effect. Only affects tangent space normal maps.
	 */
	constructor( node, scaleNode = null ) {

		super( 'vec3' );

		/**
		 * Represents the normal map data.
		 *
		 * @type {Node<vec3>}
		 */
		this.node = node;

		/**
		 * Controls the intensity of the effect. Only affects tangent space normal maps.
		 *
		 * @type {?Node<vec2>}
		 * @default null
		 */
		this.scaleNode = scaleNode;

		/**
		 * The normal map type.
		 *
		 * @type {(TangentSpaceNormalMap|ObjectSpaceNormalMap)}
		 * @default TangentSpaceNormalMap
		 */
		this.normalMapType = TangentSpaceNormalMap;

		/**
		 * Controls how to unpack the sampled normal map values.
		 *
		 * @type {string}
		 * @default NoNormalPacking
		 */
		this.unpackNormalMode = NoNormalPacking;

	}

	setup( builder ) {

		const { normalMapType, scaleNode, unpackNormalMode } = this;

		let normalMap = this.node.mul( 2.0 ).sub( 1.0 );

		if ( normalMapType === TangentSpaceNormalMap ) {

			if ( unpackNormalMode === NormalRGPacking ) {

				normalMap = unpackNormal( normalMap.xy );

			} else if ( unpackNormalMode === NormalGAPacking ) {

				normalMap = unpackNormal( normalMap.yw );

			} else if ( unpackNormalMode !== NoNormalPacking ) {

				error( `THREE.NodeMaterial: Unexpected unpack normal mode: ${ unpackNormalMode }` );

			}

			if ( scaleNode !== null ) {

				let scale = scaleNode;

				if ( builder.isFlatShading() === true ) {

					scale = negateOnBackSide( scale );

				}

				normalMap = vec3( normalMap.xy.mul( scale ), normalMap.z );

			}

		} else {

			if ( unpackNormalMode !== NoNormalPacking ) {

				error( `THREE.NodeMaterial: Normal map type '${ normalMapType }' is not compatible with unpack normal mode '${ unpackNormalMode }'` );

			}

		}

		let output = null;

		if ( normalMapType === ObjectSpaceNormalMap ) {

			output = transformNormalToView( negateOnBackSide( normalMap ) );

		} else if ( normalMapType === TangentSpaceNormalMap ) {

			output = getTBN( this.node, builder ).mul( normalMap ).normalize();

		} else {

			error( `NodeMaterial: Unsupported normal map type: ${ normalMapType }` );

			output = normalView; // Fallback to default normal view

		}

		return output;

	}

}

export default NormalMapNode;

/**
 * TSL function for creating a normal map node.
 *
 * @tsl
 * @function
 * @param {Node<vec3>} node - Represents the normal map data.
 * @param {?Node<vec2>} [scaleNode=null] - Controls the intensity of the effect. Only affects tangent space normal maps.
 * @returns {NormalMapNode}
 */
export const normalMap = /*@__PURE__*/ nodeProxy( NormalMapNode ).setParameterLength( 1, 2 );
