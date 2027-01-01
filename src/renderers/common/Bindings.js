import DataMap from './DataMap.js';
import { AttributeType } from './Constants.js';
import { hashString } from '../../nodes/core/NodeUtils.js';

const _cacheKeyIds = [];

/**
 * This renderer module manages the bindings of the renderer.
 *
 * @private
 * @augments DataMap
 */
class Bindings extends DataMap {

	/**
	 * Constructs a new bindings management component.
	 *
	 * @param {Backend} backend - The renderer's backend.
	 * @param {NodeManager} nodes - Renderer component for managing nodes related logic.
	 * @param {Textures} textures - Renderer component for managing textures.
	 * @param {Attributes} attributes - Renderer component for managing attributes.
	 * @param {Pipelines} pipelines - Renderer component for managing pipelines.
	 * @param {Info} info - Renderer component for managing metrics and monitoring data.
	 */
	constructor( backend, nodes, textures, attributes, pipelines, info ) {

		super();

		/**
		 * The renderer's backend.
		 *
		 * @type {Backend}
		 */
		this.backend = backend;

		/**
		 * Renderer component for managing textures.
		 *
		 * @type {Textures}
		 */
		this.textures = textures;

		/**
		 * Renderer component for managing pipelines.
		 *
		 * @type {Pipelines}
		 */
		this.pipelines = pipelines;

		/**
		 * Renderer component for managing attributes.
		 *
		 * @type {Attributes}
		 */
		this.attributes = attributes;

		/**
		 * Renderer component for managing nodes related logic.
		 *
		 * @type {NodeManager}
		 */
		this.nodes = nodes;

		/**
		 * Renderer component for managing metrics and monitoring data.
		 *
		 * @type {Info}
		 */
		this.info = info;

		/**
		 * Shared bind groups per render context.
		 *
		 * @private
		 * @type {WeakMap<RenderContext|Renderer,Map<number,BindGroup>>}
		 */
		this._sharedBindGroups = new WeakMap();

		/**
		 * Number of storage textures with pending mipmap updates.
		 *
		 * @private
		 * @type {number}
		 * @default 0
		 */
		this._storageTextureMipmapCount = 0;

		// assign bindings to pipelines and textures

		this.pipelines.bindings = this;
		this.textures.bindings = this;

	}

	/**
	 * Returns the bind groups for the given render object.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 * @return {Array<BindGroup>} The bind groups.
	 */
	getForRender( renderObject ) {

		const bindings = renderObject.getBindings();

		const renderObjectData = this.get( renderObject );

		if ( renderObjectData.initialized !== true ) {

			// bind groups are created once per object

			this._createBindings( bindings );

			renderObjectData.initialized = true;

		}

		return bindings;

	}

	/**
	 * Returns the bind groups for the given compute node.
	 *
	 * @param {Node} computeNode - The compute node.
	 * @return {Array<BindGroup>} The bind groups.
	 */
	getForCompute( computeNode ) {

		const bindings = this.nodes.getForCompute( computeNode ).bindings;
		const computeNodeData = this.get( computeNode );

		if ( computeNodeData.initialized !== true || computeNodeData.bindings !== bindings ) {

			// bind groups are created once per compute node version

			if ( computeNodeData.bindings !== undefined ) {

				this._destroyBindings( computeNodeData.bindings );

			}

			this._createBindings( bindings );

			computeNodeData.initialized = true;
			computeNodeData.bindings = bindings;

		}

		return bindings;

	}

