*Inheritance: EventDispatcher → Material → NodeMaterial →*

# VolumeNodeMaterial

Volume node material. Renders a raymarched volume that is only lit by point, spot and rect area lights; directional, ambient and environment lighting are ignored.

The rays start where they enter the bounding box of the geometry, or at the camera if it is inside.

If [NodeMaterial#depthNode](NodeMaterial.html#depthNode) is set, it is interpreted as the scene depth at which the rays end, so that all steps are spent on the visible part of the volume.

## Constructor

### new VolumeNodeMaterial( parameters : Object )

Constructs a new volume node material.

**parameters**

The configuration parameter.

## Properties

### .isVolumeNodeMaterial : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .offsetNode : Node.<float>

Offsets the distance a ray has been traveled through a volume, as a fraction of one raymarching step. Can be used to implement dithering (e.g. per-pixel noise in the range `[0,1)`) to reduce banding.

Default is `null`.

### .scatteringAnisotropyNode : Node.<float>

Defines how much light is scattered forward or backward, in the range `[-1,1]`. The volume looks brighter when looking towards a light with positive values, and away from it with negative values. By default, light is scattered equally in all directions. Ignored by rect area lights.

Default is `null`.

### .scatteringEmissiveNode : function | FunctionNode

Function used for emissive calculations. It receives `{ positionRay }`, the current ray position in world space, and returns the light emitted by the volume for that raymarching step, regardless of the lights in the scene.

Default is `null`.

### .scatteringNode : function | FunctionNode

Function used for scattering calculations. It receives `{ positionRay }`, the current ray position in world space, and returns the density of the volume for that raymarching step. The density defines how much light is scattered and how much of what is behind is absorbed.

Default is `null`.

### .steps : number

Number of steps used for raymarching, taken by the longest ray through the volume, the diagonal of its bounding box. Shorter rays take fewer steps at the same distance between samples.

Default is `25`.

## Source

[src/materials/nodes/VolumeNodeMaterial.js](https://github.com/mrdoob/three.js/blob/master/src/materials/nodes/VolumeNodeMaterial.js)