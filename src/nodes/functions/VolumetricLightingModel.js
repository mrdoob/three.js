import LightingModel from '../core/LightingModel.js';
import { property } from '../core/PropertyNode.js';
import { float, If, max, min, mix, uniform, vec3, vec4 } from '../tsl/TSLBase.js';
import { positionLocal, positionView, positionWorld } from '../accessors/Position.js';
import { cameraFar, cameraNear, cameraPosition, cameraViewMatrix } from '../accessors/Camera.js';
import { Loop } from '../utils/LoopNode.js';
import { depthToViewZ } from '../display/ViewportDepthNode.js';
import { modelRadius, modelWorldMatrixInverse } from '../accessors/ModelNode.js';
import { Discard } from '../utils/Discard.js';
import { LTC_Evaluate_Volume } from './BSDF/LTC.js';
import { Vector3 } from '../../math/Vector3.js';

const scatteringDensity = property( 'vec3' );
const outgoingRayLight = property( 'vec3' );

const boundingBoxMin = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).min ) );
const boundingBoxMax = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).max ) );

function getBoundingBox( object ) {

	// instanced, batched and skinned meshes have their own bounding box

	const source = object.boundingBox !== undefined ? object : object.geometry;

	if ( source.boundingBox === null ) source.computeBoundingBox();

	return source.boundingBox;

}

/**
 * VolumetricLightingModel class extends the LightingModel to implement volumetric lighting effects.
 * This model calculates the scattering and transmittance of light through a volumetric medium.
 * It dynamically adjusts the direction of the ray based on the camera and object positions.
 * The model supports custom scattering and depth nodes to enhance the lighting effects.
 *
 * @augments LightingModel
 */
class VolumetricLightingModel extends LightingModel {

	constructor() {

		super();

	}

	/**
	 * Volumes also emit and absorb light when there are no lights.
	 *
	 * @param {LightsNode} lightsNode - The lights node.
	 * @return {boolean} Whether the lighting model must be evaluated or not.
	 */
	needsLighting( /*lightsNode*/ ) {

		return true;

	}

