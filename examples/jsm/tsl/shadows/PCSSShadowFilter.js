import { Vector3 } from 'three/webgpu';
import { Fn, If, Loop, float, vec2, vec3, ivec2, uniform, reference, renderGroup, texture, textureLoad, screenCoordinate, interleavedGradientNoise, vogelDiskSample, dFdx, dFdy, abs } from 'three/tsl';

/**
 * Creates a PCSS (Percentage-Closer Soft Shadows) filter for a directional light: a blocker search
 * estimates the penumbra width which then sizes a PCF disk, so shadows harden on contact.
 *
 * Use few samples and advance `frame` each frame to resolve the noise with TRAA, or use many
 * samples with a constant `frame` for a smooth result per frame.
 *
 * Only supports the WebGPU backend and a single (non-array) shadow map with `PCFShadowMap` or `BasicShadowMap`.
 *
 * ```js
 * const pcss = pcssShadowFilter( light );
 * light.shadow.filterNode = pcss.filterNode;
 * ```
 *
 * Reference: {@link https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf}.
 *
 * @param {DirectionalLight} light - The shadow casting directional light.
 * @return {{filterNode: Function, lightAngle: UniformNode<float>, maxRadius: UniformNode<float>, blockerSamples: UniformNode<int>, filterSamples: UniformNode<int>, frame: UniformNode<float>}} The filter and its uniforms.
 */
export function pcssShadowFilter( light ) {

	const shadow = light.shadow;

	// angular radius of the light in radians
	const lightAngle = uniform( 0.026 );

	// upper limit of the search and filter radius in shadow map texels
	const maxRadius = uniform( 64 );

	const blockerSamples = uniform( 8, 'int' );
	const filterSamples = uniform( 8, 'int' );

	// rotates the sample pattern, increment per frame for temporal accumulation
	const frame = uniform( 0 );

	const mapSize = reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

	// world space size of the shadow camera frustum
	const extents = uniform( new Vector3() ).onRenderUpdate( () => {

		const camera = shadow.camera;

		return extents.value.set( camera.right - camera.left, camera.top - camera.bottom, 0 ).divideScalar( camera.zoom ).setZ( camera.far - camera.near );

	} );

	const filterNode = Fn( ( { depthTexture, shadowCoord }, builder ) => {

		const reversed = builder.renderer.reversedDepthBuffer;
		const toLinear = ( depth ) => reversed ? depth.oneMinus() : depth;

		const texel = vec2( 1 ).div( mapSize );
		const maxRadiusUV = texel.mul( maxRadius );

		// uv radius of the penumbra per unit of depth between blocker and receiver
		const penumbraScale = extents.z.mul( lightAngle.tan() ).div( extents.xy );

		const coord = vec3( shadowCoord.xy, toLinear( shadowCoord.z ) ).toVar();

		// receiver plane depth bias, avoids self shadowing with wide kernels
		const dx = dFdx( coord ).toVar();
		const dy = dFdy( coord ).toVar();
		const determinant = dx.x.mul( dy.y ).sub( dx.y.mul( dy.x ) );
		const gradient = vec2( dy.y.mul( dx.z ).sub( dx.y.mul( dy.z ) ), dx.x.mul( dy.z ).sub( dy.x.mul( dx.z ) ) ).div( abs( determinant ).max( 1e-10 ).mul( determinant.sign() ) ).toVar();

		const receiverDepth = ( uv ) => coord.z.add( gradient.dot( uv.sub( coord.xy ) ) );
		const compare = ( uv ) => texture( depthTexture, uv ).compare( toLinear( receiverDepth( uv ) ) );

		const noise = screenCoordinate.xy.add( frame.mul( 5.588238 ) );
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

	return { filterNode, lightAngle, maxRadius, blockerSamples, filterSamples, frame };

}
