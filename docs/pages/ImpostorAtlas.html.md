# ImpostorAtlas

The views of an object baked into atlases, drawn by impostors: `azimuths` views around the y axis of the object for each elevation, one column per azimuth and one row per elevation. Each atlas is one output of the bake, written in one render with MRT through the materials of the object, so alpha tests and custom nodes are evaluated as in the regular draws:

*   `albedo`: the diffuse color of the material, the coverage of the views in alpha,
*   `normal`: the shading normal in the space of the object, encoded in `[ 0, 1 ]`,
*   custom outputs, for example occlusion terms of the material, see [ImpostorAtlas#outputs](ImpostorAtlas.html#outputs).

The views are multisampled, the texels around the silhouettes are filled with the nearest colors and the atlases have mipmaps.

The atlas is shared: by the [Impostor](Impostor.html) meshes drawing it, alone or as levels of LOD objects, and by the meshlet drawing pipelines, which draw it in place of meshes once they are small on the screen, see `MeshletDrawingPipeline.setImpostor()`. It is baked before it is drawn while [ImpostorAtlas#needsUpdate](ImpostorAtlas.html#needsUpdate) is set, the first time and after a change of the object, or by [ImpostorAtlas#bake](ImpostorAtlas.html#bake). Its material reads the views with [ImpostorAtlas#sample](ImpostorAtlas.html#sample), which blends the views nearest to the camera with [ImpostorAtlas#impostorBlendNode](ImpostorAtlas.html#impostorBlendNode), on a card that turns about the y axis of the object toward the camera and tilts with the elevation of the view.

The layout of the views ( [ImpostorAtlas#azimuths](ImpostorAtlas.html#azimuths), [ImpostorAtlas#elevations](ImpostorAtlas.html#elevations), [ImpostorAtlas#maxElevation](ImpostorAtlas.html#maxElevation) ) and [ImpostorAtlas#impostorBlendNode](ImpostorAtlas.html#impostorBlendNode) are set before the atlas is used, the other options before a bake.

This class is experimental and its interface might change.

## Code Example

```js
const atlas = new ImpostorAtlas( tree );
atlas.tileWidth = 256;
lod.addLevel( new Impostor( atlas ), 150 );
renderer.drawingPipeline.setImpostor( tree, atlas );
```

## Import

ImpostorAtlas is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { ImpostorAtlas } from 'three/addons/utils/ImpostorAtlas.js';
```

## Constructor

### new ImpostorAtlas( object : Object3D )

Constructs a new impostor atlas of an object. Its views are baked by [ImpostorAtlas#bake](ImpostorAtlas.html#bake), or before it is drawn the first time.

**object**

The object: its meshes in the space of the object. Instanced meshes are baked as one instance.

## Properties

### .alphaTest : number

The alpha test of the default material.

Default is `0.5`.

### .azimuths : number

The number of views around the y axis of the object. Set before the impostor is used.

Default is `8`.

### .boundingSphere : Sphere (readonly)

The bounding sphere of the views in the space of the object. Updated by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

### .center : Vector3 (readonly)

The center of the views in the space of the object. Updated by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

### .elevations : number

The number of rows of views, evenly spaced from the horizon to [ImpostorAtlas#maxElevation](ImpostorAtlas.html#maxElevation). Set before the impostor is used.

Default is `3`.

### .halfHeights : Array.<number> (readonly)

The half height of the views of each elevation. Updated by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

### .halfWidth : number (readonly)

The half width of the views, the distance of the object to the y axis through the center. Updated by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

### .impostorBlendNode : function

The TSL function that blends the views nearest to the camera into the value of an output, see [ImpostorAtlas#sample](ImpostorAtlas.html#sample): `impostorBlendLinear()` or `impostorBlendDither()` of [module:ImpostorUtils](module-ImpostorUtils.html), or a custom function with their inputs, which reads the views with [ImpostorAtlas#sampleRow](ImpostorAtlas.html#sampleRow). Set before the impostor is used.

Default is `impostorBlendLinear`.

### .isImpostorAtlas : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .material : Material

The material of the impostor, a standard material showing the baked albedo and normals by default, alpha-tested with alpha to coverage. Custom materials read the atlases with [ImpostorAtlas#sample](ImpostorAtlas.html#sample), before or after the bake. Alpha-tested materials discard the background of the views.

### .maxElevation : number

The elevation of the highest row of views in radians. Set before the impostor is used.

Default is `0.8`.

### .needsUpdate : boolean

Whether the views are baked again before the atlas is drawn next, by the [Impostor](Impostor.html) meshes and the meshlet drawing pipelines drawing it. Set it after a change of the object or of the options of the bake, reset by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

Default is `true`.

### .object : Object3D

The object baked into the views.

### .outputs : Object.<string, Node.<vec4>>

Custom outputs, evaluated in the materials of the object.

### .samples : number

The samples of the multisampled views.

Default is `4`.

### .screenRadius : number

The radius in pixels of the bounding sphere on the screen below which objects are drawn as impostors.

Default is `24`.

### .shadowScreenRadius : number

The radius in shadow map texels of the bounding sphere below which shadow casters are drawn as impostors.

Default is `12`.

### .textures : Object.<string, Texture> (readonly)

The atlases of the outputs of the bake, `null` until the views are baked.

### .tileSize : Vector2 (readonly)

The size of a view in texels. Updated by [ImpostorAtlas#bake](ImpostorAtlas.html#bake).

### .tileWidth : number

The width of a view in texels, the height follows the aspect of the object.

Default is `128`.

### .uuid : string (readonly)

The UUID of the atlas.

## Methods

### .bake( renderer : WebGPURenderer ) : ImpostorAtlas

Bakes the views of the object and resets [ImpostorAtlas#needsUpdate](ImpostorAtlas.html#needsUpdate). It can be baked again, after a change of the object or of the options: the atlases are replaced, the materials sampling them follow.

**renderer**

The renderer.

**Returns:** A reference to this atlas.

### .dispose()

Frees the GPU-related resources of the atlas: its textures and material.

### .sample( name : string ) : Node.<vec4>

Returns the value of an output of the bake for the current fragment of the impostor: the views nearest to the camera, blended by [ImpostorAtlas#impostorBlendNode](ImpostorAtlas.html#impostorBlendNode). The `albedo` output returns the blended coverage in its alpha. Only valid in the materials of impostors.

**name**

The name of the output.

Default is `'albedo'`.

**Returns:** The value.

### .sampleRow( name : string, row : Node.<float> ) : Object

Returns the two views of a row nearest to the azimuth of the camera, for the current fragment of the impostor: the values of an output and the coverage of the views. They are blended by the blend functions, see [ImpostorAtlas#impostorBlendNode](ImpostorAtlas.html#impostorBlendNode). Only valid in the materials of impostors.

**name**

The name of the output.

**row**

The row of views.

**Returns:** The two views.

## Source

[examples/jsm/utils/ImpostorAtlas.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/utils/ImpostorAtlas.js)