	/**
	 * Returns the shared bind group of the given render context that corresponds to the given bind group.
	 *
	 * @param {BindGroup} bindGroup - The bind group.
	 * @param {?RenderContext} [renderContext=null] - The render context. If not set, the current render context is used.
	 * @return {BindGroup} The shared bind group.
	 */
	getSharedBindGroup( bindGroup, renderContext = null ) {

		if ( renderContext === null ) {

			const renderer = this.backend.renderer;
			renderContext = renderer._currentRenderContext || renderer; // use renderer as fallback until we have a compute context

		}

		// build cache key

		let cacheKeyString = '';

		for ( const binding of bindGroup.bindings ) {

			if ( binding.isNodeUniformsGroup ) {

				binding.uniforms.sort( ( a, b ) => a.nodeUniform.node.id - b.nodeUniform.node.id );

				for ( const uniform of binding.uniforms ) {

					cacheKeyString += uniform.nodeUniform.node.id + ',';

				}

			} else {

				cacheKeyString += binding.nodeUniform.id + ',';

			}

		}

		const cacheKey = hashString( cacheKeyString );

		// lookup bind group cache

		let bindGroupsCache = this._sharedBindGroups.get( renderContext );

		if ( bindGroupsCache === undefined ) {

			bindGroupsCache = new Map();

			this._sharedBindGroups.set( renderContext, bindGroupsCache );

		}

		// lookup bind group

		let sharedBindGroup = bindGroupsCache.get( cacheKey );

		if ( sharedBindGroup === undefined ) {

			// make sure shared bindings are cloned per render context

			sharedBindGroup = this.has( bindGroup ) ? bindGroup.clone() : bindGroup;

			bindGroupsCache.set( cacheKey, sharedBindGroup );

			const groupData = this.get( sharedBindGroup );
			groupData.renderContext = renderContext;
			groupData.cacheKey = cacheKey;

		}

		return sharedBindGroup;

	}

	/**
	 * Updates the bindings for the given compute node.
	 *
	 * @param {Node} computeNode - The compute node.
	 */
	updateForCompute( computeNode ) {

		this._updateBindings( this.getForCompute( computeNode ) );

	}

	/**
	 * Updates the bindings for the given render object.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 */
	updateForRender( renderObject ) {

		this._updateBindings( this.getForRender( renderObject ) );

	}

	/**
	 * Updates only the shared uniform and storage buffers of the given render object.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 */
	updateSharedForRender( renderObject ) {

		const bindings = this.getForRender( renderObject );

		for ( const bindGroup of bindings ) {

			for ( const binding of bindGroup.bindings ) {

				const isSharedBinding = ( binding.isNodeUniformsGroup === true || binding.isNodeUniformBuffer === true || binding.isNodeStorageBuffer === true ) && binding.groupNode.shared === true;

				if ( isSharedBinding ) {

					if ( binding.isNodeStorageBuffer === true ) {

						this._updateStorageBuffer( binding );

					} else {

						if ( this.nodes.updateGroup( binding ) === true ) {

							this._updateUniformBuffer( binding );

						}

					}

				} else if ( binding.isSampledTexture === true && this._storageTextureMipmapCount > 0 ) {

					this._updateStorageTextureMipmap( binding );

				}

			}

		}

	}

	/**
	 * Generates mipmaps for any storage texture bindings of the given render object
	 * that have been modified by a compute pass.
	 *
	 * @param {RenderObject} renderObject - The render object.
	 */
	updateStorageTextureMipmaps( renderObject ) {

		if ( this._storageTextureMipmapCount === 0 ) return;

		const bindings = this.getForRender( renderObject );

		for ( const bindGroup of bindings ) {

			for ( const binding of bindGroup.bindings ) {

				if ( binding.isSampledTexture === true ) {

					this._updateStorageTextureMipmap( binding );

				}

			}

		}

	}

	/**
	 * Deletes the bindings for the given compute node.
	 *
	 * @param {Node} computeNode - The compute node.
	 */
	deleteForCompute( computeNode ) {

		const computeNodeData = this.get( computeNode );
		const bindings = computeNodeData.bindings || this.nodes.getForCompute( computeNode ).bindings;

		this._destroyBindings( bindings );

		this.delete( computeNode );

	}

	/**
	 * Deletes the bindings for the given renderObject node.
	 *
	 * @param {RenderObject} renderObject - The renderObject.
	 */
	deleteForRender( renderObject ) {

		const bindings = renderObject.getBindings();

		this._destroyBindings( bindings );

		this.delete( renderObject );

	}

