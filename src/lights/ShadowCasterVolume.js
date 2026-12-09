import { Vector3 } from '../math/Vector3.js';
import { Sphere } from '../math/Sphere.js';

const _corners = /*@__PURE__*/ Array.from( { length: 8 }, () => new Vector3() );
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

// The two faces of the frustum's box that meet along each of its twelve edges, and the two corners they share.
// Faces and corners are numbered as in `_setFaces` and `setFromCamera`.
const _adjacentFaces = [
	[ 0, 2 ], [ 0, 4 ], [ 0, 1 ], [ 0, 3 ],
	[ 2, 3 ], [ 4, 2 ], [ 1, 4 ], [ 3, 1 ],
	[ 2, 5 ], [ 4, 5 ], [ 1, 5 ], [ 3, 5 ],
];
const _edgeCorners = [
	[ 0, 1 ], [ 1, 3 ], [ 3, 2 ], [ 2, 0 ],
	[ 0, 4 ], [ 1, 5 ], [ 3, 7 ], [ 2, 6 ],
	[ 4, 5 ], [ 5, 7 ], [ 7, 6 ], [ 6, 4 ],
];
// Three corners of each face, in the order the edge table expects: near, left, right, top, bottom, far.
const _faceCorners = [
	[ 3, 2, 0 ], [ 7, 6, 2 ], [ 0, 4, 5 ],
	[ 2, 6, 4 ], [ 5, 7, 3 ], [ 4, 6, 7 ],
];

/**
 * Adds to `planes` the plane through three points, facing away from `inside`.
 *
 * @private
 * @param {Array<number>} planes - The flat list of planes to add to.
 * @param {Vector3} p - The first point.
 * @param {Vector3} q - The second point.
 * @param {Vector3} r - The third point.
 * @param {Vector3} inside - A point inside the volume.
 */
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
 * from the light, and a plane through each edge where the box turns away from the light, containing that edge
 * and the light's direction. Anything inside it can cast a shadow into the frustum, and nothing else can. The
 * volume does not end toward the light, so no assumption about the height of the casters or the ground is needed.
 *
 * Shadow maps use it to skip the casters whose shadows cannot reach the view. This is Unreal Engine's shadow
 * caster culling (`ComputeShadowCullingVolume`).
 */
class ShadowCasterVolume {

	/**
	 * Constructs a new caster volume.
	 */
	constructor() {

		/**
		 * The bounding planes as a flat list of `normal.x, normal.y, normal.z, distance`, with the normals
		 * pointing outward. Empty until `setFromCamera` succeeds.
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

		// Half-width and half-height of the frustum per unit of distance along the view axis, and the skew of
		// an off-center projection.
		const tanX = 1 / projection[ 0 ];
		const tanY = 1 / projection[ 5 ];
		const skewX = projection[ 8 ];
		const skewY = projection[ 9 ];

		const near = camera.near;
		const far = camera.far;

		if ( ! ( far > near ) || ! ( tanX > 0 ) || ! ( tanY > 0 ) ) return false;

		const setCorners = ( distance, first ) => {

			const x = tanX * distance;
			const y = tanY * distance;
			const corner = _corners[ first ];

			// Where the right and top faces meet, then the other three corners of the face.
			corner.copy( camera.position ).addScaledVector( _forward, distance )
				.addScaledVector( _right, x * ( 1 - skewX ) ).addScaledVector( _up, y * ( 1 - skewY ) );

			_corners[ first + 1 ].copy( corner ).addScaledVector( _up, - 2 * y );
			_corners[ first + 2 ].copy( corner ).addScaledVector( _right, - 2 * x );
			_corners[ first + 3 ].copy( _corners[ first + 1 ] ).addScaledVector( _right, - 2 * x );

		};

		setCorners( near, 0 );
		setCorners( far, 4 );

		_centre.copy( _corners[ 0 ] ).add( _corners[ 7 ] ).multiplyScalar( 0.5 );

		// The six faces of the box, and how much each one looks along the light.
		const faces = [];

		for ( const [ x, y, z ] of _faceCorners ) {

			_addPlane( faces, _corners[ x ], _corners[ y ], _corners[ z ], _centre );

		}

		const facing = [];

		for ( let i = 0; i < 6; i ++ ) {

			facing.push( faces[ i * 4 ] * lightDirection.x + faces[ i * 4 + 1 ] * lightDirection.y + faces[ i * 4 + 2 ] * lightDirection.z );

		}

		// The faces that look away from the light bound the volume on the far side of the box.
		for ( let i = 0; i < 6; i ++ ) {

			if ( facing[ i ] < 0 ) {

				planes.push( faces[ i * 4 ], faces[ i * 4 + 1 ], faces[ i * 4 + 2 ], faces[ i * 4 + 3 ] );

			}

		}

		// Where two neighbouring faces turn away from each other with regard to the light, their shared edge is
		// on the silhouette of the box: a plane through the edge and the light's direction completes the volume.
		for ( let i = 0; i < 12; i ++ ) {

			const [ faceA, faceB ] = _adjacentFaces[ i ];

			if ( facing[ faceA ] * facing[ faceB ] >= 0 ) continue;

			const [ start, end ] = _edgeCorners[ i ];

			_a.copy( _corners[ start ] );
			_b.copy( _corners[ end ] );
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

		const { planes } = this;

		if ( planes.length === 0 ) return false;

		const centre = sphere.center;
		const margin = - sphere.radius;

		for ( let i = 0; i < planes.length; i += 4 ) {

			if ( planes[ i ] * centre.x + planes[ i + 1 ] * centre.y + planes[ i + 2 ] * centre.z + planes[ i + 3 ] < margin ) return false;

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

		const geometry = object.geometry;

		if ( object.boundingSphere !== undefined ) {

			if ( object.boundingSphere === null ) object.computeBoundingSphere();

			_sphere.copy( object.boundingSphere ).applyMatrix4( object.matrixWorld );

		} else {

			if ( geometry.boundingSphere === null ) geometry.computeBoundingSphere();

			_sphere.copy( geometry.boundingSphere ).applyMatrix4( object.matrixWorld );

		}

		return this.intersectsSphere( _sphere );

	}

}

export { ShadowCasterVolume };
