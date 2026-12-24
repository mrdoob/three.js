# ImpostorUtils

## Import

ImpostorUtils is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { impostorBlendDither, impostorBlendLinear } from 'three/addons/tsl/utils/ImpostorUtils.js';
```

## Static Methods

### .impostorBlendDither( inputs : Object ) : Node.<vec4>

Blends the views of an impostor with a dither: one of the two nearest elevation rows is picked per pixel, and its two views nearest to the azimuth of the camera are blended, weighted by their coverage. It samples half the views of impostorBlendLinear, but the dither shows a pattern where the impostor is large on the screen.

**inputs**

The input parameter object.

**atlas**

The atlas.

**name**

The name of the output.

**row**

The row of views at the elevation of the camera, with its fraction between two rows.

**blend**

The blend of the two views nearest to the azimuth of the camera.

**Returns:** The value of the output.

### .impostorBlendLinear( inputs : Object ) : Node.<vec4>

Blends the views of an impostor linearly: the views of the two nearest elevation rows and of the two nearest azimuths, weighted by their coverage. The default of [ImpostorAtlas#impostorBlendNode](ImpostorAtlas.html#impostorBlendNode).

**inputs**

The input parameter object.

**atlas**

The atlas.

**name**

The name of the output.

**row**

The row of views at the elevation of the camera, with its fraction between two rows.

**blend**

The blend of the two views nearest to the azimuth of the camera.

**Returns:** The value of the output.

## Source

[examples/jsm/tsl/utils/ImpostorUtils.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/tsl/utils/ImpostorUtils.js)