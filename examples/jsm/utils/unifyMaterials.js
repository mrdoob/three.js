const _features = [ 'anisotropy', 'clearcoat', 'diffuseRoughness', 'iridescence', 'retroreflectivity', 'sheen' ];

/**
 * Lets the given materials share shaders by setting {@link MeshStandardMaterial#dynamic} to the maps
 * and features that only some of them use. Materials of different types are unified separately.
 *
 * Call it again with all materials when new ones are added. Call it once per category to keep
 * expensive features out of the shaders of the other materials.
 *
 * ```js
 * const materials = new Set();
 *
 * scene.traverse( ( { material } ) => {
 *
 * 	if ( material ) [].concat( material ).forEach( entry => materials.add( entry ) );
 *
 * } );
 *
 * unifyMaterials( materials );
 * ```
 *
 * @three_import import { unifyMaterials } from 'three/addons/utils/unifyMaterials.js';
 *
 * @param {Iterable<Material>} materials - The materials to unify. Types without a `dynamic` property are ignored.
 */
function unifyMaterials( materials ) {

	const groups = new Map(); // type -> materials

	for ( const material of new Set( materials ) ) {

		if ( material.dynamic === undefined ) continue;

		if ( groups.has( material.type ) === false ) groups.set( material.type, [] );

		groups.get( material.type ).push( material );

	}

	for ( const group of groups.values() ) {

		const counts = new Map(); // name -> number of materials that use it

		for ( const material of group ) {

			for ( const name of getUsedNames( material ) ) counts.set( name, ( counts.get( name ) || 0 ) + 1 );

		}

		// whatever all materials use can stay compiled into the shader

		const dynamic = [ ...counts.keys() ].filter( name => counts.get( name ) < group.length ).sort();

		for ( const material of group ) {

			if ( material.dynamic !== null && material.dynamic.join() === dynamic.join() ) continue;

			material.dynamic = dynamic.slice();
			material.needsUpdate = true;

		}

	}

}

function getUsedNames( material ) {

	const maps = Object.keys( material ).filter( name => /map$/i.test( name ) && material[ name ]?.isTexture === true );

	return maps.concat( _features.filter( name => material[ name ] > 0 ) );

}

export { unifyMaterials };
