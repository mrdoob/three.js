import { BufferGeometry, Group, MathUtils, Mesh, Quaternion, Vector3 } from 'three';
import { remapAttribute } from '../../utils/BufferGeometryUtils.js';

function splitHalf( mesh, side ) {

	mesh.updateMatrix();
	const source = mesh.geometry.clone().applyMatrix4( mesh.matrix );
	source.computeBoundingBox();
	const midZ = source.boundingBox.getCenter( new Vector3() ).z;
	const positions = source.getAttribute( 'position' );
	const indices = source.index;
	const selected = [];
	const remap = new Map();
	const newIndices = [];
	for ( let i = 0; i < ( indices?.count ?? positions.count ); i += 3 ) {

		const triangle = [ 0, 1, 2 ].map( ( offset ) => indices ? indices.getX( i + offset ) : i + offset );
		const z = triangle.reduce( ( sum, index ) => sum + positions.getZ( index ), 0 ) / 3;
		if ( ( z < midZ ? 0 : 1 ) !== side ) continue;
		for ( const index of triangle ) {

			if ( ! remap.has( index ) ) {

				remap.set( index, selected.length );
				selected.push( index );

			}

			newIndices.push( remap.get( index ) );

		}

	}

	if ( selected.length === 0 ) throw new Error( `Cannot separate eye ${side} from ${mesh.name}` );
	const geometry = new BufferGeometry();
	const buffers = new Map();
	for ( const [ name, attribute ] of Object.entries( source.attributes ) ) {

		geometry.setAttribute( name, remapAttribute( attribute, selected, buffers ) );

	}

	geometry.setIndex( newIndices );
	geometry.computeBoundingBox();
	source.dispose();
	return geometry;

}

function pupilAxis( geometry ) {

	const uvs = geometry.getAttribute( 'uv' );
	const normals = geometry.getAttribute( 'normal' );
	if ( ! uvs || ! normals ) throw new Error( 'The eye model needs UVs and normals for gaze tracking' );
	let minV = Infinity;
	for ( let i = 0; i < uvs.count; i ++ ) minV = Math.min( minV, uvs.getY( i ) );
	const direction = new Vector3();
	const normal = new Vector3();
	// The black pupil is at V=0 in the original eye atlas.
	for ( let i = 0; i < uvs.count; i ++ ) {

		if ( uvs.getY( i ) < minV + 0.0001 ) direction.add( normal.fromBufferAttribute( normals, i ) );

	}

	if ( direction.lengthSq() < 0.0001 ) throw new Error( 'Cannot identify the original pupil direction' );
	return direction.normalize();

}

export function createEyeTracking( pupils, eyelids ) {

	if ( ! pupils || ! eyelids || pupils.parent !== eyelids.parent ) {

		throw new Error( 'The specimen needs matching pupil and turret-eye meshes' );

	}

	const parent = pupils.parent;
	const identity = new Quaternion();
	const cameraLocal = new Vector3();
	const desiredDirection = new Vector3();
	// Keep the unrigged turret bases seated in the head while they turn.
	const maxAngle = MathUtils.degToRad( 32 );
	const eyes = [ 0, 1 ].map( ( side ) => {

		const lidGeometry = splitHalf( eyelids, side );
		const eyeGeometry = splitHalf( pupils, side );
		const pivot = lidGeometry.boundingBox.getCenter( new Vector3() );
		const center = eyeGeometry.boundingBox.getCenter( new Vector3() ).sub( pivot );
		const forward = pupilAxis( eyeGeometry );
		lidGeometry.translate( - pivot.x, - pivot.y, - pivot.z );
		eyeGeometry.translate( - pivot.x, - pivot.y, - pivot.z );
		const group = new Group();
		group.name = side === 0 ? 'Left eye turret' : 'Right eye turret';
		group.position.copy( pivot );
		const lid = new Mesh( lidGeometry, eyelids.material );
		const pupil = new Mesh( eyeGeometry, pupils.material );
		lid.name = `${group.name} / skin`;
		pupil.name = `${group.name} / pupil`;
		for ( const mesh of [ lid, pupil ] ) {

			mesh.castShadow = true;
			mesh.receiveShadow = true;
			group.add( mesh );

		}

		parent.add( group );
		return {
			group, pupil, center, forward,
			target: new Quaternion(),
			worldPosition: group.localToWorld( center.clone() )
		};

	} );
	pupils.removeFromParent();
	eyelids.removeFromParent();
	pupils.geometry.dispose();
	eyelids.geometry.dispose();

	return {
		eyes,
		update( camera, delta, reducedMotion ) {

			camera.getWorldPosition( cameraLocal );
			parent.worldToLocal( cameraLocal );
			eyes.forEach( ( eye, index ) => {

				desiredDirection.copy( cameraLocal ).sub( eye.group.position ).normalize();
				eye.target.setFromUnitVectors( eye.forward, desiredDirection );
				const angle = eye.target.angleTo( identity );
				if ( angle > maxAngle ) eye.target.slerp( identity, 1 - maxAngle / angle );
				const blend = reducedMotion ? 1 : 1 - Math.exp( - Math.min( delta, 0.1 ) * ( index === 0 ? 1.7 : 2.1 ) );
				eye.group.quaternion.slerp( eye.target, blend );
				eye.group.localToWorld( eye.worldPosition.copy( eye.center ) );

			} );

		}
	};

}
