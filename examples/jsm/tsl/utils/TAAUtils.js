import { add, float, Fn, If, luminance, max, min, struct, vec2, vec4, projectionDepth } from 'three/tsl';

/**
 * Optimized version of AABB clipping.
 *
 * Reference: {@link https://github.com/playdeadgames/temporal}
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec4>} currentColor - The current color.
 * @param {Node<vec4>} historyColor - The history color.
 * @param {Node<vec4>} minColor - The minimum color of the AABB.
 * @param {Node<vec4>} maxColor - The maximum color of the AABB.
 * @return {Node<vec4>} The clipped history color.
 */
export const clipAABB = Fn( ( [ currentColor, historyColor, minColor, maxColor ] ) => {

	const pClip = maxColor.rgb.add( minColor.rgb ).mul( 0.5 ).toConst();
	const eClip = maxColor.rgb.sub( minColor.rgb ).mul( 0.5 ).add( 1e-7 ).toConst();
	const vClip = historyColor.sub( vec4( pClip, currentColor.a ) ).toConst();
	const vUnit = vClip.xyz.div( eClip ).toConst();
	const absUnit = vUnit.abs().toConst();
	const maxUnit = max( absUnit.x, absUnit.y, absUnit.z ).toConst();
	return maxUnit.greaterThan( 1 ).select(
		vec4( pClip, currentColor.a ).add( vClip.div( maxUnit ) ),
		historyColor
	);

}, {
	currentColor: 'vec4',
	historyColor: 'vec4',
	minColor: 'vec4',
	maxColor: 'vec4',
	return: 'vec4'
} );

/**
 * Blends the current and history color with a flicker reduction based on luminance weighing.
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec4>} currentColor - The current color.
 * @param {Node<vec4>} historyColor - The history color.
 * @param {Node<float>} currentWeight - The weight of the current color.
 * @return {Node<vec4>} The blended color.
 */
export const flickerReduction = Fn( ( [ currentColor, historyColor, currentWeight ] ) => {

	const compressedCurrent = currentColor.mul( float( 1 ).div( ( max( currentColor.r, currentColor.g, currentColor.b ).add( 1 ) ) ) ).toConst();
	const compressedHistory = historyColor.mul( float( 1 ).div( ( max( historyColor.r, historyColor.g, historyColor.b ).add( 1 ) ) ) ).toConst();

	const luminanceCurrent = luminance( compressedCurrent.rgb ).toConst();
	const luminanceHistory = luminance( compressedHistory.rgb ).toConst();

	const weightCurrent = currentWeight.div( luminanceCurrent.add( 1 ) ).toConst();
	const weightHistory = currentWeight.oneMinus().div( luminanceHistory.add( 1 ) ).toConst();

	return add( currentColor.mul( weightCurrent ), historyColor.mul( weightHistory ) ).div( max( weightCurrent.add( weightHistory ), 0.00001 ) );

} );

/**
 * Returns the amount of subpixel (expressed within [0, 1]) in the velocity.
 *
 * @tsl
 * @private
 * @function
 * @param {Node<vec2>} velocityUV - The velocity in uv space.
 * @param {Node<ivec2>} textureSize - The size of the history texture.
 * @return {Node<float>} The subpixel amount.
 */
export const subpixelCorrection = Fn( ( [ velocityUV, textureSize ] ) => {

	const velocityTexel = velocityUV.mul( textureSize );
	const phase = velocityTexel.fract().abs();
	const weight = max( phase, phase.oneMinus() );
	return weight.x.mul( weight.y ).oneMinus().div( 0.75 );

}, { velocityUV: 'vec2', textureSize: 'ivec2', return: 'float' } );

/**
 * Samples a texture with a 5-tap Catmull-Rom filter. Unlike bilinear filtering, this keeps a
 * reprojected history sharp under motion. The corner taps of the 4×4 footprint are skipped since
 * their weights are negligible.
 *
 * Reference: {@link https://gist.github.com/TheRealMJP/c83b8c0f46b63f3a88a5986f4fa982b1}
 *
 * @tsl
 * @private
 * @function
 * @param {TextureNode} textureNode - The texture to sample. Must use linear filtering.
 * @param {Node<vec2>} uv - The uv coordinates.
 * @param {Node<vec2>} textureSize - The size of the texture in texels.
 * @return {Node<vec4>} The filtered color.
 */
