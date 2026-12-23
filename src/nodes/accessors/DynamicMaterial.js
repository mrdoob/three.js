import { DataTexture } from '../../textures/DataTexture.js';
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from '../../constants.js';

export const dynamicFeatures = [ 'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen' ];
export const dynamicMaps = [
	'map', 'alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap',
	'anisotropyMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'diffuseRoughnessMap', 'iridescenceThicknessMap',
	'sheenColorMap', 'sheenRoughnessMap', 'specularColorMap', 'specularIntensityMap', 'thicknessMap', 'transmissionMap'
];

let fallback = null;

/**
 * Returns whether the material lists the given map or feature as dynamic.
 *
 * @private
 * @param {Material} material - The material.
 * @param {string} name - The name of the material property.
 * @return {boolean} Whether the map or feature is dynamic.
 */
export function isDynamic( material, name ) {

	return Array.isArray( material.dynamic ) && material.dynamic.includes( name ) && ( dynamicMaps.includes( name ) || dynamicFeatures.includes( name ) );

}

// The shader skips absent maps, but their bindings must still be valid.
// Use the same sampler settings for the program cache key and the binding.

/**
 * @private
 * @param {Material} material - The material.
 * @param {string} property - A material property without a value.
 * @return {?DataTexture} The shared binding for a dynamic map, or null.
 */
export function getDynamicMapFallback( material, property ) {

	if ( isDynamic( material, property ) === false ) return null;

	// A missing normal map enables bump mapping, which needs a different shader.

	if ( property === 'normalMap' && material.bumpMap ) return null;

	if ( fallback === null ) {

		fallback = new DataTexture( new Uint8Array( 4 ), 1, 1 );
		fallback.magFilter = LinearFilter;
		fallback.minFilter = LinearMipmapLinearFilter;
		fallback.wrapS = fallback.wrapT = RepeatWrapping;
		fallback.needsUpdate = true;

	}

	return fallback;

}
