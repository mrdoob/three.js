import { HalfFloatType, Storage3DTexture, Vector3 } from 'three/webgpu';
import {
	Fn, If, Loop, atomicAdd, atomicExchange, attributeArray, clamp, float, instanceIndex,
	int, ivec3, normalWorld, positionWorld, texture3D, textureStore, uint, vec3, vec4
} from 'three/tsl';

/**
 * A world-space diffuse lighting volume for many moving point emitters.
 * The WebGPU compute passes accumulate first-order spherical harmonics at
 * each probe. Three filtered texture reads reconstruct irradiance regardless
 * of how many emitters overlap. Multiple views can share the same volume.
 *
 * Unlike {@link ClusteredLighting}, this approximates diffuse lighting only.
 * It does not evaluate visibility or specular highlights. Use ordinary lights
 * for the nearby sources that need shadows. Leave at least one cell of padding
 * around receivers for the boundary fade.
 *
 * ```js
 * const lights = new ManyLights( {
 *   min: new THREE.Vector3( - 10, - 1, - 10 ), max: new THREE.Vector3( 10, 9, 10 ),
 *   count: 256,
 *   emitter: i => ( { position: positions.element( i ).xyz, intensity: vec3( 1, 0.4, 0.1 ) } )
 * } );
 * material.emissiveNode = lights.irradiance().mul( materialColor.rgb ).div( Math.PI );
 * // After updating positions and before rendering:
 * lights.update( renderer );
 * ```
 *
 * @three_import import { ManyLights } from 'three/addons/lighting/ManyLights.js';
 */
class ManyLights {

