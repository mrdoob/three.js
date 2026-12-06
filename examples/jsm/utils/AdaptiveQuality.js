import { EventDispatcher } from 'three';

/**
 * Selects an application-defined quality level from measured frame costs.
 * Levels are ordered from least to most expensive. The application applies
 * settings in response to the `change` event.
 *
 * A rolling median rejects isolated spikes. Decreases require 500 ms of
 * sustained pressure above 110% of the budget; increases require 3000 ms
 * below 70%. Each reset or level change allows 1000 ms for resources to settle.
 *
 * @augments EventDispatcher
 * @three_import import { AdaptiveQuality } from 'three/addons/utils/AdaptiveQuality.js';
 */
class AdaptiveQuality extends EventDispatcher {

	/**
	 * Constructs an adaptive quality controller.
	 *
	 * @param {number} levelCount - Number of available quality levels.
	 * @param {Object} [options={}] - The configuration options.
	 * @param {number} [options.level=levelCount-1] - Initial quality level.
	 * @param {number} [options.targetTime=1000/60] - Budget in milliseconds.
	 */
	constructor( levelCount, { level = levelCount - 1, targetTime = 1000 / 60 } = {} ) {

		super();

		if ( ! Number.isInteger( levelCount ) || levelCount < 1 ) {

			throw new RangeError( 'THREE.AdaptiveQuality: levelCount must be a positive integer.' );

		}

		if ( ! Number.isInteger( level ) || level < 0 || level >= levelCount ) {

			throw new RangeError( 'THREE.AdaptiveQuality: level is out of range.' );

		}

		/**
		 * Median frame cost in milliseconds, or `null` while settling.
		 *
		 * @type {?number}
		 * @readonly
		 */
		this.duration = null;

		this._levelCount = levelCount;
		this._level = level;
		this._targetTime = 0;
		this._samples = new Float64Array( 5 );
		this._sorted = new Float64Array( 5 );
		this._sampleCount = 0;
		this._sampleIndex = 0;
		this._lastTime = null;
		this._settleUntil = 0;
		this._direction = 0;
		this._directionSince = 0;
		this._directionSamples = 0;

		this.targetTime = targetTime;

	}

	/**
	 * Current quality level.
	 *
	 * @type {number}
	 * @readonly
	 */
	get level() {

		return this._level;

	}

	/**
	 * Budget in milliseconds. Changing it resets the measurement history.
	 *
	 * @type {number}
	 */
	get targetTime() {

		return this._targetTime;

	}

	set targetTime( value ) {

		if ( ! Number.isFinite( value ) || value <= 0 ) {

			throw new RangeError( 'THREE.AdaptiveQuality: targetTime must be positive and finite.' );

		}

		if ( value !== this._targetTime ) {

			this._targetTime = value;
			this.reset();

		}

	}

	/**
	 * Manually selects a quality level.
	 *
	 * @param {number} level - The new level.
	 * @return {AdaptiveQuality} A reference to this controller.
	 */
	setLevel( level ) {

		if ( ! Number.isInteger( level ) || level < 0 || level >= this._levelCount ) {

			throw new RangeError( 'THREE.AdaptiveQuality: level is out of range.' );

		}

		this._setLevel( level, 'manual' );

		return this;

	}

	/**
	 * Discards measurements, preserving the selected level and budget.
	 * Call after resizing, changing the workload or resuming a hidden page.
	 *
	 * @return {AdaptiveQuality} A reference to this controller.
	 */
	reset() {

		this.duration = null;
		this._sampleCount = 0;
		this._sampleIndex = 0;
		this._lastTime = null;
		this._settleUntil = 0;
		this._direction = 0;
		this._directionSince = 0;
		this._directionSamples = 0;

		return this;

	}

	/**
	 * Supplies a measured frame cost. Samples must belong to the current
	 * settings and arrive in timestamp order.
	 *
	 * @param {number} duration - Positive measured cost in milliseconds.
	 * @param {number} [time=performance.now()] - Monotonic sample time in milliseconds.
	 * @return {AdaptiveQuality} A reference to this controller.
	 */
	update( duration, time = performance.now() ) {

		if ( ! Number.isFinite( duration ) || duration <= 0 ) {

			throw new RangeError( 'THREE.AdaptiveQuality: duration must be positive and finite.' );

		}

		if ( ! Number.isFinite( time ) || ( this._lastTime !== null && time < this._lastTime ) ) {

			throw new RangeError( 'THREE.AdaptiveQuality: sample times must be finite and monotonic.' );

		}

		if ( this._lastTime === null ) this._settleUntil = time + 1000;
		this._lastTime = time;

		if ( time < this._settleUntil ) return this;

		this._samples[ this._sampleIndex ] = duration;
		this._sampleIndex = ( this._sampleIndex + 1 ) % this._samples.length;
		this._sampleCount = Math.min( this._sampleCount + 1, this._samples.length );

		if ( this._sampleCount < this._samples.length ) return this;

		this._sorted.set( this._samples );
		this._sorted.sort();
		this.duration = this._sorted[ 2 ];

		const direction = this.duration > this.targetTime * 1.1 ? - 1 : this.duration < this.targetTime * 0.7 ? 1 : 0;

		if ( direction !== this._direction ) {

			this._direction = direction;
			this._directionSince = time;
			this._directionSamples = 0;

		}

		this._directionSamples ++;

		// Sparse or delayed readbacks must not turn one sample into sustained pressure.
		if ( direction === 0 || this._directionSamples < 5 ) return this;

		const delay = direction < 0 ? 500 : 3000;
		if ( time - this._directionSince < delay ) return this;

		const level = Math.max( 0, Math.min( this._levelCount - 1, this.level + direction ) );
		this._setLevel( level, direction < 0 ? 'over-budget' : 'headroom' );

		return this;

	}

	_setLevel( level, reason ) {

		if ( level === this.level ) return;

		const previousLevel = this.level;
		const duration = this.duration;
		this._level = level;
		this.reset();

		/**
		 * Fired when a new quality level is selected.
		 *
		 * @event AdaptiveQuality#change
		 * @type {Object}
		 * @property {number} level - The selected level.
		 * @property {number} previousLevel - The previous level.
		 * @property {string} reason - `manual`, `over-budget` or `headroom`.
		 * @property {?number} duration - Median cost preceding the change.
		 */
		this.dispatchEvent( { type: 'change', level, previousLevel, reason, duration } );

	}

}

export { AdaptiveQuality };
