import { Vector3 } from '../math/Vector3.js';
import { Sphere } from '../math/Sphere.js';

const _corners = /*@__PURE__*/ Array.from( { length: 8 }, () => new Vector3() );
const _origin = /*@__PURE__*/ new Vector3();
const _a = /*@__PURE__*/ new Vector3();
const _b = /*@__PURE__*/ new Vector3();
const _c = /*@__PURE__*/ new Vector3();
const _ac = /*@__PURE__*/ new Vector3();
const _normal = /*@__PURE__*/ new Vector3();
const _centre = /*@__PURE__*/ new Vector3();
const _right = /*@__PURE__*/ new Vector3();
const _up = /*@__PURE__*/ new Vector3();
const _forward = /*@__PURE__*/ new Vector3();
const _sphere = /*@__PURE__*/ new Sphere();
const _faces = [];
const _facing = [ 0, 0, 0, 0, 0, 0 ];

// Flat index tables for the frustum's 6 faces (near, left, right, top, bottom, far) and 12 edges.
const _faceCorners = [
	3, 2, 0, 7, 6, 2, 0, 4, 5,
	2, 6, 4, 5, 7, 3, 4, 6, 7
];
const _adjacentFaces = [
	0, 2, 0, 4, 0, 1, 0, 3,
	2, 3, 4, 2, 1, 4, 3, 1,
	2, 5, 4, 5, 1, 5, 3, 5
];
const _edgeCorners = [
	0, 1, 1, 3, 3, 2, 2, 0,
	0, 4, 1, 5, 3, 7, 2, 6,
	4, 5, 5, 7, 7, 6, 6, 4
];

function _setCorners( distance, first, tanX, tanY, skewX, skewY ) {

	const x = tanX * distance;
	const y = tanY * distance;
	const corner = _corners[ first ];

	// Where the right and top faces meet, then the other three corners of the face.
	corner.copy( _origin ).addScaledVector( _forward, distance )
		.addScaledVector( _right, x * ( 1 + skewX ) ).addScaledVector( _up, y * ( 1 + skewY ) );

	_corners[ first + 1 ].copy( corner ).addScaledVector( _up, - 2 * y );
	_corners[ first + 2 ].copy( corner ).addScaledVector( _right, - 2 * x );
	_corners[ first + 3 ].copy( _corners[ first + 1 ] ).addScaledVector( _right, - 2 * x );

}

function _addPlane( planes, p, q, r, inside ) {

	_normal.copy( q ).sub( p ).cross( _ac.copy( r ).sub( p ) );

	if ( _normal.lengthSq() < 1e-12 ) return;

	_normal.normalize();

	let d = - _normal.dot( p );

	if ( _normal.dot( inside ) + d < 0 ) {

		_normal.negate();
		d = - d;

	}

	planes.push( _normal.x, _normal.y, _normal.z, d );

}

/**
 * The region an object has to be in to be able to cast a shadow into what a camera sees.
 *
 * It is the camera's frustum swept toward a directional light: the faces of the frustum's box that look away
 * from (or parallel to) the light, and a plane through each silhouette edge containing that edge and the
 * light's direction. The volume is open toward the light, so no assumption about caster height is needed.
 *
 * This is Unreal Engine's shadow caster culling (`ComputeShadowCullingVolume`).
 */
class ShadowCasterVolume {

	/**
	 * Constructs a new caster volume.
	 */
	constructor() {

		/**
		 * The bounding planes as a flat list of `normal.x, normal.y, normal.z, distance`, with the normals
		 * pointing inward. Empty until `setFromCamera` succeeds.
		 *
		 * @type {Array<number>}
		 */
		this.planes = [];

	}