	/**
	 * Creates the bindings for the given array of bindings.
	 *
	 * @param {Array<BindGroup>} bindings - The bind groups.
	 */
	_createBindings( bindings ) {

		for ( const bindGroup of bindings ) {

			// binding group

			const groupData = this.get( bindGroup );

			if ( groupData.bindGroup === undefined ) {

				// initialize

				for ( const binding of bindGroup.bindings ) {

					if ( binding.isUniformBuffer ) {

						this.backend.createUniformBuffer( binding );
						this.info.createUniformBuffer( binding );

					} else if ( binding.isSampledTexture ) {

						binding.generation = this.textures.updateTexture( binding.texture );

					} else if ( binding.isSampler ) {

						binding.samplerKey = this.textures.updateSampler( binding );

					} else if ( binding.isStorageBuffer ) {

						this._updateStorageBuffer( binding );

					}

				}

				// each object defines an array of bindings (ubos, textures, samplers etc.)

				this.backend.createBindings( bindGroup, bindings, '' );

				groupData.bindGroup = bindGroup;
				groupData.usedTimes = 1;
				groupData.textures = new Set();

			} else {

				groupData.usedTimes ++;

			}

		}

	}

	/**
	 * Deletes the given array of bindings.
	 *
	 * @param {Array<BindGroup>} bindings - The bind groups.
	 */
	_destroyBindings( bindings ) {

		for ( const bindGroup of bindings ) {

			const groupData = this.get( bindGroup );
			groupData.usedTimes --;

			if ( groupData.usedTimes === 0 ) {

				for ( const binding of bindGroup.bindings ) {

					if ( binding.isUniformBuffer ) {

						this.backend.destroyUniformBuffer( binding );
						this.info.destroyUniformBuffer( binding );

						// release arrays

						binding.release();

					} else if ( binding.isSampler ) {

						if ( binding.isSampledTexture !== true ) {

							this.backend.destroySampler( binding );

						}

						binding.release();

					}

				}

				// untrack the destroyed bind group from all textures it was used with

				for ( const texture of groupData.textures ) {

					if ( this.textures.has( texture ) === true ) {

						const textureData = this.textures.get( texture );
						textureData.bindGroups.delete( bindGroup );

					}

				}

				if ( groupData.cacheKey !== undefined ) {

					const bindGroupsCache = this._sharedBindGroups.get( groupData.renderContext );
					bindGroupsCache.delete( groupData.cacheKey );

				}

				this.backend.deleteBindGroupData( bindGroup );
				this.delete( bindGroup );

			}

		}

	}

	/**
	 * Updates the attribute of the given storage buffer binding.
	 *
	 * @private
	 * @param {NodeStorageBuffer} binding - The storage buffer binding.
	 */
	_updateStorageBuffer( binding ) {

		const attribute = binding.attribute;
		const attributeType = attribute.isIndirectStorageBufferAttribute ? AttributeType.INDIRECT : AttributeType.STORAGE;

		this.attributes.update( attribute, attributeType );

	}

	/**
	 * Updates the given uniform buffer binding.
	 *
	 * @private
	 * @param {UniformBuffer} binding - The uniform buffer binding.
	 */
	_updateUniformBuffer( binding ) {

		const updated = binding.update();

		if ( updated ) {

			this.backend.updateBinding( binding );

		}

		if ( binding.updateRanges.length > 0 ) binding.clearUpdateRanges();

	}

