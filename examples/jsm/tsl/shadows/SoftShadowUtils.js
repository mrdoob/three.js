import { NearestFilter, Vector2 } from 'three/webgpu';
import { abs, cubeTexture, max, orthonormalBasis, reference, renderGroup, uniform, vec3 } from 'three/tsl';

// UV displacement per unit of shadow depth between the receiver and a blocker.

export function getPenumbraScale( camera, angle, radius ) {

	const depthToUV = uniform( new Vector2() ).setGroup( renderGroup ).onRenderUpdate( ( frame, self ) => {

		const { near, far, projectionMatrix } = camera;
		const elements = projectionMatrix.elements;

		// Orthographic depth is affine in distance, perspective depth in inverse distance.
		const scale = camera.isPerspectiveCamera ? ( far - near ) / ( near * far ) : far - near;
		self.value.set( elements[ 0 ], elements[ 5 ] ).multiplyScalar( 0.5 * scale );

	} );

	return depthToUV.mul( camera.isPerspectiveCamera ? radius : angle.tan() ).toConst();

}

// Virtual shadow maps provide a node since their size depends on the level.

export function getMapSize( { mapSize, shadow } ) {

	return mapSize || reference( 'mapSize', 'vec2', shadow ).setGroup( renderGroup );

}

// A cube face stores perspective depth along its major axis. Convert it to inverse
// distance along the supplied vector, which need not be normalized.

export function getPointShadowData( { bd3D, depthTexture, shadow }, toDepth ) {

	depthTexture.compareFunction = null;
	depthTexture.minFilter = depthTexture.magFilter = NearestFilter;

	const near = reference( 'near', 'float', shadow.camera ).setGroup( renderGroup );
	const far = reference( 'far', 'float', shadow.camera ).setGroup( renderGroup );
	const bias = reference( 'bias', 'float', shadow ).setGroup( renderGroup );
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
