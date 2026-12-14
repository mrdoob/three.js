import {
	GLSL3,
	UniformsGroup,
	Compatibility,
	Color,
	UniformsLib,
	UniformsUtils,
	PMREMGenerator,
} from 'three';
import {
	context,
	cubeTexture,
	reference,
	texture,
	fog,
	rangeFogFactor,
	densityFogFactor,
	workingToColorSpace,
} from 'three/tsl';
import {
	NodeUtils,
	NodeFrame,
	Lighting,
	InspectorBase,
	GLSLNodeBuilder,
	BasicNodeLibrary,
	WebGLCapabilities,
	PMREMNode,
} from 'three/webgpu';

// Limitations
// - VSM shadows not supported
// - MRT not supported
// - Transmission not supported
// - WebGPU postprocessing stack not supported
// - Storage textures not supported
// - Fog / environment do not automatically update - must call "dispose"
// - instanced mesh geometry cannot be shared

// hash any object parameters that will impact the resulting shader so we can force
// a program update
function getObjectHash( object ) {

	return '' + object.receiveShadow;

}

// Mirrors WebGLUniforms.seqWithValue from WebGLRenderer
function generateUniformsList( program, uniforms ) {

	const progUniforms = program.getUniforms();
	const uniformsList = [];

	for ( let i = 0; i < progUniforms.seq.length; i ++ ) {

		const u = progUniforms.seq[ i ];
		if ( u.id in uniforms ) uniformsList.push( u );

	}

	return uniformsList;

}

// Adapts nodes to use WebGLRenderer resources.
class WebGLNodeBuilder extends GLSLNodeBuilder {

	addNode( node ) {

		if ( node.isShadowNode ) {

			node.setupRenderTarget = shadow => {

				return { shadowMap: shadow.map, depthTexture: shadow.map.depthTexture };

			};

			node.updateBefore = () => {

				// no need to rerender shadows since WebGLRenderer is handling it

			};

		} else if ( node instanceof PMREMNode && node._generator === null ) {

			node._generator = new PMREMGenerator( this.renderer._renderer );

		}

		super.addNode( node );

	}

}

// Mirrors NodeBuilderState from WebGPURenderer. Holds the results of a build rather than the builder so the object
// it was built with is not kept in memory.
class NodeBuilderState {

	constructor( builder, cacheKey ) {

		this.vertexShader = builder.vertexShader;
		this.fragmentShader = builder.fragmentShader;
		this.nodeAttributes = builder.getAttributesArray();
		this.bindings = builder.getBindings();
		this.updateNodes = builder.updateNodes;
		this.cacheKey = cacheKey;
		this.usedTimes = 0;

	}

}

// produce and update reusable nodes for a scene
class SceneContext {

	constructor( renderer, scene ) {

		// TODO: can / should we update the fog and environment node every frame for recompile?
		this.renderer = renderer;
		this.scene = scene;
		this.lightsNode = renderer.lighting.getNode( scene );
		this.fogNode = null;
		this.environmentNode = null;
		this.prevFog = null;
		this.prevEnvironment = null;

	}

	getCacheKey() {

		const { lightsNode, environmentNode, fogNode } = this;
		const lightsHash = lightsNode.getCacheKey();
		const envHash = environmentNode ? environmentNode.getCacheKey() : 0;
		const fogHash = fogNode ? fogNode.getCacheKey() : 0;
		return NodeUtils.hashArray( [ lightsHash, envHash, fogHash ] );

	}

	update() {

		const { scene } = this;

		// update fog
		if ( this.prevFog !== scene.fog ) {

			this.fogNode = this.getFogNode();
			this.prevFog = scene.fog;

		}

		// update environment
		if ( this.prevEnvironment !== scene.environment ) {

			this.environmentNode = this.getEnvironmentNode();
			this.prevEnvironment = scene.environment;

		}

	}

