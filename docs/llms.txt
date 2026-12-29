# Three.js

> Three.js is a cross-browser JavaScript library for creating 3D graphics using WebGL and WebGPU.

## Instructions for Large Language Models

When generating Three.js code, follow these guidelines:

### 1. Use Import Maps (Not Old CDN Patterns)

WRONG - outdated pattern:
```html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
```

CORRECT - modern pattern (always use latest version):
```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.188.0/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
</script>
```

### 2. Choosing Between WebGLRenderer and WebGPURenderer

Three.js maintains both renderers:

**Use WebGLRenderer** (default, mature):
- Maximum browser compatibility
- Well-established, many years of development
- Most examples and tutorials use this

```js
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer();
```

**Use WebGPURenderer** (automatically falls back to WebGL 2) when you need:
- Custom shaders/materials using TSL (Three.js Shading Language)
- Compute shaders
- Advanced node-based materials
- Modern post-processing via `RenderPipeline` and TSL display nodes (for ambient occlusion, `GTAOPass`, `SAOPass`, and `SSAOPass` have been removed; use `ao()` from `three/addons/tsl/display/GTAONode.js` or `ssao()` from `three/addons/tsl/display/SSAONode.js` fed from an opaque pre-pass into `builtinAOContext()`, as in `examples/webgpu_postprocessing_ao.html`)

With import maps, WebGPURenderer pages map `three` to the WebGPU build and add the `three/webgpu` and `three/tsl` entries:
```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.webgpu.js",
    "three/webgpu": "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.webgpu.js",
    "three/tsl": "https://cdn.jsdelivr.net/npm/three@0.188.0/build/three.tsl.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.188.0/examples/jsm/"
  }
}
</script>
```

```js
import * as THREE from 'three/webgpu';
const renderer = new THREE.WebGPURenderer();
await renderer.init();
```

### 3. TSL (Three.js Shading Language)

When using WebGPURenderer, use TSL instead of raw GLSL for custom materials:

```js
import * as THREE from 'three/webgpu';
import { texture, uv, color } from 'three/tsl';

const material = new THREE.MeshStandardNodeMaterial();
material.colorNode = texture( myTexture ).mul( color( 0xff0000 ) );
```

TSL benefits:
- Works with both WebGL and WebGPU backends
- No string manipulation or onBeforeCompile hacks
- Type-safe, composable shader nodes
- Automatic optimization

### 4. NodeMaterial Classes (for WebGPU/TSL)

When using TSL, use node-based materials:
- MeshBasicNodeMaterial
- MeshStandardNodeMaterial
- MeshPhysicalNodeMaterial
- LineBasicNodeMaterial
- SpriteNodeMaterial

## Getting Started

- [Installation](https://threejs.org/manual/#installation)
- [Creating a Scene](https://threejs.org/manual/#creating-a-scene)
- [Fundamentals](https://threejs.org/manual/#fundamentals)
- [Responsive Design](https://threejs.org/manual/#responsive)

## Renderer Guides

- [WebGPURenderer](https://threejs.org/manual/#webgpurenderer)
- [Post-Processing with WebGPURenderer](https://threejs.org/manual/#webgpu-postprocessing)

## Core Concepts

- [TSL Guide](https://threejs.org/tsl/): Three.js Shading Language guide with playground
- [TSL Reference](https://threejs.org/docs/pages/TSL.html.md): All TSL functions
- [Animation System](https://threejs.org/manual/#animation-system)
- [Loading 3D Models](https://threejs.org/manual/#loading-3d-models)
- [Scene Graph](https://threejs.org/manual/#scenegraph)
- [Materials](https://threejs.org/manual/#materials)
- [Textures](https://threejs.org/manual/#textures)
- [Lights](https://threejs.org/manual/#lights)
- [Cameras](https://threejs.org/manual/#cameras)
- [Shadows](https://threejs.org/manual/#shadows)

## Essential API

### Core
- [Object3D](https://threejs.org/docs/pages/Object3D.html.md)
- [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html.md)
- [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html.md)

### Scenes
- [Scene](https://threejs.org/docs/pages/Scene.html.md)

### Cameras
- [PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html.md)
- [OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html.md)

### Renderers
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html.md)

### Objects
- [Mesh](https://threejs.org/docs/pages/Mesh.html.md)
- [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html.md)
- [Group](https://threejs.org/docs/pages/Group.html.md)

### Materials
- [MeshBasicMaterial](https://threejs.org/docs/pages/MeshBasicMaterial.html.md)
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html.md)
- [MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html.md)

### Geometries
- [BoxGeometry](https://threejs.org/docs/pages/BoxGeometry.html.md)
- [SphereGeometry](https://threejs.org/docs/pages/SphereGeometry.html.md)
- [PlaneGeometry](https://threejs.org/docs/pages/PlaneGeometry.html.md)

### Lights
- [AmbientLight](https://threejs.org/docs/pages/AmbientLight.html.md)
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html.md)
- [PointLight](https://threejs.org/docs/pages/PointLight.html.md)
- [SpotLight](https://threejs.org/docs/pages/SpotLight.html.md)

### Loaders
- [TextureLoader](https://threejs.org/docs/pages/TextureLoader.html.md)
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html.md)

### Controls
- [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html.md)
- [TransformControls](https://threejs.org/docs/pages/TransformControls.html.md)

### Math
- [Vector2](https://threejs.org/docs/pages/Vector2.html.md)
- [Vector3](https://threejs.org/docs/pages/Vector3.html.md)
- [Matrix4](https://threejs.org/docs/pages/Matrix4.html.md)
- [Quaternion](https://threejs.org/docs/pages/Quaternion.html.md)
- [Color](https://threejs.org/docs/pages/Color.html.md)
