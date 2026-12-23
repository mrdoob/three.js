import { Color, NodeMaterial } from 'three/webgpu';
import { Discard, Fn, If, dot, exp, float, lightPosition, max, mix, saturate, sqrt, uniform, vec3 } from 'three/tsl';
import { tileableNoise } from '../tsl/math/tileableNoise.js';

/**
 * Henyey-Greenstein phase function.
 */
const phaseHG = /*@__PURE__*/ Fn( ( [ cosTheta, g ] ) => {

	const g2 = g.mul( g ).toConst();

	return g2.oneMinus().div( max( g2.add( 1 ).sub( g.mul( cosTheta ).mul( 2 ) ), 1e-3 ).pow( 1.5 ).mul( 4 * Math.PI ) );

}, { cosTheta: 'float', g: 'float', return: 'float' } );

/**
 * The motion and the look of {@link VolumetricParticles}.
 *
 * All nodes that depend on the particles are a `Fn()` whose parameter is an object with the inputs.
 *
 * `emitNode` and `updateNode` define how the particles are born and how they move.
 *
 * `positionNode`, `radiusNode`, `densityNode` and `valueNode` define a single particle. They are called with the
 * `position`, `velocity`, `age` (normalized), `life` (in seconds), `data` and `seed` (a constant random value) of the particle.
 *
 * `colorNode`, `emissiveNode` and `shapeNode` define the volume that is made of all particles. They are called
 * with the `position` in world space, the `density` of the volume and the `value` of the particles there:
 *
 * ```js
 * const material = new VolumetricParticlesMaterial( { density: 2 } );
 * material.radiusNode = Fn( ( { age } ) => age.mul( 0.5 ).add( 0.1 ) );
 * material.colorNode = color( 0x8844ff );
 * material.emissiveNode = Fn( ( { value } ) => mix( color( 0x2200ff ), color( 0xff44aa ), value ) );
 * ```
 *
 * A node like `color()` can be used directly if it does not depend on the inputs.
 *
 * If `lights` is set to `false`, the volume is not lit, casts no shadow and is only visible because of its emission.
 *
 * All properties can be set in the constructor. If a node changes after the particles were rendered for the first time,
 * `needsUpdate` must be set to `true`.
 *
 * @augments NodeMaterial
 * @three_import import { VolumetricParticlesMaterial } from 'three/addons/materials/VolumetricParticlesMaterial.js';
 */
class VolumetricParticlesMaterial extends NodeMaterial {

	static get type() {

		return 'VolumetricParticlesMaterial';

	}

	/**
	 * Constructs a new volumetric particles material.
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
		this.isVolumetricParticlesMaterial = true;

		/**
		 * The albedo of the volume.
		 *
		 * @type {Color}
		 * @default (1,1,1)
		 */
		this.color = new Color( 0xffffff );

		/**
		 * The density of the volume, higher values make it opaque.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.density = 1;

		/**
		 * The amount of detail, from smooth (`0`) to fully detailed (`1`).
		 *
		 * @type {number}
		 * @default 0.75
		 */
		this.detail = 0.75;

		/**
		 * The frequency of the detail. Higher values create smaller features.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.detailScale = 1;

		/**
		 * The amount of light absorbed on its way through the volume.
		 *
		 * @type {number}
		 * @default 1
		 */
		this.shadowIntensity = 1;

		/**
		 * The scattering direction, from backward (`-1`) to forward (`1`).
		 *
		 * @type {number}
		 * @default 0.8
		 */
		this.anisotropy = 0.8;

		/**
		 * How much a particle is stretched along its motion, relative to its speed. `needsUpdate` must be
		 * set to `true` if it changes from or to `0`.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.stretch = 0;

		/**
		 * Initializes a particle. The function is called with the variables to assign, `position` and `velocity` (both in the
		 * local space of the object), `life` in seconds and `data`, a `vec4` for any custom state, as well as `random()`, which
		 * returns a new random value in the range `[0, 1)` for every call.
		 *
		 * @type {?FunctionNode}
		 * @default null
		 */
		this.emitNode = null;

