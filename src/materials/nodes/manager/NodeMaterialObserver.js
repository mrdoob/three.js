import { RenderObjectRefreshType, DynamicDrawUsage } from '../../../constants.js';
import { NodeUpdateType } from '../../../nodes/core/constants.js';
import { modelNormalMatrix, modelWorldMatrixInverse } from '../../../nodes/accessors/ModelNode.js';

const refreshUniforms = [
	'alphaMap',
	'alphaTest',
	'anisotropy',
	'anisotropyMap',
	'anisotropyRotation',
	'aoMap',
	'aoMapIntensity',
	'attenuationColor',
	'attenuationDistance',
	'bumpMap',
	'bumpScale',
	'clearcoat',
	'clearcoatMap',
	'clearcoatNormalMap',
	'clearcoatNormalScale',
	'clearcoatRoughness',
	'clearcoatRoughnessMap',
	'color',
	'dashOffset',
	'dashSize',
	'diffuseRoughness',
	'diffuseRoughnessMap',
	'dispersion',
	'displacementBias',
	'displacementMap',
	'displacementScale',
	'emissive',
	'emissiveIntensity',
	'emissiveMap',
	'envMap',
	'envMapIntensity',
	'envMapRotation',
	'gapSize',
	'gradientMap',
	'ior',
	'iridescence',
	'iridescenceIOR',
	'iridescenceMap',
	'iridescenceThicknessMap',
	'iridescenceThicknessMaximum',
	'iridescenceThicknessMinimum',
	'lightMap',
	'lightMapIntensity',
	'linewidth',
	'map',
	'matcap',
	'metalness',
	'metalnessMap',
	'normalMap',
	'normalScale',
	'opacity',
	'reflectivity',
	'refractionRatio',
	'retroreflectivity',
	'rotation',
	'roughness',
	'roughnessMap',
	'scale',
	'sheen',
	'sheenColor',
	'sheenColorMap',
	'sheenRoughness',
	'sheenRoughnessMap',
	'shininess',
	'size',
	'specular',
	'specularColor',
	'specularColorMap',
	'specularIntensity',
	'specularIntensityMap',
	'specularMap',
	'steps',
	'thickness',
	'thicknessMap',
	'transmission',
	'transmissionMap',
	'wireframe'
];


/**
 * The material properties monitored for node materials with monitored node inputs.
 *
 * @private
 * @type {Array<string>}
 */
const nodeRefreshUniforms = [ 'wireframe' ];

/**
 * Holds the material data of node materials with monitored node inputs.
 *
 * @private
 * @type {WeakMap<Material,Object>}
 */
const _nodeMaterialCache = new WeakMap();

/**
 * A WeakMap to cache lights data for node materials.
 * Cache lights data by render ID to avoid unnecessary recalculations.
 *
 * @private
 * @type {WeakMap<LightsNode,Object>}
 */
const _lightsCache = new WeakMap();

/**
 * Holds the material data for comparison.
 *
 * @private
 * @type {WeakMap<Material,Object>}
 */
const _materialCache = new WeakMap();

/**
 * Holds the geometry data for comparison.
 *
 * @private
 * @type {WeakMap<BufferGeometry,Object>}
 */
const _geometryCache = new WeakMap();

/**
 * Holds the texture data for comparison.
 *
 * @private
 * @type {WeakMap<Texture,Object>}
 */
const _textureCache = new WeakMap();

/**
 * Holds the output target data for comparison.
 *
 * @private
 * @type {WeakMap<RenderTarget|CanvasTarget,Object>}
 */
const _outputTargetCache = new WeakMap();

/**
 * This class is used by {@link WebGPURenderer} as management component.
 * It's primary purpose is to determine whether render objects require a
 * refresh right before they are going to be rendered or not.
 */
class NodeMaterialObserver {

	/**
	 * Constructs a new node material observer.
	 *
	 * @param {NodeBuilder} builder - The node builder.
	 */
	constructor( builder ) {

		/**
		 * A node material can be used by more than one render object so the
		 * monitor must maintain a list of render objects.
		 *
		 * @type {WeakMap<RenderObject,Object>}
		 */
		this.renderObjects = new WeakMap();

		/**
		 * Whether the builder's context uses node objects or not.
		 *
		 * @type {boolean}
		 */
		this.hasNode = this.containsNode( builder );

		/**
		 * Whether the node builder's context uses node objects or not.
		 *
		 * @type {boolean}
		 */
		this.hasContextNode = this.containsContextNode( builder );

		/**
		 * The node inputs of the material which are monitored per render object.
		 * `null` if the inputs can not be monitored. Resolved with the first refresh check.
		 *
		 * @type {?Array<Node>|undefined}
		 */
		this.nodeInputs = undefined;

		/**
		 * The material data of this observer, `null` for the shared material data.
		 * Node materials with monitored node inputs have their own material data,
		 * see {@link NodeMaterialObserver#getNodeInputs}.
		 *
		 * @type {?WeakMap<Material,Object>}
		 * @default null
		 */
		this.materialCache = null;

		/**
		 * Whether the node builder's 3D object is animated or not.
		 *
		 * @type {boolean}
		 */
		this.hasAnimation = builder.object.isSkinnedMesh === true;

		/**
		 * A list of all possible material uniforms
		 *
		 * @type {Array<string>}
		 */
		this.refreshUniforms = refreshUniforms;

		/**
		 * Holds the current render ID from the node frame.
		 *
		 * @type {number}
		 * @default 0
		 */
		this.renderId = 0;

	}

