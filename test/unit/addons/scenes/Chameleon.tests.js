import * as THREE from 'three';
import { mergeGeometries, interleaveAttributes } from '../../../../examples/jsm/utils/BufferGeometryUtils.js';
import { prepareCoin } from '../../../../examples/jsm/scenes/chameleon/Coin.js';
import { createEyeTracking } from '../../../../examples/jsm/scenes/chameleon/Eyes.js';
import { createMiniatureShow } from '../../../../examples/jsm/scenes/chameleon/Miniatures.js';

function near( assert, actual, expected, tolerance, message ) {

	assert.ok( Math.abs( actual - expected ) < tolerance, `${message}: ${actual} ~= ${expected}` );

}

function eyeFixture( interleaved = false ) {

	const parent = new THREE.Group();
	parent.position.set( 0.4, - 0.5, 0.2 );
	parent.rotation.y = 0.3;
	parent.scale.setScalar( 12 );
	const pair = ( radius, offset ) => {

		const halves = [ - 1, 1 ].map( ( side ) => {

			const geometry = new THREE.SphereGeometry( radius, 14, 8 );
			geometry.rotateX( - side * Math.PI / 2 );
			geometry.translate( 0, 0, side * offset );
			return geometry;

		} );
		const geometry = mergeGeometries( halves );
		if ( interleaved ) {

			const names = Object.keys( geometry.attributes );
			const attributes = interleaveAttributes( names.map( ( name ) => geometry.getAttribute( name ) ) );
			names.forEach( ( name, index ) => geometry.setAttribute( name, attributes[ index ] ) );

		}

		const mesh = new THREE.Mesh( geometry, new THREE.MeshStandardMaterial() );
		parent.add( mesh );
		return mesh;

	};

	return { parent, pupils: pair( 0.003, 0.027 ), lids: pair( 0.01, 0.02 ) };

}

