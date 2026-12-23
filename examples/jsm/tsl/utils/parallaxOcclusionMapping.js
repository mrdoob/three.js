import { Break, Fn, If, Loop, float, int, mix, parallaxDirection, subBuild, vec3 } from 'three/tsl';

/**
 * @module parallaxOcclusionMapping
 * @three_import import { parallaxOcclusionMapping } from 'three/addons/tsl/utils/parallaxOcclusionMapping.js';
 */

/**
 * Marches the view ray through a height map in tangent space. White is at
 * the mesh surface and black is recessed by the full scale. The result
 * contains the displaced UV in xy and the normalized recess depth in z.
 * The mesh silhouette and fragment depth are unchanged unless the caller
 * provides additional geometry or a depth node.
 *
 * @tsl
 * @function
 * @param {TextureNode} heightMap - Height texture, sampled in the red channel.
 * @param {Node<vec2>} uv - Surface texture coordinates.
 * @param {Node<float>|Node<vec2>} scale - Maximum recess in UV units.
 * @param {Node<int>} [layers=int(32)] - Maximum number of layers at grazing angles.
 * @return {Node<vec3>} Displaced UV and normalized depth.
 */
export const parallaxOcclusionMapping = /*@__PURE__*/ Fn( ( [ heightMap, uv, scale, layers = int( 32 ) ] ) => {

	// Compute gradients before the loop since neighboring fragments can exit at different layers.

	const dx = uv.dFdx().toConst();
	const dy = uv.dFdy().toConst();

	// The result can drive normalNode, so use the unperturbed tangent frame.

	const direction = subBuild( parallaxDirection, 'NORMAL', 'vec3' ).toConst();
	const cosine = direction.z.saturate().toConst();
	const offset = direction.xy.div( cosine.max( 0.05 ) ).mul( scale ).toConst();

	const maxLayers = float( layers ).toConst();
	const count = int( mix( maxLayers, maxLayers.min( 8 ), cosine ) ).toConst();
	const step = float( count ).reciprocal().toConst();
	const depth = float( 0 ).toVar();
	const previous = float( 0 ).toVar();

	const sampleDepth = ( t ) => heightMap.sample( uv.sub( offset.mul( t ) ) ).grad( dx, dy ).r.oneMinus();

	Loop( count, () => {

		If( depth.greaterThanEqual( sampleDepth( depth ) ), () => {

			Break();

		} );

		previous.assign( depth );
		depth.addAssign( step );

	} );

	// Refine the first crossing between the last two layers.

	Loop( 5, () => {

		const mid = previous.add( depth ).mul( 0.5 ).toConst();

		If( mid.lessThan( sampleDepth( mid ) ), () => {

			previous.assign( mid );

		} ).Else( () => {

			depth.assign( mid );

		} );

	} );

	return vec3( uv.sub( offset.mul( depth ) ), depth );

} );
