import { ShadowCasterVolume } from '../../../../src/lights/ShadowCasterVolume.js';

import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { DirectionalLight } from '../../../../src/lights/DirectionalLight.js';
import { Group } from '../../../../src/objects/Group.js';
import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { LightShadow } from '../../../../src/lights/LightShadow.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { OrthographicCamera } from '../../../../src/cameras/OrthographicCamera.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { PointLight } from '../../../../src/lights/PointLight.js';
import { Sphere } from '../../../../src/math/Sphere.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import ShadowBaseNode from '../../../../src/nodes/lighting/ShadowBaseNode.js';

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

		QUnit.test( 'parented camera uses world transform', ( assert ) => {

			const rig = new Group();
			rig.position.set( 120, 30, - 80 );
			rig.rotation.y = Math.PI / 4;
			rig.scale.setScalar( 2 );

			const childCamera = new PerspectiveCamera( 50, 1.5, 1, 50 );
			childCamera.position.set( 0, 5, 10 );
			childCamera.lookAt( 0, 0, 0 );
			rig.add( childCamera );
			rig.updateMatrixWorld( true );

			const volume = new ShadowCasterVolume();

			assert.ok( volume.setFromCamera( childCamera, lightDirection ), 'built for parented camera' );

			for ( const x of [ - 1, 1 ] ) {

				for ( const y of [ - 1, 1 ] ) {

					for ( const z of [ - 1, 1 ] ) {

						assert.ok( volume.intersectsSphere( new Sphere( new Vector3( x, y, z ).unproject( childCamera ), 0.05 ) ), `parented corner ${x},${y},${z}` );

					}

				}

			}

			// A caster near the world origin (where the local camera position would be) is far outside.
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( 0, 0, 0 ), 1 ) ), 'world origin is outside' );

		} );

		QUnit.test( 'off-center projection (setViewOffset)', ( assert ) => {

			const offsetCamera = new PerspectiveCamera( 60, 1.5, 1, 100 );
			offsetCamera.position.set( 0, 0, 0 );
			offsetCamera.lookAt( 0, 0, - 1 );
			// Right half of the view only.
			offsetCamera.setViewOffset( 1000, 1000, 500, 0, 500, 1000 );
			offsetCamera.updateMatrixWorld();

			const volume = new ShadowCasterVolume();
			const sunDown = new Vector3( 0, - 1, 0 );

			assert.ok( volume.setFromCamera( offsetCamera, sunDown ), 'built for off-center camera' );

			for ( const x of [ - 1, 1 ] ) {

				for ( const y of [ - 1, 1 ] ) {

					for ( const z of [ - 1, 1 ] ) {

						assert.ok( volume.intersectsSphere( new Sphere( new Vector3( x, y, z ).unproject( offsetCamera ), 0.01 ) ), `offset corner ${x},${y},${z}` );

					}

				}

			}

			// Point on the right side in front of the camera is inside; symmetric point on the left side is outside.
			assert.ok( volume.intersectsSphere( new Sphere( new Vector3( 10, 0, - 20 ), 0.5 ) ), 'right side inside' );
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( - 10, 0, - 20 ), 0.5 ) ), 'left side outside' );

		} );

		QUnit.test( 'light parallel to frustum faces (level camera, overhead sun)', ( assert ) => {

			const levelCamera = new PerspectiveCamera( 60, 1.5, 1, 50 );
			levelCamera.position.set( 0, 10, 0 );
			levelCamera.lookAt( 0, 10, - 10 );
			levelCamera.updateMatrixWorld();

			const volume = new ShadowCasterVolume();
			const overhead = new Vector3( 0, - 1, 0 );

			assert.ok( volume.setFromCamera( levelCamera, overhead ), 'built for overhead sun' );
			assert.ok( volume.planes.length >= 20, 'has at least 5 bounding planes' );

			// Directly above the view frustum can cast shadows down into view.
			assert.ok( volume.intersectsSphere( new Sphere( new Vector3( 0, 200, - 20 ), 0.5 ) ), 'above view kept' );
			// Behind the camera, beyond far plane, or far to the sides cannot cast shadows straight down into view.
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( 0, 50, 20 ), 0.5 ) ), 'behind camera culled' );
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( 0, 50, - 80 ), 0.5 ) ), 'beyond far plane culled' );
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( 100, 50, - 20 ), 0.5 ) ), 'far right culled' );
			assert.notOk( volume.intersectsSphere( new Sphere( new Vector3( - 100, 50, - 20 ), 0.5 ) ), 'far left culled' );

		} );

		QUnit.test( 'intersectsObject handles meshes, instanced meshes, and missing geometry', ( assert ) => {

			const volume = new ShadowCasterVolume();
			volume.setFromCamera( camera, lightDirection );

			const geometry = new BoxGeometry( 2, 2, 2 );
			const mesh = new Mesh( geometry );

			mesh.position.copy( casterAt( 10 ).center );
			mesh.updateMatrixWorld();
			assert.ok( volume.intersectsObject( mesh ), 'mesh in view' );

			mesh.position.copy( casterAt( 10, upwind ).center );
			mesh.updateMatrixWorld();
			assert.ok( volume.intersectsObject( mesh ), 'mesh upwind' );

			mesh.position.copy( casterAt( 10, upwind.clone().negate() ).center );
			mesh.updateMatrixWorld();
			assert.notOk( volume.intersectsObject( mesh ), 'mesh downwind' );

			const instanced = new InstancedMesh( geometry, null, 1 );
			instanced.setMatrixAt( 0, new Matrix4().makeTranslation( 0, - 200, 0 ) );
			instanced.updateMatrixWorld();
			assert.notOk( volume.intersectsObject( instanced ), 'instanced mesh boundingSphere culled' );

			assert.ok( volume.intersectsObject( { frustumCulled: true } ), 'object without geometry kept safely' );

		} );

		QUnit.test( 'intersectsObject keeps objects that are not frustum culled', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.ok( volume.intersectsObject( { frustumCulled: false } ), 'an empty volume still contains them' );

		} );

		QUnit.test( 'unsupported cameras and degenerate light leave the volume empty', ( assert ) => {

			const volume = new ShadowCasterVolume();

			assert.notOk( volume.setFromCamera( new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 ), lightDirection ), 'orthographic' );
			assert.deepEqual( volume.planes, [], 'empty after orthographic' );
			assert.notOk( volume.intersectsSphere( casterAt( 10 ) ), 'intersects nothing' );

			assert.notOk( volume.setFromCamera( camera, new Vector3( 0, 0, 0 ) ), 'zero light direction' );
			assert.deepEqual( volume.planes, [], 'empty after zero light direction' );

		} );

		QUnit.test( 'LightShadow#cullToCamera and ShadowBaseNode#setCasterVolume', ( assert ) => {

			const shadow = new LightShadow( new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 ) );

			assert.strictEqual( shadow.cullToCamera, false, 'defaults to false' );

			shadow.cullToCamera = true;

			assert.strictEqual( shadow.clone().cullToCamera, true, 'copied' );

			const dirLight = new DirectionalLight();
			dirLight.position.set( 40, 22.5, 20 );
			dirLight.updateMatrixWorld( true );
			dirLight.target.updateMatrixWorld( true );

			const shadowNode = new ShadowBaseNode( dirLight );
			const renderObjectFn = () => {};

			renderObjectFn.casterVolume = null;

			assert.notOk( shadowNode.setCasterVolume( renderObjectFn, camera ), 'disabled by default' );
			assert.strictEqual( renderObjectFn.casterVolume, null, 'casterVolume remains null when disabled' );

			dirLight.shadow.cullToCamera = true;
			assert.ok( shadowNode.setCasterVolume( renderObjectFn, camera ), 'enabled for directional light' );
			assert.ok( renderObjectFn.casterVolume !== null, 'casterVolume set when enabled' );

			const pointLight = new PointLight();
			pointLight.shadow.cullToCamera = true;
			const pointShadowNode = new ShadowBaseNode( pointLight );
			assert.notOk( pointShadowNode.setCasterVolume( renderObjectFn, camera ), 'ignored for point light' );
			assert.strictEqual( renderObjectFn.casterVolume, null, 'casterVolume reset to null' );

		} );

	} );

} );