	/**
	 * Returns `true` if the given render object is verified for the first time of this observer.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @return {boolean} Whether the given render object is verified for the first time of this observer.
	 */
	firstInitialization( renderObject ) {

		const hasInitialized = this.renderObjects.has( renderObject );

		if ( hasInitialized === false ) {

			this.getRenderObjectData( renderObject );

			return true;

		}

		return false;

	}

	/**
	 * Returns `true` if the given 3D object uses instance buffers with dynamic draw usage.
	 * Such buffers must be uploaded once per render so the render object requires a full refresh.
	 *
	 * @param {Object3D} object - The 3D object.
	 * @return {boolean} Whether the given 3D object uses instance buffers with dynamic draw usage or not.
	 */
	hasDynamicInstancing( object ) {

		return object.isInstancedMesh === true && ( object.instanceMatrix.usage === DynamicDrawUsage ||
			( object.instanceColor !== null && object.instanceColor.usage === DynamicDrawUsage ) );

	}

	/**
	 * Returns `true` if the current rendering produces motion vectors.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @return {boolean} Whether the current rendering produces motion vectors or not.
	 */
	needsVelocity( renderer ) {

		const mrt = renderer.getMRT();

		return ( mrt !== null && mrt.has( 'velocity' ) );

	}

	/**
	 * Returns monitoring data for the given render object.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @return {Object} The monitoring data.
	 */
	getRenderObjectData( renderObject ) {

		let data = this.renderObjects.get( renderObject );

		if ( data === undefined ) {

			const { geometry, object } = renderObject;

			data = {
				geometryId: geometry.id,
				geometryVersion: this.getGeometryData( geometry )._version,
				materialVersion: this.getMaterialData( renderObject.material )._version,
				attributesDisposeVersion: renderObject._geometries.attributes.disposeVersion,
				worldMatrix: object.matrixWorld.clone()
			};

			if ( object.center ) {

				data.center = object.center.clone();

			}

			if ( object.morphTargetInfluences ) {

				data.morphTargetInfluences = object.morphTargetInfluences.slice();

			}

			if ( object.isInstancedMesh === true ) {

				data.instanceMatrix = object.instanceMatrix;
				data.instanceMatrixVersion = object.instanceMatrix.version;
				data.instanceColor = object.instanceColor;
				data.instanceColorVersion = object.instanceColor !== null ? object.instanceColor.version : null;
				data.morphTextureVersion = object.morphTexture !== null ? object.morphTexture.version : null;

			}

			if ( object.isBatchedMesh === true ) {

				data.matricesTextureVersion = object._matricesTexture.version;
				data.colorsTextureVersion = object._colorsTexture !== null ? object._colorsTexture.version : null;
				data.indirectTextureVersion = object._indirectTexture.version;

			}

			if ( renderObject.bundle !== null ) {

				data.version = renderObject.bundle.version;

			}

			// global data

			data.outputTarget = this.getOutputTarget( renderObject.renderer );
			data.outputTargetVersion = this.getOutputTargetData( data.outputTarget, renderObject.context )._version;

			const { environment, environmentIntensity, environmentRotation } = renderObject.scene;

			data.environmentIntensity = environmentIntensity;
			data.environmentRotation = environmentRotation.clone();
			data.environmentVersion = environment !== null ? this.getTextureData( environment )._version : null;

			data.lights = this.getLightsData( renderObject.lightsNode.getBuiltinLights(), [] );

			this.renderObjects.set( renderObject, data );

		}

		return data;

	}

	/**
	 * Returns the current output target of the given renderer. That is the active
	 * render target or, if none is set, the output render target or the canvas target.
	 *
	 * @param {Renderer} renderer - The renderer.
	 * @return {RenderTarget|CanvasTarget} The output target.
	 */
	getOutputTarget( renderer ) {

		const renderTarget = renderer.getRenderTarget();

		return renderTarget !== null ? renderTarget : ( renderer.getOutputRenderTarget() || renderer.getCanvasTarget() );

	}

