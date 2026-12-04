import { GPUTimer } from 'three/webgpu';

class GPUQuality {

	constructor( renderer, controller ) {

		this.controller = controller;
		this.supported = renderer.hasFeature( 'timestamp-query' );
		this.automatic = false;
		this.duration = null;

		this._timer = new GPUTimer( renderer );
		this._pending = false;
		this._revision = 0;
		this._sampleRevision = 0;
		this._sampleTime = 0;

	}

	reset() {

		this._revision ++;
		this.duration = null;
		this.controller.reset();

	}

	begin( time ) {

		// Keep one readback in flight without blocking subsequent renders.
		if ( ! this.supported || this._pending ) return false;

		this._timer.begin();
		this._pending = true;
		this._sampleRevision = this._revision;
		this._sampleTime = time;
		return true;

	}

	async end() {

		const revision = this._sampleRevision;
		const time = this._sampleTime;

		try {

			const result = await this._timer.end();

			// A resize, suspension or setting change invalidates the old workload.
			if ( revision !== this._revision ) return;

			if ( result === null || result.delta === 0 ) {

				// Disjoint queries and empty measurements cannot establish headroom.
				this.reset();
				return;

			}

			if ( ! Number.isFinite( result.delta ) || result.delta < 0 ) {

				throw new RangeError( 'Chroma: invalid GPU timing measurement.' );

			}

			this.duration = result.delta;
			if ( this.automatic ) this.controller.update( result.delta, time );

		} finally {

			this._pending = false;

		}

	}

}

export { GPUQuality };