	/**
	 * Marks a storage texture for mipmap generation when written to, or generates
	 * its mipmaps when sampled after a compute write.
	 *
	 * @private
	 * @param {SampledTexture} binding - The sampled texture binding.
	 */
	_updateStorageTextureMipmap( binding ) {

		const texture = binding.texture;

		if ( texture !== null && texture.isStorageTexture === true && texture.mipmapsAutoUpdate === true && this.textures.needsMipmaps( texture ) ) {

			const textureData = this.get( texture );

			if ( binding.store === true ) {

				if ( textureData.needsMipmap !== true ) {

					textureData.needsMipmap = true;
					this._storageTextureMipmapCount ++;

				}

			} else if ( textureData.needsMipmap === true ) {

				this.backend.generateMipmaps( texture );

				textureData.needsMipmap = false;
				this._storageTextureMipmapCount --;

			}

		}

	}

	/**
	 * Updates the given array of bindings.
	 *
	 * @param {Array<BindGroup>} bindings - The bind groups.
	 */
	_updateBindings( bindings ) {

		for ( const bindGroup of bindings ) {

			this._update( bindGroup, bindings );

		}

	}

	/**
	 * Updates the given bind group.
	 *
	 * @param {BindGroup} bindGroup - The bind group to update.
	 * @param {Array<BindGroup>} bindings - The bind groups.
	 */
	_update( bindGroup, bindings ) {

		const { backend } = this;

		let needsBindingsUpdate = false;
		let cacheBindings = true;
		let cacheKeyLength = 0;
		let version = 0;

		// iterate over all bindings and check if buffer updates or a new binding group is required

		for ( const binding of bindGroup.bindings ) {

			const updatedGroup = this.nodes.updateGroup( binding );

			// every uniforms group is a uniform buffer. So if no update is required,
			// we move one with the next binding. Otherwise the next if block will update the group.

			if ( updatedGroup === false ) continue;

			//

			if ( binding.isStorageBuffer ) {

				const attribute = binding.attribute;
				const bindingData = backend.get( binding );

				this._updateStorageBuffer( binding );

				// generation: a new buffer is created if the attribute has been disposed while in use

				const generation = this.attributes.get( attribute ).generation;

				if ( bindingData.attribute !== attribute || bindingData.generation !== generation ) {

					bindingData.attribute = attribute;
					bindingData.generation = generation;

					needsBindingsUpdate = true;

				}

				// the generation is part of the version so a re-created buffer replaces the cached bind group

				_cacheKeyIds[ cacheKeyLength ++ ] = attribute.id;
				version += generation;

			}

			if ( binding.isUniformBuffer ) {

				this._updateUniformBuffer( binding );

			} else if ( binding.isSampledTexture ) {

				const updated = binding.update();

				// get the texture data after the update, to sync the texture reference from node

				const texture = binding.texture;
				const textureData = this.textures.get( texture );

				if ( updated ) {

					// version: update the texture data or create a new one

					const generation = this.textures.updateTexture( texture );

					// generation: update the bindings if the binding refers to a different texture object

					if ( binding.generation !== generation ) {

						binding.generation = generation;

						needsBindingsUpdate = true;

					}

					// keep track which bind groups refer to the current texture and vice versa (this is needed for dispose)

					const bindGroupData = this.get( bindGroup );

					textureData.bindGroups.add( bindGroup );
					bindGroupData.textures.add( texture );

				}

				const { isXRTexture, isDefaultTexture } = backend.get( texture );

				if ( isXRTexture === true || isDefaultTexture === true ) {

					cacheBindings = false;

				} else {

					_cacheKeyIds[ cacheKeyLength ++ ] = texture.id;
					version += texture.version;

				}

				this._updateStorageTextureMipmap( binding );

			} else if ( binding.isSampler ) {

				const updated = binding.update();

				if ( updated ) {

					const samplerKey = this.textures.updateSampler( binding );

					if ( binding.samplerKey !== samplerKey ) {

						binding.samplerKey = samplerKey;

						needsBindingsUpdate = true;

					}

				}

			}

		}

		if ( needsBindingsUpdate === true ) {

			_cacheKeyIds.length = cacheKeyLength;

			const cacheKey = cacheBindings ? _cacheKeyIds.join( ',' ) : '';

			this.backend.updateBindings( bindGroup, bindings, cacheKey, version );

		}

	}

}

export default Bindings;