	/**
	 * Returns an output target data structure holding the size of the given output
	 * target for monitoring. Its version is incremented whenever a size change is observed.
	 *
	 * @param {RenderTarget|CanvasTarget} outputTarget - The output target.
	 * @param {RenderContext} renderContext - The render context.
	 * @return {Object} An object for monitoring the output target size.
	 */
	getOutputTargetData( outputTarget, renderContext ) {

		const { width, height } = renderContext;

		let data = _outputTargetCache.get( outputTarget );

		if ( data === undefined ) {

			data = { _version: 0, width, height };

			_outputTargetCache.set( outputTarget, data );

		} else if ( data.width !== width || data.height !== height ) {

			data.width = width;
			data.height = height;
			data._version ++;

		}

		return data;

	}

	/**
	 * Returns an attribute data structure holding the attributes versions for
	 * monitoring.
	 *
	 * @param {Object} attributes - The geometry attributes.
	 * @return {Object} An object for monitoring the versions of attributes.
	 */
	getAttributesData( attributes ) {

		const attributesData = {};

		for ( const name in attributes ) {

			const attribute = attributes[ name ];

			attributesData[ name ] = {
				id: attribute.isInterleavedBufferAttribute ? attribute.data.uuid : attribute.id,
				version: attribute.isInterleavedBufferAttribute ? attribute.data.version : attribute.version,
			};

		}

		return attributesData;

	}

	/**
	 * Returns `true` if the node builder's context (e.g. material) uses node properties.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {boolean} Whether the node builder's context uses node properties or not.
	 */
	containsNode( builder ) {

		// material

		const material = builder.material;

		for ( const property in material ) {

			if ( material[ property ] && material[ property ].isNode )
				return true;

		}

		// context

		return this.containsContextNode( builder );

	}

	/**
	 * Returns `true` if the node builder's context uses node properties.
	 *
	 * @param {NodeBuilder} builder - The current node builder.
	 * @return {boolean} Whether the node builder's context uses node properties or not.
	 */
	containsContextNode( builder ) {

		const context = builder.context;

		return !! ( context.modelViewMatrix || context.modelNormalViewMatrix || context.getAO || context.getShadow || context.getGI );

	}

	/**
	 * Returns a geometry data structure holding the geometry property values for
	 * monitoring.
	 *
	 * @param {BufferGeometry} geometry - The geometry.
	 * @return {Object} An object for monitoring geometry properties.
	 */
	getGeometryData( geometry ) {

		let data = _geometryCache.get( geometry );

		if ( data === undefined ) {

			data = {
				_renderId: - 1,
				_version: 0,

				attributes: this.getAttributesData( geometry.attributes ),
				indexId: geometry.index ? geometry.index.id : null,
				indexVersion: geometry.index ? geometry.index.version : null,
				drawRange: { start: geometry.drawRange.start, count: geometry.drawRange.count }
			};

			// force refresh on dispose

			geometry.addEventListener( 'dispose', () => {

				data._version ++;

			} );

			_geometryCache.set( geometry, data );

		}

		return data;

	}

	/**
	 * Returns a texture data structure holding the texture state for
	 * monitoring.
	 *
	 * @param {Texture} texture - The texture.
	 * @return {Object} An object for monitoring the texture.
	 */
	getTextureData( texture ) {

		let data = _textureCache.get( texture );

		if ( data === undefined ) {

			data = { _version: 0 };

			// force refresh on dispose

			const onDispose = () => {

				data._version ++;

			};

			if ( texture.renderTarget !== null ) {

				texture.renderTarget.addEventListener( 'dispose', onDispose );

			} else {

				texture.addEventListener( 'dispose', onDispose );

			}

			_textureCache.set( texture, data );

		}

		return data;

	}

	/**
	 * Returns a data structure holding the uv transformation of the given
	 * texture for monitoring.
	 *
	 * @param {Texture} texture - The texture.
	 * @return {Object} An object for monitoring the uv transformation.
	 */
	getTextureTransformData( texture ) {

		return {
			offset: texture.offset.clone(),
			repeat: texture.repeat.clone(),
			center: texture.center.clone(),
			rotation: texture.rotation,
			matrix: texture.matrix.clone()
		};

	}

	/**
	 * Returns `true` if the uv transformation of the given texture has not changed.
	 *
	 * @param {Object} transformData - The monitored uv transformation.
	 * @param {Texture} texture - The texture.
	 * @return {boolean} Whether the uv transformation has not changed or not.
	 */
	equalsTextureTransform( transformData, texture ) {

		if ( texture.matrixAutoUpdate === true ) {

			return transformData.rotation === texture.rotation && transformData.offset.equals( texture.offset ) && transformData.repeat.equals( texture.repeat ) && transformData.center.equals( texture.center );

		}

		return transformData.matrix.equals( texture.matrix );

	}