	getFogNode() {

		const { scene } = this;
		if ( scene.fog && scene.fog.isFogExp2 ) {

			const color = reference( 'color', 'color', scene.fog );
			const density = reference( 'density', 'float', scene.fog );
			return fog( color, densityFogFactor( density ) );

		} else if ( scene.fog && scene.fog.isFog ) {

			const color = reference( 'color', 'color', scene.fog );
			const near = reference( 'near', 'float', scene.fog );
			const far = reference( 'far', 'float', scene.fog );
			return fog( color, rangeFogFactor( near, far ) );

		} else {

			return null;

		}

	}

	getEnvironmentNode() {

		const { scene } = this;
		if ( scene.environment && scene.environment.isCubeTexture ) {

			return cubeTexture( scene.environment );

		} else if ( scene.environment && scene.environment.isTexture ) {

			return texture( scene.environment );

		} else {

			return null;

		}

	}

}

class RendererProxy {

	constructor( renderer ) {

		this._renderer = renderer;

		const backend = {
			isWebGPUBackend: false,
			extensions: renderer.extensions,
			gl: renderer.getContext(),
			capabilities: null,
		};

		backend.capabilities = new WebGLCapabilities( backend );

		this.contextNode = context();
		this.inspector = new InspectorBase();
		this.library = new BasicNodeLibrary();
		this.lighting = new Lighting();
		this.backend = backend;

		const self = this;
		return new Proxy( renderer, {

			get( target, property ) {

				return Reflect.get( property in self ? self : target, property );

			},

			set( target, property, value ) {

				return Reflect.set( property in self ? self : target, property, value );

			}

		} );

	}

	hasInitialized() {

		return true;

	}

	getMRT() {

		return null;

	}

	getCanvasTarget() {

		return null;

	}

	hasCompatibility( name ) {

		if ( name === Compatibility.TEXTURE_COMPARE ) {

			return true;

		}

		return false;

	}

	getCacheKey() {

		return this.toneMapping + this.outputColorSpace;

	}

}

/**
 * Compatibility loader and builder for TSL Node materials in WebGLRenderer.
 */
export class WebGLNodesHandler {

	/**
	 * Constructs a new WebGL node adapter.
	 */
	constructor() {

		this.renderer = null;
		this.nodeFrame = new NodeFrame();
		this.sceneContexts = new WeakMap();
		this.programCache = new Map();
		this.nodeBuilderCache = new Map();
		this.renderStack = [];

		const self = this;
		this.onDisposeMaterialCallback = function () {

			// dispose of all the uniform groups
			const { programCache } = self;
			if ( programCache.has( this ) ) {

				self.programCache.get( this ).forEach( ( { uniformsGroups } ) => {

					uniformsGroups.forEach( u => u.dispose() );

				} );

				self.programCache.delete( this );

			}

			self.releaseNodeBuilderState( this._latestNodeBuilderState );
			this._latestNodeBuilderState = null;
			this.removeEventListener( 'dispose', self.onDisposeMaterialCallback );

		};

		this.getOutputCallback = function ( outputNode ) {

			// apply tone mapping and color spaces to the output
			const { outputColorSpace, toneMapping } = self.renderer;
			outputNode = outputNode.toneMapping( toneMapping );
			outputNode = workingToColorSpace( outputNode, outputColorSpace );

			return outputNode;

		};

		this.onBeforeRenderCallback = function ( renderer, scene, camera, geometry, object ) {

			// update node frame references for update nodes
			const { nodeFrame } = self;
			nodeFrame.camera = camera;
			nodeFrame.material = this;
			nodeFrame.object = object;

			// increment "frame" here to force uniform buffers to update for the material, which otherwise only get
			// updated once per frame.
			renderer.info.render.frame ++;

			// update the uniform groups and nodes for the program if they're available before rendering
			if ( renderer.properties.has( this ) ) {

				const currentProgram = renderer.properties.get( this ).currentProgram;
				const programs = self.programCache.get( this );
				if ( programs && programs.has( currentProgram ) ) {

					// update the nodes for the current object
					const { updateNodes } = programs.get( currentProgram );
					self.updateNodes( updateNodes );

				}

			}

			const objectHash = getObjectHash( object );
			if ( this.prevObjectHash !== objectHash ) {

				this.prevObjectHash = objectHash;
				this.needsUpdate = true;

			}

		};

		this.customProgramCacheKeyCallback = function () {

			const { renderStack, renderer, nodeFrame } = self;
			const sceneHash = renderStack[ renderStack.length - 1 ].sceneContext.getCacheKey();
			const materialHash = this.constructor.prototype.customProgramCacheKey.call( this );
			const rendererHash = renderer.getCacheKey();

			return materialHash + sceneHash + rendererHash + getObjectHash( nodeFrame.object );

		};

	}

