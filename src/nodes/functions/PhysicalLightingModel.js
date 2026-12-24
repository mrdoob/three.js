import BRDF_Lambert from './BSDF/BRDF_Lambert.js';
import BRDF_EON, { EON_DirectionalAlbedo } from './BSDF/BRDF_EON.js';
import BRDF_GGX from './BSDF/BRDF_GGX.js';
import DFGLUT from './BSDF/DFGLUT.js';
import EnvironmentBRDF, { EnvironmentBRDF_MultiScattering } from './BSDF/EnvironmentBRDF.js';
import F_Schlick from './BSDF/F_Schlick.js';
import Schlick_to_F0 from './BSDF/Schlick_to_F0.js';
import BRDF_Sheen from './BSDF/BRDF_Sheen.js';
import { LTC_Evaluate, LTC_Uv } from './BSDF/LTC.js';
import LightingModel from '../core/LightingModel.js';
import { applyIndirectCoverage, getIndirectDiffuseNode, getIndirectSpecularNode } from './material/applyIndirectCoverage.js';
import { diffuseColor, diffuseContribution, diffuseRoughness, specularColor, specularColorBlended, specularF90, roughness, metalness, clearcoat, clearcoatRoughness, sheen, sheenRoughness, iridescence, iridescenceIOR, iridescenceThickness, ior, thickness, transmission, attenuationDistance, attenuationColor, dispersion, retroreflectivity } from '../core/PropertyNode.js';
import { normalView, clearcoatNormalView, normalWorld } from '../accessors/Normal.js';
import { ifMaterialFeature } from '../accessors/MaterialProperties.js';
import { bentNormalView } from '../accessors/AccessorsUtils.js';
import { positionViewDirection, positionView, positionWorld } from '../accessors/Position.js';
import { Fn, float, vec2, vec3, vec4, mat3, If, pow4 } from '../tsl/TSLBase.js';
import { mix, normalize, refract, length, clamp, log2, log, exp, smoothstep } from '../math/MathNode.js';
import { div } from '../math/OperatorNode.js';
import { cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cameraViewport, cameraWorldMatrix } from '../accessors/Camera.js';
import { modelWorldMatrix } from '../accessors/ModelNode.js';
import { screenSize } from '../display/ScreenNode.js';
import { viewportMipTexture, viewportOpaqueMipTexture } from '../display/ViewportTextureNode.js';
import { textureBicubicLevel } from '../accessors/TextureBicubic.js';
import { Loop } from '../utils/LoopNode.js';
import { BackSide } from '../../constants.js';

//
// Transmission
//

const getVolumeTransmissionRay = /*@__PURE__*/ Fn( ( [ n, v, thickness, ior, modelMatrix ] ) => {

	// Direction of refracted light.
	const refractionVector = vec3( refract( v.negate(), normalize( n ), div( 1.0, ior ) ) );

	// Compute rotation-independent scaling of the model matrix.
	const modelScale = vec3(
		length( modelMatrix[ 0 ].xyz ),
		length( modelMatrix[ 1 ].xyz ),
		length( modelMatrix[ 2 ].xyz )
	);

	// The thickness is specified in local space.
	return normalize( refractionVector ).mul( thickness.mul( modelScale ) );

}, {
	n: 'vec3',
	v: 'vec3',
	thickness: 'float',
	ior: 'float',
	modelMatrix: 'mat4',
	return: 'vec3'
} );

const applyIorToRoughness = /*@__PURE__*/ Fn( ( [ roughness, ior ] ) => {

	// Scale roughness with IOR so that an IOR of 1.0 results in no microfacet refraction and
	// an IOR of 1.5 results in the default amount of microfacet refraction.
	return roughness.mul( clamp( ior.mul( 2.0 ).sub( 2.0 ), 0.0, 1.0 ) );

}, { roughness: 'float', ior: 'float', return: 'float' } );

const viewportBackSideTexture = /*@__PURE__*/ viewportMipTexture();
const viewportFrontSideTexture = /*@__PURE__*/ viewportOpaqueMipTexture();

const getTransmissionSample = /*@__PURE__*/ Fn( ( [ fragCoord, roughness, ior ], { material } ) => {

	const vTexture = material.side === BackSide ? viewportBackSideTexture : viewportFrontSideTexture;

	const transmissionSample = vTexture.sample( fragCoord.mul( cameraViewport.zw ).add( cameraViewport.xy ).div( screenSize ) );
	//const transmissionSample = viewportMipTexture( fragCoord );

	const lod = log2( cameraViewport.z ).mul( applyIorToRoughness( roughness, ior ) );

	return textureBicubicLevel( transmissionSample, lod );

} );