	/**
	 * Returns a material data structure holding the material property values for
	 * monitoring.
	 *
	 * @param {Material} material - The material.
	 * @return {Object} An object for monitoring material properties.
	 */
	getMaterialData( material ) {

		const materialCache = this.materialCache !== null ? this.materialCache : _materialCache;

		let data = materialCache.get( material );

		if ( data === undefined ) {

			data = { _renderId: - 1, _version: 0, _properties: [] };

			for ( const property of this.refreshUniforms ) {

				const value = material[ property ];

				if ( value === undefined ) continue;

				data._properties.push( property );

				if ( value === null ) {

					data[ property ] = null; // track unset properties

				} else if ( typeof value === 'object' && value.clone !== undefined ) {

					if ( value.isTexture === true ) {

						data[ property ] = { id: value.id, version: 0, cacheVersion: this.getTextureData( value )._version, transform: this.getTextureTransformData( value ) };

					} else {

						data[ property ] = value.clone();

					}

				} else {

					data[ property ] = value;

				}

			}

			materialCache.set( material, data );

		}

		return data;

	}

	/**
	 * Returns `true` if the given render object has not changed its state.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Array<Object>} lightsData - The lights data of the current material lights.
	 * @param {number} renderId - The current render ID.
	 * @param {Object} [renderObjectData] - The monitoring data of the render object.
	 * @return {boolean} Whether the given render object is equal to its cached state or not.
	 */
	equals( renderObject, lightsData, renderId, renderObjectData = this.getRenderObjectData( renderObject ) ) {

		const { object, material, geometry } = renderObject;

		// world matrix

		if ( renderObjectData.worldMatrix.equals( object.matrixWorld ) !== true ) {

			renderObjectData.worldMatrix.copy( object.matrixWorld );

			return false;

		}

		// material

		const materialData = this.getMaterialData( renderObject.material );

		// check the material properties just once per render for all render objects

		if ( materialData._renderId !== renderId ) {

			materialData._renderId = renderId;

			let changed = false;

			const properties = materialData._properties;

			for ( let i = 0; i < properties.length; i ++ ) {

				const property = properties[ i ];
				const value = materialData[ property ];
				const mtlValue = material[ property ];

				if ( value === null || mtlValue === null || mtlValue === undefined ) {

					// a property was assigned or removed since the last observation so a new snapshot is required

					if ( value !== ( mtlValue === undefined ? null : mtlValue ) ) {

						if ( mtlValue === null || mtlValue === undefined ) {

							materialData[ property ] = null;

						} else if ( mtlValue.isTexture === true ) {

							materialData[ property ] = { id: mtlValue.id, version: mtlValue.version, cacheVersion: this.getTextureData( mtlValue )._version, transform: this.getTextureTransformData( mtlValue ) };

						} else if ( typeof mtlValue === 'object' && mtlValue.clone !== undefined ) {

							materialData[ property ] = mtlValue.clone();

						} else {

							materialData[ property ] = mtlValue;

						}

						changed = true;

					}

				} else if ( value.equals !== undefined ) {

					if ( value.equals( mtlValue ) === false ) {

						value.copy( mtlValue );

						changed = true;

					}

				} else if ( mtlValue.isTexture === true ) {

					const textureData = this.getTextureData( mtlValue );

					if ( value.id !== mtlValue.id || value.version !== mtlValue.version || value.cacheVersion !== textureData._version || this.equalsTextureTransform( value.transform, mtlValue ) === false ) {

						value.id = mtlValue.id;
						value.version = mtlValue.version;
						value.cacheVersion = textureData._version;
						value.transform.offset.copy( mtlValue.offset );
						value.transform.repeat.copy( mtlValue.repeat );
						value.transform.center.copy( mtlValue.center );
						value.transform.rotation = mtlValue.rotation;
						value.transform.matrix.copy( mtlValue.matrix );

						changed = true;

					}

				} else if ( value !== mtlValue ) {

					materialData[ property ] = mtlValue;

					changed = true;

				}

			}

			if ( changed === true ) materialData._version ++;

		}

		// a version mismatch means the material has changed since this render object was last refreshed

		if ( renderObjectData.materialVersion !== materialData._version ) {

			renderObjectData.materialVersion = materialData._version;

			return false;

		}

		const outputTargetData = this.getOutputTargetData( renderObjectData.outputTarget, renderObject.context );

		// a version mismatch means the output target has been resized since this render object was last refreshed

		if ( renderObjectData.outputTargetVersion !== outputTargetData._version ) {

			renderObjectData.outputTargetVersion = outputTargetData._version;

			return false;

		}

		// geometry

		if ( renderObjectData.geometryId !== geometry.id ) {

			renderObjectData.geometryId = geometry.id;
			renderObjectData.geometryVersion = this.getGeometryData( geometry )._version;

			return false;

		}

		const geometryData = this.getGeometryData( renderObject.geometry );

		// check the geometry properties just once per render for all render objects

		if ( geometryData._renderId !== renderId ) {

			geometryData._renderId = renderId;

			let changed = false;

			// attributes

			const attributes = geometry.attributes;
			const storedAttributes = geometryData.attributes;

			let currentAttributeCount = 0;
			let storedAttributeCount = 0;

			for ( const _ in attributes ) currentAttributeCount ++; // eslint-disable-line no-unused-vars

			for ( const name in storedAttributes ) {

				storedAttributeCount ++;

				const storedAttributeData = storedAttributes[ name ];
				const attribute = attributes[ name ];

				if ( attribute === undefined ) {

					// attribute was removed
					delete storedAttributes[ name ];

					changed = true;
					continue;

				}

				const id = attribute.isInterleavedBufferAttribute ? attribute.data.uuid : attribute.id;
				const version = attribute.isInterleavedBufferAttribute ? attribute.data.version : attribute.version;

				if ( storedAttributeData.id !== id || storedAttributeData.version !== version ) {

					storedAttributeData.id = id;
					storedAttributeData.version = version;

					changed = true;

				}

			}

			if ( storedAttributeCount !== currentAttributeCount ) {

				geometryData.attributes = this.getAttributesData( attributes );

				changed = true;

			}

			// check index

			const index = geometry.index;
			const currentIndexId = index ? index.id : null;
			const currentIndexVersion = index ? index.version : null;

			if ( geometryData.indexId !== currentIndexId || geometryData.indexVersion !== currentIndexVersion ) {

				geometryData.indexId = currentIndexId;
				geometryData.indexVersion = currentIndexVersion;

				changed = true;

			}

			// check drawRange

			if ( geometryData.drawRange.start !== geometry.drawRange.start || geometryData.drawRange.count !== geometry.drawRange.count ) {

				geometryData.drawRange.start = geometry.drawRange.start;
				geometryData.drawRange.count = geometry.drawRange.count;

				changed = true;

			}

			if ( changed === true ) geometryData._version ++;

		}

		// a version mismatch means the geometry has changed since this render object was last refreshed

		if ( renderObjectData.geometryVersion !== geometryData._version ) {

			renderObjectData.geometryVersion = geometryData._version;

			return false;

		}

		// morph targets

		if ( renderObjectData.morphTargetInfluences ) {

			let morphChanged = false;

			for ( let i = 0; i < renderObjectData.morphTargetInfluences.length; i ++ ) {

				if ( renderObjectData.morphTargetInfluences[ i ] !== object.morphTargetInfluences[ i ] ) {

					renderObjectData.morphTargetInfluences[ i ] = object.morphTargetInfluences[ i ];
					morphChanged = true;

				}

			}

			if ( morphChanged ) return false;

		}

		// instancing

		if ( object.isInstancedMesh === true ) {

			const instanceColorVersion = object.instanceColor !== null ? object.instanceColor.version : null;
			const morphTextureVersion = object.morphTexture !== null ? object.morphTexture.version : null;

			if ( renderObjectData.instanceMatrix !== object.instanceMatrix ||
				renderObjectData.instanceMatrixVersion !== object.instanceMatrix.version ||
				renderObjectData.instanceColor !== object.instanceColor ||
				renderObjectData.instanceColorVersion !== instanceColorVersion ||
				renderObjectData.morphTextureVersion !== morphTextureVersion ) {

				renderObjectData.instanceMatrix = object.instanceMatrix;
				renderObjectData.instanceMatrixVersion = object.instanceMatrix.version;
				renderObjectData.instanceColor = object.instanceColor;
				renderObjectData.instanceColorVersion = instanceColorVersion;
				renderObjectData.morphTextureVersion = morphTextureVersion;

				return false;

			}

		}

		// batching

		if ( object.isBatchedMesh === true ) {

			const colorsTextureVersion = object._colorsTexture !== null ? object._colorsTexture.version : null;

			if ( renderObjectData.matricesTextureVersion !== object._matricesTexture.version ||
				renderObjectData.colorsTextureVersion !== colorsTextureVersion ||
				renderObjectData.indirectTextureVersion !== object._indirectTexture.version ) {

				renderObjectData.matricesTextureVersion = object._matricesTexture.version;
				renderObjectData.colorsTextureVersion = colorsTextureVersion;
				renderObjectData.indirectTextureVersion = object._indirectTexture.version;

				return false;

			}

		}

		// lights

		if ( renderObjectData.lights ) {

			for ( let i = 0; i < lightsData.length; i ++ ) {

				const lightData = renderObjectData.lights[ i ];
				const currentLightData = lightsData[ i ];

				if ( lightData.map !== currentLightData.map || lightData.cacheVersion !== currentLightData.cacheVersion ||
					lightData.shadowMapWidth !== currentLightData.shadowMapWidth || lightData.shadowMapHeight !== currentLightData.shadowMapHeight ) {

					lightData.map = currentLightData.map;
					lightData.cacheVersion = currentLightData.cacheVersion;
					lightData.shadowMapWidth = currentLightData.shadowMapWidth;
					lightData.shadowMapHeight = currentLightData.shadowMapHeight;

					return false;

				}

			}

		}

		// scene

		const scene = renderObject.scene;

		if ( scene.environment !== null && material.envMap === null ) {

			const environmentVersion = this.getTextureData( scene.environment )._version;

			if ( renderObjectData.environmentIntensity !== scene.environmentIntensity ||
					renderObjectData.environmentRotation.equals( scene.environmentRotation ) === false ||
					renderObjectData.environmentVersion !== environmentVersion ) {

				renderObjectData.environmentIntensity = scene.environmentIntensity;
				renderObjectData.environmentRotation.copy( scene.environmentRotation );
				renderObjectData.environmentVersion = environmentVersion;

				return false;

			}

		}

		// center

		if ( renderObjectData.center ) {

			if ( renderObjectData.center.equals( object.center ) === false ) {

				renderObjectData.center.copy( object.center );

				return false;

			}

		}

		// bundle

		if ( renderObject.bundle !== null ) {

			renderObjectData.version = renderObject.bundle.version;

		}

		return true;

	}

