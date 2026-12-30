import { Fn, dot, exp, float, mix, saturate, smoothstep, time, uniform, vec3 } from 'three/tsl';
import { tileableNoise } from '../tsl/math/tileableNoise.js';
import { VolumetricParticlesMaterial } from './VolumetricParticlesMaterial.js';

/**
 * Color of a black body with a luminance of 1.
 */
const blackbody = /*@__PURE__*/ Fn( ( [ kelvin ] ) => {

	const color = vec3( 1, exp( float( - 2573 ).div( kelvin ) ).mul( 1.678 ), exp( float( - 7355 ).div( kelvin ) ).mul( 3.885 ) ).toConst();

	return color.div( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) );

}, { kelvin: 'float', return: 'vec3' } );

/**
 * Fire, which emits the light of a black body and is not lit. The `value` of the particles is their
 * heat in the range `[0, 1]`.
 *
 * @augments VolumetricParticlesMaterial
 * @three_import import { VolumetricFireMaterial } from 'three/addons/materials/VolumetricFireMaterial.js';
 */
class VolumetricFireMaterial extends VolumetricParticlesMaterial {

	static get type() {

		return 'VolumetricFireMaterial';

	}

	/**
	 * Constructs a new volumetric fire material.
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
		this.isVolumetricFireMaterial = true;

		/**
		 * The radiance of the fire.
		 *
		 * @type {number}
		 * @default 24
		 */
		this.intensity = 24;

		/**
		 * The temperature of the coldest part in kelvin.
		 *
		 * @type {number}
		 * @default 1000
		 */
		this.temperatureMin = 1000;

		/**
		 * The temperature of the hottest part in kelvin.
		 *
		 * @type {number}
		 * @default 1880
		 */
		this.temperatureMax = 1880;

		/**
		 * Set to `false` because fire is only visible because of its emission.
		 *
		 * @type {boolean}
		 * @default false
		 */
		this.lights = false;

		/**
		 * How much a flame is stretched along its motion, relative to its speed.
		 *
		 * @type {number}
		 * @default 0.3
		 */
		this.stretch = 0.3;

		this.setValues( parameters );

	}

	setupPoint( inputs ) {

		const detail = uniform( this.detail ).onRenderUpdate( () => this.detail );

		const { falloff, height, noiseLow, noiseHigh, lump } = this._setupPointNoise( inputs, 1.0125, - 0.22, 0.38 );

		// thin blades that tear apart with the age

		const threshold = mix( 0.38, 0.68, inputs.age ).toVar();
		const sheet = noiseLow.x.mul( 0.6 ).add( noiseHigh.y.mul( 0.4 ) ).add( falloff.sub( 0.5 ).mul( 0.3 ) );
		const blade = smoothstep( threshold, threshold.add( 0.26 ), sheet ).mul( 1.5 );

		const density = smoothstep( 0, 0.7, falloff ).mul( mix( 0.4, blade, saturate( detail ) ) ).toVar();

		// it is colder at the outline

		const value = mix( 0.48, 0.95, smoothstep( 0.05, 1.15, density ).mul( smoothstep( 0, 0.8, falloff ).mul( 0.4 ).add( 0.6 ) ) );

		return { density, value, height, lump };

	}

	setupShape( inputs ) {

		const { value } = inputs;

		const detail = saturate( uniform( this.detail ).onRenderUpdate( () => this.detail ) );
		const position = this.setupDetailPosition( inputs ).toVar();

		const noiseLow = tileableNoise( position.mul( vec3( 1.7, 0.72, 1.7 ) ).sub( vec3( 0, time.mul( 1.3 ), 0 ) ) );
		const noiseHigh = tileableNoise( position.mul( vec3( 4.3, 1.9, 4.3 ) ).sub( vec3( 0.3, time.mul( 3.4 ), 0.1 ) ).add( noiseLow.xyz.mul( 0.3 ) ) );

		const tongue = smoothstep( 0.4, 0.62, mix( noiseLow.x, noiseHigh.y, 0.45 ) ).toVar();

		let shape = mix( 1, tongue.mul( tongue ).mul( 2.6 ).add( 0.04 ), detail );

		if ( this.shapeNode !== null ) shape = shape.mul( super.setupShape( inputs ).shape );

		const heat = saturate( value.mul( mix( 1, tongue.mul( 0.42 ).add( 0.64 ), detail ) ) ).toVar();

		return { shape, value: heat, ridge: null, getRelief: null };

	}

	setupEmission( inputs ) {

		if ( this.emissiveNode !== null ) return super.setupEmission( inputs );

		const intensity = uniform( this.intensity ).onRenderUpdate( () => this.intensity );
		const temperatureMin = uniform( this.temperatureMin ).onRenderUpdate( () => this.temperatureMin );
		const temperatureMax = uniform( this.temperatureMax ).onRenderUpdate( () => this.temperatureMax );

		const heat = inputs.value;
		const temperature = mix( temperatureMin, temperatureMax, heat.pow( 0.8 ) );
		const core = smoothstep( 0.72, 1, heat ).mul( 0.6 ).oneMinus();

		return blackbody( temperature ).mul( heat.pow( 2.9 ) ).mul( core ).mul( intensity );

	}

}

export { VolumetricFireMaterial };
