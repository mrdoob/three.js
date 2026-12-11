import { NearestFilter, Vector2 } from 'three/webgpu';
import { Break, Fn, If, Loop, abs, cubeTexture, float, frameId, hash, int, interleavedGradientNoise, ivec2, max, min, nodeObject, reference, renderGroup, screenCoordinate, textureLoad, uniform, vec2, vec3 } from 'three/tsl';

/**
 * Returns a shadow filter that traces rays towards a disk light through the shadow map, read as a heightfield
 * (Ray Traced Soft Shadows). Assign it to `light.shadow.filterNode` of a directional, spot or point light.
 *
 * The sample pattern changes every frame. Use a few rays with TRAA, or more rays for a smoother frame.
 *
 * ```js
 * directionalLight.shadow.filterNode = rtssShadowFilter( { angle: 0.03, rays: 2 } );
 * spotLight.shadow.filterNode = rtssShadowFilter( { radius: 0.2, rays: 2 } );
 * ```
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of a directional light in radians.
 * @param {Node<float>|number} [options.radius=0.1] - The radius of a spot or point light in world units.
 * @param {Node<int>|number} [options.rays=8] - The number of rays per pixel.
 * @param {Node<int>|number} [options.steps=8] - The number of shadow map samples per ray between its endpoints.
 * @return {Function} The shadow filter.
 */
