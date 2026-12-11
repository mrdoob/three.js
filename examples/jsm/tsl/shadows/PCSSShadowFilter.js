import { NearestFilter, Vector2 } from 'three/webgpu';
import { Fn, If, Loop, abs, cubeTexture, dFdx, dFdy, float, frameId, int, interleavedGradientNoise, ivec2, max, nodeObject, normalWorldGeometry, reference, renderGroup, screenCoordinate, texture, textureLoad, uniform, vec2, vec3, vogelDiskSample } from 'three/tsl';

/**
 * Returns a PCSS (Percentage-Closer Soft Shadows) filter: a blocker search estimates the penumbra width,
 * which sizes a PCF disk. Assign it to `light.shadow.filterNode` of a directional, spot or point light.
 *
 * The sample pattern changes every frame. Use a few samples with TRAA, or more samples for a smoother frame.
 * Only supports the WebGPU backend and a single (non-array) shadow map with `PCFShadowMap` or `BasicShadowMap`.
 *
 * ```js
 * directionalLight.shadow.filterNode = pcssShadowFilter( { angle: 0.03 } );
 * spotLight.shadow.filterNode = pcssShadowFilter( { radius: 0.2 } );
 * ```
 *
 * Reference: {@link https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf}.
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of a directional light in radians.
 * @param {Node<float>|number} [options.radius=0.1] - The radius of a spot or point light in world units.
 * @param {Node<int>|number} [options.blockerSamples=8] - The number of blocker search samples.
 * @param {Node<int>|number} [options.filterSamples=8] - The number of PCF samples.
 * @param {Node<float>|number} [options.maxRadius=64] - The upper limit of the search and filter radius in shadow map texels.
 * @return {Function} The shadow filter.
 */
