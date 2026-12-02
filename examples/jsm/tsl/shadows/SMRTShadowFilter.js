import { Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, bool, float, frameId, hash, int, interleavedGradientNoise, ivec2, min, nodeObject, reference, renderGroup, screenCoordinate, textureLoad, uniform, vec2, vec3 } from 'three/tsl';

/**
 * Returns a shadow filter that traces rays towards a disk light through the shadow map, read as a heightfield
 * (Shadow Map Ray Tracing). Assign it to `light.shadow.filterNode` of a directional light.
 *
 * The sample pattern changes every frame. Use a few rays with TRAA, or more rays for a smoother frame.
 *
 * ```js
 * light.shadow.filterNode = smrtShadowFilter( { angle: 0.03, rays: 2 } );
 * ```
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of the light in radians.
 * @param {Node<int>|number} [options.rays=8] - The number of rays per pixel.
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray between its endpoints.
 * @param {Node<bool>|boolean} [options.stopAtFirstHit=true] - Whether to stop sampling a ray as soon as it is blocked.
 * @return {Function} The shadow filter.
 */
export function smrtShadowFilter( { angle = 0.02, rays = 8, steps = 8, stopAtFirstHit = true } = {} ) {

	angle = nodeObject( angle );
	rays = int( rays );
	steps = int( steps );
	stopAtFirstHit = bool( stopAtFirstHit );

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
		const depthToNear = ( reversed ? shadowCoord.z.oneMinus() : shadowCoord.z ).max( 0 ).toConst();
		const depthToUV = extents.z.div( extents.xy ).toConst();

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) ).toConst();
		const seed = screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) ).add( frameId.mul( 26699 ) ).toConst();
		const phi = hash( seed ).mul( Math.PI * 2 ).toConst();
		const radialJitter = hash( seed.add( 1 ) ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();
		const behind = ( z, raw ) => z.sub( raw ).mul( - towardsLight );

		// All rays end at the same receiver, so read its depth once per fragment.
		const receiverGap = behind( shadowCoord.z, load( shadowCoord.xy ) ).toConst();
		const tangent = angle.tan().toConst();
		const lit = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: rays, name: 'ray' }, ( { ray } ) => {

			// Stratify in disk area and cover the full area of each annulus over time.
			const radius = float( ray ).add( radialJitter ).div( float( rays ) ).sqrt();
			const theta = float( ray ).mul( 2.399963229728653 ).add( phi );
			const disk = vec2( theta.cos(), theta.sin() ).mul( radius ).mul( tangent );

			// Shadow coordinate change per unit of normalized depth towards the light.
			const direction = vec3( disk.mul( depthToUV ), float( towardsLight ) ).toConst();

			// Clip the ray to the shadow camera's near plane and the sides of the shadow map.
			const lateralSpeed = abs( direction.xy );
			const distanceToSide = direction.xy.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy );
			const exit = lateralSpeed.greaterThan( 0 ).select( distanceToSide.div( lateralSpeed.max( 1e-8 ) ), vec2( depthToNear ) );
			const depthSpan = min( depthToNear, min( exit.x, exit.y ) ).toConst();

			// Bound the extrapolated depth change relative to the ray's depth span.
			const slopeLimit = depthSpan.mul( 0.5 ).toConst();
			const negativeSlopeLimit = slopeLimit.negate().toConst();

			const rayOffset = direction.mul( depthSpan ).toConst();
			const origin = shadowCoord.add( rayOffset ).toConst();

			const depthHistory = load( origin.xy ).toVar();
			const historyS = float( 0 ).toVar();
			const depthSlope = float( 0 ).toVar();
			const previousS = float( 0 ).toVar();

			// a far end below a surface is assumed to be blocked
			const blocked = behind( origin.z, depthHistory ).greaterThan( 0 ).toVar();

			const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

			// March towards the receiver through the jittered samples.
			Loop( { start: int( 0 ), end: steps, name: 'index' }, ( { index } ) => {

				If( stopAtFirstHit.and( blocked ), () => {

					Break();

				} );

				const s = float( index ).add( jitter ).mul( stepScale ).oneMinus().pow2().oneMinus().toConst();
				const position = shadowCoord.add( rayOffset.mul( s.oneMinus() ) ).toConst();
				const raw = load( position.xy ).toConst();
				const gap = behind( position.z, raw ).toConst();

				// The hit window spans one depth step, with a small allowance for floating-point error.
				const tolerance = s.sub( previousS ).mul( depthSpan ).mul( 1.05 ).toConst();
				const historyDistance = s.sub( historyS ).toConst();
				const hitDepth = raw.toVar();

				If( gap.greaterThan( tolerance ), () => {

					// The visible surface is too far in front of the ray. Continue the last usable surface behind it.
					hitDepth.assign( depthHistory.add( depthSlope.mul( historyDistance ) ) );

				} ).ElseIf( raw.notEqual( depthHistory ), () => {

					depthSlope.assign( raw.sub( depthHistory ).div( historyDistance.max( 1e-6 ) ).clamp( negativeSlopeLimit, slopeLimit ) );
					depthHistory.assign( raw );
					historyS.assign( s );

				} );

				const hitGap = behind( position.z, hitDepth ).toConst();
				const hit = hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) );
				blocked.assign( blocked.or( hit ) );
				previousS.assign( s );

			} );

			// A ray that reaches the receiver can only hit there if the receiver is behind the stored depth.
			If( stopAtFirstHit.and( blocked ).not().and( receiverGap.greaterThan( 0 ) ), () => {

				const tolerance = previousS.oneMinus().mul( depthSpan ).mul( 1.05 ).toConst();
				const hitGap = receiverGap.toVar();

				If( receiverGap.greaterThan( tolerance ), () => {

					const extrapolatedDepth = depthHistory.add( depthSlope.mul( historyS.oneMinus() ) );
					hitGap.assign( behind( shadowCoord.z, extrapolatedDepth ) );

				} );

				const hit = hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) );
				blocked.assign( blocked.or( hit ) );

			} );

			lit.addAssign( float( blocked.not() ) );

		} );

		return lit.div( float( rays ) );

	} );

}
