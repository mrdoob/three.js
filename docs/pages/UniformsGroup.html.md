*Inheritance: EventDispatcher →*

# UniformsGroup

A class for managing multiple uniforms in a single group. The renderer will process such a definition as a single UBO.

Since this class can only be used in context of [ShaderMaterial](ShaderMaterial.html), it is only supported in [WebGLRenderer](WebGLRenderer.html).

## Constructor

### new UniformsGroup()

Constructs a new uniforms group.

## Properties

### .id : number (readonly)

The ID of the uniforms group.

### .isUniformsGroup : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .name : string

The name of the uniforms group. Must match the name of the respective uniform block in the shader.

### .uniforms : Array.<Uniform>

An array holding the uniforms.

### .usage : StaticDrawUsage | DynamicDrawUsage | StreamDrawUsage | StaticReadUsage | DynamicReadUsage | StreamReadUsage | StaticCopyUsage | DynamicCopyUsage | StreamCopyUsage

The buffer usage.

Default is `StaticDrawUsage`.

## Methods

### .add( uniform : Uniform ) : UniformsGroup

Adds the given uniform to this uniforms group.

**uniform**

The uniform to add.

**Returns:** A reference to this uniforms group.

### .clone() : UniformsGroup

Returns a new uniforms group with copied values from this instance.

**Returns:** A clone of this instance.

### .copy( source : UniformsGroup ) : UniformsGroup

Copies the values of the given uniforms group to this instance.

**source**

The uniforms group to copy.

**Returns:** A reference to this uniforms group.

### .dispose()

Frees the GPU-related resources allocated by this instance. Call this method whenever this instance is no longer used in your app.

##### Fires:

*   UniformsGroup#event:dispose

### .remove( uniform : Uniform ) : UniformsGroup

Removes the given uniform from this uniforms group.

**uniform**

The uniform to remove.

**Returns:** A reference to this uniforms group.

### .setName( name : string ) : UniformsGroup

Sets the name of this uniforms group.

**name**

The name to set.

**Returns:** A reference to this uniforms group.

### .setUsage( value : StaticDrawUsage | DynamicDrawUsage | StreamDrawUsage | StaticReadUsage | DynamicReadUsage | StreamReadUsage | StaticCopyUsage | DynamicCopyUsage | StreamCopyUsage ) : UniformsGroup

Sets the usage of this uniforms group.

**value**

The usage to set.

**Returns:** A reference to this uniforms group.

## Source

[src/core/UniformsGroup.js](https://github.com/mrdoob/three.js/blob/master/src/core/UniformsGroup.js)