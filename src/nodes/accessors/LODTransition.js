import { uniform } from '../core/UniformNode.js';
import { Fn, select } from '../tsl/TSLBase.js';
import { screenCoordinate } from '../display/ScreenNode.js';
import { interleavedGradientNoise } from '../utils/PostProcessingUtils.js';

/**
 * TSL object that represents the crossfade state of the level of the nearest {@link LOD} above the object: the
 * progress of the transition when the level fades in, the progress minus one when it fades out ( the current level )
 * and `1` when it is drawn alone. Drawing pipelines which select the levels on the GPU override it per instance.
 *
 * @tsl
 * @type {UniformNode<float>}
 */
export const lodTransitionState = /*@__PURE__*/ uniform( 1 ).setName( 'lodTransition' ).onObjectUpdate( ( { object } ) => {

	let level = object;

	while ( level.parent !== null && level.parent.isLOD !== true ) level = level.parent;

	const lod = level.parent;
	const progress = lod !== null ? lod.getTransitionProgress() : 0;

	if ( progress === 0 ) return 1;

	return lod.levels[ lod.getCurrentLevel() ].object === level ? progress - 1 : progress;

} );

/**
 * TSL object that represents the opacity of the level of detail drawn by the current object, from `0` to `1`:
 * the levels of a {@link LOD} with {@link LOD#transition} crossfade over their hysteresis band. `1` for objects
 * outside of LODs and levels drawn alone. The opacities of the two levels in a transition add up to `1`.
 *
 * ```js
 * material.opacityNode = lodTransition;
 * ```
 *
 * @tsl
 * @type {Node<float>}
 */
export const lodTransition = /*@__PURE__*/ lodTransitionState.abs();

/**
 * TSL function that returns whether the current fragment of a level of detail is drawn during the transition
 * between two levels, a screen-door mask without blending: the masks of the two levels are complementary,
 * every pixel is drawn by one of them.
 *
 * ```js
 * material.maskNode = lodDither();
 * ```
 *
 * @tsl
 * @function
 * @param {?Node<float>} [noise=interleavedGradientNoise( screenCoordinate )] - The threshold of the fragment in `[0, 1)`,
 * the same for the two levels.
 * @return {Node<bool>} Whether the fragment is drawn.
 */
export const lodDither = /*@__PURE__*/ Fn( ( [ noise = interleavedGradientNoise( screenCoordinate.xy ) ] ) => {

	return select( lodTransitionState.greaterThanEqual( 0 ), noise.lessThan( lodTransitionState ), noise.greaterThanEqual( lodTransitionState.add( 1 ) ) );

} );
