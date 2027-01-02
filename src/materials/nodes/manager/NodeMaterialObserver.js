import { RenderObjectRefreshType, DynamicDrawUsage } from '../../../constants.js';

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
	'retroreflectivityMap',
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
				texturesDisposeVersion: renderObject.renderer._textures.disposeVersion,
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

				data.matricesTextureId = object._matricesTexture.id;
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

		if ( builder.context.modelViewMatrix || builder.context.modelNormalViewMatrix || builder.context.ao || builder.context.shadow || builder.context.indirectDiffuse || builder.context.indirectSpecular )
			return true;

		return false;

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
	 * monitoring. The monitored property names and their values are kept in two
	 * parallel arrays so the per-render check can walk them by index.
	 *
	 * @param {Material} material - The material.
	 * @return {Object} An object for monitoring material properties.
	 */
	getMaterialData( material ) {

		let data = _materialCache.get( material );

		if ( data === undefined ) {

			const properties = [];
			const values = [];

			for ( const property of this.refreshUniforms ) {

				const value = material[ property ];

				if ( value === undefined ) continue;

				properties.push( property );
				values.push( value !== null && value.isTexture === true ? this.getTexturePropertyData( value, 0 ) : this.getPropertyData( value ) );

			}

			data = { _renderId: - 1, _version: 0, properties, values };

			_materialCache.set( material, data );

		}

		return data;

	}

	/**
	 * Returns the monitored copy of a material property value: `null` for unset
	 * properties, a texture data structure for textures, a clone for objects
	 * like colors or vectors and the value itself otherwise.
	 *
	 * @param {any} value - The material property value.
	 * @return {any} The monitored value.
	 */
	getPropertyData( value ) {

		if ( value === null || value === undefined ) return null;

		if ( value.isTexture === true ) return this.getTexturePropertyData( value, value.version );

		if ( typeof value === 'object' && value.clone !== undefined ) return value.clone();

		return value;

	}

	/**
	 * Returns a data structure holding the state of a texture assigned to a material
	 * property for monitoring.
	 *
	 * @param {Texture} texture - The texture.
	 * @param {number} version - The texture version to record.
	 * @return {Object} An object for monitoring the texture property.
	 */
	getTexturePropertyData( texture, version ) {

		return { id: texture.id, version, cacheVersion: this.getTextureData( texture )._version, transform: this.getTextureTransformData( texture ) };

	}

	/**
	 * Compares the monitored material properties with the current values of the
	 * given material and updates the monitored values. Most properties hold
	 * primitives or `null` and don't change between renders, so a strict equality
	 * check comes first.
	 *
	 * @param {Material} material - The material.
	 * @param {Object} materialData - The monitored material data.
	 * @return {boolean} Whether the given material is equal to its monitored data or not.
	 */
	equalsMaterialData( material, materialData ) {

		const { properties, values } = materialData;

		let changed = false;

		for ( let i = 0, l = properties.length; i < l; i ++ ) {

			const value = values[ i ];
			const mtlValue = material[ properties[ i ] ];

			if ( value === mtlValue ) continue;

			if ( value === null || mtlValue === null || mtlValue === undefined ) {

				// a property was assigned or removed since the last observation so a new snapshot is required

				if ( value === null && mtlValue === undefined ) continue;

				values[ i ] = this.getPropertyData( mtlValue );

				changed = true;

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

			} else {

				values[ i ] = mtlValue;

				changed = true;

			}

		}

		return changed === false;

	}

	/**
	 * Returns `true` if the given render object has not changed its state.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Array<Object>} lightsData - The lights data of the current material lights.
	 * @param {number} renderId - The current render ID.
	 * @return {boolean} Whether the given render object is equal to its cached state or not.
	 */
	equals( renderObject, lightsData, renderId ) {

		const { object, material, geometry } = renderObject;

		const renderObjectData = this.getRenderObjectData( renderObject );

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

			if ( this.equalsMaterialData( material, materialData ) === false ) materialData._version ++;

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

			if ( renderObjectData.matricesTextureId !== object._matricesTexture.id ||
				renderObjectData.matricesTextureVersion !== object._matricesTexture.version ||
				renderObjectData.colorsTextureVersion !== colorsTextureVersion ||
				renderObjectData.indirectTextureVersion !== object._indirectTexture.version ) {

				renderObjectData.matricesTextureId = object._matricesTexture.id;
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
	 * Returns `true` if a texture sampled by the given render object has been
	 * disposed or re-created since the last check.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Object} renderObjectData - The cached render object data.
	 * @return {boolean} Whether textures of the render object have been disposed or not.
	 */
	hasDisposedTextures( renderObject, renderObjectData ) {

		const textures = renderObject.renderer._textures;

		renderObjectData.texturesDisposeVersion = textures.disposeVersion;

		for ( const bindGroup of renderObject.getBindings() ) {

			for ( const binding of bindGroup.bindings ) {

				// a disposal releases the texture, a re-creation changes its generation

				if ( binding.isSampledTexture === true && ( binding.texture === null || textures.has( binding.texture ) === false || textures.get( binding.texture ).generation !== binding.generation ) ) return true;

			}

		}

		return false;

	}

	/**
	 * Returns `true` if the GPU resources used by the given render object are outdated.
	 * Unlike `equals()`, this check also applies to static objects since resources
	 * can be invalidated by other objects or render targets.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Object} renderObjectData - The cached render object data.
	 * @param {Renderer} renderer - The renderer.
	 * @return {boolean} Whether the resources of the render object are outdated or not.
	 */
	hasOutdatedResources( renderObject, renderObjectData, renderer ) {

		let outdated = false;

		// bindings might refer to per-target resources

		const outputTarget = this.getOutputTarget( renderer );

		if ( renderObjectData.outputTarget !== outputTarget ) {

			renderObjectData.outputTarget = outputTarget;

			outdated = true;

		}

		// shared buffers and textures can be destroyed by others. they are only verified after a disposal

		if ( renderObjectData.attributesDisposeVersion !== renderObject._geometries.attributes.disposeVersion ) {

			if ( this.hasDisposedAttributes( renderObject, renderObjectData ) ) outdated = true;

		}

		if ( renderObjectData.texturesDisposeVersion !== renderObject.renderer._textures.disposeVersion ) {

			if ( this.hasDisposedTextures( renderObject, renderObjectData ) ) outdated = true;

		}

		return outdated;

	}

	/**
	 * Returns `true` if the given render object is static or belongs to a static
	 * bundle that is already recorded. Such render objects skip `equals()`.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {Object} renderObjectData - The cached render object data.
	 * @return {boolean} Whether the render object is static or not.
	 */
	isStatic( renderObject, renderObjectData ) {

		if ( renderObject.object.static === true ) return true;

		const bundle = renderObject.bundle;

		return bundle !== null && bundle.static === true && renderObjectData.version === bundle.version;

	}

	/**
	 * Checks if the given render object requires a refresh.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @param {NodeFrame} nodeFrame - The current node frame.
	 * @return {number} The refresh type, see {@link RenderObjectRefreshType}.
	 */
	needsRefresh( renderObject, nodeFrame ) {

		if ( this.hasNode || this.hasAnimation || this.hasDynamicInstancing( renderObject.object ) || this.firstInitialization( renderObject ) || this.needsVelocity( nodeFrame.renderer ) )
			return RenderObjectRefreshType.FULL;

		const { renderId } = nodeFrame;

		let refreshType = RenderObjectRefreshType.NONE;

		// shared UBOs are potentially never updated when objects don't change. Below block
		// make sure these UBOs are updated at least once.

		if ( this.renderId !== renderId ) {

			this.renderId = renderId;

			// no early out here. instead, use the equals() code path below so the internal cache state gets synched

			refreshType = RenderObjectRefreshType.SHARED;

		}

		const renderObjectData = this.getRenderObjectData( renderObject );

		if ( this.hasOutdatedResources( renderObject, renderObjectData, nodeFrame.renderer ) ) {

			refreshType = RenderObjectRefreshType.FULL;

		}

		if ( this.isStatic( renderObject, renderObjectData ) )
			return refreshType;

		const lightsData = this.getLights( renderObject.lightsNode, renderId );

		if ( this.equals( renderObject, lightsData, renderId ) === false ) {

			refreshType = RenderObjectRefreshType.FULL;

		}

		return refreshType;

	}

}

export default NodeMaterialObserver;
