import { MeshPhysicalNodeMaterial } from 'three/webgpu';
import {
	Fn, normalLocal, normalView, positionGeometry, positionLocal,
	positionView, faceDirection, mx_noise_float, mx_noise_vec3, mx_worley_noise_vec2
} from 'three/tsl';

const regions = new Map( [
	[ 'Chameleon skin, granular scales, green with yellow and blue-green bands', { spacing: 0.0011, relief: 0.00009 } ],
	[ 'Chameleon legs and toes, granular scales', { spacing: 0.0007, relief: 0.000055 } ],
	[ 'Chameleon turret eyelids', { spacing: 0.0006, relief: 0.00004 } ],
	[ 'Crest tubercles', { spacing: 0.0008, relief: 0.00004 } ]
] );

const reliefNormal = Fn( ( [ height ] ) => {

	// Surface-gradient bump mapping keeps height in scene units and avoids UV seams.
	const dx = positionView.dFdx();
	const dy = positionView.dFdy();
	const r1 = dy.cross( normalView );
	const r2 = normalView.cross( dx );
	const determinant = dx.dot( r1 ).mul( faceDirection );
	const gradient = r1.mul( height.dFdx() ).add( r2.mul( height.dFdy() ) );
	return normalView.mul( determinant.abs() ).sub( gradient.mul( determinant.sign() ) ).normalize();

} );

export function addSkinDetail( model, unitsPerMeter ) {

	const materials = new Map();
	model.traverse( ( object ) => {

		if ( ! object.isMesh ) return;
		const enhance = ( original ) => {

			const region = regions.get( original.name );
			if ( ! region ) return original;
			if ( materials.has( original ) ) return materials.get( original );

			const material = new MeshPhysicalNodeMaterial().copy( original );
			const relief = Fn( () => {

				const p = positionGeometry;
				const variation = mx_noise_float( p.mul( 85 ) );
				const warped = p.div( region.spacing ).add( mx_noise_vec3( p.mul( 110 ) ).mul( 0.32 ) );
				const cells = mx_worley_noise_vec2( warped, 0.9 );
				const rounded = cells.x.div( cells.y.max( 0.00001 ) ).oneMinus().clamp().pow( 1.6 );
				const footprint = warped.dFdx().length().max( warped.dFdy().length() );
				const resolved = footprint.smoothstep( 0.4, 1.4 ).oneMinus();
				return rounded.mul( variation.mul( 0.3 ).add( 1 ) ).mul( region.relief * unitsPerMeter ).mul( resolved );

			} )();
			material.normalNode = reliefNormal( relief );
			material.roughnessNode = mx_noise_float( positionGeometry.mul( 110 ), 0.055, 0.67 );
			// A gentler, longer-wavelength displacement also breaks the smooth silhouette.
			const displacement = mx_noise_float( positionGeometry.mul( 230 ), region.relief * 0.7 );
			material.positionNode = positionLocal.add( normalLocal.mul( displacement ) );
			material.specularIntensity = Math.min( material.specularIntensity, 0.6 );
			materials.set( original, material );
			return material;

		};

		object.material = Array.isArray( object.material )
			? object.material.map( enhance )
			: enhance( object.material );

	} );

}