	/**
	 * Returns the lights data for the given material lights.
	 *
	 * @param {Array<Light>} materialLights - The material lights.
	 * @param {Array<Object>} lights - The target array that receives the lights data.
	 * @return {Array<Object>} The lights data for the given material lights.
	 */
	getLightsData( materialLights, lights ) {

		lights.length = 0;

		for ( const light of materialLights ) {

			let data = null;

			if ( light.isSpotLight === true && light.map !== null ) {

				// only add lights that have a map

				data = { map: light.map.version, cacheVersion: this.getTextureData( light.map )._version };

			}

			if ( light.castShadow === true && light.shadow !== undefined ) {

				// resizing a shadow map recreates its textures so the bindings
				// of all related render objects must be updated

				if ( data === null ) data = {};

				data.shadowMapWidth = light.shadow.mapSize.width;
				data.shadowMapHeight = light.shadow.mapSize.height;

			}

			if ( data !== null ) lights.push( data );

		}

		return lights;

	}

	/**
	 * Returns the lights for the given lights node and render ID.
	 *
	 * @param {LightsNode} lightsNode - The lights node.
	 * @param {number} renderId - The render ID.
	 * @return {Array<Object>} The lights for the given lights node and render ID.
	 */
	getLights( lightsNode, renderId ) {

		let cached = _lightsCache.get( lightsNode );

		if ( cached === undefined ) {

			cached = { renderId: - 1, lightsData: [] };
			_lightsCache.set( lightsNode, cached );

		}

		if ( cached.renderId === renderId ) {

			return cached.lightsData;

		}

		cached.renderId = renderId;
		this.getLightsData( lightsNode.getBuiltinLights(), cached.lightsData );

		return cached.lightsData;

	}

