# NodeMaterialObserver

This class is used by [WebGPURenderer](WebGPURenderer.html) as management component. It's primary purpose is to determine whether render objects require a refresh right before they are going to be rendered or not.

## Constructor

### new NodeMaterialObserver( builder : NodeBuilder )

Constructs a new node material observer.

**builder**

The node builder.

## Properties

### .hasAnimation : boolean

Whether the node builder's 3D object is animated or not.

### .hasNode : boolean

Whether the builder's context uses node objects or not.

### .refreshUniforms : Array.<string>

A list of all possible material uniforms

### .renderId : number

Holds the current render ID from the node frame.

Default is `0`.

### .renderObjects : WeakMap.<RenderObject, Object>

A node material can be used by more than one render object so the monitor must maintain a list of render objects.

## Methods

### .containsNode( builder : NodeBuilder ) : boolean

Returns `true` if the node builder's context (e.g. material) uses node properties.

**builder**

The current node builder.

**Returns:** Whether the node builder's context uses node properties or not.

### .equals( renderObject : RenderObject, lightsData : Array.<Object>, renderId : number ) : boolean

Returns `true` if the given render object has not changed its state.

**renderObject**

The render object.

**lightsData**

The lights data of the current material lights.

**renderId**

The current render ID.

**Returns:** Whether the given render object is equal to its cached state or not.

### .equalsMaterialData( material : Material, materialData : Object ) : boolean

Compares the monitored material properties with the current values of the given material and updates the monitored values. Most properties hold primitives or `null` and don't change between renders, so a strict equality check comes first.

**material**

The material.

**materialData**

The monitored material data.

**Returns:** Whether the given material is equal to its monitored data or not.

### .equalsTextureTransform( transformData : Object, texture : Texture ) : boolean

Returns `true` if the uv transformation of the given texture has not changed.

**transformData**

The monitored uv transformation.

**texture**

The texture.

**Returns:** Whether the uv transformation has not changed or not.

### .firstInitialization( renderObject : RenderObject ) : boolean

Returns `true` if the given render object is verified for the first time of this observer.

**renderObject**

The render object.

**Returns:** Whether the given render object is verified for the first time of this observer.

### .getAttributesData( attributes : Object ) : Object

Returns an attribute data structure holding the attributes versions for monitoring.

**attributes**

The geometry attributes.

**Returns:** An object for monitoring the versions of attributes.

### .getGeometryData( geometry : BufferGeometry ) : Object

Returns a geometry data structure holding the geometry property values for monitoring.

**geometry**

The geometry.

**Returns:** An object for monitoring geometry properties.

### .getLights( lightsNode : LightsNode, renderId : number ) : Array.<Object>

Returns the lights for the given lights node and render ID.

**lightsNode**

The lights node.

**renderId**

The render ID.

**Returns:** The lights for the given lights node and render ID.

### .getLightsData( materialLights : Array.<Light>, lights : Array.<Object> ) : Array.<Object>

Returns the lights data for the given material lights.

**materialLights**

The material lights.

**lights**

The target array that receives the lights data.

**Returns:** The lights data for the given material lights.

### .getMaterialData( material : Material ) : Object

Returns a material data structure holding the material property values for monitoring. The monitored property names and their values are kept in two parallel arrays so the per-render check can walk them by index.

**material**

The material.

**Returns:** An object for monitoring material properties.

### .getOutputTarget( renderer : Renderer ) : RenderTarget | CanvasTarget

Returns the current output target of the given renderer. That is the active render target or, if none is set, the output render target or the canvas target.

**renderer**

The renderer.

**Returns:** The output target.

### .getOutputTargetData( outputTarget : RenderTarget | CanvasTarget, renderContext : RenderContext ) : Object

Returns an output target data structure holding the size of the given output target for monitoring. Its version is incremented whenever a size change is observed.

**outputTarget**

The output target.

**renderContext**

The render context.

**Returns:** An object for monitoring the output target size.

### .getPropertyData( value : any ) : any

Returns the monitored copy of a material property value: `null` for unset properties, a texture data structure for textures, a clone for objects like colors or vectors and the value itself otherwise.

**value**

The material property value.

**Returns:** The monitored value.

### .getRenderObjectData( renderObject : RenderObject ) : Object

Returns monitoring data for the given render object.

**renderObject**

The render object.

**Returns:** The monitoring data.

### .getTextureData( texture : Texture ) : Object

Returns a texture data structure holding the texture state for monitoring.

**texture**

The texture.

**Returns:** An object for monitoring the texture.

### .getTexturePropertyData( texture : Texture, version : number ) : Object

Returns a data structure holding the state of a texture assigned to a material property for monitoring.

**texture**

The texture.

**version**

The texture version to record.

**Returns:** An object for monitoring the texture property.

### .getTextureTransformData( texture : Texture ) : Object

Returns a data structure holding the uv transformation of the given texture for monitoring.

**texture**

The texture.

**Returns:** An object for monitoring the uv transformation.

### .hasDisposedAttributes( renderObject : RenderObject, renderObjectData : Object ) : boolean

Returns `true` if a vertex buffer or the index of the given render object has been disposed since the last check.

**renderObject**

The render object.

**renderObjectData**

The cached render object data.

**Returns:** Whether attributes of the render object have been disposed or not.

### .hasDynamicInstancing( object : Object3D ) : boolean

Returns `true` if the given 3D object uses instance buffers with dynamic draw usage. Such buffers must be uploaded once per render so the render object requires a full refresh.

**object**

The 3D object.

**Returns:** Whether the given 3D object uses instance buffers with dynamic draw usage or not.

### .needsRefresh( renderObject : RenderObject, nodeFrame : NodeFrame ) : number

Checks if the given render object requires a refresh.

**renderObject**

The render object.

**nodeFrame**

The current node frame.

**Returns:** The refresh type, see [RenderObjectRefreshType](global.html#RenderObjectRefreshType).

### .needsVelocity( renderer : Renderer ) : boolean

Returns `true` if the current rendering produces motion vectors.

**renderer**

The renderer.

**Returns:** Whether the current rendering produces motion vectors or not.

## Source

[src/materials/nodes/manager/NodeMaterialObserver.js](https://github.com/mrdoob/three.js/blob/master/src/materials/nodes/manager/NodeMaterialObserver.js)