const volumeAttenuation = /*@__PURE__*/ Fn( ( [ transmissionDistance, attenuationColor, attenuationDistance ] ) => {

	If( attenuationDistance.notEqual( 0 ), () => {

		// Compute light attenuation using Beer's law.
		const attenuationCoefficient = log( attenuationColor ).negate().div( attenuationDistance );
		const transmittance = exp( attenuationCoefficient.negate().mul( transmissionDistance ) );

		return transmittance;

	} );

	// Attenuation distance is +∞, i.e. the transmitted color is not attenuated at all.
	return vec3( 1.0 );

}, { transmissionDistance: 'float', attenuationColor: 'vec3', attenuationDistance: 'float', return: 'vec3' } );

const getIBLVolumeRefraction = /*@__PURE__*/ Fn( ( [ n, v, roughness, diffuseColor, specularColor, specularF90, position, modelMatrix, viewMatrix, projMatrix, ior, thickness, attenuationColor, attenuationDistance, dispersion ] ) => {

	let transmittedLight, transmittance;

	if ( dispersion ) {

		transmittedLight = vec4().toVar();
		transmittance = vec3().toVar();

		const halfSpread = ior.sub( 1.0 ).mul( dispersion.mul( 0.025 ) );
		const iors = vec3( ior.sub( halfSpread ), ior, ior.add( halfSpread ) );

		Loop( { start: 0, end: 3 }, ( { i } ) => {

			const ior = iors.element( i );

			const transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			const refractedRayExit = position.add( transmissionRay );

			// Project refracted vector on the framebuffer, while mapping to normalized device coordinates.
			const ndcPos = projMatrix.mul( viewMatrix.mul( vec4( refractedRayExit, 1.0 ) ) );
			const refractionCoords = vec2( ndcPos.xy.div( ndcPos.w ) ).toVar();
			refractionCoords.addAssign( 1.0 );
			refractionCoords.divAssign( 2.0 );
			refractionCoords.assign( vec2( refractionCoords.x, refractionCoords.y.oneMinus() ) ); // webgpu

			// Sample framebuffer to get pixel the refracted ray hits.
			const transmissionSample = getTransmissionSample( refractionCoords, roughness, ior );

			transmittedLight.element( i ).assign( transmissionSample.element( i ) );
			transmittedLight.a.addAssign( transmissionSample.a );

			transmittance.element( i ).assign( diffuseColor.element( i ).mul( volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance ).element( i ) ) );

		} );

		transmittedLight.a.divAssign( 3.0 );

	} else {

		const transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
		const refractedRayExit = position.add( transmissionRay );

		// Project refracted vector on the framebuffer, while mapping to normalized device coordinates.
		const ndcPos = projMatrix.mul( viewMatrix.mul( vec4( refractedRayExit, 1.0 ) ) );
		const refractionCoords = vec2( ndcPos.xy.div( ndcPos.w ) ).toVar();
		refractionCoords.addAssign( 1.0 );
		refractionCoords.divAssign( 2.0 );
		refractionCoords.assign( vec2( refractionCoords.x, refractionCoords.y.oneMinus() ) ); // webgpu

		// Sample framebuffer to get pixel the refracted ray hits.
		transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
		transmittance = diffuseColor.mul( volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance ) );

	}

	const attenuatedColor = transmittance.rgb.mul( transmittedLight.rgb );
	const dotNV = n.dot( v ).clamp();

	// Get the specular component.
	const F = vec3( EnvironmentBRDF( { // n, v, specularColor, specularF90, roughness
		dotNV,
		specularColor,
		specularF90,
		roughness
	} ) );

	// As less light is transmitted, the opacity should be increased. This simple approximation does a decent job
	// of modulating a CSS background, and has no effect when the buffer is opaque, due to a solid object or clear color.
	const transmittanceFactor = transmittance.r.add( transmittance.g, transmittance.b ).div( 3.0 );

	return vec4( F.oneMinus().mul( attenuatedColor ), transmittedLight.a.oneMinus().mul( transmittanceFactor ).oneMinus() );

} );

//
// Iridescence
//

// XYZ to linear-sRGB color space
const XYZ_TO_REC709 = /*@__PURE__*/ mat3(
	3.2404542, - 1.5371385, - 0.4985314,
	- 0.9692660, 1.8760108, 0.0415560,
	0.0556434, - 0.2040259, 1.0572252
);

// Assume air interface for top
// Note: We don't handle the case fresnel0 == 1
const Fresnel0ToIor = ( fresnel0 ) => {

	const sqrtF0 = fresnel0.sqrt();
	return vec3( 1.0 ).add( sqrtF0 ).div( vec3( 1.0 ).sub( sqrtF0 ) );

};

// ior is a value between 1.0 and 3.0. 1.0 is air interface
const IorToFresnel0 = ( transmittedIor, incidentIor ) => {

	return transmittedIor.sub( incidentIor ).div( transmittedIor.add( incidentIor ) ).pow2();

};

