import { BufferGeometry, Object3D, Sphere, StorageInstancedBufferAttribute, Vector3 } from 'three/webgpu';

/**
 * GPU particles that are rendered as a continuous volume, like smoke and fire.
 *
 * The object emits the particles, its material defines how they are born, how they move and how they look. They are
 * born in the local space of the object and then move freely in world space, so the object can be transformed at any
 * time and leaves a continuous trail when it moves.
 *
 * The particles are simulated and rendered by a {@link VolumetricParticlesPassNode}, they are not visible without it:
 *
 * ```js
 * const material = new VolumetricParticlesMaterial( { color: 0x888888 } );
 *
 * material.emitNode = Fn( ( { position, velocity, life, random } ) => {
 *
 * 	position.assign( vec3( random(), 0, random() ) );
 * 	velocity.assign( vec3( 0, 1, 0 ) );
 * 	life.assign( random().add( 2 ) );
 *
 * } );
 *
 * material.radiusNode = Fn( ( { age } ) => age.add( 0.2 ) );
 * material.densityNode = Fn( ( { age } ) => age.oneMinus() );
 *
 * const smoke = new VolumetricParticles( material );
 * smoke.maxCount = 1000;
 * smoke.emitRate = 200;
 * smoke.bounds.set( new THREE.Vector3( 0, 2, 0 ), 3 );
 * scene.add( smoke );
 *
 * const smokePass = volumetricParticlesPass( scene, camera );
 * ```
 *
 * Volumes that overlap should be rendered as one, so they hide each other correctly. This is the case if one of
 * them is a child of the other one:
 *
 * ```js
 * smoke.add( flames );
 * ```
 *
 * The parent provides the bounds. Such a volume can have one material that is lit and one that only emits light (`lights`
 * is `false`), the first one of each kind is used.
 *
 * If `visible` is `false`, the particles are paused.
 *
 * @augments Object3D
 * @three_import import { VolumetricParticles } from 'three/addons/objects/VolumetricParticles.js';
 */
class VolumetricParticles extends Object3D {

	/**
	 * Constructs new volumetric particles.
	 *
	 * @param {VolumetricParticlesMaterial} material - The motion and the look of the particles, which can be shared by several instances.
	 */
	constructor( material ) {

		super();

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isVolumetricParticles = true;

		this.type = 'VolumetricParticles';

		/**
		 * The motion and the look of the particles.
		 *
		 * @type {VolumetricParticlesMaterial}
		 */
		this.material = material;

		/**
		 * The maximum number of particles alive at the same time. It must be set before the particles are used
		 * for the first time.
		 *
		 * @type {number}
		 * @default 1000
		 */
		this.maxCount = 1000;

		/**
		 * The number of particles that are simulated and rendered, which is limited by `maxCount`. If fewer particles are
		 * alive, a lower value saves the costs of the other ones. Unlike `maxCount`, it can be changed at any time. It should
		 * not be less than `emitRate` multiplied by the longest life.
		 *
		 * @type {number}
		 * @default Infinity
		 */
		this.count = Infinity;

		/**
		 * The number of particles emitted per second.
		 *
		 * @type {number}
		 * @default 100
		 */
		this.emitRate = 100;

		/**
		 * The bounds of the volume in the local space of the object. The slices and the shadow planes
		 * are distributed inside of it, so it should enclose the particles tightly.
		 *
		 * @type {Sphere}
		 */
		this.bounds = new Sphere( new Vector3(), 2 );

		// state of the simulation

		this._geometry = null; // created when it is used for the first time, so `maxCount` can be set before
		this._pending = 0; // particles to emit in the next step
		this._time = 0; // simulated seconds
		this._usedCount = 0; // particles that are simulated and rendered
		this._replacedCount = 0; // particles that were emitted since `count` got lower
		this._frameId = - 1;

	}

	/**
	 * The geometry with the state of the particles, which is updated on the GPU. Like in a geometry for {@link Points}, every
	 * particle is a vertex:
	 *
	 * - `position`: The position in world space, `w` is the normalized age. A particle is alive if it is less than `1`.
	 * - `velocity`: The velocity in world space, `w` is the life in seconds.
	 * - `data`: The custom state of the material.
	 *
	 * @type {BufferGeometry}
	 * @readonly
	 */
	get geometry() {

		if ( this._geometry === null ) {

			const { maxCount } = this;

			const position = new StorageInstancedBufferAttribute( maxCount, 4 );

			// particles start with an age of 1, which means they are not alive

			for ( let i = 0; i < maxCount; i ++ ) position.setW( i, 1 );

			this._geometry = new BufferGeometry();
			this._geometry.setAttribute( 'position', position );
			this._geometry.setAttribute( 'velocity', new StorageInstancedBufferAttribute( maxCount, 4 ) );
			this._geometry.setAttribute( 'data', new StorageInstancedBufferAttribute( maxCount, 4 ) );

		}

		return this._geometry;

	}

	/**
	 * Emits the given number of particles at once, in addition to {@link VolumetricParticles#emitRate}.
	 * They are born in the next step of the simulation.
	 *
	 * @param {number} count - The number of particles.
	 */
	emit( count ) {

		this._pending += count;

	}

	/**
	 * Returns new particles of the same kind. They are simulated independently, but share
	 * the material of this instance.
	 *
	 * @param {boolean} [recursive=true] - Whether the children are cloned as well.
	 * @return {VolumetricParticles} The new particles.
	 */
	clone( recursive ) {

		return new this.constructor( this.material ).copy( this, recursive );

	}

	/**
	 * Copies the transformation, the bounds and the settings of the given instance, but not its material.
	 *
	 * @param {VolumetricParticles} source - The instance to copy.
	 * @param {boolean} [recursive=true] - Whether the children are cloned as well.
	 * @return {VolumetricParticles} A reference to this instance.
	 */
	copy( source, recursive ) {

		super.copy( source, recursive );

		this.maxCount = source.maxCount;
		this.count = source.count;
		this.emitRate = source.emitRate;
		this.bounds.copy( source.bounds );

		return this;

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever this instance is no longer used in your app. The material is not disposed, as it
	 * can be shared.
	 *
	 * @fires VolumetricParticles#dispose
	 */
	dispose() {

		this.dispatchEvent( { type: 'dispose' } );

		if ( this._geometry !== null ) {

			for ( const attribute of Object.values( this._geometry.attributes ) ) attribute.dispose();

			this._geometry.dispose();
			this._geometry = null;
			this._usedCount = 0;

		}

	}

}

export { VolumetricParticles };
