import { Fn, dot, float, floor, fract, max, mix, screenCoordinate, step, vec2, vec4 } from 'three/tsl';

/**
 * @module ImpostorUtils
 * @three_import import { impostorBlendDither, impostorBlendLinear } from 'three/addons/tsl/utils/ImpostorUtils.js';
 */

/**
 * Blends the views of an impostor with a dither: one of the two nearest elevation rows is picked per pixel, and its
 * two views nearest to the azimuth of the camera are blended, weighted by their coverage. It samples half the views
 * of {@link impostorBlendLinear}, but the dither shows a pattern where the impostor is large on the screen.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The input parameter object.
 * @param {ImpostorAtlas} inputs.atlas - The atlas.
 * @param {string} inputs.name - The name of the output.
 * @param {Node<float>} inputs.row - The row of views at the elevation of the camera, with its fraction between two rows.
 * @param {Node<float>} inputs.blend - The blend of the two views nearest to the azimuth of the camera.
 * @return {Node<vec4>} The value of the output.
 */
export const impostorBlendDither = /*@__PURE__*/ Fn( ( { atlas, name, row, blend } ) => {

	// one elevation row per pixel, the nearer of the two rows is more likely

	const pixel = floor( screenCoordinate.xy ).add( vec2( 23, 47 ) );
	const noise = fract( fract( dot( pixel, vec2( 0.06711056, 0.00583715 ) ) ).mul( 52.9829189 ) );

	const { valueA, valueB, alphaA, alphaB } = atlas.sampleRow( name, floor( row ).add( step( noise, fract( row ) ) ) );

	const weightA = alphaA.mul( float( 1 ).sub( blend ) );
	const weightB = alphaB.mul( blend );
	const coverage = weightA.add( weightB );
	const value = valueA.mul( weightA ).add( valueB.mul( weightB ) ).div( max( coverage, 1e-4 ) );

	// the parts seen by one view only stay solid while the views blend

	return name === 'albedo' ? vec4( value.rgb, mix( coverage, max( alphaA, alphaB ), 0.5 ) ) : value;

} );

/**
 * Blends the views of an impostor linearly: the views of the two nearest elevation rows and of the two nearest
 * azimuths, weighted by their coverage. The default of {@link ImpostorAtlas#impostorBlendNode}.
 *
 * @tsl
 * @function
 * @param {Object} inputs - The input parameter object.
 * @param {ImpostorAtlas} inputs.atlas - The atlas.
 * @param {string} inputs.name - The name of the output.
 * @param {Node<float>} inputs.row - The row of views at the elevation of the camera, with its fraction between two rows.
 * @param {Node<float>} inputs.blend - The blend of the two views nearest to the azimuth of the camera.
 * @return {Node<vec4>} The value of the output.
 */
export const impostorBlendLinear = /*@__PURE__*/ Fn( ( { atlas, name, row, blend } ) => {

	const lower = atlas.sampleRow( name, floor( row ) );
	const upper = atlas.sampleRow( name, floor( row ).add( 1 ) );
	const rowBlend = fract( row );

	const weights = [
		lower.alphaA.mul( float( 1 ).sub( blend ) ).mul( float( 1 ).sub( rowBlend ) ),
		lower.alphaB.mul( blend ).mul( float( 1 ).sub( rowBlend ) ),
		upper.alphaA.mul( float( 1 ).sub( blend ) ).mul( rowBlend ),
		upper.alphaB.mul( blend ).mul( rowBlend )
	];

	const coverage = weights[ 0 ].add( weights[ 1 ] ).add( weights[ 2 ] ).add( weights[ 3 ] );
	const value = lower.valueA.mul( weights[ 0 ] ).add( lower.valueB.mul( weights[ 1 ] ) ).add( upper.valueA.mul( weights[ 2 ] ) ).add( upper.valueB.mul( weights[ 3 ] ) ).div( max( coverage, 1e-4 ) );

	// the parts seen by one view only stay solid while the views blend

	const solid = mix( max( lower.alphaA, lower.alphaB ), max( upper.alphaA, upper.alphaB ), rowBlend );

	return name === 'albedo' ? vec4( value.rgb, mix( coverage, solid, 0.5 ) ) : value;

} );