// Fresnel equations for dielectric/dielectric interfaces.
// Ref: https://belcour.github.io/blog/research/publication/2017/05/01/brdf-thin-film.html
// Evaluation XYZ sensitivity curves in Fourier space
const evalSensitivity = ( OPD, shift ) => {

	const phase = OPD.mul( 2.0 * Math.PI * 1.0e-9 );
	const val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
	const pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
	const VAR = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );

	const x = float( 9.7470e-14 * Math.sqrt( 2.0 * Math.PI * 4.5282e+09 ) ).mul( phase.mul( 2.2399e+06 ).add( shift.x ).cos() ).mul( phase.pow2().mul( - 4.5282e+09 ).exp() );

	let xyz = val.mul( VAR.mul( 2.0 * Math.PI ).sqrt() ).mul( pos.mul( phase ).add( shift ).cos() ).mul( phase.pow2().negate().mul( VAR ).exp() );
	xyz = vec3( xyz.x.add( x ), xyz.y, xyz.z ).div( 1.0685e-7 );

	const rgb = XYZ_TO_REC709.mul( xyz );

	return rgb;

};

const evalIridescence = /*@__PURE__*/ Fn( ( { outsideIOR, eta2, cosTheta1, thinFilmThickness, baseF0 } ) => {

	// Force iridescenceIOR -> outsideIOR when thinFilmThickness -> 0.0
	const iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
	// Evaluate the cosTheta on the base layer (Snell law)
	const sinTheta2Sq = outsideIOR.div( iridescenceIOR ).pow2().mul( cosTheta1.pow2().oneMinus() );

	// Handle TIR:
	const cosTheta2Sq = sinTheta2Sq.oneMinus();

	If( cosTheta2Sq.lessThan( 0 ), () => {

		return vec3( 1.0 );

	} );

	const cosTheta2 = cosTheta2Sq.sqrt();

	// First interface
	const R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
	const R12 = F_Schlick( { f0: R0, f90: 1.0, dotVH: cosTheta1 } );
	//const R21 = R12;
	const T121 = R12.oneMinus();
	const phi12 = iridescenceIOR.lessThan( outsideIOR ).select( Math.PI, 0.0 );
	const phi21 = float( Math.PI ).sub( phi12 );

	// Second interface
	const baseIOR = Fresnel0ToIor( baseF0.clamp( 0.0, 0.9999 ) ); // guard against 1.0
	const R1 = IorToFresnel0( baseIOR, iridescenceIOR.toVec3() );
	const R23 = F_Schlick( { f0: R1, f90: 1.0, dotVH: cosTheta2 } );
	const phi23 = vec3(
		baseIOR.x.lessThan( iridescenceIOR ).select( Math.PI, 0.0 ),
		baseIOR.y.lessThan( iridescenceIOR ).select( Math.PI, 0.0 ),
		baseIOR.z.lessThan( iridescenceIOR ).select( Math.PI, 0.0 )
	);

	// Phase shift
	const OPD = iridescenceIOR.mul( thinFilmThickness, cosTheta2, 2.0 );
	const phi = vec3( phi21 ).add( phi23 );

	// Compound terms
	const R123 = R12.mul( R23 ).clamp( 1e-5, 0.9999 );
	const r123 = R123.sqrt();
	const Rs = T121.pow2().mul( R23 ).div( vec3( 1.0 ).sub( R123 ) );

	// Reflectance term for m = 0 (DC term amplitude)
	const C0 = R12.add( Rs );
	const I = C0.toVar();

	// Reflectance term for m > 0 (pairs of diracs)
	const Cm = Rs.sub( T121 ).toVar();

	Loop( { start: 1, end: 2, condition: '<=', name: 'm' }, ( { m } ) => {

		Cm.mulAssign( r123 );
		const Sm = evalSensitivity( float( m ).mul( OPD ), float( m ).mul( phi ) ).mul( 2.0 );
		I.addAssign( Cm.mul( Sm ) );

	} );

	// Since out of gamut colors might be produced, negative color values are clamped to 0.
	return I.max( vec3( 0.0 ) );

}, {
	outsideIOR: 'float',
	eta2: 'float',
	cosTheta1: 'float',
	thinFilmThickness: 'float',
	baseF0: 'vec3',
	return: 'vec3'
} );

//
//	Sheen
//

// This is a curve-fit approximation to the "Charlie sheen" BRDF integrated over the hemisphere from
// Estevez and Kulla 2017, "Production Friendly Microfacet Sheen BRDF".
const IBLSheenBRDF = /*@__PURE__*/ Fn( ( { normal, viewDir, roughness } ) => {

	const dotNV = normal.dot( viewDir ).saturate();
	const r2 = roughness.mul( roughness );
	const rInv = roughness.add( 0.1 ).reciprocal();

	const a = float( - 1.9362 ).add( roughness.mul( 1.0678 ) ).add( r2.mul( 0.4573 ) ).sub( rInv.mul( 0.8469 ) );
	const b = float( - 0.6014 ).add( roughness.mul( 0.5538 ) ).sub( r2.mul( 0.4670 ) ).sub( rInv.mul( 0.1255 ) );

	const DG = a.mul( dotNV ).add( b ).exp();

	return DG.saturate();

}, { normal: 'vec3', viewDir: 'vec3', roughness: 'float', return: 'float' } );

