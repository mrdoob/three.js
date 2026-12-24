# MeshletGeometryUtils

## Import

MeshletGeometryUtils is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import * as MeshletGeometryUtils from 'three/addons/utils/MeshletGeometryUtils.js';
```

Utilities to process geometries into clusters (meshlets) of 64 triangles with a chain of simplified levels of detail, used by the meshlet drawing pipelines.

## Static Properties

### .CHUNK_STRIDE : number (constant)

The vec4 elements of the data of a cluster: the bounding sphere, the normal cone, and for the cluster hierarchy the sphere and the error of the cluster and the sphere and the error of its parents ( see createMeshlets() ): \[ center, radius \], \[ cone axis, cutoff \], \[ center, radius \], \[ center, radius \], \[ error, parent error, 0, 0 \].

### .MAX_LODS : number (constant)

The maximum number of levels of detail of a geometry.

### .MESHLET_SIZE : number (constant)

The number of triangles of a meshlet. Meshlets are padded with degenerate triangles to this size.

### .ROOT_ERROR : number (constant)

The error of the clusters without parents, the roots of the cluster hierarchy.

### .ready : Promise (constant)

Resolves when the meshoptimizer modules are ready to process geometries.

## Static Methods

### .createMeshlets( geometry : BufferGeometry, group : Object, options : Object ) : Object

Builds meshlets of 64 triangles and a chain of simplified levels of detail for the given geometry. Identical vertices are welded first and all levels index the same vertices. The vertex data is interleaved into one storage buffer and accessed through the returned functions.

With `hierarchy`, the levels of detail are a hierarchy of clusters instead of a chain of levels: groups of neighboring clusters are simplified with their shared borders locked, so each region of a large geometry selects its own level without cracks. All clusters of the hierarchy form one level, each cluster stores its error and the error of its parents, see CHUNK\_STRIDE.

**geometry**

The geometry, with position and normal attributes.

**group**

An optional material group whose triangles are processed independently.

Default is `null`.

**options**

The options.

**hierarchy**

Whether the levels of detail are a hierarchy of clusters.

Default is `false`.

**Returns:** The meshlet data.

## Source

[examples/jsm/utils/MeshletGeometryUtils.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/utils/MeshletGeometryUtils.js)