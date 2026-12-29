*Inheritance: StandardDrawingPipeline → MeshletDrawingPipeline →*

# VisibilityBufferDrawingPipeline

A meshlet drawing pipeline with a hybrid rasterizer. Like [MeshletDrawingPipeline](MeshletDrawingPipeline.html), compute shaders select the level of detail and cull objects and clusters, but the visible clusters are rasterized into a visibility buffer: small triangles in software by a compute shader, large triangles by the hardware rasterizer. A resolve pass shades the visibility buffer with the material of the meshes: its node graph is evaluated on the reconstructed surface (position, normal, model matrices and the attributes of the geometry) with analytic derivatives, so custom nodes, lights, shadows and the environment work as usual and the meshes depth test against other objects.

The visibility buffer stores the visible cluster and the triangle in the cluster, so the geometries and the objects of any size are drawn. Alpha-tested materials ( the software rasterizer doesn't evaluate the material ), double sided materials and impostors are drawn by the hardware pipeline of [MeshletDrawingPipeline](MeshletDrawingPipeline.html). Objects drawn as impostors don't resolve their box. The resolve only writes the color, so render calls with MRT, like the velocity of TRAA, draw all clusters with the hardware pipeline. The position node of the material is evaluated per corner of the triangles by the software rasterizer and by the resolve. With `renderer.reversedDepthBuffer` enabled, all clusters are drawn with the hardware pipeline.

This class is experimental and its interface might change.

## Code Example

```js
renderer.drawingPipeline = new VisibilityBufferDrawingPipeline();
```

## Constructor

### new VisibilityBufferDrawingPipeline( parameters : Object )

Constructs a new visibility buffer drawing pipeline.

**parameters**

The configuration parameter.

**lodThreshold**

The projected error in pixels below which a simpler level of detail is selected.

Default is `1`.

**lodTransition**

The fraction of `lodThreshold` over which adjacent levels of detail crossfade with a screen-door dither mask. Only the clusters drawn by the hardware rasterizer crossfade, the levels of the software rasterizer switch at once.

Default is `0`.

**transitionScreenRadius**

The radius in pixels below which the levels of detail of objects switch without a transition, `0` crossfades all objects.

Default is `0`.

**shadowLodThreshold**

The projected error in shadow map texels below which a simpler level of detail is selected for shadow casters.

Default is `1`.

**maxRasterSize**

The maximum screen-space size in pixels of triangles rasterized in software.

Default is `8`.

**debug**

Whether the clusters should be shown with a flat color each instead of the material.

Default is `false`.

**occlusionCulling**

Whether the clusters hidden by other clusters should be culled.

Default is `true`.

**dag**

Whether the levels of detail of the geometries are a DAG of meshlet groups, so each region selects its own level.

Default is `false`.

## Properties

### .maxRasterSize : number

The maximum screen-space size in pixels of triangles rasterized in software. Larger triangles are drawn by the hardware rasterizer. The software rasterizer loops over the pixels of a triangle in one thread, so it only pays off for small triangles.

Default is `8`.

## Methods

### ._getBatchKey( clusters : Object ) : Object

The batches of the software rasterizer index the triangles of one geometry, each geometry has its own batches.

**clusters**

The cluster data of the geometry.

**Overrides:** [MeshletDrawingPipeline#\_getBatchKey](MeshletDrawingPipeline.html#_getBatchKey)

**Returns:** The key.

## Source

[examples/jsm/pipelines/VisibilityBufferDrawingPipeline.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/pipelines/VisibilityBufferDrawingPipeline.js)