//
//	Ambient occlusion
//

// Jimenez et al. 2016, "Practical Realtime Strategies for Accurate Indirect Occlusion"
// Light surfaces bounce light back into their crevices, so they darken less
const multiBounceOcclusion = /*@__PURE__*/ Fn( ( [ visibility, albedo ] ) => {

	const a = albedo.mul( 2.0404 ).sub( 0.3324 );
	const b = albedo.mul( - 4.7951 ).add( 0.6417 );
	const c = albedo.mul( 2.7552 ).add( 0.6903 );

	return visibility.mul( a ).add( b ).mul( visibility ).add( c ).mul( visibility ).max( visibility );

} );

const clearcoatF0 = vec3( 0.04 );
const clearcoatF90 = float( 1 );


/**
 * Represents the lighting model for a PBR material.
 *
 * @augments LightingModel
 */
class PhysicalLightingModel extends LightingModel {

	/**
	 * Constructs a new physical lighting model.
	 *
	 * @param {boolean} [clearcoat=false] - Whether clearcoat is supported or not.
	 * @param {boolean} [sheen=false] - Whether sheen is supported or not.
	 * @param {boolean} [iridescence=false] - Whether iridescence is supported or not.
	 * @param {boolean} [anisotropy=false] - Whether anisotropy is supported or not.
	 * @param {boolean} [transmission=false] - Whether transmission is supported or not.
	 * @param {boolean} [dispersion=false] - Whether dispersion is supported or not.
	 * @param {boolean} [retroreflection=false] - Whether retroreflection is supported or not.
	 * @param {boolean} [diffuseRoughness=false] - Whether EON rough diffuse reflection is supported or not.
	 * @param {?Array<string>} [dynamic=null] - The features that are skipped at runtime if the material does not use them.
	 */
	constructor( clearcoat = false, sheen = false, iridescence = false, anisotropy = false, transmission = false, dispersion = false, retroreflection = false, diffuseRoughness = false, dynamic = null ) {

		super();

		/**
		 * Whether clearcoat is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.clearcoat = clearcoat;

		/**
		 * Whether sheen is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.sheen = sheen;

		/**
		 * Whether iridescence is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.iridescence = iridescence;

		/**
		 * Whether anisotropy is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.anisotropy = anisotropy;

		/**
		 * Whether transmission is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.transmission = transmission;

		/**
		 * Whether dispersion is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.dispersion = dispersion;

		/**
		 * Whether retroreflection is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.retroreflection = retroreflection;

		/**
		 * Whether EON rough diffuse reflection is supported or not.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.diffuseRoughness = diffuseRoughness;

		/**
		 * The features that are skipped at runtime if the material does not use them.
		 *
		 * @type {?Array<string>}
		 * @default null
		 */
		this.dynamic = dynamic;

		/**
		 * The clear coat radiance.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.clearcoatRadiance = null;

		/**
		 * The clear coat specular direct.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.clearcoatSpecularDirect = null;

		/**
		 * The clear coat specular indirect.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.clearcoatSpecularIndirect = null;

		/**
		 * The sheen specular direct.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.sheenSpecularDirect = null;

		/**
		 * The sheen specular indirect.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.sheenSpecularIndirect = null;

		/**
		 * The iridescence Fresnel.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.iridescenceFresnel = null;

		/**
		 * The iridescence F0 dielectric.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.iridescenceF0Dielectric = null;

		/**
		 * The iridescence F0 metallic.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.iridescenceF0Metallic = null;

		/**
		 * The sampled DFG LUT value, shared by the direct and indirect lighting paths.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.dfg = null;

		/**
		 * The EON directional albedo, shared by the indirect lighting paths.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.eonDirectionalAlbedo = null;

		/**
		 * The multi-scattering energy compensation for direct lighting.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.multiScatteringCompensation = null;

		/**
		 * The dielectric single- plus multi-scattering term, shared by the indirect lighting paths.
		 *
		 * @type {?Node}
		 * @default null
		 */
		this.totalScatteringDielectric = null;

	}