	/**
	 * Returns `true` if a vertex buffer or the index of the given render object
	 * has been disposed since the last check.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Object} renderObjectData - The cached render object data.
	 * @return {boolean} Whether attributes of the render object have been disposed or not.
	 */
	hasDisposedAttributes( renderObject, renderObjectData ) {

		const attributes = renderObject._geometries.attributes;

		for ( const vertexBuffer of renderObject.getVertexBuffers() ) {

			if ( attributes.has( vertexBuffer ) === false ) return true;

		}

		const index = renderObject.getIndex();

		if ( index !== null && attributes.has( index ) === false ) return true;

		renderObjectData.attributesDisposeVersion = attributes.disposeVersion;

		return false;

	}

	/**
	 * Returns the inputs of the node material that the observer has to monitor in addition
	 * to the object, material and geometry state. These are the reference nodes, the uniform
	 * and texture nodes in object scope and the uniform arrays. `null` is returned if the
	 * material uses a node which values can not be monitored, e.g. a buffer or a node with
	 * an update per object which is not a uniform. In this case, the render object is always
	 * fully refreshed.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {NodeFrame} nodeFrame - The current node frame.
	 * @return {?Array<Node>} The node inputs.
	 */
	getNodeInputs( renderObject, nodeFrame ) {

		if ( this.nodeInputs !== undefined ) return this.nodeInputs;

		const nodeBuilderState = renderObject.getNodeBuilderState();
		const inputs = new Set();
		const outputs = new Set(); // uniforms which values are computed by update nodes

		let supported = this.hasContextNode === false;

		for ( const node of nodeBuilderState.updateBeforeNodes ) {

			if ( node.getUpdateBeforeType( nodeFrame ) === NodeUpdateType.OBJECT ) supported = false;

		}

		for ( const node of nodeBuilderState.updateAfterNodes ) {

			if ( node.getUpdateAfterType( nodeFrame ) === NodeUpdateType.OBJECT ) supported = false;

		}

		for ( const node of nodeBuilderState.updateNodes ) {

			const updateType = node.getUpdateType( nodeFrame );

			if ( node.isUniformGroup === true ) continue;

			if ( updateType !== NodeUpdateType.OBJECT ) {

				// frame and render updates are processed with RenderObjectRefreshType.SHARED,
				// uniforms in object scope must be monitored per render object

				if ( node.isUniformNode === true && node.groupNode.shared !== true ) inputs.add( node );

			} else if ( node.isReferenceNode === true && node.count === null && node.node !== null && node.node.isUniformNode === true && node.node.isBufferNode !== true ) {

				inputs.add( node );
				outputs.add( node.node );

			} else if ( node.type === 'ModelNode' && node.scope !== 'viewPosition' && node.scope !== 'radius' ) {

				outputs.add( node.uniformNode ); // only depends on the world matrix

			} else if ( node === modelNormalMatrix || node === modelWorldMatrixInverse ) {

				outputs.add( node ); // only depends on the world matrix

			} else if ( node.isUniformNode === true && node.isBufferNode !== true ) {

				inputs.add( node ); // custom updates are evaluated and their values are compared

			} else {

				supported = false;

			}

		}

		// uniforms and textures without update nodes, their values can be changed at any time

		for ( const bindGroup of renderObject.getBindings() ) {

			for ( const binding of bindGroup.bindings ) {

				if ( binding.groupNode === undefined || binding.groupNode.shared === true ) continue;

				if ( binding.isNodeUniformsGroup === true ) {

					for ( const uniform of binding.uniforms ) {

						const node = uniform.nodeUniform.node;

						if ( outputs.has( node ) === false ) inputs.add( node );

					}

				} else if ( binding.textureNode !== undefined ) {

					if ( binding.store === true || binding.textureNode.value.isStorageTexture === true ) supported = false; // e.g. mipmaps generated with the refresh
					else if ( outputs.has( binding.textureNode ) === false ) inputs.add( binding.textureNode );

				} else if ( binding.isNodeUniformBuffer === true && binding.nodeUniform.isArrayBufferNode === true ) {

					inputs.add( binding.nodeUniform ); // uniform arrays

				} else {

					supported = false; // e.g. buffers and storage

				}

			}

		}

		this.nodeInputs = supported === true ? Array.from( inputs ) : null;

		if ( this.nodeInputs !== null ) {

			// with monitored node inputs, the material properties reach the shader through reference nodes which
			// are node inputs now. Other material properties are part of the render object cache key. Only the
			// properties used outside of the shader, like the wireframe geometry, must still be monitored.

			this.refreshUniforms = nodeRefreshUniforms;
			this.materialCache = _nodeMaterialCache;

		}

		return this.nodeInputs;

	}

