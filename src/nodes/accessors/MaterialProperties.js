import { dynamicFeatures, dynamicMaps } from './DynamicMaterial.js';
import { Matrix4 } from '../../math/Matrix4.js';
import { uniform } from '../core/UniformNode.js';
import { If } from '../tsl/TSLBase.js';

const _m1 = /*@__PURE__*/ new Matrix4();

/**
 * TSL object that represents the refraction ratio of the material used for rendering the current object.
 *
 * @tsl
 * @type {UniformNode<float>}
 */
export const materialRefractionRatio = /*@__PURE__*/ uniform( 0 ).onReference( ( { material } ) => material ).onObjectUpdate( ( { material } ) => material.refractionRatio );

/**
 * TSL object that represents the intensity of environment maps of PBR materials.
 * When `material.envMap` is set, the value is `material.envMapIntensity` otherwise `scene.environmentIntensity`.
 *
 * @tsl
 * @type {Node<float>}
 */
export const materialEnvIntensity = /*@__PURE__*/ uniform( 1 ).onReference( ( { material } ) => material ).onObjectUpdate( function ( { material, scene } ) {

	return material.envMap ? material.envMapIntensity : scene.environmentIntensity;

} );

/**
 * TSL object that represents the rotation of environment maps.
 * When `material.envMap` is set, the value is `material.envMapRotation`.
 * `scene.environmentRotation` controls the rotation of `scene.environment` or `scene.environmentNode` instead.
 *
 * @tsl
 * @type {Node<mat4>}
 */
export const materialEnvRotation = /*@__PURE__*/ uniform( new Matrix4() ).onReference( function ( frame ) {

	return frame.material;

} ).onObjectUpdate( function ( { material, scene } ) {

	const hasSceneEnvironment = ( scene.environment !== null ) || ( scene.environmentNode && scene.environmentNode.isNode );
	const rotation = ( hasSceneEnvironment && material.envMap === null ) ? scene.environmentRotation : material.envMapRotation;

	if ( rotation ) {

		// note: since the matrix is orthonormal, we can use the more-efficient transpose() in lieu of invert()
		_m1.makeRotationFromEuler( rotation ).transpose();

	} else {

		_m1.identity();

	}

	return _m1;

} );

const _features = [ ...dynamicFeatures, ...dynamicMaps ];
const _featureNodes = /*@__PURE__*/ dynamicFeatures.map( name => name + 'Node' );

// A bit field with the features and maps that the current material uses.

const _materialFeatures = /*@__PURE__*/ uniform( 0, 'uint' ).onReference( ( { material } ) => material ).onObjectUpdate( ( { material } ) => {

	let bits = 0;

	for ( let i = 0; i < dynamicFeatures.length; i ++ ) {

		if ( material[ dynamicFeatures[ i ] ] > 0 || material[ _featureNodes[ i ] ] ) bits |= 1 << i;

	}

	for ( let i = dynamicFeatures.length; i < _features.length; i ++ ) {

		if ( material[ _features[ i ] ]?.isTexture === true ) bits |= 1 << i;

	}

	return bits;

} );

const _conditions = /*@__PURE__*/ new Map();

/**
 * Returns a condition which is `true` if the current material uses the given feature or map.
 * It only depends on a uniform, so textures can be sampled in its branches.
 *
 * @private
 * @param {string} name - The name of the material property.
 * @return {Node<bool>} The condition.
 */
export const usesMaterialFeature = ( name ) => {

	if ( _conditions.has( name ) === false ) _conditions.set( name, _materialFeatures.bitAnd( 1 << _features.indexOf( name ) ).notEqual( 0 ) );

	return _conditions.get( name );

};

/**
 * Adds the code of a feature. If the feature is dynamic, materials that don't use it skip it at runtime.
 *
 * @private
 * @param {?Array<string>} dynamic - The dynamic maps and features of the material.
 * @param {string} name - The name of the material property.
 * @param {Function} callback - Adds the code of the feature.
 */
export const ifMaterialFeature = ( dynamic, name, callback ) => {

	if ( dynamic !== null && dynamic.includes( name ) ) If( usesMaterialFeature( name ), callback );
	else callback();

};