	/**
	 * Depending on what features are requested, the method prepares certain node variables
	 * which are later used for lighting computations.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	start( builder ) {

		// evaluated before the branches of dynamic features, so they share the normal

		const dotNV = normalView.dot( positionViewDirection ).clamp();
		this.dfg = DFGLUT( { roughness, dotNV } ).toConst( 'dfg' );

		if ( this.clearcoat === true ) {

			this.clearcoatRadiance = vec3().toVar( 'clearcoatRadiance' );
			this.clearcoatSpecularDirect = vec3().toVar( 'clearcoatSpecularDirect' );
			this.clearcoatSpecularIndirect = vec3().toVar( 'clearcoatSpecularIndirect' );

		}

		if ( this.sheen === true ) {

			this.sheenSpecularDirect = vec3().toVar( 'sheenSpecularDirect' );
			this.sheenSpecularIndirect = vec3().toVar( 'sheenSpecularIndirect' );

		}

		if ( this.iridescence === true ) {

			const dotNVi = normalView.dot( positionViewDirection ).clamp();

			const iridescenceFresnelDielectric = vec3().toVar();
			const iridescenceFresnelMetallic = vec3().toVar();

			this.ifFeature( 'iridescence', () => {

				iridescenceFresnelDielectric.assign( evalIridescence( {
					outsideIOR: float( 1.0 ),
					eta2: iridescenceIOR,
					cosTheta1: dotNVi,
					thinFilmThickness: iridescenceThickness,
					baseF0: specularColor
				} ) );

				iridescenceFresnelMetallic.assign( evalIridescence( {
					outsideIOR: float( 1.0 ),
					eta2: iridescenceIOR,
					cosTheta1: dotNVi,
					thinFilmThickness: iridescenceThickness,
					baseF0: diffuseColor.rgb
				} ) );

			} );

			this.iridescenceFresnel = mix( iridescenceFresnelDielectric, iridescenceFresnelMetallic, metalness );

			this.iridescenceF0Dielectric = Schlick_to_F0( { f: iridescenceFresnelDielectric, f90: 1.0, dotVH: dotNVi } );
			this.iridescenceF0Metallic = Schlick_to_F0( { f: iridescenceFresnelMetallic, f90: 1.0, dotVH: dotNVi } );

		}

		if ( this.transmission === true ) {

			const position = positionWorld;
			const v = cameraPosition.sub( positionWorld ).normalize(); // TODO: Create Node for this, same issue in MaterialX
			const n = normalWorld;

			const context = builder.context;

			context.backdrop = getIBLVolumeRefraction(
				n,
				v,
				roughness,
				diffuseContribution,
				specularColorBlended,
				specularF90, // specularF90
				position, // positionWorld
				modelWorldMatrix, // modelMatrix
				cameraViewMatrix, // viewMatrix
				cameraProjectionMatrix, // projMatrix
				ior,
				thickness,
				attenuationColor,
				attenuationDistance,
				this.dispersion ? dispersion : null
			);

			context.backdropAlpha = transmission;

			diffuseColor.a.mulAssign( mix( 1, context.backdrop.a, transmission ) );

		}

		//

		// Multi-scattering energy compensation for direct lighting
		// Based on "Practical Multiple Scattering Compensation for Microfacet Models"
		// https://blog.selfshadow.com/publications/turquin/ms_comp_final.pdf

		// Energy of the single-scattering lobe in a white furnace ( F0 = F90 = 1 )
		const Ess = this.dfg.x.add( this.dfg.y );

		// Compensate for the energy lost to multiple scattering, tinting the added term by F0 ( equation 16 )
		this.multiScatteringCompensation = specularColorBlended.mul( Ess.reciprocal().sub( 1.0 ) ).add( 1.0 ).toConst( 'multiScatteringCompensation' );

		this.totalScatteringDielectric = this.computeMultiscattering( specularF90, specularColor, this.iridescenceF0Dielectric ).toVar( 'totalScatteringDielectric' );

		if ( this.diffuseRoughness === true ) {

			this.eonDirectionalAlbedo = EON_DirectionalAlbedo( { diffuseColor: diffuseColor.rgb, roughness: diffuseRoughness, dotNV: dotNV } );

		}

		super.start( builder );

	}

	/**
	 * Adds the code of a feature. If the feature is dynamic, materials that don't use it skip it at runtime.
	 *
	 * @param {string} name - The name of the material property.
	 * @param {Function} callback - Adds the code of the feature.
	 */
	ifFeature( name, callback ) {

		if ( this[ name ] === true ) ifMaterialFeature( this.dynamic, name, callback );

	}

	/**
	 * Returns the value of a feature. If the feature is dynamic, materials that don't use it use the fallback at runtime.
	 *
	 * @param {string} name - The name of the material property.
	 * @param {Node} node - The value if the feature is used.
	 * @param {Node} fallbackNode - The value if the feature is not used.
	 * @return {Node} The value.
	 */
	selectFeature( name, node, fallbackNode ) {

		if ( this.dynamic === null || this.dynamic.includes( name ) === false ) return node;

		// a variable, so the code of the fallback is not repeated in both branches

		const value = fallbackNode.toVar();

		ifMaterialFeature( this.dynamic, name, () => {

			value.assign( node );

		} );

		return value;

	}