export function rtssShadowFilter( { angle = 0.02, radius = 0.1, rays = 8, steps = 8 } = {} ) {

	angle = nodeObject( angle );
	radius = nodeObject( radius );
	rays = int( rays );
	steps = int( steps );

	return Fn( ( inputs, builder ) => {

		const { depthTexture, shadow } = inputs;
		const camera = shadow.camera;

		const near = reference( 'near', 'float', camera ).setGroup( renderGroup );
		const far = reference( 'far', 'float', camera ).setGroup( renderGroup );

		// depths increase away from the light
		const reversed = builder.renderer.reversedDepthBuffer === true;
		const toLinear = ( depth ) => reversed ? depth.oneMinus() : depth;

		// depth of the receiver, of the surface stored for it, and the rays towards a point of the unit disk
		let receiverDepth, receiverSurface, setupRay;

		if ( shadow.isPointLightShadow ) {

			const { bd3D, distance } = inputs;

			// raw depth reads replace the comparison sampler
			depthTexture.compareFunction = null;
			depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

			const bias = reference( 'bias', 'float', shadow ).setGroup( renderGroup );

			// the cube stores the depth along the major axis of a direction, which is linear in its inverse
			const depthToInverse = far.sub( near ).div( far.mul( near ) ).toConst();
			const inverseNear = near.reciprocal().toConst();

			const majorAxis = ( vector ) => max( abs( vector.x ), abs( vector.y ), abs( vector.z ) );

			// distance from the light to the surface stored along a vector
			const load = ( vector ) => {

				const inverseDepth = inverseNear.sub( toLinear( cubeTexture( depthTexture, vector ).level( 0 ).r ).mul( depthToInverse ) );

				return vector.length().div( majorAxis( vector ).mul( inverseDepth ) );

			};

			const biasScale = bias.mul( depthToInverse ).mul( distance ).mul( majorAxis( bd3D ) ).oneMinus().reciprocal();
			const position = bd3D.mul( distance ).mul( biasScale ).toConst();

			const tangent = bd3D.cross( abs( bd3D.y ).lessThan( 0.9 ).select( vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) ) ).normalize().toConst();
			const bitangent = bd3D.cross( tangent ).toConst();

			receiverDepth = position.length().toConst();
			receiverSurface = load( position );

			// rays end at the near distance
			const reach = receiverDepth.sub( near ).max( 0 ).div( receiverDepth ).toConst();

			setupRay = ( disk ) => {

				const target = tangent.mul( disk.x ).add( bitangent.mul( disk.y ) ).mul( radius );
				const offset = target.sub( position ).mul( reach ).toConst();

				return ( fraction ) => {

					const point = position.add( offset.mul( fraction ) ).toConst();

					return { depth: point.length(), surface: load( point ) };

				};

			};

		} else {

			const { shadowCoord } = inputs;
			const perspective = camera.isPerspectiveCamera === true;

			// The WebGL backend requires a non-comparison depth texture for raw texel reads.
			if ( builder.renderer.backend.isWebGLBackend ) depthTexture.compareFunction = null;

			const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

			const load = ( uv ) => toLinear( textureLoad( depthTexture, ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) ) ).r );

			// uv per unit of linear depth and of the tangent of the angle to the light's axis
			const depthToUV = uniform( new Vector2() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

				const depth = camera.far - camera.near;

				if ( perspective ) {

					// perspective depth is linear in the inverse distance
					const elements = camera.projectionMatrix.elements;
					self.value.set( elements[ 0 ], elements[ 5 ] ).multiplyScalar( 0.5 * depth / ( camera.near * camera.far ) );

				} else {

					self.value.set( 1 / ( camera.right - camera.left ), 1 / ( camera.top - camera.bottom ) ).multiplyScalar( depth * camera.zoom );

				}

			} );

			const diskToUV = depthToUV.mul( perspective ? radius : angle.tan() ).toConst();

			receiverDepth = toLinear( shadowCoord.z ).toConst();
			receiverSurface = load( shadowCoord.xy );

			const depthToNear = receiverDepth.max( 0 ).toConst();

			// the inverse distance of the receiver in depth units
			const inverseDistance = far.div( far.sub( near ) ).sub( receiverDepth ).toConst();

			setupRay = ( disk ) => {

				// uv change per unit of depth towards the light
				const direction = disk.mul( diskToUV ).toConst();

				// Clip the ray to the shadow camera's near plane and the sides of the shadow map.
				const lateralSpeed = abs( direction );
				const distanceToSide = direction.greaterThan( 0 ).select( shadowCoord.xy.oneMinus(), shadowCoord.xy );
				const exit = lateralSpeed.greaterThan( 0 ).select( distanceToSide.div( lateralSpeed.max( 1e-8 ) ), vec2( depthToNear ) );
				const depthSpan = min( depthToNear, min( exit.x, exit.y ) ).toConst();

				return ( fraction ) => {

					// space the samples of a perspective shadow map evenly in world space
					if ( perspective ) fraction = inverseDistance.mul( fraction ).div( inverseDistance.add( depthSpan.mul( fraction.oneMinus() ) ) );

					const offset = fraction.mul( depthSpan ).toConst();

					return { depth: receiverDepth.sub( offset ), surface: load( shadowCoord.xy.add( direction.mul( offset ) ) ) };

				};

			};

		}

		const noiseCoord = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) ).toConst();
		const seed = screenCoordinate.x.toUint().mul( 1973 ).add( screenCoordinate.y.toUint().mul( 9277 ) ).add( frameId.mul( 26699 ) ).toConst();
		const phi = hash( seed ).mul( Math.PI * 2 ).toConst();
		const radialJitter = hash( seed.add( 1 ) ).toConst();
		const stepNoise = interleavedGradientNoise( noiseCoord.add( 61 ) ).toConst();

		const stepScale = float( 1 ).div( float( steps ) ).toConst();

		// All rays end at the same receiver, so read its depth once per fragment.
		const receiverGap = receiverDepth.sub( receiverSurface ).toConst();
		const lit = float( 0 ).toVar();

		Loop( { start: int( 0 ), end: rays, name: 'ray' }, ( { ray } ) => {

			// Stratify in disk area and cover the full area of each annulus over time.
			const diskRadius = float( ray ).add( radialJitter ).div( float( rays ) ).sqrt();
			const theta = float( ray ).mul( 2.399963229728653 ).add( phi );
			const sample = setupRay( vec2( theta.cos(), theta.sin() ).mul( diskRadius ) );

			const origin = sample( float( 1 ) );

			const surfaceHistory = origin.surface.toVar();
			const historyDepth = origin.depth.toVar();
			const surfaceSlope = float( 0 ).toVar();
			const previousDepth = historyDepth.toVar();

			// a far end below a surface is assumed to be blocked
			const blocked = historyDepth.greaterThan( surfaceHistory ).toVar();

			const jitter = stepNoise.add( float( ray ).mul( 0.618034 ) ).fract().toConst();

			// March towards the receiver through the jittered samples.
			Loop( { start: int( 0 ), end: steps, name: 'index' }, ( { index } ) => {

				If( blocked, () => {

					Break();

				} );

				const current = sample( float( index ).add( jitter ).mul( stepScale ).oneMinus().pow2() );
				const depth = current.depth.toConst();
				const surface = current.surface.toConst();
				const gap = depth.sub( surface ).toConst();

				// The hit window spans one depth step, with a small allowance for floating-point error.
				const tolerance = depth.sub( previousDepth ).mul( 1.05 ).toConst();
				const historyDistance = depth.sub( historyDepth ).toConst();
				const hitDepth = surface.toVar();

				If( gap.greaterThan( tolerance ), () => {

					// The visible surface is too far in front of the ray. Continue the last usable surface behind it.
					hitDepth.assign( surfaceHistory.add( surfaceSlope.mul( historyDistance ) ) );

				} ).ElseIf( surface.notEqual( surfaceHistory ), () => {

					// Bound the extrapolated depth change relative to the ray's depth change.
					surfaceSlope.assign( surface.sub( surfaceHistory ).div( historyDistance.max( 1e-8 ) ).clamp( - 0.5, 0.5 ) );
					surfaceHistory.assign( surface );
					historyDepth.assign( depth );

				} );

				const hitGap = depth.sub( hitDepth ).toConst();
				blocked.assign( hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) ) );
				previousDepth.assign( depth );

			} );

			// A ray that reaches the receiver can only hit there if the receiver is behind the stored depth.
			If( blocked.not().and( receiverGap.greaterThan( 0 ) ), () => {

				const tolerance = receiverDepth.sub( previousDepth ).mul( 1.05 ).toConst();
				const hitGap = receiverGap.toVar();

				If( receiverGap.greaterThan( tolerance ), () => {

					const extrapolatedDepth = surfaceHistory.add( surfaceSlope.mul( receiverDepth.sub( historyDepth ) ) );
					hitGap.assign( receiverDepth.sub( extrapolatedDepth ) );

				} );

				blocked.assign( hitGap.greaterThan( 0 ).and( hitGap.lessThanEqual( tolerance ) ) );

			} );

			lit.addAssign( float( blocked.not() ) );

		} );

		return lit.div( float( rays ) );

	} );

}
