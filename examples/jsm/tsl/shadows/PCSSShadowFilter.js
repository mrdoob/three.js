import { Fn, If, Loop, abs, dFdx, dFdy, float, frameId, int, interleavedGradientNoise, ivec2, normalWorldGeometry, reference, renderGroup, screenCoordinate, texture, textureLoad, vec2, vec3, vogelDiskSample } from 'three/tsl';
import { getPenumbraScale, getPointShadowData } from './SoftShadowUtils.js';

/**
 * Returns a PCSS (Percentage-Closer Soft Shadows) filter: a blocker search estimates the penumbra width,
 * which sizes a PCF disk. Assign it to `light.shadow.filterNode` of a directional, spot or point light.
 *
 * The sample pattern changes every frame. Use a few samples with TRAA, or more samples for a smoother frame.
 * Only supports the WebGPU backend and a single (non-array) shadow map with `PCFShadowMap` or `BasicShadowMap`.
 * Perspective shadow maps require standard or reversed depth, not logarithmic depth.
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

	angle = float( angle );
	radius = float( radius );
	blockerSamples = int( blockerSamples );
	filterSamples = int( filterSamples );
	maxRadius = float( maxRadius );

	return Fn( ( inputs, builder ) => {

		const { depthTexture, shadow } = inputs;
		const camera = shadow.camera;

		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const reversed = builder.renderer.reversedDepthBuffer;
		const toDepth = ( depth ) => reversed ? depth.oneMinus() : depth;

		const noise = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) );
		const phiSearch = interleavedGradientNoise( noise ).mul( Math.PI * 2 );
		const phiFilter = interleavedGradientNoise( noise.add( 37 ) ).mul( Math.PI * 2 );

		let texel, searchRadius, penumbraScale, sampleBlocker, compare;

		if ( shadow.isPointLightShadow ) {

			const { bd3D, distance } = inputs;
			const { inverseNear, diskOffset, inverseBias, loadInverse } = getPointShadowData( inputs, toDepth );
			const inverseDistance = distance.reciprocal().toConst();

			// Offsets on the tangent plane are tangents of angles at the light.
			texel = float( 2 ).div( mapSize.x ).toConst();
			penumbraScale = radius;
			searchRadius = radius.mul( inverseNear.sub( inverseDistance ) );

			// Change in inverse distance along the receiver plane.
			const cosine = normalWorldGeometry.dot( bd3D ).toConst();
			const gradient = normalWorldGeometry.mul( cosine ).div( cosine.mul( cosine ).max( 0.0025 ) ).toConst();

			sampleBlocker = ( disk ) => {

				const offset = diskOffset( disk ).toConst();
				const direction = bd3D.add( offset ).toConst();
				const blocker = loadInverse( direction ).toConst();
				const receiver = offset.dot( gradient ).add( 1 ).clamp( 0.25, 4 ).mul( inverseDistance ).sub( inverseBias( direction ) );

				return { blocked: blocker.greaterThan( receiver ), separation: blocker.sub( inverseDistance ) };

			};

			compare = ( disk ) => float( sampleBlocker( disk ).blocked.not() );

		} else {

			const { shadowCoord } = inputs;
			const coord = vec3( shadowCoord.xy, toDepth( shadowCoord.z ) ).toVar();

			texel = vec2( 1 ).div( mapSize );
			penumbraScale = getPenumbraScale( camera, angle, radius );
			searchRadius = penumbraScale.mul( coord.z );

			// receiver plane depth bias, avoids self shadowing with wide kernels
			const dx = dFdx( coord ).toVar();
			const dy = dFdy( coord ).toVar();
			const determinant = dx.x.mul( dy.y ).sub( dx.y.mul( dy.x ) );
			const inverseDet = determinant.sign().div( abs( determinant ).max( 1e-10 ) );
			const gradient = vec2( dy.y.mul( dx.z ).sub( dx.y.mul( dy.z ) ), dx.x.mul( dy.z ).sub( dy.x.mul( dx.z ) ) ).mul( inverseDet ).toVar();

			sampleBlocker = ( offset ) => {

				const pixel = ivec2( coord.xy.add( offset ).mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) );
				const depth = toDepth( textureLoad( depthTexture, pixel ).r ).toConst();
				const center = vec2( pixel ).add( 0.5 ).mul( texel );
				const receiver = coord.z.add( gradient.dot( center.sub( coord.xy ) ) );

				return { blocked: depth.lessThan( receiver ), separation: coord.z.sub( depth ) };

			};

			compare = ( offset ) => texture( depthTexture, coord.xy.add( offset ) ).compare( toDepth( coord.z.add( gradient.dot( offset ) ) ) );

		}

		const limit = texel.mul( maxRadius );
		const search = searchRadius.min( limit ).toConst();
		const blockerSum = float( 0 ).toVar();
		const blockerCount = float( 0 ).toVar();
		const visibility = float( 1 ).toVar();

		const searchBlocker = ( offset ) => {

			const { blocked, separation } = sampleBlocker( offset );

			If( blocked, () => {

				blockerSum.addAssign( separation );
				blockerCount.addAssign( 1 );

			} );

		};

		// the center tap keeps thin blockers a sparse search would miss

		searchBlocker( vec2( 0 ) );

		Loop( { start: 0, end: blockerSamples, type: 'int', condition: '<' }, ( { i } ) => {

			searchBlocker( vogelDiskSample( i, blockerSamples, phiSearch ).mul( search ) );

		} );

		If( blockerCount.greaterThan( 0 ), () => {

			const penumbra = blockerSum.div( blockerCount );
			const filterRadius = penumbraScale.mul( penumbra ).clamp( texel, limit ).toConst();

			visibility.assign( 0 );

			Loop( { start: 0, end: filterSamples, type: 'int', condition: '<' }, ( { i } ) => {

				visibility.addAssign( compare( vogelDiskSample( i, filterSamples, phiFilter ).mul( filterRadius ) ) );

			} );

			visibility.divAssign( float( filterSamples ) );

		} );

		return visibility;

	} );

}
