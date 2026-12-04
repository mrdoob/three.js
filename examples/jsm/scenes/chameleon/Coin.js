import * as THREE from 'three';
import { GLTFLoader } from '../../loaders/GLTFLoader.js';
import { DRACOLoader } from '../../loaders/DRACOLoader.js';
import { createMiniatureShow } from './Miniatures.js';

export function prepareCoin( model, unitsPerMeter ) {

	if ( ! Number.isFinite( unitsPerMeter ) || unitsPerMeter <= 0 ) throw new Error( 'The coin scale must be positive' );
	const coin = new THREE.Group();
	coin.name = 'Lost silver tetradrachm / 25 mm';
	model.rotation.x = - Math.PI / 2;
	const bounds = new THREE.Box3().setFromObject( model );
	const size = bounds.getSize( new THREE.Vector3() );
	const diameter = Math.max( size.x, size.z );
	if ( ! Number.isFinite( diameter ) || diameter <= 0 ) throw new Error( 'The coin model has no measurable diameter' );
	model.scale.multiplyScalar( 0.025 * unitsPerMeter / diameter );
	bounds.setFromObject( model );
	const center = bounds.getCenter( new THREE.Vector3() );
	model.position.sub( new THREE.Vector3( center.x, bounds.min.y, center.z ) );
	coin.add( model );
	coin.userData.focusDistance = 0.065 * unitsPerMeter;
	return coin;

}

export async function addCoinScene( scene, ground, unitsPerMeter, anisotropy ) {

	const decoderPath = new URL( '../../libs/draco/gltf/', import.meta.url ).href;
	const decoder = new DRACOLoader().setDecoderPath( decoderPath ).setWorkerLimit( 1 );
	const loader = new GLTFLoader().setDRACOLoader( decoder );
	let gltf;
	try {

		gltf = await loader.loadAsync( new URL( '../../../models/gltf/Tetradrachm/tetradrachm.glb', import.meta.url ).href );

	} finally {

		decoder.dispose();

	}

	const model = gltf.scene;
	let triangles = 0;
	model.traverse( ( mesh ) => {

		if ( ! mesh.isMesh ) return;
		mesh.castShadow = mesh.receiveShadow = true;
		triangles += ( mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count ) / 3;
		for ( const material of Array.isArray( mesh.material ) ? mesh.material : [ mesh.material ] ) {

			if ( material.map ) material.map.anisotropy = anisotropy;

		}

	} );
	const group = prepareCoin( model, unitsPerMeter );
	scene.updateMatrixWorld( true );
	const raycaster = new THREE.Raycaster( new THREE.Vector3( 1.55, 2, 1.45 ), new THREE.Vector3( 0, - 1, 0 ) );
	const groundHit = raycaster.intersectObject( ground )[ 0 ];
	if ( ! groundHit ) throw new Error( 'No ground surface was found for the lost coin' );
	const groundNormal = groundHit.face.normal.clone().applyNormalMatrix( new THREE.Matrix3().getNormalMatrix( ground.matrixWorld ) );
	group.position.copy( groundHit.point );
	group.quaternion.setFromUnitVectors( new THREE.Vector3( 0, 1, 0 ), groundNormal );
	scene.add( group );
	group.updateWorldMatrix( true, true );
	const origin = new THREE.Vector3();
	const down = new THREE.Vector3( 0, - 1, 0 ).applyQuaternion( group.quaternion );
	const localHit = new THREE.Vector3();
	const surfaceAt = ( x, z ) => {

		group.localToWorld( origin.set( x, 0.02 * unitsPerMeter, z ) );
		raycaster.set( origin, down );
		const hit = raycaster.intersectObject( model, true )[ 0 ];
		if ( ! hit ) throw new Error( 'The miniature stage extends beyond the coin surface' );
		return group.worldToLocal( localHit.copy( hit.point ) ).y;

	};

	// Find a relatively level patch on the scan, retaining the coin's actual relief.
	let patch;
	for ( const x of [ - 0.004, 0, 0.004 ] ) {

		for ( const z of [ - 0.006, - 0.002, 0.002, 0.006 ] ) {

			const heights = [ - 0.00165, 0, 0.00165 ].map( ( offset ) => surfaceAt( ( x + offset ) * unitsPerMeter, z * unitsPerMeter ) );
			const unevenness = Math.max( ...heights ) - Math.min( ...heights );
			if ( ! patch || unevenness < patch.unevenness ) patch = { x: x * unitsPerMeter, z: z * unitsPerMeter, unevenness };

		}

	}

	const show = createMiniatureShow( unitsPerMeter, ( x, z ) => surfaceAt( x + patch.x, z + patch.z ) );
	show.group.position.set( patch.x, 0, patch.z );
	show.group.userData.focusDistance = 0.009 * unitsPerMeter;
	group.add( show.group );
	group.updateWorldMatrix( true, true );
	show.update( 0 );
	return {
		group, show, triangles,
		focusPoint: show.group.localToWorld( show.focus.clone() ),
		cameraOffset: new THREE.Vector3( 0.0025, 0.0045, 0.008 ).multiplyScalar( unitsPerMeter ).applyQuaternion( group.quaternion )
	};

}
