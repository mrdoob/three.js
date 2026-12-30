*Inheritance: EventDispatcher → Object3D → Group →*

# XREstimatedLight

This class can be used to represent the environmental light of a XR session. It relies on the WebXR Lighting Estimation API.

## Import

XREstimatedLight is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { XREstimatedLight } from 'three/addons/webxr/XREstimatedLight.js';
```

## Constructor

### new XREstimatedLight( renderer : WebGLRenderer, environmentEstimation : boolean )

Constructs a new light.

**renderer**

The renderer.

**environmentEstimation**

Whether to use environment estimation or not.

Default is `true`.

## Classes

[XREstimatedLight](XREstimatedLight.html)

## Properties

### .directionalLight : DirectionalLight

Represents the primary light from the XR environment.

### .environment : Texture

Will be set to a cube map in the SessionLightProbe if environment estimation is available and requested.

Default is `null`.

### .lightProbe : LightProbeGridWebGL

A 1x1x1 light probe grid that represents the estimated spherical harmonics irradiance.

## Methods

### .dispose()

Frees the GPU-related resources allocated by this instance. Call this method whenever this instance is no longer used in your app.

**Overrides:** [Group#dispose](Group.html#dispose)

## Source

[examples/jsm/webxr/XREstimatedLight.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/webxr/XREstimatedLight.js)