	/**
	 * Returns the current value of the given node input.
	 *
	 * @param {Node} node - The node input.
	 * @param {NodeFrame} nodeFrame - The current node frame.
	 * @return {any} The value.
	 */
	getNodeInputValue( node, nodeFrame ) {

		if ( node.isReferenceNode === true ) {

			return node.getValueFromReference( node.updateReference( nodeFrame ) );

		}

		if ( node.getUpdateType( nodeFrame ) !== NodeUpdateType.NONE ) nodeFrame.updateNode( node );

		return node.value;

	}

	/**
	 * Returns `true` if the node inputs of the given render object have not changed
	 * since its last refresh.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {NodeFrame} nodeFrame - The current node frame.
	 * @param {Object} [renderObjectData] - The monitoring data of the render object.
	 * @return {boolean} Whether the node inputs are equal to their cached state or not.
	 */
	equalsNodeInputs( renderObject, nodeFrame, renderObjectData = this.getRenderObjectData( renderObject ) ) {

		const inputs = this.getNodeInputs( renderObject, nodeFrame );

		if ( inputs === null ) return false;

		// update before nodes can change inputs (e.g. a regenerated PMREM texture) so they are processed first.
		// They are updated once per frame or render so the renderer does not process them again.

		const updateBeforeNodes = renderObject.getNodeBuilderState().updateBeforeNodes;

		for ( let i = 0; i < updateBeforeNodes.length; i ++ ) {

			nodeFrame.updateBeforeNode( updateBeforeNodes[ i ] );

		}

		let values = renderObjectData.nodeInputs;

		if ( values === undefined ) {

			// first observation, the values might have changed since the first initialization

			values = renderObjectData.nodeInputs = [];

			for ( const node of inputs ) {

				values.push( this.getNodeInputData( this.getNodeInputValue( node, nodeFrame ) ) );

			}

			return false;

		}

		let equal = true;

		for ( let i = 0; i < inputs.length; i ++ ) {

			const value = this.getNodeInputValue( inputs[ i ], nodeFrame );
			const data = values[ i ];

			if ( this.equalsNodeInputData( data, value ) === false ) {

				values[ i ] = this.getNodeInputData( value );

				equal = false;

			}

		}

		return equal;

	}