	setRenderer( renderer ) {

		const rendererProxy = new RendererProxy( renderer );
		this.nodeFrame.renderer = rendererProxy;
		this.renderer = rendererProxy;

	}

	onUpdateProgram( material, program, materialProperties ) {

		const { programCache } = this;
		if ( ! programCache.has( material ) ) {

			programCache.set( material, new Map() );

		}

		const programs = programCache.get( material );
		if ( ! programs.has( program ) ) {

			const nodeBuilderState = material._latestNodeBuilderState;
			const uniforms = materialProperties.uniforms;
			programs.set( program, {
				uniformsGroups: this.collectUniformsGroups( nodeBuilderState ),
				uniforms: uniforms,
				uniformsList: generateUniformsList( program, uniforms ),
				updateNodes: nodeBuilderState.updateNodes,
			} );

		}

		const { uniformsGroups, uniforms, uniformsList, updateNodes } = programs.get( program );
		material.uniformsGroups = uniformsGroups;
		materialProperties.uniforms = uniforms;
		materialProperties.uniformsList = uniformsList;
		this.updateNodes( updateNodes );

	}


	renderStart( scene, camera, targetScene = scene ) {

		const { nodeFrame, renderStack, renderer, sceneContexts } = this;
		nodeFrame.update();
		nodeFrame.camera = camera;
		nodeFrame.scene = targetScene;
		nodeFrame.frameId ++;

		let sceneContext = sceneContexts.get( targetScene );
		if ( ! sceneContext ) {

			sceneContext = new SceneContext( renderer, targetScene );
			sceneContexts.set( targetScene, sceneContext );

		}

		renderer.lighting.beginRender( targetScene );
		sceneContext.update();
		renderStack.push( { sceneContext, camera } );

	}

	updateLights( lights ) {

		const frame = this.renderStack[ this.renderStack.length - 1 ];
		frame.sceneContext.lightsNode.setLights( lights );

	}

	renderEnd() {

		const { nodeFrame, renderer, renderStack } = this;

		const { sceneContext } = renderStack.pop();
		renderer.lighting.finishRender( sceneContext.scene );

		const frame = renderStack[ renderStack.length - 1 ];
		if ( frame ) {

			const { camera, sceneContext } = frame;
			nodeFrame.camera = camera;
			nodeFrame.scene = sceneContext.scene;

		}

	}

	setObject( object, material ) {

		this.nodeFrame.object = object;
		material.customProgramCacheKey = this.customProgramCacheKeyCallback;
		material.onBeforeRender = this.onBeforeRenderCallback;

	}

