import { Break, Discard, Fn, If, Loop, float, int, mix, parallaxDirection, select, subBuild, vec2, vec3 } from 'three/tsl';

/**
 * @module parallaxOcclusionMapping
 * @three_import import { parallaxOcclusionMapping } from 'three/addons/tsl/utils/parallaxOcclusionMapping.js';
 */

/**
 * Marches the view ray through a height map in tangent space. White is at
 * the mesh surface and black is recessed by the full scale. The result
 * contains the displaced UV in xy and the normalized recess depth in z.
 * Silhouette clipping discards rays that miss the relief. Fragment depth
 * is unchanged unless the caller provides a depth node.
 *
 * @tsl
 * @function
 * @param {TextureNode} heightMap - Height texture, sampled in the red channel.
 * @param {Node<vec2>} uv - Surface texture coordinates.
 * @param {Node<float>|Node<vec2>} scale - Maximum recess in UV units.
 * @param {Object} [options] - The options.
 * @param {Node<int>} [options.layers=int(32)] - Maximum number of layers at grazing angles.
 * @param {boolean} [options.binaryRefine=true] - Whether to refine the hit with a binary search. Interpolating instead saves five samples but is less smooth on steep slopes.
 * @param {boolean} [options.silhouette=true] - Clip rays leaving the unit UV square before a hit. Set to false for tiled surfaces.
 * @param {Node<vec2>} [options.curvature] - For convex silhouettes, normal rotation in radians per UV unit along each tangent axis. The returned ray depth can exceed one.
 * @return {Node<vec3>} Displaced UV and normalized depth.
 */
export const parallaxOcclusionMapping = /*#__PURE__*/ Fn( ( [ heightMap, uv, scale, { layers = int( 32 ), binaryRefine = true, silhouette = true, curvature = null } = {} ] ) => {

	// Pick the mip level before the loop since neighboring fragments can exit at different layers.

	const size = heightMap.size( int( 0 ) ).toVec2().toConst();
	const lod = uv.dFdx().mul( size ).length().max( uv.dFdy().mul( size ).length() ).log2().max( 0 ).toConst();

	// The result can drive normalNode, so use the unperturbed tangent frame.

	const direction = subBuild( parallaxDirection, 'NORMAL', 'vec3' ).toConst();
	const cosine = direction.z.saturate().toConst();
	const slope = direction.xy.div( cosine.max( 0.05 ) );
	const offset = slope.mul( scale ).toConst();

	const maxLayers = float( layers ).toConst();
	const count = int( mix( maxLayers, maxLayers.min( 8 ), cosine ) ).toConst();

	let limit = float( 1 );
	let bend = null;

	if ( silhouette ) {

		// Approximate a convex surface by a paraboloid. At ray depth t the
		// recess is t - bend * t². Stop at the base or the far side of the shell.

		if ( curvature !== null ) {

			bend = offset.mul( curvature ).dot( slope ).mul( 0.5 ).toConst();
			const discriminant = bend.mul( 4 ).oneMinus().toConst();
			const base = float( 2 ).div( discriminant.max( 0 ).sqrt().add( 1 ) );
			limit = select( discriminant.greaterThanEqual( 0 ), base, bend.max( 0.25 ).reciprocal() );

		}

		// End the search at the UV boundary, including the last partial layer.

		const edge = select( offset.greaterThan( vec2( 0 ) ), uv, uv.oneMinus() );
		const exit = select( offset.abs().lessThan( vec2( 1e-8 ) ), vec2( limit ), edge.max( 0 ).div( offset.abs().max( 1e-8 ) ) ).toConst();
		limit = limit.min( exit.x ).min( exit.y ).toConst();

	}

	const step = ( silhouette ? limit.div( float( count ) ) : float( count ).reciprocal() ).toConst();

	const sampleDepth = ( t ) => {

		const recess = heightMap.sample( uv.sub( offset.mul( t ) ) ).level( lod ).r.oneMinus();
		return bend ? recess.add( bend.mul( t ).mul( t ) ) : recess;

	};

	const depth = float( 0 ).toVar();
	const surface = sampleDepth( depth ).toVar();
	const above = float( 1 ).toVar(); // distance to the surface at the previous layer

	Loop( count, ( { i } ) => {

		If( depth.greaterThanEqual( surface ), () => {

			Break();

		} );

		above.assign( surface.sub( depth ) );

		if ( silhouette ) {

			// Reach the limit exactly, even for a completely black height map.

			depth.assign( float( i.add( 1 ) ).div( float( count ) ).mul( limit ) );

		} else {

			depth.addAssign( step );

		}

		surface.assign( sampleDepth( depth ) );

	} );

	if ( silhouette ) Discard( depth.lessThan( surface ) );

	if ( binaryRefine ) {

		const previous = depth.sub( step ).max( 0 ).toVar();

		Loop( 5, () => {

			const mid = previous.add( depth ).mul( 0.5 ).toConst();

			If( mid.lessThan( sampleDepth( mid ) ), () => {

				previous.assign( mid );

			} ).Else( () => {

				depth.assign( mid );

			} );

		} );

	} else {

		// Intersect the ray with the line between the last two samples.

		const below = depth.sub( surface ).max( 0 ).toConst();
		depth.subAssign( step.mul( below.div( below.add( above ) ) ) );

	}

	return vec3( uv.sub( offset.mul( depth ) ), depth );

} );
