import {
	BufferGeometry,
	Float32BufferAttribute,
	Mesh,
	warnOnce
} from 'three/webgpu';

// the corners of the card, two triangles: x from -1 to 1, y from 0 to 1. The position node of the atlas places them

const CARD_X = [ - 1, 1, 1, - 1, 1, - 1 ];
const CARD_Y = [ 0, 0, 1, 0, 1, 1 ];

let _cardAttributes = null;

// the geometry of the cards of each atlas: the attributes shared by all, the bounding sphere of the atlas

const _geometries = new WeakMap();

/**
 * A card drawing the views of an {@link ImpostorAtlas}: it turns about its y axis toward the camera and tilts with the
 * elevation of the view, in any pipeline of the renderer, alone or as a level of a {@link LOD}. The atlas is baked
 * before the card is drawn, the first time and when {@link ImpostorAtlas#needsUpdate} is set. Many impostors can draw
 * the same atlas and its material: a custom material is set to the atlas, not to the impostors, see
 * {@link ImpostorAtlas#material}.
 *
 * ```js
 * const atlas = new ImpostorAtlas( tree );
 *
 * const lod = new LOD();
 * lod.addLevel( tree, 0 );
 * lod.addLevel( new Impostor( atlas ), 150 );
 * ```
 *
 * Instanced impostors are drawn by the meshlet drawing pipelines only, see `MeshletDrawingPipeline.setImpostor()`.
 *
 * This class is experimental and its interface might change.
 *
 * @augments Mesh
 * @three_import import { Impostor } from 'three/addons/objects/Impostor.js';
 */
class Impostor extends Mesh {

	/**
	 * Constructs a new impostor.
	 *
	 * @param {ImpostorAtlas} atlas - The atlas drawn by the impostor.
	 */
	constructor( atlas ) {

		super( getCardGeometry( atlas ), atlas.material );

		this.type = 'Impostor';

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isImpostor = true;

		/**
		 * The atlas drawn by the impostor.
		 *
		 * @type {ImpostorAtlas}
		 */
		this.atlas = atlas;

	}

	/**
	 * The material of the impostor, the material of its atlas. A custom material is set to the atlas, see
	 * {@link ImpostorAtlas#material}.
	 *
	 * @type {Material}
	 */
	get material() {

		return this.atlas.material;

	}

	set material( value ) {

		// the constructor of the mesh assigns the material of the atlas before the atlas is set

		if ( this.atlas !== undefined && value !== this.atlas.material ) warnOnce( 'Impostor: The material is shared by the atlas. Use impostor.atlas.material = material instead.' );

	}

	/**
	 * Bakes the atlas before the impostor is drawn, when it needs an update: the first time and after a change of the
	 * object, see {@link ImpostorAtlas#needsUpdate}.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	onBeforeRender( renderer ) {

		if ( this.atlas.needsUpdate === true ) this.atlas.bake( renderer );

	}

	copy( source, recursive ) {

		this.atlas = source.atlas;

		return super.copy( source, recursive );

	}

	clone( recursive ) {

		return new this.constructor( this.atlas ).copy( this, recursive );

	}

}

/**
 * Returns the geometry of the cards of an atlas: two triangles, positioned by the position node of the atlas. The
 * attributes are shared by all impostors, the bounding sphere is the one of the atlas, for the frustum culling.
 *
 * @private
 * @param {ImpostorAtlas} atlas - The atlas.
 * @return {BufferGeometry} The geometry.
 */
function getCardGeometry( atlas ) {

	let geometry = _geometries.get( atlas );

	if ( geometry === undefined ) {

		if ( _cardAttributes === null ) {

			_cardAttributes = {
				position: new Float32BufferAttribute( CARD_X.flatMap( ( x, i ) => [ x, CARD_Y[ i ], 0 ] ), 3 ),
				normal: new Float32BufferAttribute( CARD_X.flatMap( () => [ 0, 0, 1 ] ), 3 ),
				uv: new Float32BufferAttribute( CARD_X.flatMap( ( x, i ) => [ x * 0.5 + 0.5, CARD_Y[ i ] ] ), 2 )
			};

		}

		geometry = new BufferGeometry();

		for ( const name in _cardAttributes ) geometry.setAttribute( name, _cardAttributes[ name ] );

		geometry.boundingSphere = atlas.boundingSphere;

		_geometries.set( atlas, geometry );

	}

	return geometry;

}

export { Impostor };
