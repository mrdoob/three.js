*Inheritance: EventDispatcher → Object3D → Light →*

# LightProbe

Light probes are an alternative way of adding light to a 3D scene. Unlike classical light sources (e.g. directional, point or spot lights), light probes do not emit light. Instead they store information about light passing through 3D space.

Note: Light probes are no longer evaluated by `WebGLRenderer` or `WebGPURenderer`, so adding one to a scene has no effect. Use [LightProbeGrid](LightProbeGrid.html) or [Scene#environment](Scene.html#environment) instead.

## Constructor

### new LightProbe( sh : SphericalHarmonics3, intensity : number )

Constructs a new light probe.

**sh**

The spherical harmonics which represents encoded lighting information.

**intensity**

The light's strength/intensity.

Default is `1`.

**Deprecated:** since r188.

## Properties

### .isLightProbe : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .sh : SphericalHarmonics3

A light probe uses spherical harmonics to encode lighting information.

## Source

[src/lights/LightProbe.js](https://github.com/mrdoob/three.js/blob/master/src/lights/LightProbe.js)