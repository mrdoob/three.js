import { DataTexture } from '../../textures/DataTexture.js';
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from '../../constants.js';

export const dynamicFeatures = [ 'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen' ];
export const dynamicMaps = [ 'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap' ];

let fallback = null;

// The shader skips absent maps, but their bindings must still be valid.
// Use the same sampler settings for the program cache key and the binding.

/**
 * @private
 * @param {Material} material - The dynamic material.
 * @param {string} property - A material property without a value.
 * @return {?DataTexture} The shared binding for a supported map, or null.
 */
export function getDynamicMapFallback( material, property ) {

	if ( dynamicMaps.includes( property ) === false ) return null;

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
