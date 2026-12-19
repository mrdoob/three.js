import Node from '../core/Node.js';
import NodeMaterial from '../../materials/nodes/NodeMaterial.js';
import ChainMap from '../../renderers/common/ChainMap.js';
import { NodeUpdateType } from '../core/constants.js';
import { property, vec4 } from '../tsl/TSLBase.js';
import { positionWorld } from '../accessors/Position.js';
import { NoBlending, VSMShadowMap } from '../../constants.js';
import { ShadowCasterVolume } from '../../lights/ShadowCasterVolume.js';
import { Vector3 } from '../../math/Vector3.js';

const _shadowMaterialLib = /*@__PURE__*/ new WeakMap();
const _shadowRenderObjectLibrary = /*@__PURE__*/ new ChainMap();
const _shadowRenderObjectKeys = [];
const _lightPosition = /*@__PURE__*/ new Vector3();
const _lightDirection = /*@__PURE__*/ new Vector3();

/**
 * Retrieves or creates a shadow material for the given light source.
 *
 * This function checks if a shadow material already exists for the provided light.
 * If not, it creates a new `NodeMaterial` configured for shadow rendering and stores it
 * in the `shadowMaterialLib` for future use.
 *
 * @private
 * @function
 * @param {Light} light - The light source for which the shadow material is needed.
 *                         If the light is a point light, a depth node is calculated
 *                         using the linear shadow distance.
 * @returns {NodeMaterial} The shadow material associated with the given light.
 */
const _getShadowMaterial = ( light ) => {

	let material = _shadowMaterialLib.get( light );

	if ( material === undefined ) {

		material = new NodeMaterial();
		material.colorNode = vec4( 0, 0, 0, 1 );
		material.isShadowPassMaterial = true; // Use to avoid other overrideMaterial override material.colorNode unintentionally when using material.shadowNode
		material.name = 'ShadowMaterial';
		material.blending = NoBlending;
		material.fog = false;

		_shadowMaterialLib.set( light, material );

	}

	return material;

};

/**
 * Disposes the shadow material for the given light source.
 *
 * @private
 * @param {Light} light - The light source.
 */
const _disposeShadowMaterial = ( light ) => {

	const material = _shadowMaterialLib.get( light );

	if ( material !== undefined ) {

		material.dispose();
		_shadowMaterialLib.delete( light );

	}

};

/**
 * Creates a function to render shadow objects in a scene.
 *
 * @private
 * @function
 * @param {Renderer} renderer - The renderer.
 * @param {LightShadow} shadow - The light shadow object containing shadow properties.
 * @param {number} shadowType - The type of shadow map (e.g., BasicShadowMap).
 * @return {shadowRenderObjectFunction} A function that renders shadow objects.
 */
const _getShadowRenderObjectFunction = ( renderer, shadow, shadowType ) => {

	_shadowRenderObjectKeys[ 0 ] = renderer;
	_shadowRenderObjectKeys[ 1 ] = shadow;

	let renderObjectFunction = _shadowRenderObjectLibrary.get( _shadowRenderObjectKeys );

	if ( renderObjectFunction === undefined || renderObjectFunction.shadowType !== shadowType ) {

		renderObjectFunction = ( object, scene, _camera, geometry, material, group, lightsNode, clippingContext, passId ) => {

			if ( ( object.castShadow === true || ( object.receiveShadow && shadowType === VSMShadowMap ) ) && ( renderObjectFunction.casterVolume === null || renderObjectFunction.casterVolume.intersectsObject( object ) ) ) {

				object.onBeforeShadow( renderer, object, _camera, shadow.camera, geometry, scene.overrideMaterial, group );

				renderer.renderObject( object, scene, _camera, geometry, material, group, lightsNode, clippingContext, passId );

				object.onAfterShadow( renderer, object, _camera, shadow.camera, geometry, scene.overrideMaterial, group );

			}

		};

		renderObjectFunction.shadowType = shadowType;

		// Set before each update of the shadow map by `setCasterVolume`.
		renderObjectFunction.casterVolume = null;

		_shadowRenderObjectLibrary.set( _shadowRenderObjectKeys, renderObjectFunction );

	}

	_shadowRenderObjectKeys[ 0 ] = null;
	_shadowRenderObjectKeys[ 1 ] = null;

	return renderObjectFunction;

};

/**
 * Base class for all shadow nodes.
 *
 * Shadow nodes encapsulate shadow related logic and are always coupled to lighting nodes.
 * Lighting nodes might share the same shadow node type or use specific ones depending on
 * their requirements.
 *
 * @augments Node
 */
class ShadowBaseNode extends Node {

	static get type() {

		return 'ShadowBaseNode';

	}

	/**
	 * Constructs a new shadow base node.
	 *
	 * @param {Light} light - The shadow casting light.
	 * @param {LightShadow} [shadow=light.shadow] - The light shadow.
	 */
	constructor( light, shadow = light.shadow ) {

		super();

		/**
		 * The shadow casting light.
		 *
		 * @type {Light}
		 */
		this.light = light;

		/**
		 * The light shadow which defines the properties light's
		 * shadow.
		 *
		 * @type {LightShadow}
		 */
		this.shadow = shadow;

		/**
		 * A Weak Map holding the current frame ID per camera. Used
		 * to control the update of shadow maps.
		 *
		 * @type {WeakMap<Camera,number>}
		 * @private
		 */
		this._cameraFrameId = new WeakMap();

		/**
		 * Describes the render call that last updated the shadow map. Used
		 * to share the shadow map with render calls nested in that one.
		 *
		 * @type {{frameId: number, callDepth: number, sceneId: number, layersMask: number}}
		 * @private
		 */
		this._lastUpdate = { frameId: - 1, callDepth: 0, sceneId: - 1, layersMask: 0 };

		/**
		 * The region casters have to be in when the light's shadow is culled to the camera's view.
		 * Created lazily when `cullToCamera` is enabled.
		 *
		 * @type {?ShadowCasterVolume}
		 * @private
		 */
		this._casterVolume = null;

		/**
		 * Overwritten since shadows are updated by default per render.
		 *
		 * @type {string}
		 * @default 'render'
		 */
		this.updateBeforeType = NodeUpdateType.RENDER;

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isShadowBaseNode = true;

	}

