import { Vector3 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, float, frameId, int, interleavedGradientNoise, ivec2, min, nodeObject, reference, renderGroup, screenCoordinate, textureLoad, uniform, vec2, vec3, vogelDiskSample } from 'three/tsl';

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
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray.
 * @param {Node<float>|number} [options.maxDistance=10] - The length of a ray in world units. Occluders beyond it cast hard shadows.
 * @param {Node<float>|number} [options.thickness=0.1] - The assumed thickness of an occluder in world units.
 * @param {Node<bool>|boolean} [options.temporal=false] - Whether the noise changes every frame.
 * @return {Function} The shadow filter.
 */
export function smrtShadowFilter( { angle = 0.02, rays = 8, steps = 8, maxDistance = 10, thickness = 0.1, temporal = false } = {} ) {

	angle = nodeObject( angle );
	rays = int( rays );
	steps = int( steps );
	maxDistance = nodeObject( maxDistance );
	thickness = nodeObject( thickness );
	temporal = nodeObject( temporal );

	return Fn( ( { depthTexture, shadowCoord, shadow }, builder ) => {

		const camera = shadow.camera;

		// world size of the shadow frustum
		const extents = uniform( new Vector3() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => self.value.set( ( camera.right - camera.left ) / camera.zoom, ( camera.top - camera.bottom ) / camera.zoom, camera.far - camera.near ) );
		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const load = ( uv ) => textureLoad( depthTexture, ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) ) ).r;

		// depth decreases towards the light, unless reversed
		const reversed = builder.renderer.reversedDepthBuffer === true;
		const towardsLight = reversed ? 1 : - 1;
		const lightDistance = ( reversed ? shadowCoord.z.oneMinus() : shadowCoord.z ).mul( extents.z );

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ).mul( float( temporal ) ) ).toConst();
		const phi = interleavedGradientNoise( noiseCoord ).mul( Math.PI * 2 ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();

		const lit = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: rays, name: 'ray' }, ( { ray } ) => {

			// shadow coordinate change per world unit travelled towards the light
			const disk = vogelDiskSample( ray, rays, phi ).mul( angle.tan() );
			const direction = vec3( disk.div( extents.xy ), float( towardsLight ).div( extents.z ) ).toConst();

			// clip the ray to the light's near plane and the sides of the shadow map
			const exit = direction.xy.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy ).div( abs( direction.xy ).max( 1e-8 ) );
			const rayLength = min( maxDistance, lightDistance, min( exit.x, exit.y ).mul( 0.999 ) ).toConst();

			const origin = shadowCoord.add( direction.mul( rayLength ) ).toConst();

			// world distance of a ray sample behind the surface stored in the shadow map
			const behind = ( z, raw ) => z.sub( raw ).mul( - towardsLight ).mul( extents.z );

			const previousRaw = load( origin.xy ).toVar();
			const previousGap = behind( origin.z, previousRaw ).toVar();
			const previousS = float( 0 ).toVar();

			// a far end below a surface is assumed to be blocked
			const blocked = previousGap.greaterThan( 0 ).toVar();

			const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

			// march from the light to the receiver, samples get denser towards the receiver
			Loop( { start: int( 0 ), end: steps, name: 'index' }, ( { index } ) => {

				If( blocked, () => {

					Break();

				} );

				const s = float( index ).add( jitter ).mul( stepScale ).oneMinus().pow2().oneMinus().toConst();
				const position = origin.add( shadowCoord.sub( origin ).mul( s ) ).toConst();
				const raw = load( position.xy ).toConst();
				const gap = behind( position.z, raw ).toConst();

				// the ray went through a surface, further behind it passed below a silhouette instead
				const through = previousGap.lessThanEqual( 0 ).and( gap.lessThan( thickness.add( s.sub( previousS ).mul( rayLength ) ) ) );

				// the ray left the cover of one occluder below another one, which it must have crossed unseen
				const hidden = previousGap.greaterThan( 0 ).and( behind( raw, previousRaw ).greaterThan( thickness ) );

				blocked.assign( gap.greaterThan( 0 ).and( through.or( hidden ) ) );

				previousRaw.assign( raw );
				previousGap.assign( gap );
				previousS.assign( s );

			} );

			lit.addAssign( float( blocked.not() ) );

		} );

		return lit.div( float( rays ) );

	} );

}
