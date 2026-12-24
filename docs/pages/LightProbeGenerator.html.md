# LightProbeGenerator

Utility class for creating instances of [LightProbe](LightProbe.html).

## Import

LightProbeGenerator is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
```

**Deprecated:** since r188. Use [LightProbeGrid](LightProbeGrid.html) or [Scene#environment](Scene.html#environment) instead.

## Static Methods

### .fromCubeRenderTarget() : Promise.<LightProbe> (async)

**Deprecated:** since r188. Use [LightProbeGrid](LightProbeGrid.html) or [Scene#environment](Scene.html#environment) instead.

**Returns:** A Promise that resolves with an empty light probe.

### .fromCubeTexture() : LightProbe

**Deprecated:** since r188. Use [LightProbeGrid](LightProbeGrid.html) or [Scene#environment](Scene.html#environment) instead.

**Returns:** An empty light probe.

## Source

[examples/jsm/lights/LightProbeGenerator.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/lights/LightProbeGenerator.js)