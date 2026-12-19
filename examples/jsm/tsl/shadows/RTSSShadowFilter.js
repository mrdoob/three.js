import { NearestFilter } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, float, frameId, hash, int, interleavedGradientNoise, ivec2, min, reference, renderGroup, screenCoordinate, textureLoad, vec2 } from 'three/tsl';
import { getPenumbraScale, getPointShadowData } from './SoftShadowUtils.js';

/**
 * Returns a shadow filter that traces rays towards a disk light through the shadow map, read as a heightfield
 * (Ray Traced Soft Shadows). Assign it to `light.shadow.filterNode` of a directional, spot or point light.
 *
 * The sample pattern changes every frame. Use one ray with TRAA, or more rays for a smoother frame.
 * Perspective shadow maps require standard or reversed depth, not logarithmic depth.
 *
 * ```js
 * directionalLight.shadow.filterNode = rtssShadowFilter( { angle: 0.03 } );
 * spotLight.shadow.filterNode = rtssShadowFilter( { radius: 0.2 } );
 * ```
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of a directional light in radians.
 * @param {Node<float>|number} [options.radius=0.1] - The radius of a spot or point light in world units.
 * @param {Node<int>|number} [options.rays=1] - The number of rays per pixel.
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray between its endpoints.
 * @return {Function} The shadow filter.
 */
