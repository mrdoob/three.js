import { Vector3 } from 'three/webgpu';
import { Fn, If, Loop, abs, dFdx, dFdy, float, frameId, int, interleavedGradientNoise, ivec2, nodeObject, reference, renderGroup, screenCoordinate, texture, textureLoad, uniform, vec2, vec3, vogelDiskSample } from 'three/tsl';

/**
 * Returns a PCSS (Percentage-Closer Soft Shadows) filter: a blocker search estimates the penumbra width,
 * which sizes a PCF disk. Assign it to `light.shadow.filterNode` of a directional light.
 *
 * The sample pattern changes every frame. Use a few samples with TRAA, or more samples for a smoother frame.
 * Only supports the WebGPU backend and a single (non-array) shadow map with `PCFShadowMap` or `BasicShadowMap`.
 *
 * ```js
 * light.shadow.filterNode = pcssShadowFilter( { angle: 0.03 } );
 * ```
 *
 * Reference: {@link https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf}.
 *
 * @param {Object} [options] - The filter configuration.
 * @param {Node<float>|number} [options.angle=0.02] - The angular radius of the light in radians.
 * @param {Node<int>|number} [options.blockerSamples=8] - The number of blocker search samples.
 * @param {Node<int>|number} [options.filterSamples=8] - The number of PCF samples.
 * @param {Node<float>|number} [options.maxRadius=64] - The upper limit of the search and filter radius in shadow map texels.
 * @return {Function} The shadow filter.
 */
export function pcssShadowFilter( { angle = 0.02, blockerSamples = 8, filterSamples = 8, maxRadius = 64 } = {} ) {

	angle = nodeObject( angle );
	blockerSamples = int( blockerSamples );
	filterSamples = int( filterSamples );
	maxRadius = float( maxRadius );

	return Fn( ( { depthTexture, shadowCoord, shadow }, builder ) => {

		const camera = shadow.camera;

		// world size of the shadow frustum
		const extents = uniform( new Vector3() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => self.value.set( ( camera.right - camera.left ) / camera.zoom, ( camera.top - camera.bottom ) / camera.zoom, camera.far - camera.near ) );
		const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

		const reversed = builder.renderer.reversedDepthBuffer;
		const toLinear = ( depth ) => reversed ? depth.oneMinus() : depth;

		const texel = vec2( 1 ).div( mapSize );
		const maxRadiusUV = texel.mul( maxRadius );

		// uv radius of the penumbra per unit of depth between blocker and receiver
		const penumbraScale = extents.z.mul( angle.tan() ).div( extents.xy );

		const coord = vec3( shadowCoord.xy, toLinear( shadowCoord.z ) ).toVar();

		// receiver plane depth bias, avoids self shadowing with wide kernels
		const dx = dFdx( coord ).toVar();
		const dy = dFdy( coord ).toVar();
		const determinant = dx.x.mul( dy.y ).sub( dx.y.mul( dy.x ) );
		const gradient = vec2( dy.y.mul( dx.z ).sub( dx.y.mul( dy.z ) ), dx.x.mul( dy.z ).sub( dy.x.mul( dx.z ) ) ).div( abs( determinant ).max( 1e-10 ).mul( determinant.sign() ) ).toVar();

		const receiverDepth = ( uv ) => coord.z.add( gradient.dot( uv.sub( coord.xy ) ) );
		const compare = ( uv ) => texture( depthTexture, uv ).compare( toLinear( receiverDepth( uv ) ) );

		const noise = screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) );
		const phiSearch = interleavedGradientNoise( noise ).mul( Math.PI * 2 );
		const phiFilter = interleavedGradientNoise( noise.add( 37 ) ).mul( Math.PI * 2 );

		// blocker search

		const searchRadius = penumbraScale.mul( coord.z ).min( maxRadiusUV );
		const blockerSum = float( 0 ).toVar();
		const blockerCount = float( 0 ).toVar();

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

		const visibility = float( 1 ).toVar();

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