	/**
	 * Returns a data structure holding the given node input value for monitoring.
	 *
	 * @param {any} value - The node input value.
	 * @return {Object} An object for monitoring the value.
	 */
	getNodeInputData( value ) {

		if ( value !== null && typeof value === 'object' ) {

			if ( ArrayBuffer.isView( value ) === true ) {

				return { value, array: value.slice() };

			}

			if ( value.isTexture === true ) {

				return { value, version: value.version, cacheVersion: this.getTextureData( value )._version, transform: this.getTextureTransformData( value ) };

			}

			if ( value.clone !== undefined && value.equals !== undefined ) {

				return { value, copy: value.clone() };

			}

			return { value, unknown: true };

		}

		return { value };

	}

	/**
	 * Returns `true` if the given node input value has not changed.
	 *
	 * @param {Object} data - The monitored node input value.
	 * @param {any} value - The current node input value.
	 * @return {boolean} Whether the value has not changed or not.
	 */
	equalsNodeInputData( data, value ) {

		if ( data.value !== value ) {

			if ( data.copy !== undefined && value !== null && typeof value === 'object' && value.isTexture !== true && data.copy.equals( value ) === true ) {

				data.value = value;
				return true;

			}

			return false;

		}

		if ( data.copy !== undefined ) return data.copy.equals( value );

		if ( data.array !== undefined ) {

			const array = data.array;

			for ( let i = 0; i < array.length; i ++ ) {

				if ( array[ i ] !== value[ i ] ) return false;

			}

			return true;

		}

		if ( data.version !== undefined ) {

			return data.version === value.version && data.cacheVersion === this.getTextureData( value )._version && this.equalsTextureTransform( data.transform, value );

		}

		return data.unknown !== true; // objects without equals() are always refreshed

	}

	/**
	 * Checks if the given render object requires a refresh.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {NodeFrame} nodeFrame - The current node frame.
	 * @return {number} The refresh type, see {@link RenderObjectRefreshType}.
	 */
	needsRefresh( renderObject, nodeFrame ) {

		if ( this.hasAnimation || this.hasDynamicInstancing( renderObject.object ) || this.needsVelocity( nodeFrame.renderer ) )
			return RenderObjectRefreshType.FULL;

		// render objects with a custom lights node, e.g. a dummy node passed to renderer.renderObject(), can not be observed

		if ( this.hasNode === true && typeof renderObject.lightsNode.getBuiltinLights !== 'function' )
			return RenderObjectRefreshType.FULL;

		const renderObjectData = this.renderObjects.get( renderObject );

		if ( renderObjectData === undefined ) {

			// first initialization, the node inputs are observed from now on

			const data = this.getRenderObjectData( renderObject );

			if ( this.hasNode === true ) this.equalsNodeInputs( renderObject, nodeFrame, data );

			return RenderObjectRefreshType.FULL;

		}

		const { renderId } = nodeFrame;

		let refreshType = RenderObjectRefreshType.NONE;

		// shared UBOs are potentially never updated when objects don't change. Below block
		// make sure these UBOs are updated at least once.

		if ( this.renderId !== renderId ) {

			this.renderId = renderId;

			// no early out here. instead, use the equals() code path below so the internal cache state gets synched

			refreshType = RenderObjectRefreshType.SHARED;

		}

		// bindings might refer to per-target resources so a target switch needs a full refresh

		const outputTarget = this.getOutputTarget( nodeFrame.renderer );

		if ( renderObjectData.outputTarget !== outputTarget ) {

			renderObjectData.outputTarget = outputTarget;

			refreshType = RenderObjectRefreshType.FULL;

		}

		const attributes = renderObject._geometries.attributes;

		// re-upload disposed attributes. checked before the static early out since other geometries can destroy shared buffers

		if ( renderObjectData.attributesDisposeVersion !== attributes.disposeVersion ) {

			if ( this.hasDisposedAttributes( renderObject, renderObjectData ) ) refreshType = RenderObjectRefreshType.FULL;

		}

		const isStatic = renderObject.object.static === true;
		const isBundle = renderObject.bundle !== null && renderObject.bundle.static === true && renderObjectData.version === renderObject.bundle.version;

		if ( isStatic || isBundle ) {

			if ( this.hasNode === false ) return refreshType;

		} else {

			const lightsData = this.getLights( renderObject.lightsNode, renderId );

			if ( this.equals( renderObject, lightsData, renderId, renderObjectData ) === false ) {

				return RenderObjectRefreshType.FULL;

			}

		}

		// node inputs

		if ( this.hasNode === true && this.equalsNodeInputs( renderObject, nodeFrame, renderObjectData ) === false ) {

			return RenderObjectRefreshType.FULL;

		}

		return refreshType;

	}

}

export default NodeMaterialObserver;
