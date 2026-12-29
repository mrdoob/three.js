# Uniform

Represents a uniform which is a global shader variable. They are passed to shader programs.

When declaring a uniform of a [ShaderMaterial](ShaderMaterial.html), it is declared by value or by object.

Since this class can only be used in context of [ShaderMaterial](ShaderMaterial.html), it is only supported in [WebGLRenderer](WebGLRenderer.html).

## Code Example

```js
uniforms: {
	time: { value: 1.0 },
	resolution: new Uniform( new Vector2() )
};
```

## Constructor

### new Uniform( value : any )

Constructs a new uniform.

**value**

The uniform value.

## Properties

### .value : any

The uniform value.

## Methods

### .clone() : Uniform

Returns a new uniform with copied values from this instance. If the value has a `clone()` method, the value is cloned as well.

**Returns:** A clone of this instance.

## Source

[src/core/Uniform.js](https://github.com/mrdoob/three.js/blob/master/src/core/Uniform.js)