		/**
		 * Updates a living particle. The function is called with the variables `position` and `velocity` (both in world space) and
		 * `data`, as well as the read-only values `age` (normalized), `life`, `delta` (both in seconds) and `origin`, the world
		 * position of the object. The velocity is added to the position afterwards.
		 *
		 * @type {?FunctionNode}
		 * @default null
		 */
		this.updateNode = null;

		/**
		 * The position of a particle in world space. It moves the particle where it is rendered and does not change its motion,
		 * by default it is the position of the simulation. The result must be inside of the `bounds` of the particles.
		 *
		 * @type {?(FunctionNode<vec3>|Node<vec3>)}
		 * @default null
		 */
		this.positionNode = null;

		/**
		 * The world space radius of a particle.
		 *
		 * @type {?(FunctionNode<float>|Node<float>)}
		 * @default null
		 */
		this.radiusNode = null;

		/**
		 * The density of a particle per world unit, which is multiplied by `density`.
		 *
		 * @type {?(FunctionNode<float>|Node<float>)}
		 * @default null
		 */
		this.densityNode = null;

		/**
		 * A value of a particle in the range `[0, 1]` that can be used for the look of the volume, like the heat of a
		 * flame. By default, it is the age.
		 *
		 * @type {?(FunctionNode<float>|Node<float>)}
		 * @default null
		 */
		this.valueNode = null;

		/**
		 * Replaces the albedo.
		 *
		 * @type {?(FunctionNode<vec3>|Node<vec3>)}
		 * @default null
		 */
		this.colorNode = null;

		/**
		 * The light emitted by the volume.
		 *
		 * @type {?(FunctionNode<vec3>|Node<vec3>)}
		 * @default null
		 */
		this.emissiveNode = null;

		/**
		 * Shapes the volume, the density is multiplied by the result.
		 *
		 * @type {?(FunctionNode<float>|Node<float>)}
		 * @default null
		 */
		this.shapeNode = null;

		/**
		 * Whether the volume is lit. If set to `false`, it casts no shadow and is only visible because of its emission.
		 *
		 * @type {boolean}
		 * @default true
		 */
		this.lights = true;