	start( builder ) {

		const { material } = builder;

		const startPos = property( 'vec3' );
		const endPos = property( 'vec3' );

		// The ends of the ray are fractions of the way from the camera to the back of the volume,
		// chosen so that all steps are spent on the visible part of the volume.

		// The near end is where the ray enters the bounding box, or the camera if it is inside.

		const cameraPositionLocal = modelWorldMatrixInverse.mul( vec4( cameraPosition, 1 ) ).xyz.toVar();
		const rayLocal = positionLocal.sub( cameraPositionLocal ).toVar();

		const entry = min( boundingBoxMin.sub( cameraPositionLocal ).div( rayLocal ), boundingBoxMax.sub( cameraPositionLocal ).div( rayLocal ) ).toVar();
		const near = max( entry.x, entry.y, entry.z ).clamp().toVar();

		const nearPos = mix( cameraPosition, positionWorld, near ).toVar();

		// The far end is the back of the volume or the opaque scene, whichever comes first.

		let farPos = positionWorld;

		if ( material.depthNode !== null ) {

			const sceneViewZ = depthToViewZ( material.depthNode, cameraNear, cameraFar, builder.camera );
			const far = sceneViewZ.div( positionView.z ).min( 1 ).toVar();

			Discard( far.lessThanEqual( near ) ); // the opaque scene hides the volume

			farPos = mix( cameraPosition, positionWorld, far ).toVar();

		}

		// This approach dynamically changes the direction of the ray,
		// prioritizing the ray from the camera to the object if it is inside the mesh, and from the object to the camera if it is far away.

		const isFrontToBack = property( 'bool' );

		If( cameraPosition.sub( positionWorld ).length().greaterThan( modelRadius.mul( 2 ) ), () => {

			startPos.assign( nearPos );
			endPos.assign( farPos );
			isFrontToBack.assign( true );

		} ).Else( () => {

			startPos.assign( farPos );
			endPos.assign( nearPos );
			isFrontToBack.assign( false );

		} );

		//

		const viewVector = endPos.sub( startPos );

		const steps = uniform( 'int' ).onRenderUpdate( ( { material } ) => material.steps );
		const stepSize = viewVector.length().div( steps ).toVar();

		const rayDir = viewVector.normalize().toVar(); // TODO: toVar() should be automatic here ( in loop )

		const distTravelled = float( 0.0 ).toVar();
		const transmittance = vec3( 1 ).toVar();

		let offset = material.offsetNode ? float( material.offsetNode ) : null; // reduce banding

		if ( material.depthNode !== null ) {

			// a ray that starts at the opaque scene must not sample its surface, where shadows are unreliable

			offset = float( offset || 0 ).toVar();
			offset.assign( isFrontToBack.select( offset, offset.oneMinus() ) );

		}

		if ( offset !== null ) {

			distTravelled.addAssign( offset.mul( stepSize ) );

		}

		Loop( steps, () => {

			const positionRay = startPos.add( rayDir.mul( distTravelled ) );
			const positionViewRay = cameraViewMatrix.mul( vec4( positionRay, 1 ) ).xyz;

			builder.context.positionWorld = positionRay;
			builder.context.shadowPositionWorld = positionRay;
			builder.context.positionView = positionViewRay;

			scatteringDensity.assign( 0 );

			let scatteringNode;
			let scatteringEmissiveNode;

			if ( material.scatteringNode ) {

				scatteringNode = material.scatteringNode( { positionRay } );

			}

			if ( material.scatteringEmissiveNode ) {

				scatteringEmissiveNode = material.scatteringEmissiveNode( { positionRay } );

			}

			super.start( builder );

			if ( scatteringNode ) {

				scatteringDensity.mulAssign( scatteringNode );

			}

			const stepLight = scatteringDensity.mul( 0.01 ).toVar();

			if ( scatteringEmissiveNode ) {

				stepLight.addAssign( scatteringEmissiveNode.mul( 0.01 ) );

			}

			// beer's law

			const falloff = scatteringDensity.mul( .01 ).negate().mul( stepSize ).exp();

			If( isFrontToBack, () => {

				outgoingRayLight.addAssign( stepLight.mul( transmittance ).mul( stepSize ) );

			} ).Else( () => {

				outgoingRayLight.assign( outgoingRayLight.mul( falloff ).add( stepLight.mul( stepSize ) ) );

			} );

			transmittance.mulAssign( falloff );

			// move along the ray

			distTravelled.addAssign( stepSize );

		} );



	}

	direct( { lightNode, lightColor } ) {

		// Ignore non-analytical lights and lights with infinite distance

		if ( lightNode.isAnalyticLightNode !== true || lightNode.light.distance === undefined ) return;

		// TODO: We need a viewportOpaque*() ( output, depth ) to fit with modern rendering approaches

		const directLight = lightColor.xyz.toVar();

		if ( lightNode.shadowNode !== null ) {

			directLight.mulAssign( lightNode.shadowNode ); // it no should be necessary if used in the same render pass

		}

		scatteringDensity.addAssign( directLight );

	}

	directRectArea( { lightColor, lightPosition, halfWidth, halfHeight }, builder ) {

		const p0 = lightPosition.add( halfWidth ).sub( halfHeight ); // counterclockwise; light shines in local neg z direction
		const p1 = lightPosition.sub( halfWidth ).sub( halfHeight );
		const p2 = lightPosition.sub( halfWidth ).add( halfHeight );
		const p3 = lightPosition.add( halfWidth ).add( halfHeight );

		const P = builder.context.positionView;

		const directLight = lightColor.xyz.mul( LTC_Evaluate_Volume( { P, p0, p1, p2, p3 } ) ).pow( 1.5 );

		scatteringDensity.addAssign( directLight );

	}

	finish( builder ) {

		builder.context.outgoingLight.assign( outgoingRayLight );

	}

}

export default VolumetricLightingModel;
