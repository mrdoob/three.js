*Inheritance: EventDispatcher → Object3D → Mesh →*

# Impostor

A card drawing the views of an [ImpostorAtlas](ImpostorAtlas.html): it turns about its y axis toward the camera and tilts with the elevation of the view, in any pipeline of the renderer, alone or as a level of a [LOD](LOD.html). The atlas is baked before the card is drawn, the first time and when [ImpostorAtlas#needsUpdate](ImpostorAtlas.html#needsUpdate) is set. Many impostors can draw the same atlas and its material: a custom material is set to the atlas, not to the impostors, see [ImpostorAtlas#material](ImpostorAtlas.html#material).

Instanced impostors are drawn by the meshlet drawing pipelines only, see `MeshletDrawingPipeline.setImpostor()`.

This class is experimental and its interface might change.

## Code Example

```js
const atlas = new ImpostorAtlas( tree );
const lod = new LOD();
lod.addLevel( tree, 0 );
lod.addLevel( new Impostor( atlas ), 150 );
```

## Import

Impostor is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { Impostor } from 'three/addons/objects/Impostor.js';
```

## Constructor

### new Impostor( atlas : ImpostorAtlas )

Constructs a new impostor.

**atlas**

The atlas drawn by the impostor.

## Properties

### .atlas : ImpostorAtlas

The atlas drawn by the impostor.

### .isImpostor : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .material : Material

The material of the impostor, the material of its atlas. A custom material is set to the atlas, see [ImpostorAtlas#material](ImpostorAtlas.html#material).

**Overrides:** [Mesh#material](Mesh.html#material)

## Methods

### .onBeforeRender( renderer : Renderer )

Bakes the atlas before the impostor is drawn, when it needs an update: the first time and after a change of the object, see [ImpostorAtlas#needsUpdate](ImpostorAtlas.html#needsUpdate).

**renderer**

The renderer.

**Overrides:** [Mesh#onBeforeRender](Mesh.html#onBeforeRender)

## Source

[examples/jsm/objects/Impostor.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/objects/Impostor.js)