		this.setValues( parameters );

	}

	/**
	 * Setups the birth of a particle by assigning its variables.
	 *
	 * @param {Object} particle - The variables of the particle and `random()`.
	 */
	setupEmit( particle ) {

		if ( this.emitNode !== null ) this.emitNode( particle ).toStack();

	}

	/**
	 * Setups the motion of a living particle by assigning its variables.
	 *
	 * @param {Object} particle - The variables of the particle, the time step and the origin.
	 */
	setupUpdate( particle ) {

		if ( this.updateNode !== null ) this.updateNode( particle ).toStack();

	}

	/**
	 * Setups the position where a particle is rendered.
	 *
	 * @param {Object} particle - The nodes of the particle.
	 * @return {Node<vec3>} The position in world space.
	 */
	setupParticlePosition( particle ) {

		return getNode( this.positionNode, particle ) || particle.position;

	}

	/**
	 * Setups the radius of a particle.
	 *
	 * @param {Object} particle - The nodes of the particle.
	 * @return {Node<float>} The radius.
	 */
	setupRadius( particle ) {

		return getNode( this.radiusNode, particle ) || float( 0.2 );

	}

	/**
	 * Setups the density of a particle.
	 *
	 * @param {Object} particle - The nodes of the particle.
	 * @return {Node<float>} The density.
	 */
	setupDensity( particle ) {

		return getNode( this.densityNode, particle ) || float( 1 );

	}

	/**
	 * Setups the value of a particle.
	 *
	 * @param {Object} particle - The nodes of the particle.
	 * @return {Node<float>} The value.
	 */
	setupValue( particle ) {

		return getNode( this.valueNode, particle ) || particle.age;

	}

	/**
	 * Setups the density inside of a particle. It is called in the fragment stage of the points that are added
	 * up in the slices.
	 *
	 * @param {Object} inputs - The inputs.
	 * @param {Node<vec2>} inputs.corner - The position inside of the particle, the unit circle is its outline.
	 * @param {Node<float>} inputs.radius - The radius.
	 * @param {Node<float>} inputs.age - The normalized age.
	 * @param {Node<vec3>} inputs.seed - Random values.
	 * @param {Node<float>} inputs.stretch - The stretch of the particle.
	 * @return {{density: Node<float>, value: ?Node<float>, height: Node<float>, lump: Node<float>}} The density, an optional factor
	 * for the value of the particle, as well as the height and the noise that define the depth of the pixel.
	 */
	setupPoint( inputs ) {

		const { falloff, height, lump } = this._setupPointNoise( inputs, 0.4125, 0.05, 0.5 );

		return { density: falloff.mul( falloff ), value: null, height, lump };

	}

	/**
	 * Setups the position where the detail of the volume is sampled, by default the position in world space. It can be
	 * overwritten to turn the detail along with the particles.
	 *
	 * @param {Object} inputs - The position, density and value of the volume.
	 * @return {Node<vec3>} The position.
	 */
	setupDetailPosition( inputs ) {

		return inputs.position;

	}

	/**
	 * Setups the shape of the volume that is made of all particles.
	 *
	 * @param {Object} inputs - The inputs.
	 * @param {Node<vec3>} inputs.position - The position in world space.
	 * @param {Node<float>} inputs.density - The density.
	 * @param {Node<float>} inputs.value - The value of the particles.
	 * @return {{shape: Node<float>, value: Node<float>, ridge: ?Node<float>, getRelief: ?Function}} The factor for the density, the
	 * value for the color and the emission, the optical depth of small details and a function that returns an offset for the normal.
	 */
	setupShape( inputs ) {

		return { shape: getNode( this.shapeNode, inputs ) || float( 1 ), value: inputs.value, ridge: null, getRelief: null };

	}

	/**
	 * Setups the albedo.
	 *
	 * @param {Object} inputs - The position, density and value of the volume.
	 * @return {Node<vec3>} The albedo.
	 */
	setupColor( inputs ) {

		return getNode( this.colorNode, inputs ) || uniform( this.color ).onRenderUpdate( () => this.color );

	}

	/**
	 * Setups the emitted light.
	 *
	 * @param {Object} inputs - The position, density and value of the volume.
	 * @return {?Node<vec3>} The emitted light.
	 */
	setupEmission( inputs ) {

		return getNode( this.emissiveNode, inputs );

	}

	/**
	 * Setups the light of the scene that is scattered towards the camera. It is called for every light.
	 *
	 * @param {Object} inputs - The inputs.
	 * @param {Node<vec3>} inputs.position - The position in world space.
	 * @param {Node<vec3>} inputs.rayDirection - The normalized view direction.
	 * @param {Node<vec3>} inputs.normal - The normal of the volume in world space.
	 * @param {Node<float>} inputs.density - The optical depth of the volume around the position.
	 * @param {Node<float>} inputs.ridge - The difference of optical depth caused by small details.
	 * @param {Node<float>} inputs.lightDepth - The optical depth of the volume in front of the light, including `shadowIntensity`.
	 * @param {Node<vec3>} inputs.lightDirection - The normalized direction towards the light in world space.
	 * @param {Node<vec3>} inputs.lightColor - The color of the light that arrives at the position, without the shadow of the volume.
	 * @param {?Light} inputs.light - The light, or `null` if the node represents several lights.
	 * @return {Node<vec3>} The scattered light.
	 */
	setupDirectLight( { position, rayDirection, normal, density, ridge, lightDepth, lightDirection, lightColor, light } ) {

		const shadowIntensity = uniform( this.shadowIntensity ).onRenderUpdate( () => this.shadowIntensity );
		const anisotropy = uniform( this.anisotropy ).onRenderUpdate( () => this.anisotropy );

		const cosTheta = dot( rayDirection, lightDirection ).toVar();
		const opticalDepth = max( lightDepth.add( ridge.mul( shadowIntensity ) ), 0 ).toVar();
		const coverage = mix( 0.4, 1, exp( density.mul( - 2 ) ).oneMinus() );

		if ( light !== null && light.isPointLight === true ) {

			// light that is transmitted, and light that is reflected by dense smoke like by a diffuse surface

			const transmitted = phaseHG( cosTheta, anisotropy.mul( 0.7 ) ).mul( exp( opticalDepth.negate() ) ).mul( 0.5 );

			const wrap = saturate( dot( normal, lightDirection ).mul( 0.6 ).add( 0.4 ) );
			const reflected = wrap.mul( wrap ).mul( coverage ).add( 0.06 ).mul( exp( opticalDepth.mul( - 0.5 ) ) ).div( Math.PI );

			// the light can be inside of the volume, where it would be infinitely bright

			const toLight = lightPosition( light ).sub( position ).toVar();
			const distanceSquared = dot( toLight, toLight ).toVar();

			return lightColor.mul( transmitted.add( reflected ) ).mul( distanceSquared.div( distanceSquared.add( 0.15 ) ) );

		}

		// light that bounced comes from all around, so small details barely shadow it

		const diffusedDepth = max( lightDepth.add( ridge.mul( shadowIntensity ).mul( 0.25 ) ), 0 ).toVar();

		const scattering = float( 0 ).toVar();

		// each octave is a further bounce: less directional and less absorbed, so light that comes from
		// behind makes the smoke glow

		for ( let octave = 0; octave < 3; octave ++ ) {

			const g = anisotropy.mul( 0.5 ** octave );
			const phase = mix( phaseHG( cosTheta, g ), phaseHG( cosTheta, g.mul( - 0.45 ) ), 0.35 );

			scattering.addAssign( phase.mul( exp( ( octave === 0 ? opticalDepth : diffusedDepth ).mul( - ( 0.25 ** octave ) ) ) ).mul( 0.75 ** octave ) );

		}

		// dense smoke has a high albedo and reflects the light like a diffuse surface

		const wrap = saturate( dot( normal, lightDirection ).mul( 0.5 ).add( 0.5 ) );

		scattering.addAssign( wrap.mul( wrap ).mul( exp( diffusedDepth.mul( - 0.5 ) ) ).mul( coverage ).div( Math.PI ) );

		return lightColor.mul( scattering );

	}

	/**
	 * Deforms the outline of a particle, so it never looks like a ball, and samples the noise on the surface of a
	 * sphere that belongs to it.
	 *
	 * @private
	 * @param {Object} inputs - The inputs of the point.
	 * @param {number} frequency - The frequency of the noise.
	 * @param {number} rise - How much the noise moves along the particle over its life.
	 * @param {Node<float>|number} roughness - The weight of the finer noise.
	 * @return {Object} The falloff towards the outline, the height of the sphere and the noise.
	 */
	_setupPointNoise( { corner, radius, age, seed, stretch }, frequency, rise, roughness ) {

		const detail = uniform( this.detail ).onRenderUpdate( () => this.detail );
		const detailScale = uniform( this.detailScale ).onRenderUpdate( () => this.detailScale );

		const bend = tileableNoise( vec3( corner.mul( radius ).mul( detailScale ).mul( 0.5625 ), age.mul( 0.2 ) ).add( seed.zxy ) ).xy.sub( 0.5 );
		const bentCorner = corner.add( bend.mul( saturate( detail ) ).mul( 1.9 ) ).toVar();
		const falloff = dot( bentCorner, bentCorner ).oneMinus().toVar();

		If( falloff.lessThanEqual( 0 ), () => {

			Discard();

		} );

		const height = sqrt( falloff ).toVar();

		const position = vec3( corner.x, corner.y.mul( stretch ), height.mul( 0.8 ) )
			.mul( radius ).mul( detailScale.mul( frequency ) )
			.add( seed )
			.add( vec3( 0, age.mul( rise ), age.mul( 0.14 ) ) ).toVar();

		const noiseLow = tileableNoise( position ).toVar();
		const noiseHigh = tileableNoise( position.mul( 2.3 ).add( noiseLow.xyz.mul( 0.08 ) ) ).toVar();
		const lump = mix( noiseLow.w, noiseHigh.y.sub( 0.18 ), roughness ).toVar();

		return { falloff, height, noiseLow, noiseHigh, lump };

	}

}

/**
 * Returns the node of a property that is either a node or a `Fn()`.
 *
 * @private
 * @param {?(FunctionNode|Node)} node - The node or the function.
 * @param {Object} inputs - The inputs of the function.
 * @return {?Node} The node.
 */
function getNode( node, inputs ) {

	return typeof node === 'function' ? node( inputs ) : node;

}

export { VolumetricParticlesMaterial };