	build( material, object, parameters, programCacheKey ) {

		const {
			nodeFrame,
			renderer,
			getOutputCallback,
			onDisposeMaterialCallback,
			renderStack,
			nodeBuilderCache,
		} = this;

		const {
			camera,
			sceneContext,
		} = renderStack[ renderStack.length - 1 ];

		const {
			fogNode,
			environmentNode,
			lightsNode,
			scene,
		} = sceneContext;

		// Share the build between materials with the same program, such as instances of the same node material, since
		// the nodes are updated for each material before it renders. Mirrors NodeManager.getForRender and the object
		// data included in RenderObject.getCacheKey from WebGPURenderer.
		let cacheKey = programCacheKey;
		if ( object.isBatchedMesh ) {

			cacheKey += object._matricesTexture.uuid + ',';

			if ( object._colorsTexture !== null ) {

				cacheKey += object._colorsTexture.uuid + ',';

			}

		}

		let nodeBuilderState = nodeBuilderCache.get( cacheKey );
		if ( nodeBuilderState === undefined ) {

			// prepare the frame
			nodeFrame.material = material;
			nodeFrame.object = object;

			// create & run the builder
			const builder = new WebGLNodeBuilder( object, renderer );
			builder.scene = scene;
			builder.camera = camera;
			builder.material = material;
			builder.fogNode = fogNode;
			builder.environmentNode = environmentNode;
			builder.lightsNode = lightsNode;
			builder.context.getOutput = getOutputCallback;
			builder.build();

			nodeBuilderState = new NodeBuilderState( builder, cacheKey );
			if ( builder.objectSpecific === false ) nodeBuilderCache.set( cacheKey, nodeBuilderState );

		}

		// release the material's previous build
		nodeBuilderState.usedTimes ++;
		if ( material._latestNodeBuilderState ) this.releaseNodeBuilderState( material._latestNodeBuilderState );

		// update the shader parameters and geometry for program creation and rendering
		this.updateShaderParameters( nodeBuilderState, parameters );
		this.updateGeometryAttributes( nodeBuilderState, object.geometry );

		// reset node frame settings to account for any intermediate renders
		nodeFrame.material = material;
		nodeFrame.object = object;

		// set up callbacks for uniforms and node updates
		material._latestNodeBuilderState = nodeBuilderState;
		material.addEventListener( 'dispose', onDisposeMaterialCallback );
		this.updateNodes( nodeBuilderState.updateNodes );

	}

	// Mirrors NodeManager.delete from WebGPURenderer
	releaseNodeBuilderState( nodeBuilderState ) {

		nodeBuilderState.usedTimes --;
		if ( nodeBuilderState.usedTimes === 0 ) {

			this.nodeBuilderCache.delete( nodeBuilderState.cacheKey );

		}

	}

	updateGeometryAttributes( nodeBuilderState, geometry ) {

		// TODO: this may cause issues if the material / geometry is used in multiple places

		// add instancing attributes
		nodeBuilderState.nodeAttributes.forEach( v => {

			if ( v.node ) geometry.setAttribute( v.name, v.node.attribute );

		} );

		// force WebGLAttributes & WebGLBindingStates to refresh
		// could be fixed by running "build" sooner? Or calling "WebGLAttributes" separately for those
		// associated with a material?
		queueMicrotask( () => geometry.dispose() );

	}

	updateShaderParameters( nodeBuilderState, parameters ) {

		// set up shaders
		parameters.isRawShaderMaterial = true;
		parameters.glslVersion = GLSL3;
		parameters.vertexShader = nodeBuilderState.vertexShader.replace( /#version 300 es/, '' );
		parameters.fragmentShader = nodeBuilderState.fragmentShader.replace( /#version 300 es/, '' );

		// add uniforms accessed by WebGLRenderer
		parameters.uniforms = {
			fogColor: { value: new Color() },
			fogNear: { value: 0 },
			fogFar: { value: 0 },
			fogDensity: { value: 0 },
			envMapIntensity: { value: 0 },
			...UniformsUtils.clone( UniformsLib.lights )
		};

		// init textures
		for ( const binding of nodeBuilderState.bindings.flatMap( group => group.bindings ) ) {

			if ( binding.isSampledTexture ) {

				parameters.uniforms[ binding.name ] = binding.textureNode;

			}

		}

	}

	collectUniformsGroups( nodeBuilderState ) {

		// create UniformsGroups for the grouped and buffer uniforms
		const uniformsGroups = [];
		for ( const binding of nodeBuilderState.bindings.flatMap( group => group.bindings ) ) {

			if ( binding.isNodeUniformsGroup || binding.isNodeUniformBuffer ) {

				const group = new UniformsGroup();
				group.name = binding.name;
				group.uniforms = binding.isNodeUniformsGroup ? binding.uniforms.map( uniform => uniform.nodeUniform ) : [ binding.nodeUniform ];
				uniformsGroups.push( group );

			}

		}

		return uniformsGroups;

	}

	updateNodes( updateNodes ) {

		// update nodes for render
		const { nodeFrame } = this;
		nodeFrame.renderId ++;
		for ( const node of updateNodes ) {

			nodeFrame.updateNode( node );

		}

	}

}
