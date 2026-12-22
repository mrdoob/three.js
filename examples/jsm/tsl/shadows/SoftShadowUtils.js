import { NearestFilter, Vector2 } from 'three/webgpu';
import { abs, cubeTexture, ivec2, max, orthonormalBasis, reference, renderGroup, textureLoad, uniform, vec2, vec3 } from 'three/tsl';

// The filters are called for each material. The uniforms are created once per shadow so the materials share them.

const _shadowUniforms = new WeakMap();

function getShadowUniforms( shadow ) {

	let uniforms = _shadowUniforms.get( shadow );

	if ( uniforms === undefined ) {

		const { camera } = shadow;

		uniforms = {
			mapSize: reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup ),
			bias: reference( 'bias', 'float', shadow ).setGroup( renderGroup ),
			near: reference( 'near', 'float', camera ).setGroup( renderGroup ),
			far: reference( 'far', 'float', camera ).setGroup( renderGroup ),
			depthToUV: uniform( new Vector2() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

				const { near, far, projectionMatrix } = camera;
				const elements = projectionMatrix.elements;

				// Orthographic depth is affine in distance, perspective depth in inverse distance.
				const scale = camera.isPerspectiveCamera ? ( far - near ) / ( near * far ) : far - near;
				self.value.set( elements[ 0 ], elements[ 5 ] ).multiplyScalar( 0.5 * scale );

			} )
		};

		_shadowUniforms.set( shadow, uniforms );

	}

	return uniforms;

}

// Reads raw shadow map texels as depths that increase away from the light.

export function getShadowMap( { depthTexture, depthLayer, shadow }, { renderer } ) {

	const { mapSize } = getShadowUniforms( shadow );

	// The cube map and the WebGL backend require a non-comparison depth texture without filtering for raw reads.
	if ( shadow.isPointLightShadow || renderer.backend.isWebGLBackend ) {

		depthTexture.compareFunction = null;
		depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

	}

	const toDepth = ( depth ) => renderer.reversedDepthBuffer ? depth.oneMinus() : depth;
	const toPixel = ( uv ) => ivec2( uv.mul( mapSize ).clamp( vec2( 0 ), mapSize.sub( 1 ) ) );

	const loadDepth = ( pixel ) => {

		const texel = textureLoad( depthTexture, pixel );

		return toDepth( ( depthTexture.isArrayTexture ? texel.depth( depthLayer ) : texel ).r );

	};

	return { mapSize, toDepth, toPixel, loadDepth };

}

// UV displacement per unit of shadow depth between the receiver and a blocker.

export function getPenumbraScale( shadow, angle, radius ) {

	return getShadowUniforms( shadow ).depthToUV.mul( shadow.camera.isPerspectiveCamera ? radius : angle.tan() ).toConst();

}

// A cube face stores perspective depth along its major axis. Convert it to inverse
// distance along the supplied vector, which need not be normalized.

export function getPointShadowData( { bd3D, depthTexture, shadow }, toDepth ) {

	const { near, far, bias } = getShadowUniforms( shadow );
	const inverseNear = near.reciprocal().toConst();
	const depthRange = inverseNear.sub( far.reciprocal() ).toConst();

	const basis = orthonormalBasis( bd3D ).toConst();
	const diskOffset = ( disk ) => basis.mul( vec3( disk, 0 ) );

	const majorAxis = ( v ) => max( abs( v.x ), abs( v.y ), abs( v.z ) );
	const inverseBias = ( v ) => bias.mul( depthRange ).mul( majorAxis( v ) );

	const loadInverse = ( v ) => {

		const depth = toDepth( cubeTexture( depthTexture, v ).level( 0 ).r );
		return inverseNear.sub( depth.mul( depthRange ) ).mul( majorAxis( v ) );

	};

	return { near, inverseNear, diskOffset, inverseBias, loadInverse };

}
