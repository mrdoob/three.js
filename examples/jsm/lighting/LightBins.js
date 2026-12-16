import { Vector3 } from 'three/webgpu';
import {
	Fn, If, atomicAdd, atomicExchange, attributeArray, clamp, float, instanceIndex,
	storage, uint, uvec3, vec3, vec4
} from 'three/tsl';

/**
 * Merges dense point emitters on the GPU before injecting them into {@link ManyLights}.
 * Each cell emits its total RGB intensity at the intensity-weighted mean position.
 * Keep nearby lights that need individual highlights or shadows separate. Merging
 * can move light across a cell when emitters cross boundaries.
 *
 * Pass `bins.count` and `bins.emitter` to ManyLights. Set its maxIntensity for
 * the brightest merged cell, and call bins.update( renderer ) before lights.update().
 * Inputs outside [min,max) are ignored. Pad the bounds for lights near the edges.
 *
 * @three_import import { LightBins } from 'three/addons/lighting/LightBins.js';
 */
class LightBins {

	/**
	 * @param {Object} options - Grid and emitter settings.
	 * @param {Vector3} options.min - Inclusive lower corner.
	 * @param {Vector3} options.max - Exclusive upper corner.
	 * @param {number} options.count - Number of source emitters.
	 * @param {Function} options.emitter - TSL callback of a uint index returning
	 * world-space position and linear RGB intensity as vec3 nodes.
	 * @param {number} [options.spacing=2.4] - Cell side length in world units.
	 * @param {number} [options.maxIntensity=32] - Per-source, per-channel ceiling.
	 * Set close to the brightest input to keep dim lights above the quantization step.
	 */
	constructor( { min, max, spacing = 2.4, count, emitter, maxIntensity = 32 } ) {

		if ( ! Number.isSafeInteger( count ) || count < 1 || count > 0x1000000 || typeof emitter !== 'function' ) {

			throw new TypeError( 'LightBins requires a positive emitter count up to 16777216 and an emitter function.' );

		}

		const extent = new Vector3().subVectors( max, min );
		const dimensions = extent.clone().divideScalar( spacing ).ceil();
		const { x: nx, y: ny, z: nz } = dimensions;
		const cells = nx * ny * nz;

		if ( ! [ ...extent, spacing, maxIntensity ].every( v => Number.isFinite( v ) && v > 0 ) ||
			cells * 32 > 128 * 1024 * 1024 || ! Number.isSafeInteger( cells ) || cells < 1 ) {

			throw new RangeError( 'LightBins requires valid bounds, positive parameters and at most 128 MiB per buffer.' );

		}

		const origin = vec3( min.clone() );
		const end = vec3( max.clone() );
		const sums = attributeArray( cells * 6, 'uint' ).toAtomic();
		const output = attributeArray( cells * 2, 'vec4' );

		// Even if all sources occupy one cell, six unsigned sums stay below
		// UINT_MAX. Local coordinates keep the first moments in the same range.
		const units = Math.floor( 4e9 / count );
		const inject = Fn( () => {

			const source = emitter( instanceIndex );
			const position = source.position.toVar();
			const inside = position.greaterThanEqual( origin ).all().and( position.lessThan( end ).all() );

			If( inside, () => {

				const grid = position.sub( origin ).div( spacing ).toVar();
				const cell = uvec3( grid ).min( uvec3( nx - 1, ny - 1, nz - 1 ) ).toVar();
				const base = cell.z.mul( ny ).add( cell.y ).mul( nx ).add( cell.x ).mul( 6 ).toVar();
				const rgb = clamp( source.intensity, 0, maxIntensity ).div( maxIntensity ).mul( units ).round().toVar();
				const weight = rgb.dot( vec3( 1 / 3 ) );
				const moment = grid.sub( vec3( cell ) ).saturate().mul( weight ).round().toVar();

				for ( let i = 0; i < 3; i ++ ) {

					atomicAdd( sums.element( base.add( i ) ), uint( rgb.element( i ) ) );
					atomicAdd( sums.element( base.add( i + 3 ) ), uint( moment.element( i ) ) );

				}

			} );

		} )().compute( count ).setName( 'LightBins / Inject' );

		const resolve = Fn( () => {

			const index = instanceIndex;
			const cell = vec3( index.mod( uint( nx ) ), index.div( uint( nx ) ).mod( uint( ny ) ), index.div( uint( nx * ny ) ) );
			const base = index.mul( 6 );
			const read = i => float( atomicExchange( sums.element( base.add( i ) ), uint( 0 ) ) );
			const rgb = vec3( read( 0 ), read( 1 ), read( 2 ) ).toVar();
			const moment = vec3( read( 3 ), read( 4 ), read( 5 ) ).toVar();
			const weight = rgb.dot( vec3( 1 / 3 ) ).max( 1 / 3 );
			const position = cell.add( moment.div( weight ).saturate() ).mul( spacing ).add( origin );

			output.element( index.mul( 2 ) ).assign( vec4( position, 1 ) );
			output.element( index.mul( 2 ).add( 1 ) ).assign( vec4( rgb.mul( maxIntensity / units ), 0 ) );

		} )().compute( cells ).setName( 'LightBins / Resolve' );

		this._passes = [ inject, resolve ];
		this._sums = sums;
		this._output = output;

		/**
		 * Number of merged emitters, including empty cells with zero intensity.
		 *
		 * @type {number}
		 * @readonly
		 */
		this.count = cells;

		const bins = storage( output.value, 'vec4', cells * 2 ).toReadOnly();

		/**
		 * Bound TSL emitter callback for ManyLights.
		 *
		 * @type {Function}
		 * @readonly
		 */
		this.emitter = i => ( {
			position: bins.element( i.mul( 2 ) ).xyz,
			intensity: bins.element( i.mul( 2 ).add( 1 ) ).xyz
		} );

	}

	/**
	 * Refreshes all cells, including those vacated this frame.
	 *
	 * @param {WebGPURenderer} renderer - Initialized WebGPU renderer.
	 */
	update( renderer ) {

		renderer.compute( this._passes );

	}

	/**
	 * Releases compute passes and storage.
	 */
	dispose() {

		for ( const pass of this._passes ) pass.dispose();
		this._sums.value.dispose();
		this._output.value.dispose();

	}

}

export { LightBins };
