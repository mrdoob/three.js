# LightProbeGridVoxelBaker

Voxel-traced L2 Spherical Harmonic baker that populates a [LightProbeGrid](LightProbeGrid.html).

Voxelizes scene geometry (arbitrary meshes via CPU triangle rasterization, or procedural AABB boxes) into a compact RGBA8 3D texture storing `sqrt`\-encoded linear albedo (`rgb`) and occupancy (`a`), traces Fibonacci-sphere DDA rays per probe on the GPU, projects the results into L2 SH, runs GPU neighbor dilation over solid/sealed probes, and packs the result directly into the target `LightProbeGrid`'s 3D SH atlas with zero CPU readback.

Currently supports a single `DirectionalLight` or `SunLight`, sky illumination from a `SkyMesh` or the scene's background, emissive surfaces (`emissive`, `emissiveIntensity`, `emissiveMap`, and unlit `MeshBasicMaterial` / `MeshBasicNodeMaterial`), and diffuse surfaces using `material.color`, `material.map`, `alphaTest`, `opacity`, and scalar `metalness`.

Current limitations (use [LightProbeGrid#bake](LightProbeGrid.html#bake) when these are needed):

*   No support for `PointLight`, `SpotLight`, `RectAreaLight`, `HemisphereLight`, or multiple directional lights.
*   Procedural TSL `colorNode` and `emissiveNode` shaders and `metalnessMap` are not evaluated by `voxelizeScene()`.
*   `voxelizeScene()` ignores vertex colors, instance colors and `geometry.drawRange`, voxelizes skinned and morphed meshes in their rest pose, and does not support `BatchedMesh`.
*   A voxel that a triangle passes through is solid, so geometry thinner than a voxel (window tracery, railings, foliage) blocks light as a wall of voxels would. Leave it out with the `exclude` option of `voxelizeScene()` where that matters.

The sky capture, emissive voxels, the rays' radiance and the SH coefficients are kept in half floats, so values beyond 65504 cannot be stored.

## Import

LightProbeGridVoxelBaker is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { LightProbeGridVoxelBaker } from 'three/addons/lighting/LightProbeGridVoxelBaker.js';
```

## Constructor

### new LightProbeGridVoxelBaker( grid : LightProbeGrid, options : Object )

Constructs a new voxel baker targeting `grid`.

**grid**

The target probe grid whose 3D L2 SH atlas will be populated.

**options**

Configuration options.

**voxelSize**

World size of one voxel (defaults to `max(w,h,d) / 128`).

**rays**

Fibonacci-sphere rays traced per probe per pass.

Default is `128`.

**bounces**

Number of indirect bounce passes after direct light.

Default is `2`.

**layersPerFrame**

Number of Y probe layers traced per `step()` call.

Default is `8`.

**seeds**

Optional world-space open-air seed points for flood-fill probe validity.

Default is `null`.

## Properties

### .bounces : number

Number of indirect bounce passes after the direct light pass.

Default is `2`.

### .grid : LightProbeGrid (readonly)

The probe grid that receives the bake.

### .layersPerFrame : number

Number of Y probe layers traced per [LightProbeGridVoxelBaker#step](LightProbeGridVoxelBaker.html#step) call.

Default is `8`.

### .progress : number (readonly)

How far the bake has got, from `0` to `1`: the share of the probe layers of all its passes that are traced. `0` before the first bake and `1` once it is done.

### .rays : number (readonly)

Fibonacci-sphere rays traced per probe per pass. Compiled into the bake shaders, so a different count needs a new baker.

Default is `128`.

### .seeds : Array.<Array.<number>>

World-space points in open air, as `[ x, y, z ]`. When set, only the probes in air that can be reached from a seed are traced; the others are filled in from their neighbors. The air is followed from voxel to voxel, so this tells the inside of a space from the outside only where the voxels close it: an opening one voxel wide lets it through. Read by [LightProbeGridVoxelBaker#updateProbeValidity](LightProbeGridVoxelBaker.html#updateProbeValidity).

Default is `null`.

### .state : 'idle' | 'baking' | 'done' (readonly)

The bake state: `'idle'` before the first bake, `'baking'` while [LightProbeGridVoxelBaker#step](LightProbeGridVoxelBaker.html#step) has work left and `'done'` once the last bounce is in the grid.

Default is `'idle'`.

### .stats : Object (readonly)

Counts from the last voxelization: `voxels`, `probes`, `validProbes` and `triangles`.

### .voxelSize : number (readonly)

World size of one voxel. Compiled into the bake shaders, so a different size needs a new baker.

### .voxelTexture : Data3DTexture (readonly)

The 3D texture holding the voxel data.

### .voxels : Uint8Array (readonly)

The RGBA8 voxel data: `sqrt`\-encoded linear albedo in RGB and occupancy (0 or 255) in A. The voxels run along x, then y, then z, as the texels of [LightProbeGridVoxelBaker#voxelTexture](LightProbeGridVoxelBaker.html#voxelTexture), with one voxel of margin round the grid's bounds. They may be edited in place: call [LightProbeGridVoxelBaker#updateProbeValidity](LightProbeGridVoxelBaker.html#updateProbeValidity) afterwards and set `voxelTexture.needsUpdate` to `true`.

## Methods

### .dispose()

Frees all GPU resources owned by this baker (does not dispose the target `LightProbeGrid`).

### .startBake( renderer : WebGPURenderer, scene : Scene )

Starts (or restarts) an incremental multi-bounce GPU bake by inspecting `scene` for the active directional/sun light and sky (or background).

**renderer**

The active renderer (used to capture the sky cubemap).

**scene**

The scene containing the directional light and optional sky.

### .step( renderer : WebGPURenderer )

Advances the incremental bake by up to `this.layersPerFrame` Y layers.

**renderer**

The active renderer.

### .updateBounds()

Synchronizes probe and voxel grid bounds with the target `LightProbeGrid`.

### .updateProbeValidity()

Updates which probes are in open air from the voxels and the seeds: those are traced, the others are filled in from their neighbors. `voxelizeScene()` and `voxelizeBoxes()` call it; call it after editing [LightProbeGridVoxelBaker#voxels](LightProbeGridVoxelBaker.html#voxels) or [LightProbeGridVoxelBaker#seeds](LightProbeGridVoxelBaker.html#seeds). For the rays to see edited voxels too, set `voxelTexture.needsUpdate` to `true`.

### .voxelizeBoxes( boxes : Array.<Object> )

Fast-path CPU voxelizer for axis-aligned box arrays `{ x, y, z, w, h, d, color, emissive }`.

**boxes**

Boxes with center `(x, y, z)`, extents `(w, h, d)`, linear `Color` `color`, and optional linear `Color` `emissive`.

### .voxelizeScene( root : Object3D, options : Object )

Voxelizes all visible meshes under `root` on the CPU via triangle rasterization, sampling per-triangle material colors, emissive colors and maps into the 3D voxel textures.

Every visible mesh under `root` becomes solid, helpers included, so pass the geometry's own subtree or list the others in `exclude`.

**root**

Scene or object hierarchy to voxelize.

**options**

Voxelizer options.

**minOpacity**

Materials/texels below this opacity are skipped.

Default is `0.2`.

**exclude**

Meshes to skip.

Default is `null`.

## Source

[examples/jsm/lighting/LightProbeGridVoxelBaker.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/lighting/LightProbeGridVoxelBaker.js)