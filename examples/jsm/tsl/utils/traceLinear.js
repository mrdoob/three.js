import { Break, Continue, If, Loop, bool, float, int, isDepthInFront, ivec2, max, min, mix, projectionDepth, textureSize, vec2 } from 'three/tsl';

/**
 * Marches a screen-space ray through the depth one sample at a time, inside the calling TSL function.
 *
 * @param {TextureNode} depthNode - The depth of the scene being traced.
 * @param {Node<vec3>} origin - Start UV and projected depth.
 * @param {Node<vec3>} end - End UV and projected depth.
 * @param {Object} options - Traversal configuration.
 * @param {Node<int>} options.steps - The number of samples.
 * @param {Function} options.parameter - Returns the ray parameter of a sample index.
 * @param {Node<float>} options.near - The camera's near value.
 * @param {Node<float>} options.far - The camera's far value.
 * @param {Function} [options.acceptHit] - TSL predicate accepting (UV, parameter, raw depth). With `refine` it also
 * receives the parameter of the previous sample, to widen its tolerance to the step, and tests the refined hit without it.
 * @param {boolean} [options.refine=false] - Whether a hit is bisected towards the sample before it, where the ray was in front.
 * @param {Function} [options.refineHit] - TSL predicate (UV, parameter, raw depth): whether the ray can hit the surface it is behind at a bisection sample.
 * @param {?TextureNode} [options.tiles=null] - The nearest projected depth in every tile of the screen. The samples
 * in tiles that the ray passes in front of are skipped, which does not change the result.
 * @param {Function} [options.sampleIndex] - Returns the index of the first sample at or after a ray parameter, the inverse of `parameter`. Required by `tiles`.
 * @return {Object} Hit flag, UV, raw depth and parameter.
 */
export function traceLinear( depthNode, origin, end, { steps, parameter, near, far, acceptHit = () => bool( true ), refine = false, refineHit = () => bool( true ), tiles = null, sampleIndex = null } ) {

	const delta = end.sub( origin ).toConst();

	const hit = bool( false ).toVar();
	const hitUV = vec2( 0 ).toVar();
	const hitDepth = float( 0 ).toVar();
	const hitS = float( 0 ).toVar();
	const hitPreviousS = float( 0 ).toVar();
	const hitPreviousInFront = bool( false ).toVar();

	const previousS = float( 0 ).toVar();
	const previousInFront = bool( true ).toVar();

	const inFrontAt = ( s, raw ) => isDepthInFront( origin.z.add( delta.z.mul( s ) ), projectionDepth( raw, near, far ) );

	let sample, tileCount, tileDelta, tileAhead;

	if ( tiles !== null ) {

		sample = int( 0 ).toVar(); // the next one, as the loop runs fewer times than there are samples

		tileCount = vec2( textureSize( tiles ) ).toConst();
		tileDelta = delta.xy.mul( tileCount ).toConst();
		tileDelta = mix( tileDelta, vec2( 1e-6 ), vec2( tileDelta.abs().lessThan( vec2( 1e-6 ) ) ) ).toConst();
		tileAhead = vec2( tileDelta.greaterThan( vec2( 0 ) ) ).toConst();

	}

	Loop( steps, ( { i } ) => {

		if ( tiles !== null ) {

			If( sample.greaterThanEqual( steps ), () => {

				Break();

			} );

		}

		const s = parameter( float( tiles !== null ? sample : i ) ).toConst();
		const sampleUV = origin.xy.add( delta.xy.mul( s ) ).toConst();

		If( s.greaterThan( 1 ).or( sampleUV.lessThan( vec2( 0 ) ).any() ).or( sampleUV.greaterThan( vec2( 1 ) ).any() ), () => {

			Break();

		} );

		if ( tiles !== null ) {

			sample.addAssign( 1 );

			const tile = sampleUV.mul( tileCount ).floor().min( tileCount.sub( 1 ) ).toConst();
			const nearest = tiles.load( ivec2( tile ) ).r.toConst();

			// where the ray leaves the tile

			const exits = tile.add( tileAhead ).sub( origin.xy.mul( tileCount ) ).div( tileDelta ).toConst();
			const exit = min( exits.x, exits.y ).clamp( s, 1 ).toConst();

			const passesInFront = ( s ) => isDepthInFront( origin.z.add( delta.z.mul( s ) ), nearest );

			If( passesInFront( s ).and( passesInFront( exit ) ), () => {

				sample.assign( max( sample, sampleIndex( exit ) ) );
				previousS.assign( parameter( float( sample ).sub( 1 ) ) );
				previousInFront.assign( true );
				Continue();

			} );

		}

		const raw = depthNode.sample( sampleUV ).r.toConst();
		const inFront = inFrontAt( s, raw ).toConst();

		const lastS = previousS.toConst();
		const lastInFront = previousInFront.toConst();

		previousS.assign( s );
		previousInFront.assign( inFront );

		If( inFront.not().and( refine ? acceptHit( sampleUV, s, raw, lastS ) : acceptHit( sampleUV, s, raw ) ), () => {

			hit.assign( true );
			hitUV.assign( sampleUV );
			hitDepth.assign( raw );
			hitS.assign( s );
			hitPreviousS.assign( lastS );
			hitPreviousInFront.assign( lastInFront );
			Break();

		} );

	} );

	if ( refine ) {

		// bisect front-to-back crossings, after the march since nested loops trip some shader compilers

		If( hit.and( hitPreviousInFront ), () => {

			Loop( { start: int( 0 ), end: int( 8 ), type: 'int', condition: '<' }, () => {

				const s = hitPreviousS.add( hitS ).mul( 0.5 ).toConst();
				const sampleUV = origin.xy.add( delta.xy.mul( s ) ).toConst();
				const raw = depthNode.sample( sampleUV ).r.toConst();

				If( inFrontAt( s, raw ).not().and( refineHit( sampleUV, s, raw ) ), () => {

					hitS.assign( s );

				} ).Else( () => {

					hitPreviousS.assign( s );

				} );

			} );

			hitUV.assign( origin.xy.add( delta.xy.mul( hitS ) ) );
			hitDepth.assign( depthNode.sample( hitUV ).r );

		} );

		// bisection can land on a depth discontinuity, so validate the refined hit

		If( hit, () => {

			hit.assign( acceptHit( hitUV, hitS, hitDepth ) );

		} );

	}

	return { hit, uv: hitUV, depth: hitDepth, parameter: hitS };

}
