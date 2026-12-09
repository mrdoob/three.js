import { ShadowCasterVolume } from '../../../../src/lights/ShadowCasterVolume.js';

import { LightShadow } from '../../../../src/lights/LightShadow.js';
import { OrthographicCamera } from '../../../../src/cameras/OrthographicCamera.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Sphere } from '../../../../src/math/Sphere.js';
import { Vector3 } from '../../../../src/math/Vector3.js';

export default QUnit.module( 'Lights', () => {

	QUnit.module( 'ShadowCasterVolume', () => {

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.ok( volume.planes !== undefined, 'planes defined' );
			assert.deepEqual( volume.planes, [], 'starts empty' );

		} );

		// setFromCamera: a camera above and behind the origin, looking at it, lit from the upper right behind it.
		const camera = new PerspectiveCamera( 60, 1.5, 0.5, 100 );
		camera.position.set( 0, 10, 20 );
		camera.lookAt( 0, 0, 0 );
		camera.updateMatrixWorld();

		const lightDirection = new Vector3( - 0.8, - 0.45, - 0.4 ).normalize();
		const view = camera.getWorldDirection( new Vector3() );

		// A caster of radius 0.5, `distance` in front of the camera, offset from the middle of the view.
		const casterAt = ( distance, offset = new Vector3() ) => {

			return new Sphere( camera.position.clone().addScaledVector( view, distance ).add( offset ), 0.5 );

		};

		// From here, a shadow falls straight into the middle of the view: 50 units toward the light.
		const upwind = new Vector3( 40, 22.5, 20 );

		QUnit.test( 'contains the camera frustum', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.ok( volume.setFromCamera( camera, lightDirection ), 'built' );

			for ( const x of [ - 1, 1 ] ) {

				for ( const y of [ - 1, 1 ] ) {

					for ( const z of [ - 1, 1 ] ) {

						assert.ok( volume.intersectsSphere( new Sphere( new Vector3( x, y, z ).unproject( camera ), 0.01 ) ), `corner ${x},${y},${z}` );

					}

				}

			}

		} );

		QUnit.test( 'casters whose shadow cannot reach the view are outside', ( assert ) => {

			const volume = new ShadowCasterVolume();
			volume.setFromCamera( camera, lightDirection );

			assert.ok( volume.intersectsSphere( casterAt( 10 ) ), 'in view' );
			assert.ok( volume.intersectsSphere( casterAt( 10, upwind ) ), 'out of view, toward the light' );
			assert.notOk( volume.intersectsSphere( casterAt( 10, upwind.clone().negate() ) ), 'out of view, away from the light' );
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( 0, - 200, 0 ), 0.5 ) ), 'far below the view' );

		} );

		QUnit.test( 'does not end toward the light', ( assert ) => {

			const volume = new ShadowCasterVolume();
			volume.setFromCamera( camera, lightDirection );

			assert.ok( volume.intersectsSphere( new Sphere( upwind.clone().multiplyScalar( 8 ), 5 ) ), '400 units upwind' );

		} );

		QUnit.test( 'intersectsObject keeps objects that are not frustum culled', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.ok( volume.intersectsObject( { frustumCulled: false } ), 'an empty volume still contains them' );

		} );

		QUnit.test( 'unsupported cameras leave the volume empty', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.notOk( volume.setFromCamera( new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 ), lightDirection ), 'orthographic' );
			assert.deepEqual( volume.planes, [], 'empty' );
			assert.notOk( volume.intersectsSphere( casterAt( 10 ) ), 'intersects nothing' );

		} );

		QUnit.test( 'LightShadow#cullToCamera', ( assert ) => {

			const shadow = new LightShadow( new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 ) );

			assert.strictEqual( shadow.cullToCamera, false, 'defaults to false' );

			shadow.cullToCamera = true;

			assert.strictEqual( shadow.clone().cullToCamera, true, 'copied' );

		} );

	} );

} );