export function rtssShadowFilter( { angle = 0.02, radius = 0.1, rays = 1, steps = 8 } = {} ) {

	angle = float( angle );
	radius = float( radius );
	rays = int( rays );
	steps = int( steps );

	return Fn( ( inputs, builder ) => {

		const { depthTexture, shadow } = inputs;
		const camera = shadow.camera;

		// depths increase away from the light
		const reversed = builder.renderer.reversedDepthBuffer === true;
		const toDepth = ( depth ) => reversed ? depth.oneMinus() : depth;

		// depth of the receiver, of the surface stored for it, and the rays towards a point of the unit disk
		let receiverDepth, receiverSurface, setupRay;

		if ( shadow.isPointLightShadow ) {

			const { bd3D, distance } = inputs;
			const { near, diskOffset, inverseBias, loadInverse } = getPointShadowData( inputs, toDepth );
			const load = ( point ) => point.length().div( loadInverse( point ) );

			receiverDepth = distance.reciprocal().sub( inverseBias( bd3D ) ).reciprocal().toConst();
			const position = bd3D.mul( receiverDepth ).toConst();
			receiverSurface = load( position );

			// rays end at the near distance
			const reach = receiverDepth.sub( near ).max( 0 ).div( receiverDepth ).toConst();

			setupRay = ( disk ) => {

				const target = diskOffset( disk ).mul( radius );
				const offset = target.sub( position ).mul( reach ).toConst();

				// squaring the remaining distance concentrates samples near the receiver
				const spacing = ( t ) => t.oneMinus().pow2();

				return { spacing, sample: ( fraction ) => {

					const point = position.add( offset.mul( fraction ) ).toConst();

					return { depth: point.length(), surface: load( point ) };

				} };

			};

		} else {

			const { shadowCoord } = inputs;
			const perspective = camera.isPerspectiveCamera === true;

			// The WebGL backend requires a non-comparison depth texture without filtering for raw texel reads.
			if ( builder.renderer.backend.isWebGLBackend ) {

				depthTexture.compareFunction = null;
				depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

			}

			const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

			// virtual shadow maps look up the depth through their page table
			const loadDepth = shadow.loadDepth || ( ( uv ) => textureLoad( depthTexture, ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) ) ).r );

			const load = ( uv ) => toDepth( loadDepth( uv ) );

			const diskToUV = getPenumbraScale( camera, angle, radius );

			receiverDepth = toDepth( shadowCoord.z ).toConst();
			receiverSurface = load( shadowCoord.xy );

			const depthToNear = receiverDepth.max( 0 ).toConst();

			// the inverse distance of the receiver in depth units
			const near = reference( 'near', 'float', camera ).setGroup( renderGroup );
			const far = reference( 'far', 'float', camera ).setGroup( renderGroup );
			const inverseDistance = far.div( far.sub( near ) ).sub( receiverDepth ).toConst();

			setupRay = ( disk ) => {

				// uv change per unit of depth towards the light
				const direction = disk.mul( diskToUV ).toConst();

				// Clip the ray to the shadow camera's near plane and the sides of the shadow map.
				const lateralSpeed = abs( direction );
				const distanceToSide = direction.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy );
				const exit = lateralSpeed.greaterThan( 0 ).select( distanceToSide.div( lateralSpeed.max( 1e-8 ) ), vec2( depthToNear ) );
				const depthSpan = min( depthToNear, min( exit.x, exit.y ) ).toConst();

				// Space the samples evenly on a logarithmic scale, from the light to one texel beside the receiver.
				const texels = direction.mul( depthSpan ).mul( shadow.mapSizeNode || mapSize ).length().max( 1 ).toConst();
				const spacing = ( t ) => texels.pow( t.negate() );

				return { spacing, sample: ( fraction ) => {

					// Convert the world-space fraction to a perspective depth fraction.
					if ( perspective ) fraction = inverseDistance.mul( fraction ).div( inverseDistance.add( depthSpan.mul( fraction.oneMinus() ) ) );

					const offset = fraction.mul( depthSpan ).toConst();

					return { depth: receiverDepth.sub( offset ), surface: load( shadowCoord.xy.add( direction.mul( offset ) ) ) };

				} };

			};

		}

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) ).toConst();
		const seed = screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) ).add( frameId.mul( 26699 ) ).toConst();
		const phi = hash( seed ).mul( Math.PI * 2 ).toConst();
		const radialJitter = hash( seed.add( 1 ) ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();

		// All rays end at the same receiver, so read its depth once per fragment.
		receiverSurface = receiverSurface.toConst();
		const lit = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: rays, name: 'ray' }, ( { ray } ) => {

			// Stratify in disk area and cover the full area of each annulus over time.
			const diskRadius = float( ray ).add( radialJitter ).div( float( rays ) ).sqrt();
			const theta = float( ray ).mul( 2.399963229728653 ).add( phi );
			const { spacing, sample } = setupRay( vec2( theta.cos(), theta.sin() ).mul( diskRadius ) );

			const origin = sample( float( 1 ) );

			// March from the light towards the receiver. A ray starting behind a surface is blocked.
			const previousDepth = origin.depth.toVar();
			const lastSurface = origin.surface.toVar();
			const blocked = previousDepth.greaterThan( lastSurface ).toVar();

			// Keep the last visible layer so we can follow it behind a nearer occluder.
			const lastVisibleDepth = previousDepth.toVar();
			const slope = float( 0 ).toVar();

			const advanceRay = ( depth, surface ) => {

				// Accept crossings within this step, allowing a 5% margin for depth error.
				const stepDepth = depth.sub( previousDepth ).mul( 1.05 ).toConst();
				const span = depth.sub( lastVisibleDepth ).toConst();
				const gap = depth.sub( surface ).toVar();

				If( gap.greaterThan( stepDepth ), () => {

					// The shadow map shows a layer in front of this step. Extrapolate the hidden surface.
					const hiddenSurface = lastSurface.add( slope.mul( span ) );
					gap.assign( depth.sub( hiddenSurface ) );

				} ).ElseIf( surface.notEqual( lastSurface ), () => {

					// Limit extrapolation across abrupt changes in surface depth.
					slope.assign( surface.sub( lastSurface ).div( span.max( 1e-8 ) ).clamp( - 0.5, 0.5 ) );
					lastSurface.assign( surface );
					lastVisibleDepth.assign( depth );

				} );

				blocked.assign( gap.greaterThan( 0 ).and( gap.lessThanEqual( stepDepth ) ) );
				previousDepth.assign( depth );

			};

			const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

			Loop( { start: int( 0 ), end: steps, name: 'index' }, ( { index } ) => {

				If( blocked, () => {

					Break();

				} );

				const current = sample( spacing( float( index ).add( jitter ).mul( stepScale ) ) );
				advanceRay( current.depth.toConst(), current.surface.toConst() );

			} );

			// Include the final segment from the last jittered sample to the receiver.
			If( blocked.not().and( receiverDepth.greaterThan( receiverSurface ) ), () => {

				advanceRay( receiverDepth, receiverSurface );

			} );

			lit.addAssign( float( blocked.not() ) );

		} );

		return lit.div( float( rays ) );

	} );

}