	/**
	 * @param {Object} options - Volume and emitter settings.
	 * @param {Vector3} options.min - Lower corner in world coordinates.
	 * @param {Vector3} options.max - Upper corner in world coordinates.
	 * @param {number} options.count - Number of emitters.
	 * @param {Function} options.emitter - Pure TSL callback of a uint index, returning
	 * world-space position and linear RGB intensity in candela, both vec3 nodes.
	 * @param {number} [options.spacing=1] - World units per probe.
	 * @param {number} [options.radius=4] - Common light cutoff in world units.
	 * @param {number} [options.maxIntensity=32] - Per-channel clamp in candela. Keep
	 * close to the brightest emitter to preserve fixed-point precision.
	 */
	constructor( { min, max, count, emitter, spacing = 1, radius = 4, maxIntensity = 32 } ) {

		if ( ! Number.isSafeInteger( count ) || count < 1 || typeof emitter !== 'function' ) {

			throw new TypeError( 'ManyLights requires a positive integer count and an emitter function.' );

		}

		if ( ! [ spacing, radius, maxIntensity ].every( value => Number.isFinite( value ) && value > 0 ) || radius < spacing ) {

			throw new RangeError( 'ManyLights requires positive parameters and at least one probe spacing per radius.' );

		}

		const extent = new Vector3().subVectors( max, min );
		const size = extent.clone().divideScalar( spacing ).ceil().addScalar( 1 );
		const { x: nx, y: ny, z: nz } = size;
		const probes = nx * ny * nz;
		const diameter = 2 * Math.ceil( radius / spacing );
		const slices = Math.min( nz, diameter );

		// Stay within the WebGPU baseline 3D texture and storage binding limits.
		// The three color volumes are stacked in Z to cost a single texture slot.

		if ( ! extent.toArray().every( value => Number.isFinite( value ) && value > 0 ) ||
			Math.max( nx, ny, nz * 3 ) > 2048 || probes * 48 > 128 * 1024 * 1024 || count > 0x1000000 || count * slices > 0xffffffff || diameter > 0x7fffffff ) {

			throw new RangeError( 'ManyLights volume or dispatch is too large or has invalid bounds.' );

		}

		const atlas = new Storage3DTexture( nx, ny, nz * 3 );
		atlas.type = HalfFloatType;
		atlas.generateMipmaps = false;
		atlas.name = 'ManyLights';
		this._atlas = atlas;

		const sums = attributeArray( probes * 12, 'int' ).toAtomic();
		this._sums = sums;

		// The maximum possible sum, even with all emitters coincident, stays
		// below INT_MAX. Fixed point makes accumulation independent of GPU order.
		const softening = 0.5 * spacing * spacing;
		const scale = 2e9 / count * softening / maxIntensity;
		const origin = vec3( min.clone() );
		const dimensions = vec3( size );
		const limit = vec3( extent );

		// Give each thread one XY slice through a light's sphere. A light
		// straddling the boundary can illuminate probes inside from outside.
		const inject = Fn( () => {

			const index = instanceIndex.div( uint( slices ) );
			const source = emitter( index );
			const center = source.position.sub( origin ).div( spacing ).toVar();
			const energy = clamp( source.intensity, 0, maxIntensity ).toVar();
			const lo = ivec3( center.floor() ).sub( diameter / 2 - 1 ).toVar();
			const z = lo.z.max( 0 ).add( int( instanceIndex.mod( uint( slices ) ) ) ).toVar();

			If( z.lessThan( nz ).and( z.lessThan( lo.z.add( diameter ) ) ).and( energy.dot( vec3( 1 ) ).greaterThan( 0 ) ), () => {

				const start = lo.max( ivec3( 0 ) ).toVar();
				const end = lo.add( diameter ).min( ivec3( dimensions ) ).toVar();

				Loop( { start: start.y, end: end.y, name: 'y' }, { start: start.x, end: end.x, name: 'x' }, ( { x, y } ) => {

					const d = center.sub( vec3( x, y, z ) ).mul( spacing ).toVar();
					const d2 = d.dot( d ).toVar();

					If( d2.lessThan( radius * radius ), () => {

						const inv = d2.add( softening ).reciprocal().toVar();
						const window = d2.div( radius * radius ).pow2().oneMinus().pow2();
						const intensity = energy.mul( window.mul( inv ).mul( scale ) ).toVar();
						const direction = d.mul( inv.sqrt() ).toVar();
						const base = z.mul( ny ).add( y ).mul( nx ).add( x ).mul( 12 ).toVar();

						for ( let c = 0; c < 3; c ++ ) {

							const sh = vec4( 1, direction ).mul( intensity.element( c ) ).round().toVar();

							for ( let k = 0; k < 4; k ++ ) {

								atomicAdd( sums.element( base.add( c * 4 + k ) ), int( sh.element( k ) ) );

							}

						}

					} );

				} );

			} );

		} )().compute( count * slices ).setName( 'ManyLights / Inject' );

		// Drain all probes, including empty ones. No separate reset pass.
		const resolve = Fn( () => {

			const i = int( instanceIndex );
			const x = i.mod( nx ), y = i.div( nx ).mod( ny ), z = i.div( nx * ny );

			for ( let c = 0; c < 3; c ++ ) {

				const read = k => float( atomicExchange( sums.element( i.mul( 12 ).add( c * 4 + k ) ), int( 0 ) ) );
				const sh = vec4( read( 0 ), read( 1 ), read( 2 ), read( 3 ) ).div( scale );
				textureStore( atlas, ivec3( x, y, z.add( c * nz ) ), sh.clamp( - 65504, 65504 ) );

			}

		} )().compute( probes ).setName( 'ManyLights / Resolve' );

		this._passes = [ inject, resolve ];

		this._sample = Fn( ( [ position, normal ] ) => {

			const p = position.sub( origin ).toVar();
			const edge = p.min( limit.sub( p ) ).toVar();
			const fade = edge.x.min( edge.y ).min( edge.z ).div( spacing ).saturate();
			const cell = p.div( spacing ).clamp( vec3( 0 ), dimensions.sub( 1 ) );
			const uvw = cell.add( 0.5 ).div( vec3( nx, ny, nz * 3 ) ).toVar();
			const cosine = vec4( 0.25, normal.mul( 0.5 ) ).toVar();
			const sample = c => texture3D( atlas, uvw.add( vec3( 0, 0, c / 3 ) ), 0 ).dot( cosine );
			return vec3( sample( 0 ), sample( 1 ), sample( 2 ) ).max( 0 ).mul( fade );

		} );

	}

	/**
	 * @param {Node<vec3>} [position=positionWorld] - World position of the receiver.
	 * @param {Node<vec3>} [normal=normalWorld] - Unit world normal of the receiver.
	 * @return {Node<vec3>} Linear diffuse irradiance before applying the material.
	 */
	irradiance( position = positionWorld, normal = normalWorld ) {

		return this._sample( position, normal );

	}

	/**
	 * Updates the volume once before rendering all views.
	 *
	 * @param {WebGPURenderer} renderer - The initialized WebGPU renderer.
	 */
	update( renderer ) {

		renderer.compute( this._passes );

	}

	/**
	 * Releases compute passes, scratch storage and the lighting volume.
	 */
	dispose() {

		for ( const pass of this._passes ) pass.dispose();
		this._sums.value.dispose();
		this._atlas.dispose();

	}

}

export { ManyLights };
