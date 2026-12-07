import Node from '../core/Node.js';

import { normalView, normalViewGeometry, transformNormalToView } from '../accessors/Normal.js';
import { positionView } from '../accessors/Position.js';
import { uv } from '../accessors/UV.js';
import { tangentView } from '../accessors/Tangent.js';
import { bitangentView } from '../accessors/Bitangent.js';
import { TBNViewMatrix } from '../accessors/AccessorsUtils.js';
import { textureMatrix } from '../accessors/TextureNode.js';
import { Fn, nodeProxy, vec3, mat3, uniform } from '../tsl/TSLBase.js';

import { TangentSpaceNormalMap, ObjectSpaceNormalMap, NoNormalPacking, NormalRGPacking, NormalGAPacking } from '../../constants.js';
import { negateOnBackSide } from './FrontFacingNode.js';
import { unpackNormal } from '../utils/Packing.js';
import { error } from '../../utils.js';
import { Matrix3 } from '../../math/Matrix3.js';

const _referenceMatrices = /*@__PURE__*/ new WeakMap();
const _channelFrames = /*@__PURE__*/ new Map();
const _tangentSpaces = /*@__PURE__*/ new WeakMap();

/**
 * Returns a uniform node for the texture transform of the map that a material reference node refers to.
 *
 * The matrix is read through the reference and not through the texture node behind it. That node holds the map of the
 * last object whose reference was updated, and the objects update their nodes in the order in which the nodes were built.
 * A matrix that is built before the reference, as the one of the tangent space is, would follow the map of the object that
 * was drawn before.
 *
 * @private
 * @param {MaterialReferenceNode} reference - The reference node of the map.
 * @return {UniformNode<mat3>} The texture transform matrix of the map of the current object.
 */
function referenceMatrix( reference ) {

	let matrix = _referenceMatrices.get( reference );

	if ( matrix === undefined ) {

		matrix = uniform( new Matrix3() ).onObjectUpdate( ( frame ) => {

			const texture = reference.getValueFromReference( reference.updateReference( frame ) );

			if ( texture.matrixAutoUpdate === true ) texture.updateMatrix();

			return texture.matrix;

		} );

		_referenceMatrices.set( reference, matrix );

	}

	return matrix;

}

/**
 * Returns the tangent, the bitangent and the normal of the uv coordinates of a channel in view space. Like `tangentViewFrame`
 * and `bitangentViewFrame`, which are the ones of the first channel, they are derived from the derivatives of the uv coordinates
 * and of the position. The frame is built from the normal of the geometry, not from `normalView`, so it is the same in every
 * sub-build.
 *
 * @private
 * @param {number} channel - The index of the uv channel.
 * @param {boolean} flatShading - Whether the material is flat shaded, the frame is not turned on the back side then.
 * @return {Array<Node<vec3>>} The tangent, the bitangent and the normal.
 */
function getChannelFrame( channel, flatShading ) {

	const id = channel + ( flatShading ? 'f' : '' );

	let frame = _channelFrames.get( id );

	if ( frame === undefined ) {

		const normal = flatShading ? normalViewGeometry : negateOnBackSide( normalViewGeometry );

		const uvNode = uv( channel );

		const q1perp = positionView.dFdy().cross( normal );
		const q0perp = normal.cross( positionView.dFdx() );

		const st0 = uvNode.dFdx();
		const st1 = uvNode.dFdy();

		const T = q1perp.mul( st0.x ).add( q0perp.mul( st1.x ) );
		const B = q1perp.mul( st0.y ).add( q0perp.mul( st1.y ) );

		const det = T.dot( T ).max( B.dot( B ) );
		const scale = det.equal( 0.0 ).select( 0.0, det.inverseSqrt() );

		let tangent = T.mul( scale ).toVar( 'tangentViewFrame' + id );
		let bitangent = B.mul( scale ).toVar( 'bitangentViewFrame' + id );

		// like tangentView and bitangentView, the tangent space is turned on the back side

		if ( flatShading === false ) {

			tangent = negateOnBackSide( tangent );
			bitangent = negateOnBackSide( bitangent );

		}

		frame = [ tangent, bitangent, normal ];

		_channelFrames.set( id, frame );

	}

	return frame;

}

const transformTBN = /*@__PURE__*/ Fn( ( [ matrix, tangentNode, bitangentNode, normalNode ] ) => {

	const tangent = tangentNode.mul( matrix[ 0 ].x ).add( bitangentNode.mul( matrix[ 1 ].x ) ).toVar();
	const bitangent = tangentNode.mul( matrix[ 0 ].y ).add( bitangentNode.mul( matrix[ 1 ].y ) ).toVar();

	const det = tangent.dot( tangent ).max( bitangent.dot( bitangent ) );
	const scale = det.equal( 0.0 ).select( 0.0, det.inverseSqrt() );

	return mat3( tangent.mul( scale ), bitangent.mul( scale ), normalNode );

} );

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

	/**
	 * Returns the tangent space of the normal map in view space, the matrix with the tangent, the bitangent and the vertex
	 * normal as columns. With a `tangent` attribute it is the one of the geometry. Without, it is derived from the uv
	 * coordinates of the map like `WebGLRenderer` does, so it follows the uv channel and the texture transform of the map.
	 * The result is built for the normal of the geometry, so it has to be evaluated in the `NORMAL` sub-build.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {Node<mat3>} The tangent space matrix in view space.
	 */
	getTBN( builder ) {

		let node = this.node;
		let reference = null;

		if ( node.isMaterialReferenceNode === true ) {

			node.getNodeType( builder ); // creates the texture node behind the reference

			reference = node;
			node = node.node;

		}

		if ( node.isTextureNode !== true || node.updateMatrix !== true || builder.geometry.hasAttribute( 'tangent' ) === true ) return TBNViewMatrix;

		// the tangent space is shared by everything that is built from the map, it differs by the uv channel and by the flat shading only.
		// The reference node of a material is shared by all materials and is pointed at the material of the builder when it is built,
		// which comes after this, so the channel is read from the map of the material that is built, not from the node.

		const texture = reference !== null ? reference.getValueFromReference( reference.material !== null ? reference.material : builder.material ) : node.value;
		const channel = texture.channel;
		const flatShading = builder.isFlatShading() === true;

		const key = reference !== null ? reference : node;
		const id = channel + ( flatShading ? 'f' : '' );

		let tangentSpaces = _tangentSpaces.get( key );

		if ( tangentSpaces === undefined ) {

			tangentSpaces = new Map();

			_tangentSpaces.set( key, tangentSpaces );

		}

		let tangentSpace = tangentSpaces.get( id );

		if ( tangentSpace === undefined ) {

			const frame = channel === 0 ? [ tangentView, bitangentView, normalView ] : getChannelFrame( channel, flatShading );

			tangentSpace = transformTBN( reference !== null ? referenceMatrix( reference ) : textureMatrix( node ), ...frame );

			tangentSpaces.set( id, tangentSpace );

		}

		return tangentSpace;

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

			output = this.getTBN( builder ).mul( normalMap ).normalize();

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