	isCacheable( /*builder*/ ) {

		return false;

	}

	/**
	 * Retrieves or creates a shadow material for the shadow casting light source.
	 *
	 * This method checks if a shadow material already exists for the provided light in the internal library.
	 * If not, it creates a new `NodeMaterial` configured for shadow rendering and stores it for future use.
	 *
	 * @return {NodeMaterial} The shadow material associated with the given light.
	 */
	getShadowMaterial() {

		return _getShadowMaterial( this.light );

	}

	/**
	 * Disposes the shadow material for the shadow casting light source.
	 */
	disposeShadowMaterial() {

		_disposeShadowMaterial( this.light );

	}

	/**
	 * Returns a function to render shadow objects in a scene for the given light shadow and renderer.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @param {LightShadow} [shadow=this.light.shadow] - The light shadow object containing shadow properties.
	 * @return {Function} A function that renders shadow objects.
	 */
	getShadowRenderObjectFunction( renderer, shadow = this.light.shadow ) {

		return _getShadowRenderObjectFunction( renderer, shadow, renderer.shadowMap.type );

	}

	/**
	 * Narrows the casters of the shadow map to those that can cast a shadow into what the camera sees, when
	 * the light's shadow has `cullToCamera` set. The given render object function then skips the other casters.
	 *
	 * @param {Function} renderObjectFunction - The function the renderer uses to draw the shadow map's casters.
	 * @param {Camera} camera - The camera that looks at the scene.
	 * @return {boolean} Whether the casters are narrowed.
	 */
	setCasterVolume( renderObjectFunction, camera ) {

		const { light, shadow } = this;

		const cull = shadow.cullToCamera === true && light.isDirectionalLight === true;

		renderObjectFunction.casterVolume = null;

		if ( cull === false ) return false;

		if ( this._casterVolume === null ) {

			this._casterVolume = new ShadowCasterVolume();

		}

		// The light travels from the light toward its target.
		_lightDirection.setFromMatrixPosition( light.target.matrixWorld ).sub( _lightPosition.setFromMatrixPosition( light.matrixWorld ) ).normalize();

		if ( this._casterVolume.setFromCamera( camera, _lightDirection ) === false ) return false;

		renderObjectFunction.casterVolume = this._casterVolume;

		return true;

	}

	/**
	 * Setups the shadow position node which is by default the predefined TSL node object `shadowPositionWorld`.
	 *
	 * @param {NodeBuilder} object - A configuration object that must at least hold a material reference.
	 */
	setupShadowPosition( { context, material } ) {

		// Use assign inside an Fn()

		shadowPositionWorld.assign( material.receivedShadowPositionNode || context.shadowPositionWorld || positionWorld );

	}

	/**
	 * Updates the shadow. Must be implemented by subclasses.
	 *
	 * @abstract
	 * @param {NodeFrame} frame - A reference to the current node frame.
	 */
	updateShadow( /*frame*/ ) {}

	/**
	 * Returns `true` if the shadow map must be rendered for the given frame. The shadow
	 * map is rendered once per camera and frame. Renders nested in the one that has
	 * updated the shadow map in the current frame share it.
	 *
	 * @param {NodeFrame} frame - A reference to the current node frame.
	 * @return {boolean} Whether the shadow map must be rendered.
	 */
	needsRefresh( frame ) {

		const { frameId, camera, scene } = frame;

		if ( this._cameraFrameId.get( camera ) === frameId ) return false;

		const lastUpdate = this._lastUpdate;

		const hasMatchingShadows =
			lastUpdate.frameId === frameId &&
			lastUpdate.sceneId === scene.id &&
			lastUpdate.layersMask === camera.layers.mask;

		const isNestedRender = frame.renderer._callDepth > lastUpdate.callDepth;

		return ( hasMatchingShadows && isNestedRender ) === false;

	}

	/**
	 * The implementation performs the update of the shadow map if necessary.
	 *
	 * @param {NodeFrame} frame - A reference to the current node frame.
	 */
	updateBefore( frame ) {

		// do not render shadow maps during precompilation

		if ( frame.renderer._precompilationState !== null ) return false;

		const { shadow } = this;

		let needsUpdate = shadow.needsUpdate || shadow.autoUpdate;

		if ( needsUpdate ) {

			needsUpdate = this.needsRefresh( frame );

			this._cameraFrameId.set( frame.camera, frame.frameId );

		}

		if ( needsUpdate ) {

			const lastUpdate = this._lastUpdate;

			lastUpdate.frameId = frame.frameId;
			lastUpdate.callDepth = frame.renderer._callDepth;
			lastUpdate.sceneId = frame.scene.id;
			lastUpdate.layersMask = frame.camera.layers.mask;

			this.updateShadow( frame );

			shadow.needsUpdate = false;

		}

	}

}

/**
 * TSL object that represents the world space position used to look up the shadow map when receiving
 * shadows. Defaults to `positionWorld`. It is replaced by `material.receivedShadowPositionNode`
 * if set, or by the ray sample position when rendering volumetric lighting.
 *
 * @tsl
 * @type {Node<vec3>}
 */
export const shadowPositionWorld = /*@__PURE__*/ property( 'vec3', 'shadowPositionWorld' );

export default ShadowBaseNode;
