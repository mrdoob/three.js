import LightingModel from '../core/LightingModel.js';
import { diffuseColor, property } from '../core/PropertyNode.js';
import { float, Fn, If, max, min, mix, uniform, vec3, vec4 } from '../tsl/TSLBase.js';
import { positionLocal, positionView, positionViewDirection, positionWorld } from '../accessors/Position.js';
import { cameraFar, cameraNear, cameraPosition, cameraViewMatrix } from '../accessors/Camera.js';
import { Loop } from '../utils/LoopNode.js';
import { depthToViewZ } from '../display/ViewportDepthNode.js';
import { modelRadius, modelWorldMatrixInverse } from '../accessors/ModelNode.js';
import { Discard } from '../utils/Discard.js';
import { LTC_Evaluate_Volume } from './BSDF/LTC.js';
import { BasicShadowFilter, VSMShadowFilter } from '../lighting/ShadowFilterNode.js';
import { BasicPointShadowFilter } from '../lighting/PointShadowNode.js';
import { Vector3 } from '../../math/Vector3.js';

const incomingLight = property( 'vec3' );
const outgoingRayLight = property( 'vec3' );

const boundingBoxMin = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).min ) );
const boundingBoxMax = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).max ) );

// Henyey-Greenstein phase function, normalized so that isotropic scattering ( g = 0 ) returns 1

const henyeyGreenstein = /*@__PURE__*/ Fn( ( [ cosTheta, g ] ) => {

	const g2 = g.mul( g );

	return g2.oneMinus().div( g2.add( 1 ).sub( g.mul( 2 ).mul( cosTheta ) ).pow( 1.5 ) );

}, { cosTheta: 'float', g: 'float', return: 'float' } );

// a single sample is enough, the steps of the ray already smooth the shadow

const volumetricShadowFilter = /*@__PURE__*/ Fn( ( { depthTexture, shadowCoord, depthLayer, bd3D, dp } ) => {

	if ( bd3D ) return BasicPointShadowFilter( { depthTexture, bd3D, dp } );

	const filterFn = depthTexture.isDepthTexture ? BasicShadowFilter : VSMShadowFilter;

	return filterFn( { depthTexture, shadowCoord, depthLayer } );

} );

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

		/**
		 * The anisotropy of the scattering.
		 *
		 * @private
		 * @type {?Node<float>}
		 * @default null
		 */
		this._anisotropy = null;

		/**
		 * The direction of the ray in view space, used by the anisotropic scattering.
		 *
		 * @private
		 * @type {?Node<vec3>}
		 * @default null
		 */
		this._viewDirection = null;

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

		if ( material.scatteringAnisotropyNode !== null ) {

			this._anisotropy = float( material.scatteringAnisotropyNode ).clamp( - 0.99, 0.99 );
			this._viewDirection = positionViewDirection.negate();

		}

		Loop( steps, () => {

			const positionRay = startPos.add( rayDir.mul( distTravelled ) );
			const positionViewRay = cameraViewMatrix.mul( vec4( positionRay, 1 ) ).xyz;

			builder.context.positionWorld = positionRay;
			builder.context.shadowPositionWorld = positionRay;
			builder.context.shadowFilter = volumetricShadowFilter;
			builder.context.positionView = positionViewRay;

			incomingLight.assign( 0 );

			super.start( builder );

			// the density absorbs light whether the volume is lit or not

			const density = vec3( material.scatteringNode ? material.scatteringNode( { positionRay } ) : 1 ).mul( 0.01 ).toVar();

			const stepLight = incomingLight.mul( density ).toVar();

			if ( material.scatteringEmissiveNode ) {

				stepLight.addAssign( material.scatteringEmissiveNode( { positionRay } ).mul( 0.01 ) );

			}

			// beer's law

			const opticalDepth = density.mul( stepSize ).toVar();
			const falloff = opticalDepth.negate().exp().toVar();

			// integrate the light over the step, part of it is absorbed before leaving the step

			stepLight.mulAssign( opticalDepth.greaterThan( 1e-3 ).select( falloff.oneMinus().div( opticalDepth ), 1 ).mul( stepSize ) );

			If( isFrontToBack, () => {

				outgoingRayLight.addAssign( stepLight.mul( transmittance ) );

			} ).Else( () => {

				outgoingRayLight.assign( outgoingRayLight.mul( falloff ).add( stepLight ) );

			} );

			transmittance.mulAssign( falloff );

			// move along the ray

			distTravelled.addAssign( stepSize );

		} );

		// the light is already premultiplied by the coverage of the volume

		outgoingRayLight.mulAssign( diffuseColor.a );
		diffuseColor.a.mulAssign( transmittance.dot( vec3( 1 / 3 ) ).oneMinus() );

	}

	direct( { lightNode, lightColor, lightDirection } ) {

		// Ignore non-analytical lights and lights with infinite distance

		if ( lightNode.isAnalyticLightNode !== true || lightNode.light.distance === undefined ) return;

		// TODO: We need a viewportOpaque*() ( output, depth ) to fit with modern rendering approaches

		const directLight = lightColor.xyz.toVar();

		if ( lightNode.shadowNode !== null ) {

			directLight.mulAssign( lightNode.shadowNode ); // it no should be necessary if used in the same render pass

		}

		if ( this._anisotropy !== null ) {

			directLight.mulAssign( henyeyGreenstein( lightDirection.dot( this._viewDirection ), this._anisotropy ) );

		}

		incomingLight.addAssign( directLight );

	}

	directRectArea( { lightColor, lightPosition, halfWidth, halfHeight }, builder ) {

		const p0 = lightPosition.add( halfWidth ).sub( halfHeight ); // counterclockwise; light shines in local neg z direction
		const p1 = lightPosition.sub( halfWidth ).sub( halfHeight );
		const p2 = lightPosition.sub( halfWidth ).add( halfHeight );
		const p3 = lightPosition.add( halfWidth ).add( halfHeight );

		const P = builder.context.positionView;

		const directLight = lightColor.xyz.mul( LTC_Evaluate_Volume( { P, p0, p1, p2, p3 } ) ).pow( 1.5 );

		incomingLight.addAssign( directLight );

	}

	finish( builder ) {

		builder.context.outgoingLight.assign( outgoingRayLight );

	}

}

export default VolumetricLightingModel;
