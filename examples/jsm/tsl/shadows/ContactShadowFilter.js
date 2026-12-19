import { Vector3 } from 'three/webgpu';
import { Fn, If, cameraFar, cameraNear, cameraProjectionMatrix, cameraViewMatrix, float, frameId, getScreenPositionAndDepth, int, interleavedGradientNoise, min, mix, nodeObject, perspectiveDepthToViewZ, positionView, projectionDepth, renderGroup, screenCoordinate, screenSize, uniform, vec3, vec4 } from 'three/tsl';
import { traceLinear } from '../utils/traceLinear.js';

/**
 * Wraps the shadow filter of a light with screen-space contact shadows. A short ray is marched
 * towards the light through a depth pre-pass and combined with the wrapped filter.
 *
 * Requires a perspective camera. Surfaces that are not in the pre-pass, like transparent and transmissive materials,
 * only use the wrapped filter.
 *
 * ```js
 * light.shadow.filterNode = contactShadowFilter( PCFShadowFilter, { depthNode: prePassDepth } );
 * ```
 *
 * @param {Function} filter - The wrapped shadow filter.
 * @param {Object} options - The filter configuration.
 * @param {TextureNode} options.depthNode - The depth of a pre-pass rendered with the scene's camera.
 * @param {Node<float>|number} [options.maxDistance=0.1] - The ray length in world units.
 * @param {Node<float>|number} [options.thickness=0.01] - How far an occluder can be in front of the ray, in world units.
 * @param {Node<float>|number} [options.quality=0.5] - The number of depth samples per pixel of the ray, in the range `[0,1]`.
 * @param {('contactFirst'|'innerFirst'|'both')} [options.order='contactFirst'] - Which term is evaluated first. The other one is skipped when the first is fully shadowed, `both` always evaluates the two.
 * @return {Function} The shadow filter.
 */
export function contactShadowFilter( filter, { depthNode, maxDistance = 0.1, thickness = 0.01, quality = 0.5, order = 'contactFirst' } ) {

	maxDistance = nodeObject( maxDistance );
	thickness = nodeObject( thickness );
	quality = nodeObject( quality );

	return Fn( ( { depthTexture, shadowCoord, bd3D, dp, distance, shadow, depthLayer }, builder ) => {

		const { material } = builder;
		const { camera } = shadow;

		const inputs = shadow.isPointLightShadow ? { depthTexture, bd3D, dp, distance, shadow } : { depthTexture, shadowCoord, shadow, depthLayer };

		if ( material.transparent === true || material.transmission > 0 ) return filter( inputs );

		// the shadow camera is at the position of the light and looks along its negative z axis
		const isDirectional = camera.isOrthographicCamera === true;
		const light = uniform( new Vector3() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => self.value.setFromMatrixColumn( camera.matrixWorld, isDirectional ? 2 : 3 ) );
		const rayDirection = isDirectional ? cameraViewMatrix.transformDirection( light ) : cameraViewMatrix.mul( vec4( light, 1 ) ).xyz.sub( positionView ).normalize();

		// the ray in UV and projected depth, where it is linear
		const fragment = getScreenPositionAndDepth( positionView, cameraProjectionMatrix ).toConst();

		// lift the ray by the depth range of the receiver within a pixel, since the depth is not interpolated
		const slope = fragment.z.dFdx().abs().add( fragment.z.dFdy().abs() ).toConst();
		const bias = vec3( 0, 0, slope.mul( builder.renderer.reversedDepthBuffer === true ? 0.5 : - 0.5 ) ).toConst();
		const origin = fragment.add( bias ).toConst();

		// only fragments that are in the pre-pass are traced
		const sceneDepth = projectionDepth( depthNode.sample( fragment.xy ).r, cameraNear, cameraFar );
		const visible = sceneDepth.sub( fragment.z ).abs().lessThanEqual( slope.mul( 2 ).add( 1e-5 ) ).toConst();

		const contact = () => {

			const visibility = float( 1 ).toVar();

			If( visible, () => {

				visibility.assign( march() );

			} );

			return visibility;

		};

		const march = () => {

			const end = getScreenPositionAndDepth( positionView.add( rayDirection.mul( maxDistance ) ), cameraProjectionMatrix ).add( bias ).toConst();
			const viewZ = ( depth ) => perspectiveDepthToViewZ( depth, cameraNear, cameraFar );

			// step by pixels of the ray
			const pixels = end.xy.sub( origin.xy ).mul( screenSize ).abs();
			const count = int( pixels.x.max( pixels.y ).mul( quality.clamp() ) ).toConst();

			const noise = interleavedGradientNoise( screenCoordinate.xy.add( float( frameId.mod( 64 ) ).mul( 5.588238 ) ) ).toConst();

			return traceLinear( depthNode, origin, end, {
				steps: count,
				parameter: ( index ) => index.add( noise ).div( float( count ) ),
				near: cameraNear,
				far: cameraFar,
				acceptHit: ( uv, s, raw ) => viewZ( raw ).sub( viewZ( mix( origin.z, end.z, s ) ) ).lessThan( thickness )
			} ).hit.not().toFloat();

		};

		if ( order === 'both' ) return min( filter( inputs ), contact() );

		const [ first, second ] = order === 'innerFirst' ? [ () => filter( inputs ), contact ] : [ contact, () => filter( inputs ) ];

		const visibility = float( first() ).toVar();

		If( visibility.greaterThan( 0 ), () => {

			visibility.assign( min( visibility, second() ) );

		} );

		return visibility;

	} );

}