function ringCenter( show, ring ) {

	const positions = show.rope.geometry.getAttribute( 'position' );
	const result = new THREE.Vector3();
	const point = new THREE.Vector3();
	for ( let side = 0; side < show.ropeSides; side ++ ) {

		result.add( point.fromBufferAttribute( positions, ring * show.ropeSides + side ) );

	}

	return result.divideScalar( show.ropeSides );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Scenes', () => {

		QUnit.module( 'Chameleon', () => {

			QUnit.test( 'coin normalization preserves shape and rests on its local ground', ( assert ) => {

				for ( const unitsPerMeter of [ 1, 12.01 ] ) {

					const geometry = new THREE.CylinderGeometry( 12.9, 12.9, 5.6, 32 );
					geometry.rotateX( Math.PI / 2 );
					const model = new THREE.Mesh( geometry, new THREE.MeshStandardMaterial() );
					model.position.set( 20, - 8, 2 );
					const coin = prepareCoin( model, unitsPerMeter );
					const bounds = new THREE.Box3().setFromObject( coin );
					const size = bounds.getSize( new THREE.Vector3() );
					const center = bounds.getCenter( new THREE.Vector3() );
					near( assert, size.x / unitsPerMeter, 0.025, 1e-8, 'Catalogued 25 mm diameter' );
					near( assert, size.y / size.x, 5.6 / 25.8, 1e-7, 'Scan thickness ratio is preserved' );
					near( assert, bounds.min.y, 0, 1e-8, 'Bottom rests on the surface' );
					near( assert, Math.hypot( center.x, center.z ), 0, 1e-8, 'Centered without changing its shape' );

				}

			} );

			QUnit.test( 'invalid scale and empty geometry fail explicitly', ( assert ) => {

				assert.throws( () => prepareCoin( new THREE.Group(), 12 ), /no measurable diameter/ );
				assert.throws( () => prepareCoin( new THREE.Group(), 0 ), /scale must be positive/ );
				assert.throws( () => createMiniatureShow( NaN, () => 0 ), /scale must be positive/ );
				assert.throws( () => createMiniatureShow( 12, () => NaN ), /No coin surface/ );

			} );

			QUnit.test( 'all performers retain a 1.2 mm rest height on uneven terrain', ( assert ) => {

				for ( const units of [ 1, 12.01 ] ) {

					const surface = ( x ) => 0.004 * units + x * 0.03;
					const show = createMiniatureShow( units, surface );
					assert.strictEqual( show.actors.length, 3, 'One frog, rabbit and fox' );
					for ( const actor of show.actors ) {

						actor.head.rotation.z = 0;
						const bounds = new THREE.Box3().setFromObject( actor.root, true );
						near( assert, bounds.getSize( new THREE.Vector3() ).y / units, 0.0012, 1e-8, `${actor.root.name} rest height` );
						near( assert, bounds.min.y, surface( actor.root.position.x ), 1e-8, `${actor.root.name} feet meet the coin` );

					}

				}

			} );

			QUnit.test( 'the rope stays in both hands throughout a cycle and parent transforms', ( assert ) => {

				const show = createMiniatureShow( 12, ( x ) => 0.04 + x * 0.025 );
				show.group.position.set( 1.5, - 1.2, 0.8 );
				show.group.rotation.set( 0.11, 0.3, - 0.04 );
				const lastRing = show.rope.geometry.attributes.position.count / show.ropeSides - 1;
				const position = show.rope.geometry.getAttribute( 'position' );
				const normal = show.rope.geometry.getAttribute( 'normal' );
				const indices = show.rope.geometry.index;
				const a = new THREE.Vector3();
				const b = new THREE.Vector3();
				const c = new THREE.Vector3();
				const outward = new THREE.Vector3();
				for ( let step = 0; step <= 12; step ++ ) {

					show.update( step / 12 * show.period );
					show.handles.forEach( ( hand, index ) => {

						const handPoint = hand.getWorldPosition( new THREE.Vector3() );
						const ropePoint = show.group.localToWorld( ringCenter( show, index === 0 ? 0 : lastRing ) );
						near( assert, ropePoint.distanceTo( handPoint ), 0, 1e-7, `Hand ${index}, phase ${step}` );

					} );
					let minimumAlignment = Infinity;
					for ( let i = 0; i < indices.count; i += 3 ) {

						a.fromBufferAttribute( position, indices.getX( i ) );
						b.fromBufferAttribute( position, indices.getX( i + 1 ) ).sub( a );
						c.fromBufferAttribute( position, indices.getX( i + 2 ) ).sub( a );
						outward.fromBufferAttribute( normal, indices.getX( i ) );
						minimumAlignment = Math.min( minimumAlignment, b.cross( c ).dot( outward ) );

					}

					assert.ok( minimumAlignment > 0, `Rope faces agree with outward normals at phase ${step}` );

				}

			} );

			QUnit.test( 'the rabbit clears the low rope pass and lands once per revolution', ( assert ) => {

				const show = createMiniatureShow( 12, () => 0.04 );
				const rabbit = show.actors[ 1 ];
				const middleRing = ( show.rope.geometry.attributes.position.count / show.ropeSides - 1 ) / 2;
				const rest = new THREE.Box3().setFromObject( rabbit.root, true );
				assert.ok( ringCenter( show, middleRing ).y > rest.max.y, 'Overhead rope clears the ears' );
				show.update( show.period / 2 );
				const jumping = new THREE.Box3().setFromObject( rabbit.root, true );
				const lowRope = ringCenter( show, middleRing ).y;
				assert.ok( lowRope > rabbit.ground, 'The low pass stays above the coin' );
				assert.ok( jumping.min.y > lowRope + 0.000013 * 12, 'Feet clear the rope at its low pass' );
				near( assert, ( jumping.min.y - rabbit.ground ) / 12, 0.00038, 1e-8, 'Jump is 0.38 mm high' );
				show.update( show.period );
				near( assert, rabbit.root.position.y, rabbit.ground, 1e-8, 'Lands at the end of the cycle' );

			} );

			QUnit.test( 'splitting separate and interleaved eyes preserves triangles, placement and attributes', ( assert ) => {

				for ( const interleaved of [ false, true ] ) {

					const { parent, pupils, lids } = eyeFixture( interleaved );
					const before = new THREE.Box3().setFromObject( parent );
					const indexCount = pupils.geometry.index.count + lids.geometry.index.count;
					const tracking = createEyeTracking( pupils, lids );
					const after = new THREE.Box3().setFromObject( parent );
					let remaining = 0;
					parent.traverse( ( mesh ) => {

						if ( mesh.isMesh ) remaining += mesh.geometry.index.count;

					} );
					assert.strictEqual( remaining, indexCount, 'No missing or duplicated triangles' );
					assert.strictEqual( tracking.eyes.length, 2, 'Independent left and right turrets' );
					near( assert, before.min.distanceTo( after.min ), 0, 1e-7, 'Minimum extent preserved' );
					near( assert, before.max.distanceTo( after.max ), 0, 1e-7, 'Maximum extent preserved' );
					assert.strictEqual( pupils.parent, null, 'Original combined pupil mesh is no longer picked' );
					assert.strictEqual( lids.parent, null, 'Original combined eyelid mesh is no longer picked' );
					for ( const eye of tracking.eyes ) {

						near( assert, eye.forward.length(), 1, 1e-7, 'UVs and normals still identify the pupil direction' );

					}

				}

			} );

			QUnit.test( 'gaze eases toward the camera, remains bounded and respects reduced motion', ( assert ) => {

				const { pupils, lids } = eyeFixture();
				const tracking = createEyeTracking( pupils, lids );
				const camera = new THREE.PerspectiveCamera();
				camera.position.set( 3, 2, 5 );
				const identity = new THREE.Quaternion();
				tracking.update( camera, 0.05, false );
				for ( const eye of tracking.eyes ) {

					const angle = eye.group.quaternion.angleTo( identity );
					assert.ok( angle > 0 && angle < eye.target.angleTo( identity ), 'Starts following without snapping' );

				}

				for ( let frame = 0; frame < 600; frame ++ ) tracking.update( camera, 1 / 60, false );
				for ( const eye of tracking.eyes ) {

					near( assert, eye.group.quaternion.angleTo( eye.target ), 0, 1e-5, 'Settles on its bounded target' );

				}

				camera.position.set( - 3, - 1, - 5 );
				for ( let frame = 0; frame < 120; frame ++ ) {

					tracking.update( camera, 1 / 60, false );
					assert.ok( tracking.eyes.every( ( eye ) => eye.group.quaternion.angleTo( identity ) <= THREE.MathUtils.degToRad( 32 ) + 1e-8 ), 'Both eyes stay inside the safe mesh-rotation limit' );

				}

				tracking.update( camera, 1 / 60, true );
				for ( const eye of tracking.eyes ) near( assert, eye.group.quaternion.angleTo( eye.target ), 0, 1e-7, 'Reduced motion has no lingering gaze animation' );

			} );

			QUnit.test( 'a parented camera produces the same gaze as its world-space equivalent', ( assert ) => {

				const nested = eyeFixture();
				const flat = eyeFixture();
				const nestedTracking = createEyeTracking( nested.pupils, nested.lids );
				const flatTracking = createEyeTracking( flat.pupils, flat.lids );
				const cameraParent = new THREE.Group();
				cameraParent.position.set( 3, 1, 2 );
				cameraParent.rotation.y = 0.5;
				const camera = new THREE.PerspectiveCamera();
				camera.position.set( 2, 3, 4 );
				cameraParent.add( camera );
				const worldCamera = new THREE.PerspectiveCamera();
				camera.getWorldPosition( worldCamera.position );
				nestedTracking.update( camera, 1 / 60, true );
				flatTracking.update( worldCamera, 1 / 60, true );
				nestedTracking.eyes.forEach( ( eye, index ) => {

					near( assert, eye.group.quaternion.angleTo( flatTracking.eyes[ index ].group.quaternion ), 0, 1e-7, 'Camera parent transform is respected' );

				} );

			} );

		} );

	} );

} );