export const sampleCatmullRom = ( textureNode, uv, textureSize ) => {

	const invSize = vec2( 1 ).div( textureSize ).toConst();
	const samplePosition = uv.mul( textureSize ).toConst();
	const texPos1 = samplePosition.sub( 0.5 ).floor().add( 0.5 ).toConst();
	const f = samplePosition.sub( texPos1 ).toConst();

	const w0 = f.mul( f.mul( f.mul( - 0.5 ).add( 1 ) ).sub( 0.5 ) );
	const w1 = f.mul( f ).mul( f.mul( 1.5 ).sub( 2.5 ) ).add( 1 );
	const w2 = f.mul( f.mul( f.mul( - 1.5 ).add( 2 ) ).add( 0.5 ) );
	const w3 = f.mul( f ).mul( f.mul( 0.5 ).sub( 0.5 ) );

	const w12 = w1.add( w2 ).toConst();
	const texPos0 = texPos1.sub( 1 ).mul( invSize ).toConst();
	const texPos3 = texPos1.add( 2 ).mul( invSize ).toConst();
	const texPos12 = texPos1.add( w2.div( w12 ) ).mul( invSize ).toConst();

	const weight0 = w12.x.mul( w0.y );
	const weight1 = w0.x.mul( w12.y );
	const weight2 = w12.x.mul( w12.y );
	const weight3 = w3.x.mul( w12.y );
	const weight4 = w12.x.mul( w3.y );

	const tap0 = textureNode.sample( vec2( texPos12.x, texPos0.y ) ).toConst();
	const tap1 = textureNode.sample( vec2( texPos0.x, texPos12.y ) ).toConst();
	const tap2 = textureNode.sample( texPos12 ).toConst();
	const tap3 = textureNode.sample( vec2( texPos3.x, texPos12.y ) ).toConst();
	const tap4 = textureNode.sample( vec2( texPos12.x, texPos3.y ) ).toConst();

	const result = tap0.mul( weight0 ).add( tap1.mul( weight1 ) ).add( tap2.mul( weight2 ) ).add( tap3.mul( weight3 ) ).add( tap4.mul( weight4 ) )
		.div( add( weight0, weight1, weight2, weight3, weight4 ) );

	// the negative lobes ring next to strong highlights, so keep the result within the range of the taps
	return result.clamp( min( tap0, tap1, tap2, tap3, tap4 ), max( tap0, tap1, tap2, tap3, tap4 ) );

};

/**
 * Samples the 3×3 neighborhood of the given texel position in the depth buffer and returns
 * the closest and farthest depth with their texel positions. Reversed and logarithmic depth
 * values are converted to perspective depth.
 *
 * @tsl
 * @private
 * @function
 * @param {TextureNode} depthNode - The depth buffer.
 * @param {Node<vec2>} positionTexel - The texel position.
 * @param {Node<vec2>} cameraNearFar - The camera's near and far.
 * @return {Node<struct>} A struct with the members `closestDepth`, `closestPositionTexel`, `farthestDepth` and `farthestPositionTexel`.
 */
export const sampleCurrentDepth = Fn( ( [ depthNode, positionTexel, cameraNearFar ], builder ) => {

	const closestDepth = float( 2 ).toVar();
	const closestPositionTexel = vec2( 0 ).toVar();
	const farthestDepth = float( - 1 ).toVar();
	const farthestPositionTexel = vec2( 0 ).toVar();
	const maxTexel = vec2( depthNode.size() ).sub( 1 ).toConst();

	for ( let x = - 1; x <= 1; ++ x ) {

		for ( let y = - 1; y <= 1; ++ y ) {

			// clamped since a load can read outside the image at the viewport edges
			const neighbor = positionTexel.add( vec2( x, y ) ).clamp( vec2( 0 ), maxTexel ).toConst();
			let depth = depthNode.load( neighbor ).r;
			if ( builder.renderer.reversedDepthBuffer ) depth = depth.oneMinus();
			depth = projectionDepth( depth, cameraNearFar.x, cameraNearFar.y ).toConst();

			If( depth.lessThan( closestDepth ), () => {

				closestDepth.assign( depth );
				closestPositionTexel.assign( neighbor );

			} );

			If( depth.greaterThan( farthestDepth ), () => {

				farthestDepth.assign( depth );
				farthestPositionTexel.assign( neighbor );

			} );

		}

	}

	return currentDepthStruct( closestDepth, closestPositionTexel, farthestDepth, farthestPositionTexel );

} );

const currentDepthStruct = struct( {
	closestDepth: 'float',
	closestPositionTexel: 'vec2',
	farthestDepth: 'float',
	farthestPositionTexel: 'vec2'
} );