	/**
	 * Returns the specular BRDF of the base layer.
	 *
	 * @param {Node<vec3>} lightDirection - The light direction.
	 * @param {Node<vec3>} viewDirection - The view direction.
	 * @return {Node<vec3>} The specular BRDF.
	 */
	getSpecularBRDF( lightDirection, viewDirection ) {

		const getBRDF = ( USE_ANISOTROPY ) => BRDF_GGX( { lightDirection, viewDirection, f0: specularColorBlended, f90: specularF90, roughness, f: this.iridescenceFresnel, USE_IRIDESCENCE: this.iridescence, USE_ANISOTROPY } );

		return this.anisotropy === true ? this.selectFeature( 'anisotropy', getBRDF( true ), getBRDF( false ) ) : getBRDF( false );

	}

	computeMultiscattering( specularF90, f0, iridescenceF0 = null ) {

		const specularColor = iridescenceF0 ? iridescence.mix( f0, iridescenceF0 ) : f0;

		return EnvironmentBRDF_MultiScattering( { specularColor, specularF90, dfg: this.dfg } );

	}

	/**
	 * Implements the direct light.
	 *
	 * @param {Object} lightData - The light data.
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	direct( { lightDirection, lightColor, reflectedLight }, /* builder */ ) {

		const dotNL = normalView.dot( lightDirection ).clamp();
		const irradiance = dotNL.mul( lightColor ).toVar();

		this.ifFeature( 'sheen', () => {

			this.sheenSpecularDirect.addAssign( irradiance.mul( BRDF_Sheen( { lightDirection } ) ) );

			const sheenAlbedoV = IBLSheenBRDF( { normal: normalView, viewDir: positionViewDirection, roughness: sheenRoughness } );
			const sheenAlbedoL = IBLSheenBRDF( { normal: normalView, viewDir: lightDirection, roughness: sheenRoughness } );

			const sheenEnergyComp = sheen.r.max( sheen.g ).max( sheen.b ).mul( sheenAlbedoV.max( sheenAlbedoL ) ).oneMinus();

			irradiance.mulAssign( sheenEnergyComp );

		} );

		this.ifFeature( 'clearcoat', () => {

			const dotNLcc = clearcoatNormalView.dot( lightDirection ).clamp();
			const ccIrradiance = dotNLcc.mul( lightColor );

			this.clearcoatSpecularDirect.addAssign( ccIrradiance.mul( BRDF_GGX( { lightDirection, f0: clearcoatF0, f90: clearcoatF90, roughness: clearcoatRoughness, normalView: clearcoatNormalView } ) ) );

		} );

		// Light reflected by the specular interface is not available to the diffuse layer ( glTF fresnel_mix )
		const halfDir = lightDirection.add( positionViewDirection ).normalize();
		const dotVH = positionViewDirection.dot( halfDir ).clamp();
		let F = F_Schlick( { f0: specularColor, f90: specularF90, dotVH } );

		let specularBRDF = this.getSpecularBRDF( lightDirection, positionViewDirection );

		if ( this.retroreflection === true ) {

			F = F.toVar();
			specularBRDF = specularBRDF.toVar();

			ifMaterialFeature( this.dynamic, 'retroreflectivity', () => {

				// Minimal Retroreflective Microfacet Model:
				// https://jcgt.org/published/0015/01/04/
				const retroViewDirection = positionViewDirection.negate().reflect( normalView );
				const retroHalfDir = lightDirection.add( retroViewDirection ).normalize();
				const dotRetroVH = retroViewDirection.dot( retroHalfDir ).clamp();
				const retroF = F_Schlick( { f0: specularColor, f90: specularF90, dotVH: dotRetroVH } );
				const retroSpecularBRDF = this.getSpecularBRDF( lightDirection, retroViewDirection );

				F.assign( mix( F, retroF, retroreflectivity.clamp() ) );
				specularBRDF.assign( mix( specularBRDF, retroSpecularBRDF, retroreflectivity.clamp() ) );

			} );

		}

		const diffuseBRDF = this.diffuseRoughness
			? this.selectFeature( 'diffuseRoughness', BRDF_EON( { lightDirection, diffuseColor: diffuseColor.rgb, roughness: diffuseRoughness } ).mul( metalness.oneMinus() ), BRDF_Lambert( { diffuseColor: diffuseContribution } ) )
			: BRDF_Lambert( { diffuseColor: diffuseContribution } );

		reflectedLight.directDiffuse.addAssign( irradiance.mul( diffuseBRDF ).mul( F.oneMinus() ) );

		reflectedLight.directSpecular.addAssign( irradiance.mul( specularBRDF ).mul( this.multiScatteringCompensation ) );

	}

	/**
	 * This method is intended for implementing the direct light term for
	 * rect area light nodes.
	 *
	 * @param {Object} input - The input data.
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	directRectArea( { lightColor, lightPosition, halfWidth, halfHeight, reflectedLight, ltc_1, ltc_2 }, /* builder */ ) {

		const p0 = lightPosition.add( halfWidth ).sub( halfHeight ); // counterclockwise; light shines in local neg z direction
		const p1 = lightPosition.sub( halfWidth ).sub( halfHeight );
		const p2 = lightPosition.sub( halfWidth ).add( halfHeight );
		const p3 = lightPosition.add( halfWidth ).add( halfHeight );

		const N = normalView;
		const V = positionViewDirection;
		const P = positionView.toVar();

		const uv = LTC_Uv( { N, V, roughness } );

		const t1 = ltc_1.sample( uv ).level( 0 ).toVar();
		const t2 = ltc_2.sample( uv ).level( 0 ).toVar();

		const mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3( 0, 1, 0 ),
			vec3( t1.z, 0, t1.w )
		).toVar();

		// LTC Fresnel Approximation by Stephen Hill
		// http://blog.selfshadow.com/publications/s2016-advances/s2016_ltc_fresnel.pdf
		const fresnel = specularColorBlended.mul( t2.x ).add( specularF90.sub( specularColorBlended ).mul( t2.y ) ).toVar();

		reflectedLight.directSpecular.addAssign( lightColor.mul( fresnel ).mul( LTC_Evaluate( { N, V, P, mInv, p0, p1, p2, p3 } ) ) );

		reflectedLight.directDiffuse.addAssign( lightColor.mul( diffuseContribution ).mul( LTC_Evaluate( { N, V, P, mInv: mat3( 1, 0, 0, 0, 1, 0, 0, 0, 1 ), p0, p1, p2, p3 } ) ) );

		this.ifFeature( 'clearcoat', () => {

			const Ncc = clearcoatNormalView;

			const uvClearcoat = LTC_Uv( { N: Ncc, V, roughness: clearcoatRoughness } );

			const t1Clearcoat = ltc_1.sample( uvClearcoat ).level( 0 );
			const t2Clearcoat = ltc_2.sample( uvClearcoat ).level( 0 );

			const mInvClearcoat = mat3(
				vec3( t1Clearcoat.x, 0, t1Clearcoat.y ),
				vec3( 0, 1, 0 ),
				vec3( t1Clearcoat.z, 0, t1Clearcoat.w )
			);

			// LTC Fresnel Approximation for clearcoat
			const fresnelClearcoat = clearcoatF0.mul( t2Clearcoat.x ).add( clearcoatF90.sub( clearcoatF0 ).mul( t2Clearcoat.y ) );

			this.clearcoatSpecularDirect.addAssign( lightColor.mul( fresnelClearcoat ).mul( LTC_Evaluate( { N: Ncc, V, P, mInv: mInvClearcoat, p0, p1, p2, p3 } ) ) );

		} );

	}

	/**
	 * Implements the indirect lighting.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	indirect( builder ) {

		this.indirectDiffuse( builder );
		this.indirectSpecular( builder );
		this.ambientOcclusion( builder );

	}

	/**
	 * Reflects ambient and hemisphere lights as a distant environment.
	 *
	 * @param {function(Node<vec3>, Node<float>):Node<vec3>} radianceAt - Returns the light's prefiltered radiance for a world space direction and roughness.
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	indirectRadiance( radianceAt, builder ) {

		// Same lookups as EnvironmentNode, mixed with the normal for rough objects
		const radianceAlong = ( lookupVec, lookupNormal, roughness ) => {

			const direction = pow4( roughness ).mix( lookupVec, lookupNormal ).normalize().transformDirection( cameraWorldMatrix );

			return radianceAt( direction, roughness );

		};

		const radianceNormal = this.anisotropy === true ? this.selectFeature( 'anisotropy', bentNormalView, normalView ) : normalView;

		let radiance = radianceAlong( positionViewDirection.negate().reflect( radianceNormal ), radianceNormal, roughness );

		if ( this.retroreflection === true ) {

			radiance = this.selectFeature( 'retroreflectivity', retroreflectivity.clamp().mix( radiance, radianceAlong( positionViewDirection, radianceNormal, roughness ) ), radiance );

		}

		builder.context.radiance.addAssign( radiance );

		this.ifFeature( 'clearcoat', () => {

			this.clearcoatRadiance.addAssign( radianceAlong( positionViewDirection.negate().reflect( clearcoatNormalView ), clearcoatNormalView, clearcoatRoughness ) );

		} );

	}

	/**
	 * Implements the indirect diffuse term.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	indirectDiffuse( builder ) {

		const { ambientOcclusion, irradiance, reflectedLight } = builder.context;

		const indirectDiffuse = getIndirectDiffuseNode( builder );

		// Energy reflected by the specular lobe is not available to the diffuse layer
		const totalScattering = this.totalScatteringDielectric;

		const diffuseBRDF = this.diffuseRoughness
			? this.selectFeature( 'diffuseRoughness', this.eonDirectionalAlbedo.mul( metalness.oneMinus(), 1 / Math.PI ), BRDF_Lambert( { diffuseColor: diffuseContribution } ) )
			: BRDF_Lambert( { diffuseColor: diffuseContribution } );

		const diffuseIrradiance = applyIndirectCoverage( irradiance.mul( multiBounceOcclusion( ambientOcclusion, diffuseContribution ) ), indirectDiffuse );

		const diffuse = diffuseIrradiance.mul( diffuseBRDF ).mul( totalScattering.oneMinus() ).toVar();

		this.ifFeature( 'sheen', () => {

			const sheenAlbedo = IBLSheenBRDF( { normal: normalView, viewDir: positionViewDirection, roughness: sheenRoughness } );

			const sheenIrradiance = applyIndirectCoverage( irradiance.mul( ambientOcclusion ), indirectDiffuse );

			this.sheenSpecularIndirect.addAssign( sheenIrradiance.mul( sheen, sheenAlbedo, 1 / Math.PI ) );

			const sheenEnergyComp = sheen.r.max( sheen.g ).max( sheen.b ).mul( sheenAlbedo ).oneMinus();

			diffuse.mulAssign( sheenEnergyComp );

		} );

		reflectedLight.indirectDiffuse.addAssign( diffuse );

	}

	/**
	 * Implements the indirect specular term.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	indirectSpecular( builder ) {

		const { reflectedLight, radiance: environmentRadiance } = builder.context;

		const radiance = applyIndirectCoverage( environmentRadiance, getIndirectSpecularNode( builder ) );

		this.ifFeature( 'clearcoat', () => {

			const dotNVcc = clearcoatNormalView.dot( positionViewDirection ).clamp();

			const clearcoatEnv = EnvironmentBRDF( {
				dotNV: dotNVcc,
				specularColor: clearcoatF0,
				specularF90: clearcoatF90,
				roughness: clearcoatRoughness
			} );

			this.clearcoatSpecularIndirect.addAssign( this.clearcoatRadiance.mul( clearcoatEnv ) );

		} );

		// Compute multiscattering separately for dielectric and metallic, then mix

		const totalScatteringMetallic = this.computeMultiscattering( specularF90, diffuseColor.rgb, this.iridescenceF0Metallic );

		// Mix based on metalness
		const totalScattering = mix( this.totalScatteringDielectric, totalScatteringMetallic, metalness );

		// The multiple scattering lobe has the shape of the single scattering lobe, so it scales the radiance, see
		// Turquin, "Practical multiple scattering compensation for microfacet models"
		const indirectSpecular = radiance.mul( totalScattering ).toVar();

		this.ifFeature( 'sheen', () => {

			const sheenAlbedo = IBLSheenBRDF( { normal: normalView, viewDir: positionViewDirection, roughness: sheenRoughness } );

			const sheenEnergyComp = sheen.r.max( sheen.g ).max( sheen.b ).mul( sheenAlbedo ).oneMinus();

			indirectSpecular.mulAssign( sheenEnergyComp );

		} );

		reflectedLight.indirectSpecular.addAssign( indirectSpecular );

	}

	/**
	 * Implements the ambient occlusion term.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	ambientOcclusion( builder ) {

		const { ambientOcclusion, reflectedLight } = builder.context;

		const computeSpecularOcclusion = ( normal, roughness ) => {

			const dotNV = normal.dot( positionViewDirection ).clamp(); // @ TODO: Move to core dotNV

			const aoNV = dotNV.add( ambientOcclusion );
			const aoExp = roughness.mul( - 16.0 ).oneMinus().negate().exp2();

			return ambientOcclusion.sub( aoNV.pow( aoExp ).oneMinus() ).clamp();

		};

		this.ifFeature( 'clearcoat', () => {

			this.clearcoatSpecularIndirect.mulAssign( computeSpecularOcclusion( clearcoatNormalView, clearcoatRoughness ) );

		} );

		const soNode = computeSpecularOcclusion( normalView, roughness );
		reflectedLight.indirectSpecular.mulAssign( multiBounceOcclusion( soNode, specularColorBlended ) );

	}

	/**
	 * Used for final lighting accumulations depending on the requested features.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 */
	finish( { context } ) {

		const { outgoingLight } = context;

		this.ifFeature( 'clearcoat', () => {

			const dotNVcc = clearcoatNormalView.dot( positionViewDirection ).clamp();

			const Fcc = F_Schlick( {
				dotVH: dotNVcc,
				f0: clearcoatF0,
				f90: clearcoatF90
			} );

			const clearcoatLight = outgoingLight.mul( clearcoat.mul( Fcc ).oneMinus() ).add( this.clearcoatSpecularDirect.add( this.clearcoatSpecularIndirect ).mul( clearcoat ) );

			outgoingLight.assign( clearcoatLight );

		} );

		this.ifFeature( 'sheen', () => {

			const sheenLight = outgoingLight.add( this.sheenSpecularDirect, this.sheenSpecularIndirect );

			outgoingLight.assign( sheenLight );

		} );

	}

}

export default PhysicalLightingModel;