export function pcssShadowFilter( { angle = 0.02, radius = 0.1, blockerSamples = 8, filterSamples = 8, maxRadius = 64 } = {} ) {

	angle = nodeObject( angle );
	radius = nodeObject( radius );
	blockerSamples = int( blockerSamples );
	filterSamples = int( filterSamples );
	maxRadius = float( maxRadius );

	return Fn( ( inputs, builder ) => {

		const { depthTexture, shadow } = inputs;
		const camera = shadow.camera;

		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const reversed = builder.renderer.reversedDepthBuffer;
		const toLinear = ( depth ) => reversed ? depth.oneMinus() : depth;

		const noise = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) );
		const phiSearch = interleavedGradientNoise( noise ).mul( Math.PI * 2 );
		const phiFilter = interleavedGradientNoise( noise.add( 37 ) ).mul( Math.PI * 2 );

		const blockerSum = float( 0 ).toVar();
		const blockerCount = float( 0 ).toVar();
		const visibility = float( 1 ).toVar();

		if ( shadow.isPointLightShadow ) {

			const { bd3D, distance } = inputs;

			// raw depth reads replace the comparison sampler
			depthTexture.compareFunction = null;
			depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

			const near = reference( 'near', 'float', camera ).setGroup( renderGroup );
			const far = reference( 'far', 'float', camera ).setGroup( renderGroup );
			const bias = reference( 'bias', 'float', shadow ).setGroup( renderGroup );

			// the cube stores the depth along the major axis of a direction, which is linear in its inverse
			const depthToInverse = far.sub( near ).div( far.mul( near ) ).toConst();
			const inverseNear = near.reciprocal().toConst();
			const inverseDistance = distance.reciprocal().toConst();

			// tangent of the angle one texel spans
			const texel = float( 2 ).div( mapSize.x ).toConst();
			const maxRadiusTan = texel.mul( maxRadius ).toConst();

			const tangent = bd3D.cross( abs( bd3D.y ).lessThan( 0.9 ).select( vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) ) ).normalize().toConst();
			const bitangent = bd3D.cross( tangent ).toConst();

			// change of the inverse distance of the receiver plane per tangent offset, avoids self shadowing with wide kernels
			const cosine = normalWorldGeometry.dot( bd3D ).toConst();
			const gradient = normalWorldGeometry.mul( cosine ).div( cosine.mul( cosine ).max( 0.0025 ) ).toConst();

			// inverse distances of the blocker and the receiver along the offset direction
			const sample = ( disk ) => {

				const offset = tangent.mul( disk.x ).add( bitangent.mul( disk.y ) ).toConst();
				const direction = bd3D.add( offset ).toConst();
				const absDirection = abs( direction ).toConst();
				const majorAxis = max( absDirection.x, absDirection.y, absDirection.z ).toConst();
				const depth = toLinear( cubeTexture( depthTexture, direction ).level( 0 ).r );

				return {
					blocker: inverseNear.sub( depth.mul( depthToInverse ) ).mul( majorAxis ).toConst(),
					receiver: offset.dot( gradient ).add( 1 ).clamp( 0.25, 4 ).mul( inverseDistance ).sub( bias.mul( depthToInverse ).mul( majorAxis ) )
				};

			};

			const searchBlocker = ( disk ) => {

				const { blocker, receiver } = sample( disk );

				If( blocker.greaterThan( receiver ), () => {

					blockerSum.addAssign( blocker );
					blockerCount.addAssign( 1 );

				} );

			};

			const searchRadius = radius.mul( inverseNear.sub( inverseDistance ) ).min( maxRadiusTan ).toConst();

			searchBlocker( vec2( 0 ) );

			Loop( { start: 0, end: blockerSamples, type: 'int', condition: '<' }, ( { i } ) => {

				searchBlocker( vogelDiskSample( i, blockerSamples, phiSearch ).mul( searchRadius ) );

			} );

			If( blockerCount.greaterThan( 0 ), () => {

				const penumbra = blockerSum.div( blockerCount ).sub( inverseDistance ).max( 0 );
				const filterRadius = radius.mul( penumbra ).clamp( texel, maxRadiusTan ).toConst();

				visibility.assign( 0 );

				Loop( { start: 0, end: filterSamples, type: 'int', condition: '<' }, ( { i } ) => {

					const { blocker, receiver } = sample( vogelDiskSample( i, filterSamples, phiFilter ).mul( filterRadius ) );

					visibility.addAssign( float( blocker.lessThanEqual( receiver ) ) );

				} );

				visibility.divAssign( float( filterSamples ) );

			} );

			return visibility;

		}

		const { shadowCoord } = inputs;

		// uv per unit of linear depth and of the tangent of the angle to the light's axis
		const depthToUV = uniform( new Vector2() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

			const depth = camera.far - camera.near;

			if ( camera.isOrthographicCamera ) {

				self.value.set( 1 / ( camera.right - camera.left ), 1 / ( camera.top - camera.bottom ) ).multiplyScalar( depth * camera.zoom );

			} else {

				// perspective depth is linear in the inverse distance
				const elements = camera.projectionMatrix.elements;
				self.value.set( elements[ 0 ], elements[ 5 ] ).multiplyScalar( 0.5 * depth / ( camera.near * camera.far ) );

			}

		} );

		const texel = vec2( 1 ).div( mapSize );
		const maxRadiusUV = texel.mul( maxRadius );

		// uv radius of the penumbra per unit of depth between blocker and receiver
		const penumbraScale = depthToUV.mul( camera.isOrthographicCamera ? angle.tan() : radius );

		const coord = vec3( shadowCoord.xy, toLinear( shadowCoord.z ) ).toVar();

		// receiver plane depth bias, avoids self shadowing with wide kernels
		const dx = dFdx( coord ).toVar();
		const dy = dFdy( coord ).toVar();
		const determinant = dx.x.mul( dy.y ).sub( dx.y.mul( dy.x ) );
		const gradient = vec2( dy.y.mul( dx.z ).sub( dx.y.mul( dy.z ) ), dx.x.mul( dy.z ).sub( dy.x.mul( dx.z ) ) ).div( abs( determinant ).max( 1e-10 ).mul( determinant.sign() ) ).toVar();

		const receiverDepth = ( uv ) => coord.z.add( gradient.dot( uv.sub( coord.xy ) ) );
		const compare = ( uv ) => texture( depthTexture, uv ).compare( toLinear( receiverDepth( uv ) ) );

		// blocker search

		const searchRadius = penumbraScale.mul( coord.z ).min( maxRadiusUV );

		const searchBlocker = ( uv ) => {

			const pixel = ivec2( uv.clamp( 0, 1 ).mul( mapSize ).min( mapSize.sub( 1 ) ) );
			const depth = toLinear( textureLoad( depthTexture, pixel ).r );

			If( depth.lessThan( receiverDepth( vec2( pixel ).add( 0.5 ).mul( texel ) ) ), () => {

				blockerSum.addAssign( depth );
				blockerCount.addAssign( 1 );

			} );

		};

		// the center tap keeps thin blockers a sparse search would miss

		searchBlocker( coord.xy );

		Loop( { start: 0, end: blockerSamples, type: 'int', condition: '<' }, ( { i } ) => {

			searchBlocker( coord.xy.add( vogelDiskSample( i, blockerSamples, phiSearch ).mul( searchRadius ) ) );

		} );

		If( blockerCount.greaterThan( 0 ), () => {

			const penumbra = coord.z.sub( blockerSum.div( blockerCount ) ).max( 0 );
			const filterRadius = penumbraScale.mul( penumbra ).clamp( texel, maxRadiusUV );

			visibility.assign( 0 );

			Loop( { start: 0, end: filterSamples, type: 'int', condition: '<' }, ( { i } ) => {

				visibility.addAssign( compare( coord.xy.add( vogelDiskSample( i, filterSamples, phiFilter ).mul( filterRadius ) ) ) );

			} );

			visibility.divAssign( float( filterSamples ) );

		} );

		return visibility;

	} );

}