	/**
	 * Builds the volume of a perspective camera for light travelling along `lightDirection`.
	 *
	 * @param {Camera} camera - The camera that looks at the scene. Only perspective cameras are supported.
	 * @param {Vector3} lightDirection - The direction the light travels in, from the light into the scene.
	 * @return {boolean} Whether the volume could be built. If not, it is empty and intersects nothing.
	 */
	setFromCamera( camera, lightDirection ) {

		const planes = this.planes;

		planes.length = 0;

		if ( camera.isPerspectiveCamera !== true || lightDirection.lengthSq() < 1e-12 ) return false;

		camera.updateMatrixWorld();

		const matrixWorld = camera.matrixWorld.elements;
		const projection = camera.projectionMatrix.elements;

		_right.set( matrixWorld[ 0 ], matrixWorld[ 1 ], matrixWorld[ 2 ] );
		_up.set( matrixWorld[ 4 ], matrixWorld[ 5 ], matrixWorld[ 6 ] );
		_forward.set( - matrixWorld[ 8 ], - matrixWorld[ 9 ], - matrixWorld[ 10 ] );
		_origin.set( matrixWorld[ 12 ], matrixWorld[ 13 ], matrixWorld[ 14 ] );

		const tanX = 1 / projection[ 0 ];
		const tanY = 1 / projection[ 5 ];
		const skewX = projection[ 8 ];
		const skewY = projection[ 9 ];

		const near = camera.near;
		const far = camera.far;

		if ( ! ( far > near ) || ! ( tanX > 0 ) || ! ( tanY > 0 ) ) return false;

		_setCorners( near, 0, tanX, tanY, skewX, skewY );
		_setCorners( far, 4, tanX, tanY, skewX, skewY );

		_centre.copy( _corners[ 0 ] ).add( _corners[ 7 ] ).multiplyScalar( 0.5 );

		_faces.length = 0;

		for ( let i = 0; i < 18; i += 3 ) {

			_addPlane( _faces, _corners[ _faceCorners[ i ] ], _corners[ _faceCorners[ i + 1 ] ], _corners[ _faceCorners[ i + 2 ] ], _centre );

		}

		for ( let i = 0; i < 6; i ++ ) {

			const o = i * 4;
			const f = _faces[ o ] * lightDirection.x + _faces[ o + 1 ] * lightDirection.y + _faces[ o + 2 ] * lightDirection.z;

			_facing[ i ] = Math.abs( f ) < 1e-12 ? 0 : f;

			if ( _facing[ i ] <= 0 ) {

				planes.push( _faces[ o ], _faces[ o + 1 ], _faces[ o + 2 ], _faces[ o + 3 ] );

			}

		}

		for ( let i = 0; i < 24; i += 2 ) {

			if ( _facing[ _adjacentFaces[ i ] ] * _facing[ _adjacentFaces[ i + 1 ] ] >= 0 ) continue;

			_a.copy( _corners[ _edgeCorners[ i ] ] );
			_b.copy( _corners[ _edgeCorners[ i + 1 ] ] );
			_c.copy( _a ).addScaledVector( lightDirection, _a.distanceTo( _b ) );

			_addPlane( planes, _a, _b, _c, _centre );

		}

		return true;

	}

	/**
	 * Returns `true` if the given sphere lies at least partly inside the volume.
	 *
	 * @param {Sphere} sphere - The sphere to test.
	 * @return {boolean} Whether the sphere intersects the volume.
	 */
	intersectsSphere( sphere ) {

		const planes = this.planes;

		if ( planes.length === 0 ) return false;

		const centre = sphere.center;
		const cx = centre.x;
		const cy = centre.y;
		const cz = centre.z;
		const margin = - sphere.radius;

		for ( let i = 0, l = planes.length; i < l; i += 4 ) {

			if ( planes[ i ] * cx + planes[ i + 1 ] * cy + planes[ i + 2 ] * cz + planes[ i + 3 ] < margin ) return false;

		}

		return true;

	}

	/**
	 * Returns `true` if the given object's bounding sphere lies at least partly inside the volume. Objects with
	 * `frustumCulled` set to `false` are always inside, as they are for the camera's frustum.
	 *
	 * @param {Object3D} object - The object to test.
	 * @return {boolean} Whether the object intersects the volume.
	 */
	intersectsObject( object ) {

		if ( object.frustumCulled === false ) return true;

		if ( object.boundingSphere !== undefined ) {

			if ( object.boundingSphere === null ) object.computeBoundingSphere();

			_sphere.copy( object.boundingSphere ).applyMatrix4( object.matrixWorld );

		} else {

			const geometry = object.geometry;

			if ( geometry === undefined ) return true;

			if ( geometry.boundingSphere === null ) geometry.computeBoundingSphere();

			_sphere.copy( geometry.boundingSphere ).applyMatrix4( object.matrixWorld );

		}

		return this.intersectsSphere( _sphere );

	}

}

export { ShadowCasterVolume };
