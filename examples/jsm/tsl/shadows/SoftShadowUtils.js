import { NearestFilter, Vector2 } from 'three/webgpu';
import { abs, cubeTexture, max, reference, renderGroup, uniform, vec3 } from 'three/tsl';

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

	const tangent = bd3D.cross( abs( bd3D.y ).lessThan( 0.9 ).select( vec3( 0, 1, 0 ), vec3( 1, 0, 0 ) ) ).normalize().toConst();
	const bitangent = bd3D.cross( tangent ).toConst();
	const diskOffset = ( disk ) => tangent.mul( disk.x ).add( bitangent.mul( disk.y ) );

	const majorAxis = ( v ) => max( abs( v.x ), abs( v.y ), abs( v.z ) );
	const inverseBias = ( v ) => bias.mul( depthRange ).mul( majorAxis( v ) );

	const loadInverse = ( v ) => {

		const depth = toDepth( cubeTexture( depthTexture, v ).level( 0 ).r );
		return inverseNear.sub( depth.mul( depthRange ) ).mul( majorAxis( v ) );

	};

	return { near, inverseNear, diskOffset, inverseBias, loadInverse };

}
