import NodeMaterial from './NodeMaterial.js';
import VolumetricLightingModel from '../../nodes/functions/VolumetricLightingModel.js';
import { BackSide } from '../../constants.js';

/**
 * Volume node material. Renders a raymarched volume that is only lit by
 * point, spot and rect area lights; directional, ambient and environment
 * lighting are ignored.
 *
 * The rays start where they enter the bounding box of the geometry, or at the
 * camera if it is inside.
 *
 * If {@link NodeMaterial#depthNode} is set, it is interpreted as the scene
 * depth at which the rays end, so that all steps are spent on the visible
 * part of the volume.
 *
 * @augments NodeMaterial
 */
class VolumeNodeMaterial extends NodeMaterial {

	static get type() {

		return 'VolumeNodeMaterial';

	}

	/**
	 * Constructs a new volume node material.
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
		this.isVolumeNodeMaterial = true;

		/**
		 * Number of steps used for raymarching, taken by the longest ray through the
		 * volume, the diagonal of its bounding box. Shorter rays take fewer steps at
		 * the same distance between samples.
		 *
		 * @type {number}
		 * @default 25
		 */
		this.steps = 25;

		/**
		 * Offsets the distance a ray has been traveled through a volume, as a
		 * fraction of one raymarching step. Can be used to implement dithering
		 * (e.g. per-pixel noise in the range `[0,1)`) to reduce banding.
		 *
		 * @type {?Node<float>}
		 * @default null
		 */
		this.offsetNode = null;

		/**
		 * Function used for scattering calculations. It receives `{ positionRay }`,
		 * the current ray position in world space, and returns the density of
		 * the volume for that raymarching step. The density defines how much
		 * light is scattered and how much of what is behind is absorbed.
		 *
		 * @type {?(Function|FunctionNode)}
		 * @default null
		 */
		this.scatteringNode = null;

		/**
		 * Function used for emissive calculations. It receives `{ positionRay }`,
		 * the current ray position in world space, and returns the light emitted
		 * by the volume for that raymarching step, regardless of the lights in
		 * the scene.
		 *
		 * @type {?(Function|FunctionNode)}
		 * @default null
		 */
		this.scatteringEmissiveNode = null;

		/**
		 * Defines how much light is scattered forward or backward, in the range
		 * `[-1,1]`. The volume looks brighter when looking towards a light with
		 * positive values, and away from it with negative values. By default, light
		 * is scattered equally in all directions. Ignored by rect area lights.
		 *
		 * @type {?Node<float>}
		 * @default null
		 */
		this.scatteringAnisotropyNode = null;

		this.lights = true;

		this.transparent = true;
		this.side = BackSide;

		this.premultipliedAlpha = true;

		this.depthTest = false;
		this.depthWrite = false;

		this.setValues( parameters );

	}

	setupLightingModel() {

		return new VolumetricLightingModel();

	}

	setupPremultipliedAlpha( builder, outputNode ) {

		return outputNode; // the lighting model returns premultiplied light

	}

}

export default VolumeNodeMaterial;
