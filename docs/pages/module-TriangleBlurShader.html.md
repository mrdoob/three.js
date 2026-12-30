# TriangleBlurShader

## Import

TriangleBlurShader is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { TriangleBlurShader } from 'three/addons/shaders/TriangleBlurShader.js';
```

## Properties

### .TriangleBlurShader : ShaderMaterial~Shader (inner, constant)

Triangle blur shader based on [glfx.js triangle blur shader](https://github.com/evanw/glfx.js).

A basic blur filter, which convolves the image with a pyramid filter. The pyramid filter is separable and is applied as two perpendicular triangle filters.

## Source

[examples/jsm/shaders/TriangleBlurShader.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/shaders/TriangleBlurShader.js)