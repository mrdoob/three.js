import { Color } from 'three/webgpu';
import { mix, saturate, smoothstep, uniform, vec3 } from 'three/tsl';
import { tileableNoise } from '../tsl/math/tileableNoise.js';
import { VolumetricParticlesMaterial } from './VolumetricParticlesMaterial.js';

/**
 * Smoke, whose billows are carved out of the smooth volume of the particles. The `value` of the particles
 * softens it, by default this is their age.
 *
 * @augments VolumetricParticlesMaterial
 * @three_import import { VolumetricSmokeMaterial } from 'three/addons/materials/VolumetricSmokeMaterial.js';
 */
class VolumetricSmokeMaterial extends VolumetricParticlesMaterial {

	static get type() {

		return 'VolumetricSmokeMaterial';

	}

	/**
	 * Constructs a new volumetric smoke material.
	 *
	 * @param {Object} [parameters] - The configuration parameter.
	 */
	constructor( parameters ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isVolumetricSmokeMaterial = true;

		/**
		 * The albedo of the smoke.
		 *
		 * @type {Color}
		 * @default 0x99938c
		 */
		this.color = new Color( 0x99938c );

		/**
		 * The speed at which the detail rises.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.detailSpeed = 1;

		/**
		 * The weight of the finest detail relative to the larger features.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.roughness = 1;

		/**
		 * The contrast between the dense and the hollow parts.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.contrast = 1;

		/**
		 * How much the detail eats the border.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.erosion = 1;

		/**
		 * The softness of the border.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.softness = 1;

		/**
		 * The density of the folded sheets.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.folds = 1;

		/**
		 * How dark the hollow parts are.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.relief = 1;

		// accumulated, so the detail does not jump when its speed or scale changes

		this._detailOffset = uniform( 0 ).onFrameUpdate( ( { deltaTime }, self ) => self.value + deltaTime * this.detailSpeed * this.detailScale );

		this.setValues( parameters );

	}

	setupPoint( inputs ) {

		const { age } = inputs;

		const detail = uniform( this.detail ).onRenderUpdate( () => this.detail );
		const roughness = uniform( this.roughness ).onRenderUpdate( () => this.roughness );
		const softness = uniform( this.softness ).onRenderUpdate( () => this.softness );
		const erosion = uniform( this.erosion ).onRenderUpdate( () => this.erosion );

		const { falloff, height, lump } = this._setupPointNoise( inputs, 0.4125, 0.05, saturate( roughness.mul( 0.5 ) ) );

		// tufts with creases, the noise eats the border, which gets softer as the smoke spreads

		const border = lump.oneMinus().sub( 0.34 ).mul( mix( 0.95, 0.6, age ) ).mul( erosion );
		const tuft = smoothstep( 0, mix( 0.7, 1.15, age ).mul( softness ).max( 0.01 ), falloff.sub( border ) ).mul( falloff ).mul( 1.5 );

		const density = mix( falloff.mul( falloff ), tuft, saturate( detail ).mul( 0.5 ) ); // the volume adds the rest

		return { density, value: null, height, lump };

	}

	setupShape( inputs ) {

		const { position, density, value } = inputs;

		const detail = saturate( uniform( this.detail ).onRenderUpdate( () => this.detail ) );
		const roughness = uniform( this.roughness ).onRenderUpdate( () => this.roughness );
		const relief = uniform( this.relief ).onRenderUpdate( () => this.relief );
		const detailScale = uniform( this.detailScale ).onRenderUpdate( () => this.detailScale );
		const contrast = uniform( this.contrast ).onRenderUpdate( () => this.contrast );
		const folds = uniform( this.folds ).onRenderUpdate( () => this.folds );
		const softness = uniform( this.softness ).onRenderUpdate( () => this.softness );
		const erosion = uniform( this.erosion ).onRenderUpdate( () => this.erosion );

		const frequency = detailScale.mul( vec3( 0.62, 0.5, 0.62 ) );
		const samplePosition = this.setupDetailPosition( inputs );
		const detailPosition = samplePosition.mul( frequency ).toVar();
		const offsetY = this._detailOffset;

		const warp = tileableNoise( detailPosition.mul( 0.45 ).sub( vec3( 0, offsetY.mul( 0.16 ), 0 ) ) ).toVar();
		const billowPosition = detailPosition.sub( vec3( 0, offsetY.mul( 0.5 ), 0 ) ).add( warp.xyz.sub( 0.5 ).mul( 0.16 ) ).toVar();

		const billow = tileableNoise( billowPosition ).w.toVar();
		const fine = tileableNoise( billowPosition.mul( 3.1 ).add( vec3( 0.37, offsetY.mul( - 0.3 ), 0.71 ) ) ).toVar();

		const fold = warp.x.sub( 0.5 ).abs().mul( 6 ).oneMinus().max( 0 ).mul( folds );

		const lump = billow.sub( 0.36 ).mul( contrast ).mul( 1.5 )
			.add( fine.w.sub( 0.36 ).mul( roughness ).mul( 0.45 ) )
			.add( fold.mul( 0.1 ) ).add( 0.45 );

		const hollow = saturate( lump ).oneMinus().toVar();

		const coverage = density.div( density.add( 1.6 ) );
		const border = mix( 0.08, 0.3, value ).mul( softness ).max( 0.01 );
		const carved = smoothstep( 0, border, coverage.sub( hollow.mul( erosion ).mul( detail ) ) );

		let shape = mix( 1, carved.mul( 1.8 ), detail );

		if ( this.shapeNode !== null ) shape = shape.mul( super.setupShape( inputs ).shape );

		const getRelief = () => {

			const getBillow = ( x, y, z ) => {

				let offset = vec3( x, y, z ).mul( 0.03 );

				if ( samplePosition !== position ) {

					// the same step in world space, as the detail can be rotated

					offset = this.setupDetailPosition( { ...inputs, position: position.add( offset.div( frequency ) ) } ).mul( frequency ).sub( detailPosition );

				}

				return tileableNoise( billowPosition.add( offset ) ).w;

			};

			return vec3( getBillow( 1, 0, 0 ), getBillow( 0, 1, 0 ), getBillow( 0, 0, 1 ) ).sub( billow ).negate().mul( relief ).mul( detail ).mul( 8 );

		};

		return { shape, value, ridge: hollow.mul( detail ).mul( relief ).mul( 0.7 ), getRelief };

	}

}

export { VolumetricSmokeMaterial };
