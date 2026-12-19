import LightingModel from '../core/LightingModel.js';
import { diffuseColor, property } from '../core/PropertyNode.js';
import { float, Fn, If, int, max, min, mix, uniform, vec3, vec4 } from '../tsl/TSLBase.js';
import { positionLocal, positionView, positionViewDirection, positionWorld } from '../accessors/Position.js';
import { cameraFar, cameraNear, cameraPosition, cameraViewMatrix } from '../accessors/Camera.js';
import { Break, Loop } from '../utils/LoopNode.js';
import { depthToViewZ } from '../display/ViewportDepthNode.js';
import { modelWorldMatrix, modelWorldMatrixInverse } from '../accessors/ModelNode.js';
import { Discard } from '../utils/Discard.js';
import { LTC_Evaluate_Volume } from './BSDF/LTC.js';
import { BasicShadowFilter, VSMShadowFilter } from '../lighting/ShadowFilterNode.js';
import { BasicPointShadowFilter } from '../lighting/PointShadowNode.js';
import { Vector3 } from '../../math/Vector3.js';
import { WebGLCoordinateSystem } from '../../constants.js';

const incomingLight = property( 'vec3' );
const outgoingRayLight = property( 'vec3' );

const boundingBoxMin = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).min ) );
const boundingBoxMax = /*@__PURE__*/ uniform( new Vector3() ).onObjectUpdate( ( { object }, self ) => self.value.copy( getBoundingBox( object ).max ) );

const materialSteps = /*@__PURE__*/ uniform( 'int' ).onObjectUpdate( ( { material } ) => material.steps );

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
 * The rays are marched from the camera to the back of the volume.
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

	/**
	 * Volumes also emit and absorb light when there are no lights.
	 *
	 * @param {LightsNode} lightsNode - The lights node.
	 * @return {boolean} Whether the lighting model is required or not.
	 */
	isRequired( /*lightsNode*/ ) {

		return true;

	}

	start( builder ) {

		const { material } = builder;

		// The ends of the ray are fractions of the way from the camera to the back of the volume,
		// chosen so that all steps are spent on the visible part of the volume.

		// The near end is where the ray enters the bounding box, or the camera if it is inside.

		const cameraPositionLocal = modelWorldMatrixInverse.mul( vec4( cameraPosition, 1 ) ).xyz.toVar();
		const rayLocal = positionLocal.sub( cameraPositionLocal ).toVar();

		const entry = min( boundingBoxMin.sub( cameraPositionLocal ).div( rayLocal ), boundingBoxMax.sub( cameraPositionLocal ).div( rayLocal ) ).toVar();
		const near = max( entry.x, entry.y, entry.z ).clamp().toVar();

		const startPos = mix( cameraPosition, positionWorld, near ).toVar();

		// The far end is the back of the volume or the opaque scene, whichever comes first.

		let endPos = positionWorld;

		if ( material.depthNode !== null ) {

			const sceneViewZ = depthToViewZ( material.depthNode, cameraNear, cameraFar, builder.camera );
			const far = sceneViewZ.div( positionView.z ).min( 1 ).toVar();

			Discard( far.lessThanEqual( near ) ); // the opaque scene hides the volume

			endPos = mix( cameraPosition, positionWorld, far ).toVar();

		}

		//

		const viewVector = endPos.sub( startPos );
		const rayLength = viewVector.length();

		let stepSize, steps;

		if ( builder.renderer.coordinateSystem === WebGLCoordinateSystem ) {

			// in WebGL a loop that ends differently in each pixel can disable the mipmaps used in it,
			// so there every ray takes all the steps, spread over its length

			stepSize = rayLength.div( materialSteps );
			steps = materialSteps;

		} else {

			const diagonal = modelWorldMatrix.mul( vec4( boundingBoxMax.sub( boundingBoxMin ), 0 ) ).xyz.length();

			stepSize = diagonal.div( float( materialSteps ) ).toVar();
			steps = int( rayLength.div( stepSize ).ceil().min( float( materialSteps ) ) );

		}

		const rayDir = viewVector.normalize().toVar(); // TODO: toVar() should be automatic here ( in loop )

		const distTravelled = float( 0.0 ).toVar();
		const transmittance = vec3( 1 ).toVar();

		if ( material.offsetNode !== null ) {

			distTravelled.addAssign( float( material.offsetNode ).mul( stepSize ) ); // reduce banding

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

			// the jittered last step can be past the end of the ray

			const stepLength = distTravelled.lessThan( rayLength ).select( stepSize, 0 );

			// beer's law

			const opticalDepth = density.mul( stepLength ).toVar();
			const falloff = opticalDepth.negate().exp().toVar();

			// integrate the light over the step, part of it is absorbed before leaving the step

			stepLight.mulAssign( opticalDepth.greaterThan( 1e-3 ).select( falloff.oneMinus().div( opticalDepth ), 1 ).mul( stepLength ) );

			outgoingRayLight.addAssign( stepLight.mul( transmittance ) );
			transmittance.mulAssign( falloff );

			// stop when nothing behind is visible, in WebGL a break can disable the mipmaps used in the loop

			if ( builder.renderer.backend.isWebGPUBackend === true ) {

				If( max( transmittance.x, transmittance.y, transmittance.z ).lessThan( 1e-4 ), () => {

					Break();

				} );

			}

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
