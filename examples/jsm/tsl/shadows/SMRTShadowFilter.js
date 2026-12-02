import { Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, float, frameId, hash, int, interleavedGradientNoise, ivec2, min, nodeObject, reference, renderGroup, screenCoordinate, textureLoad, uniform, vec2, vec3 } from 'three/tsl';

/**
 * Returns a shadow filter that traces rays towards a disk light through the shadow map, read as a heightfield
 * (Shadow Map Ray Tracing). Assign it to `light.shadow.filterNode` of a directional light.
 *
 * Use few rays with `temporal` and resolve the noise with TRAA, or many rays for a result that is smooth per frame.
 *
 * ```js
 * light.shadow.filterNode = smrtShadowFilter( { angle: 0.03, rays: 2, temporal: true } );
 * ```
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of the light in radians.
 * @param {Node<int>|number} [options.rays=8] - The number of rays per pixel.
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray between its endpoints.
 * @param {Node<float>|number} [options.maxDistance=10] - The maximum axial ray distance in world units. A center-ray blocker beyond this distance casts a hard shadow.
 * @param {Node<float>|number} [options.maxDepthSlope=5] - The maximum extrapolated depth change, in world units over a full ray.
 * @param {Node<bool>|boolean} [options.temporal=false] - Whether the noise changes every frame.
 * @return {Function} The shadow filter.
 */
export function smrtShadowFilter( { angle = 0.02, rays = 8, steps = 8, maxDistance = 10, maxDepthSlope = 5, temporal = false } = {} ) {

	angle = nodeObject( angle );
	rays = int( rays );
	steps = int( steps );
	maxDistance = nodeObject( maxDistance );
	maxDepthSlope = nodeObject( maxDepthSlope );
	temporal = nodeObject( temporal );

	return Fn( ( { depthTexture, shadowCoord, shadow }, builder ) => {

		const camera = shadow.camera;

		// The WebGL backend requires a non-comparison depth texture for raw texel reads.
		if ( builder.renderer.backend.isWebGLBackend ) depthTexture.compareFunction = null;

		// world size of the shadow frustum
		const extents = uniform( new Vector3() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => self.value.set( ( camera.right - camera.left ) / camera.zoom, ( camera.top - camera.bottom ) / camera.zoom, camera.far - camera.near ) );
		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const load = ( uv ) => textureLoad( depthTexture, ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) ) ).r;

		// depth decreases towards the light, unless reversed
		const reversed = builder.renderer.reversedDepthBuffer === true;
		const towardsLight = reversed ? 1 : - 1;
		const lightDistance = ( reversed ? shadowCoord.z.oneMinus() : shadowCoord.z ).mul( extents.z );

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ).mul( float( temporal ) ) ).toConst();
		const seed = screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) ).add( frameId.mul( 26699 ) ).toConst();
		const phi = temporal.select( hash( seed ), interleavedGradientNoise( screenCoordinate.xy ) ).mul( Math.PI * 2 ).toConst();
		const radialJitter = temporal.select( hash( seed.add( 1 ) ), float( 0.5 ) ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();
		const slopeLimit = maxDepthSlope.div( extents.z ).toConst();
		const behind = ( z, raw ) => z.sub( raw ).mul( - towardsLight );

		// Preserve hard shadows from blockers beyond the range of the disk rays.
		const centerGap = behind( shadowCoord.z, load( shadowCoord.xy ) ).mul( extents.z ).toConst();
		const raysToTrace = centerGap.greaterThan( maxDistance ).select( int( 0 ), rays ).toConst();
		const lit = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: raysToTrace, name: 'ray' }, ( { ray } ) => {

			// Stratify in disk area. In temporal mode, cover the full area of each annulus over time.
			const radius = float( ray ).add( radialJitter ).div( float( rays ) ).sqrt();
			const theta = float( ray ).mul( 2.399963229728653 ).add( phi );
			const disk = vec2( theta.cos(), theta.sin() ).mul( radius ).mul( angle.tan() );

			// shadow coordinate change per world unit travelled towards the light
			const direction = vec3( disk.div( extents.xy ), float( towardsLight ).div( extents.z ) ).toConst();

			// clip the ray to the light's near plane and the sides of the shadow map
			const exit = direction.xy.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy ).div( abs( direction.xy ).max( 1e-8 ) );
			const rayLength = min( maxDistance, lightDistance, min( exit.x, exit.y ).mul( 0.999 ) ).toConst();

			const origin = shadowCoord.add( direction.mul( rayLength ) ).toConst();

			const depthHistory = load( origin.xy ).toVar();
			const historyS = float( 0 ).toVar();
			const depthSlope = float( 0 ).toVar();
			const previousS = float( 0 ).toVar();

			// a far end below a surface is assumed to be blocked
			const blocked = behind( origin.z, depthHistory ).greaterThan( 0 ).toVar();

			const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

			// March towards the receiver and always test the receiver endpoint.
			Loop( { start: int( 0 ), end: steps.add( 1 ), name: 'index' }, ( { index } ) => {

				If( blocked, () => {

					Break();

				} );

				const s = index.equal( steps ).select( float( 1 ), float( index ).add( jitter ).mul( stepScale ).oneMinus().pow2().oneMinus() ).toConst();
				const position = shadowCoord.add( direction.mul( rayLength.mul( s.oneMinus() ) ) ).toConst();
				const raw = load( position.xy ).toConst();
				const gap = behind( position.z, raw ).toConst();

				// The hit window spans one depth step, with a small allowance for floating-point error.
				const tolerance = s.sub( previousS ).mul( rayLength ).div( extents.z ).mul( 1.05 ).toConst();
				const historyDistance = s.sub( historyS ).toConst();
				const hitDepth = raw.toVar();

				If( gap.greaterThan( tolerance ), () => {

					// The visible surface is too far in front of the ray. Continue the last usable surface behind it.
					hitDepth.assign( depthHistory.add( depthSlope.mul( historyDistance ) ) );

				} ).ElseIf( raw.notEqual( depthHistory ), () => {

					depthSlope.assign( raw.sub( depthHistory ).div( historyDistance.max( 1e-6 ) ).clamp( slopeLimit.negate(), slopeLimit ) );
					depthHistory.assign( raw );
					historyS.assign( s );

				} );

				const hitGap = behind( position.z, hitDepth ).toConst();
				blocked.assign( hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) ) );
				previousS.assign( s );

			} );

			lit.addAssign( float( blocked.not() ) );

		} );

		return lit.div( float( rays ) );

	} );

}
