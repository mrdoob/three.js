import Node from '../core/Node.js';
import { modelViewMatrix } from './ModelNode.js';
import { positionLocal, positionPrevious } from './Position.js';
import { nodeImmutable } from '../tsl/TSLBase.js';
import { NodeUpdateType } from '../core/constants.js';
import { Matrix4 } from '../../math/Matrix4.js';
import { uniform } from '../core/UniformNode.js';
import { sub } from '../math/OperatorNode.js';
import { renderGroup } from '../core/UniformGroupNode.js';

const _objectData = new WeakMap();
const _cameraData = new WeakMap();

/**
 * A node for representing motion or velocity vectors. Foundation
 * for advanced post processing effects like motion blur or TRAA.
 *
 * The node keeps track of the model, view and projection matrices
 * of the previous frame and uses them to compute offsets in NDC space.
 * These offsets represent the final velocity.
 *
 * @augments Node
 */
class VelocityNode extends Node {

	static get type() {

		return 'VelocityNode';

	}

	/**
	 * Constructs a new velocity node.
	 */
	constructor() {

		super( 'vec2' );

		/**
		 * An optional projection matrix that overrides the camera's projection matrix.
		 *
		 * @type {?Matrix4}
		 * @default null
		 */
		this.projectionMatrix = null;

		/**
		 * Overwritten since velocity nodes are updated per object.
		 *
		 * @type {string}
		 * @default 'object'
		 */
		this.updateType = NodeUpdateType.OBJECT;

		/**
		 * Uniform node representing the previous model matrix in world space.
		 *
		 * @type {UniformNode<mat4>}
		 * @default null
		 */
		this.previousModelWorldMatrix = uniform( new Matrix4() );

		/**
		 * The projection matrix of the current frame.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.currentProjectionMatrix = uniform( new Matrix4() ).setGroup( renderGroup );

		/**
		 * Uniform node representing the previous projection matrix.
		 *
		 * @type {UniformNode<mat4>}
		 * @default null
		 */
		this.previousProjectionMatrix = uniform( new Matrix4() ).setGroup( renderGroup );

		/**
		 * Uniform node representing the previous view matrix.
		 *
		 * @type {UniformNode<mat4>}
		 * @default null
		 */
		this.previousCameraViewMatrix = uniform( new Matrix4() ).setGroup( renderGroup );

	}

	/**
	 * Sets the given projection matrix.
	 *
	 * @param {Matrix4} projectionMatrix - The projection matrix to set.
	 */
	setProjectionMatrix( projectionMatrix ) {

		this.projectionMatrix = projectionMatrix;

	}

	/**
	 * Updates velocity specific uniforms.
	 *
	 * @param {NodeFrame} frame - A reference to the current node frame.
	 */
	update( { frameId, camera, object } ) {

		const objectData = getObjectData( object, camera );

		if ( objectData.frameId !== frameId ) {

			objectData.frameId = frameId;

			if ( objectData.previousModelWorldMatrix === undefined ) {

				objectData.previousModelWorldMatrix = new Matrix4();
				objectData.currentModelWorldMatrix = new Matrix4();

				objectData.previousModelWorldMatrix.copy( object.matrixWorld );

			} else {

				objectData.previousModelWorldMatrix.copy( objectData.currentModelWorldMatrix );

			}

			objectData.currentModelWorldMatrix.copy( object.matrixWorld );

		}

		this.previousModelWorldMatrix.value.copy( objectData.previousModelWorldMatrix );

		//

		const cameraData = getCameraData( camera );

		if ( cameraData.frameId !== frameId ) {

			cameraData.frameId = frameId;

			if ( cameraData.previousProjectionMatrix === undefined ) {

				cameraData.previousProjectionMatrix = new Matrix4();
				cameraData.previousCameraViewMatrix = new Matrix4();

				cameraData.currentProjectionMatrix = new Matrix4();
				cameraData.currentCameraViewMatrix = new Matrix4();

				cameraData.previousProjectionMatrix.copy( this.projectionMatrix || camera.projectionMatrix );
				cameraData.previousCameraViewMatrix.copy( camera.matrixWorldInverse );

			} else {

				cameraData.previousProjectionMatrix.copy( cameraData.currentProjectionMatrix );
				cameraData.previousCameraViewMatrix.copy( cameraData.currentCameraViewMatrix );

			}

			cameraData.currentProjectionMatrix.copy( this.projectionMatrix || camera.projectionMatrix );
			cameraData.currentCameraViewMatrix.copy( camera.matrixWorldInverse );

		}

		this.previousProjectionMatrix.value.copy( cameraData.previousProjectionMatrix );
		this.previousCameraViewMatrix.value.copy( cameraData.previousCameraViewMatrix );
		this.currentProjectionMatrix.value.copy( cameraData.currentProjectionMatrix );

	}

	/**
	 * Implements the velocity computation based on the previous and current vertex data.
	 *
	 * @param {NodeBuilder} builder - A reference to the current node builder.
	 * @return {Node<vec2>} The motion vector.
	 */
	setup( /*builder*/ ) {

		const previousModelViewMatrix = this.previousCameraViewMatrix.mul( this.previousModelWorldMatrix );

		const clipPositionCurrent = this.currentProjectionMatrix.mul( modelViewMatrix ).mul( positionLocal );
		const clipPositionPrevious = this.previousProjectionMatrix.mul( previousModelViewMatrix ).mul( positionPrevious );

		const ndcPositionCurrent = clipPositionCurrent.xy.div( clipPositionCurrent.w );
		const ndcPositionPrevious = clipPositionPrevious.xy.div( clipPositionPrevious.w );

		const velocity = sub( ndcPositionCurrent, ndcPositionPrevious );

		return velocity;

	}

}

function getObjectData( object, camera ) {

	let cameraMap = _objectData.get( object );

	if ( cameraMap === undefined ) {

		cameraMap = new WeakMap();
		_objectData.set( object, cameraMap );

	}

	let objectData = cameraMap.get( camera );

	if ( objectData === undefined ) {

		objectData = {};
		cameraMap.set( camera, objectData );

	}

	return objectData;

}

function getCameraData( camera ) {

	let cameraData = _cameraData.get( camera );

	if ( cameraData === undefined ) {

		cameraData = {};
		_cameraData.set( camera, cameraData );

	}

	return cameraData;

}

export default VelocityNode;

/**
 * TSL object that represents the velocity of a render pass. The value is the difference
 * between the current and previous position in NDC space (`xy`, Y up), not a uv offset.
 *
 * @tsl
 * @type {VelocityNode}
 */
export const velocity = /*@__PURE__*/ nodeImmutable( VelocityNode );

/**
 * TSL object that represents the change of the view-space depth since the previous frame.
 * It depends on the uniforms of {@link velocity}, so it must be used together with it in the same material.
 *
 * @tsl
 * @type {Node<float>}
 */
export const velocityViewZ = /*@__PURE__*/ modelViewMatrix.mul( positionLocal ).z.sub( velocity.previousCameraViewMatrix.mul( velocity.previousModelWorldMatrix ).mul( positionPrevious ).z ).toVarying();
