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

---

## Complete Code Examples

### Basic Scene with WebGLRenderer

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Three.js Basic Scene</title>
  <style>
    body { margin: 0; }
  </style>
</head>
<body>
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

// Scene
const scene = new THREE.Scene();

// Camera
const camera = new THREE.PerspectiveCamera( 75, window.innerWidth / window.innerHeight, 0.1, 1000 );
camera.position.z = 5;

// Renderer
const renderer = new THREE.WebGLRenderer( { antialias: true } );
renderer.setSize( window.innerWidth, window.innerHeight );
renderer.setPixelRatio( window.devicePixelRatio );
document.body.appendChild( renderer.domElement );

// Controls
const controls = new OrbitControls( camera, renderer.domElement );

// Lighting
const ambientLight = new THREE.AmbientLight( 0x404040 );
scene.add( ambientLight );

const directionalLight = new THREE.DirectionalLight( 0xffffff, 1 );
directionalLight.position.set( 5, 5, 5 );
scene.add( directionalLight );

// Mesh
const geometry = new THREE.BoxGeometry( 1, 1, 1 );
const material = new THREE.MeshStandardMaterial( { color: 0x00ff00 } );
const cube = new THREE.Mesh( geometry, material );
scene.add( cube );

// Handle resize
window.addEventListener( 'resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize( window.innerWidth, window.innerHeight );
} );

// Animation loop
function animate() {
  cube.rotation.x += 0.01;
  cube.rotation.y += 0.01;
  controls.update();
  renderer.render( scene, camera );
}
renderer.setAnimationLoop( animate );
</script>
</body>
</html>
```

### Basic Scene with WebGPURenderer and TSL

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Three.js WebGPU Scene</title>
  <style>
    body { margin: 0; }
  </style>
</head>
<body>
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
<script type="module">
import * as THREE from 'three/webgpu';
import { color, positionLocal, sin, time } from 'three/tsl';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Scene
const scene = new THREE.Scene();

// Camera
const camera = new THREE.PerspectiveCamera( 75, window.innerWidth / window.innerHeight, 0.1, 1000 );
camera.position.z = 5;

// Renderer
const renderer = new THREE.WebGPURenderer( { antialias: true } );
renderer.setSize( window.innerWidth, window.innerHeight );
renderer.setPixelRatio( window.devicePixelRatio );
document.body.appendChild( renderer.domElement );

await renderer.init();

// Controls
const controls = new OrbitControls( camera, renderer.domElement );

// Lighting
const ambientLight = new THREE.AmbientLight( 0x404040 );
scene.add( ambientLight );

const directionalLight = new THREE.DirectionalLight( 0xffffff, 1 );
directionalLight.position.set( 5, 5, 5 );
scene.add( directionalLight );

// Custom TSL material
const material = new THREE.MeshStandardNodeMaterial();
material.colorNode = color( 0x00ff00 ).mul( sin( time ).mul( 0.5 ).add( 0.5 ) );
material.positionNode = positionLocal.add( sin( time.add( positionLocal.y ) ).mul( 0.1 ) );

// Mesh
const geometry = new THREE.BoxGeometry( 1, 1, 1 );
const cube = new THREE.Mesh( geometry, material );
scene.add( cube );

// Handle resize
window.addEventListener( 'resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize( window.innerWidth, window.innerHeight );
} );

// Animation loop
function animate() {
  cube.rotation.x += 0.01;
  cube.rotation.y += 0.01;
  controls.update();
  renderer.render( scene, camera );
}
renderer.setAnimationLoop( animate );
</script>
</body>
</html>
```

### Loading a GLTF Model

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const loader = new GLTFLoader();

loader.load(
  'model.glb',
  ( gltf ) => {
    scene.add( gltf.scene );
  },
  ( progress ) => {
    // total is 0 when the server sends no Content-Length header
    if ( progress.lengthComputable ) {
      console.log( ( progress.loaded / progress.total * 100 ) + '% loaded' );
    }
  },
  ( error ) => {
    console.error( 'Error loading model:', error );
  }
);
```

---

# TSL (Three.js Shading Language) - Complete Reference

## Introduction

## Welcome

An Approach to Productive and Maintainable Shader Creation.

TSL (Three.js Shading Language) is the new shader standard for Three.js, built to support the rendering capabilities introduced by WebGPU. It allows shader logic to be written in JavaScript and structured through a flexible node-based system, enabling advanced rendering workflows, compute operations, improved GPU integration, and compatibility across different graphics backends.

- **Node-System Power**: Built entirely on top of Three.js's Node system, TSL creates a dynamic graph of operations. Going beyond a standard GPU program, nodes have direct control over the renderer itself, enabling CPU-side setup, dynamic render target allocations, and custom pipeline orchestration directly from the shading graph.

- **Improved Productivity**: Write modular, reusable shader functions, import them like regular JS modules, and enjoy full IDE autocomplete and instant feedback.

- **Easier Maintenance**: Instead of relying on fragile string concatenation, TSL provides structured node expressions that are easier to understand, reuse, and refactor. Its component-based architecture allows you to maintain, update, and modify individual parts of the shader and pipeline independently, avoiding variable and layout collisions.

- **Future-Proof Portability**: TSL is backend-agnostic, compiling automatically to WebGPU (WGSL) or WebGL (GLSL) behind the scenes, ensuring your visuals run everywhere.

### Projects Using TSL

https://www.youtube.com/watch?v=BE5JcpuWHG4

https://www.youtube.com/watch?v=oRx606IbIGo

https://www.youtube.com/watch?v=iklqjgIpVG8

### User Testimonials

https://x.com/mustache_dev/status/2010375315218944086
https://x.com/marcinignac/status/1805550271017144780&short
https://x.com/mamesoncom/status/1842812329484017950
https://x.com/onirenaud/status/1984863378284896377&short
https://x.com/shotamatsuda/status/1951453583117045775&short
https://x.com/MaximeHeckel/status/1978116334245302493&short
https://x.com/akella/status/1912614090377142317&short
https://x.com/makio64/status/1963160279795065084
https://x.com/SoundSafari_io/status/2015195333177872528&short
https://x.com/holtsetio/status/1932870179161321566
https://x.com/vg_head/status/1991611248559988749&short
https://x.com/Andersonmancini/status/1794348913660772505&short
https://x.com/thenoumenon/status/2010526571556475351&short
https://x.com/Ademola_4life/status/2012205043185762330&short

## Why TSL?

Creating shaders has always been an advanced step for most developers; many game developers have never created shader code from scratch. The shader graph solution adopted today by the industry has allowed developers more focused on dynamics to create the necessary graphic effects to meet the demands of their projects.

The aim of the project is to create an easy-to-use environment for shader creation. Even if for this we need to create complexity behind it, this happened initially with Renderer and now with the TSL.

Other benefits of TSL, besides simplifying shader creation, include remaining **renderer-agnostic**, while all the complexity of a material can be modularized and benefit from **tree shaking** without breaking during the process.

### Example

A **detail map** makes things look more real in games. It adds tiny details like cracks or bumps to surfaces. In this example we will scale uv to improve details when seen up close and multiply with a base texture.

#### Old

This is how we would achieve that using `.onBeforeCompile()`:

```js
const material = new THREE.MeshStandardMaterial();
material.map = colorMap;
material.onBeforeCompile = ( shader ) => {

	shader.uniforms.detailMap = { value: detailMap };

	let token = '#define STANDARD';

	let insert = /* glsl */`
		uniform sampler2D detailMap;
	`;

	shader.fragmentShader = shader.fragmentShader.replace( token, token + insert );

	token = '#include <map_fragment>';

	insert = /* glsl */`
		diffuseColor *= texture2D( detailMap, vMapUv * 10.0 );
	`;

	shader.fragmentShader = shader.fragmentShader.replace( token, token + insert );

};
```

Any simple change beyond this makes code increasingly complicated using `.onBeforeCompile()`. The result in the community is countless parametric materials that cannot interoperate and need to be updated periodically to remain operational, limiting the ability to create unique materials by reusing modular components.

#### New

With TSL the code would look like this:

```js
import { texture, uv } from 'three/tsl';

const detail = texture( detailMap, uv().mul( 10 ) );

const material = new THREE.MeshStandardNodeMaterial();
material.colorNode = texture( colorMap ).mul( detail );
```

TSL is also capable of encoding code into different outputs such as WGSL/GLSL - WebGPU/WebGL, in addition to optimizing the shader graph automatically and through code that can be inserted within each Node. This allows the developer to focus on productivity and leave the graphical management part to the Node System.

Another important feature of a graph shader is that we will no longer need to care about the sequence in which components are created, because the Node System will only declare and include it once.

Let's say that you import positionWorld into your code, even if another component uses it, the calculations performed to obtain positionWorld will only be performed once, as is the case with any other node such as: normalWorld, modelPosition, etc.

## Architecture

All TSL components extend from the `Node` class. A `Node` can communicate with other nodes, value conversions can be automatic or manual, and a `Node` can receive the output value expected by the parent `Node` and modify its own output snippet. It's possible to modularize them using tree shaking in the shader construction process. The `Node` has access to contextual information such as geometry, material, renderer, and graphics backend, which can influence the type and value of its output.

The main class responsible for creating the code and pipeline configuration is `NodeBuilder`. This class can be extended to any output programming language, so you can use TSL for a third language if you wish. Currently, `NodeBuilder` has two concrete implementations: `WGSLNodeBuilder` for WebGPU and `GLSLNodeBuilder` for WebGL2.

Beyond generating shader source code, `NodeBuilder` orchestrates GPU memory allocation and pipeline layouts: GPU buffers (uniform buffers, storage buffers, and attributes) can be dedicated per-object or shared across multiple materials and passes, avoiding redundant GPU memory allocations and state transitions.

### Compilation Process

The build process is based on three pillars: setup, analyze and generate.

```mermaid
flowchart TD
    subgraph TSL["TSL"]
        Graph["<b>Node Graph (AST)</b><br/><small>JavaScript Objects</small>"]
    end

    subgraph Material["Node Material"]
        Inputs["<b>Material Inputs</b><br/><small><code>colorNode, opacityNode, ...</code></small>"]
    end

    subgraph Phases["Node Builder (Target Backend)"]
        Setup["<b>Setup</b><br/><small><code>node.setup( builder )</code></small>"]
        Analyze["<b>Analyze</b><br/><small><code>node.analyze( builder )</code></small>"]
        Generate["<b>Generate</b><br/><small><code>node.generate( builder, output )</code></small>"]
        Setup --> Analyze --> Generate
    end

    subgraph Buffers["GPU Buffers"]
        BufferItems["<b>Uniforms & Storage Buffers</b><br/><small>Dedicated or Shared Buffers</small>"]
    end

    subgraph Bindings["GPU Bindings"]
        direction TB
        Attributes["<b>Attributes</b><br/><small><code>@location(0), @location(1)...</code></small>"]
        BindGroups["<b>Bind Groups</b><br/><small><code>@group(0), @group(1)...</code></small>"]
        Attributes --> BindGroups
    end

    subgraph Shaders["GPU Shaders"]
        direction TB
        ShaderItems["<b>WGSL / GLSL</b><br/><small>Vertex, Fragment, Compute</small>"]
    end

    subgraph Events["CPU Lifecycle"]
        direction TB
        LifeItems["<b>Execution Hooks</b><br/><small><code>updateBefore</code> &rarr; <code>update</code> &rarr; <code>updateAfter</code></small>"]
    end

    subgraph Operations["Runtime Operations"]
        direction TB
        Ops1["<b>Compute & Draw Calls</b><br/><small>Pre-passes, shadow maps, compute dispatches</small>"]
        Ops2["<b>Viewport Texture Sampling</b><br/><small>Capture viewport color / depth textures</small>"]
        Ops3["<b>Uniform & Buffer Updates</b><br/><small>Dynamic matrices, uniforms, buffer swaps</small>"]
        Ops4["<b>Custom Logic & Passes</b><br/><small>User callbacks, custom pipelines & readbacks</small>"]
        Ops1 --> Ops2 --> Ops3 --> Ops4
    end

    TSL --> Material
    Material --> Phases
    Phases --> Shaders
    Phases --> Buffers
    Buffers --> Bindings
    Phases --> Events
    Events --> Operations
```

### Dead Code Elimination

`NodeBuilder` removes the code that does not contribute to the output: variables that are never read, the assignments to them, and branches or loops that only assign such variables are not analyzed, generated or updated. The call of a TSL function whose return value is not used is kept as a statement only if the function has side effects, e.g. it writes to a storage buffer or assigns a global variable.

### Node

The `Node` class is the fundamental abstraction representing every operation, value, texture sample, uniform, and expression within the TSL shading graph. Each node defines its own sub-graph, manages how it is compiled into backend shader code, and interfaces with the compilation pipeline through three primary stages:

::: api .setup( builder ) : Node - Use TSL to create customized logic for the node output, transforming expressions into child node connections. :::

::: api .analyze( builder, output ) : void - Analyzes the node graph to determine reference counts and assign cached variables for optimization. :::

::: api .generate( builder, output ) : string - Emits and returns the concrete shader code string snippet for the active graphics backend. :::

### Update Events & Lifecycle

Nodes can manage CPU-side operations and synchronize data with the GPU during the rendering loop through lifecycle hooks and execution frequency properties:

::: api .updateBeforeType : NodeUpdateType - The update frequency for `.updateBefore()`, executed before rendering begins. :::

::: api .updateType : NodeUpdateType - The update frequency ('frame', 'render', 'object') for `.update()`. :::

::: api .updateAfterType : NodeUpdateType - The update frequency for `.updateAfter()`, executed after rendering completes. :::

::: api .updateBefore( frame ) : void - Executed before rendering operations begin. Ideal for pre-pass setup, allocating dynamic storage buffers and render targets, or evaluating simulation states. :::

::: api .update( frame ) : void - Executed during object preparation right before drawing. Used to update node uniforms, animation matrices, or dynamic parameters. :::

::: api .updateAfter( frame ) : void - Executed after rendering operations have completed. Used for post-render cleanup, ping-pong buffer swaps, or GPU readbacks. :::

#### Update Frequencies

Constants defined in `NodeUpdateType` controlling the execution frequency of update properties:

::: api NodeUpdateType.NONE : string - The update method is disabled and will not be executed ('none'). :::

::: api NodeUpdateType.FRAME : string - Executed once per animation frame (per requestAnimationFrame tick) ('frame'). :::

::: api NodeUpdateType.RENDER : string - Executed once per renderer.render() call (useful for multi-pass rendering, shadow maps, and cubemaps) ('render'). :::

::: api NodeUpdateType.OBJECT : string - Executed once per individual Object3D drawn with the material or node ('object'). :::

### Serialization

Nodes support JSON-based serialization and deserialization, allowing entire node graphs, materials, and custom shader configurations to be saved to disk, shared across projects, or integrated with visual node editors:

::: api .serialize( json ) : object - Serializes the node structure and connections into a JSON object for storage, material exchange, or visual node editors. :::

::: api .deserialize( json ) : void - Restores the node state and connections from a serialized JSON representation. :::

## Component-Based

TSL (Three.js Shading Language) elevates shader development from a monolithic script model to a **Component-Based Architecture**, allowing developers to maintain and share individual parts of the shader and rendering pipeline independently, scalably, and without collisions.

### Architectural Approaches

| Aspect | Traditional Shaders (Direct GPU Code) | Node System (TSL Abstraction) |
| --- | --- | --- |
| **Structure** | Text-based programs (GLSL / WGSL source files) | Composable JavaScript node graph (AST) |
| **Workflow** | Direct imperative shader code (`main()`, explicit steps) | Declarative channel assignment (`colorNode`, `normalNode`, etc.) |
| **Pipeline Integration** | Focuses strictly on per-draw GPU execution | Extends to multi-pass orchestration, compute stages, and CPU hooks |
| **Scope & Sharing** | Uniforms and bindings are scoped to individual programs | Nodes and uniforms can be shared across materials, MRT, and post-processing |
| **Stage Interfacing** | Manual declaration and management of varyings across stages | Automatic varying allocation and stage routing (e.g. `.toVertexStage()`) |
| **Backend Target** | Written specifically for a single backend (e.g. GLSL or WGSL) | Backend-agnostic; compiles automatically to WGSL or GLSL |

### Imperative Code vs. Declarative Nodes

- **Direct Imperative Shaders (GLSL / WGSL)**:
  Developers write explicit, step-by-step instructions executed sequentially inside stage entry points like `void main()` or `@fragment fn main()`. Variables, varyings, texture sampling, and output registers (`gl_FragColor` / `@location(0)`) must be manually declared and wired:

  ```glsl
  // Uniforms and varyings must be manually declared and managed
  uniform vec3 uLightDirection;
  uniform vec3 uBaseColor;

  varying vec3 vNormal;

  // Imperative step-by-step instructions in entry point
  void main() {

  	vec3 normal = normalize( vNormal );
  	float diff = max( dot( normal, uLightDirection ), 0.0 );

  	gl_FragColor = vec4( uBaseColor * diff, 1.0 );

  }
  ```

- **Declarative Node System (TSL)**:
  Developers declare *what* each channel or material should compute by assigning composable nodes. `NodeBuilder` automatically resolves execution stages, routes varyings, deduplicates calculations into cached variables, and synthesizes the optimal GPU program:

  ```js
  import * as THREE from 'three';
  import { normalView, uniform } from 'three/tsl';

  // Declarative component assignment
  const lightDirection = uniform( new THREE.Vector3( 0.0, 1.0, 0.0 ) );
  const baseColor = uniform( new THREE.Color( 0x0066ff ) );

  const diff = normalView.dot( lightDirection ).max( 0.0 );

  material.colorNode = baseColor.mul( diff );
  ```

### Component-Based Design

In TSL, materials and rendering pipelines are built by composing independent node components:

- **Modular Maintenance**: Individual shading components (e.g. lighting, diffuse color, normal evaluation) are maintained independently, avoiding variable name collisions and layout conflicts.
- **Cross-Pipeline Sharing**: A single node or uniform instance can be connected simultaneously to surface materials, deferred MRT channels, post-processing passes `pass( scene, camera )`, and compute shaders.
- **Rendering Orchestration**: Nodes can interact with the broader pipeline by scheduling compute dispatches, requesting viewport textures `viewportSharedTexture`, and hooking into CPU lifecycle events (`updateBefore`, `update`, `updateAfter`).
- **Graph Compilation & Optimization**: `NodeBuilder` analyzes the dependency graph, deduplicates repeated expressions, and generates optimized, backend-specific GPU programs.

```mermaid
flowchart TD
    Position["<b>positionView</b>"]
    Normal["<b>normalView</b>"]
    Custom["<b>customNode</b>"]

    Scene["<b>Scene</b><br/><small><code>fogNode = fog( color, positionView.z.negate() )</code></small>"]
    Light["<b>Lighting & Shadows</b><br/><small><code>...normalView.dot( lightDirection )</code></small>"]
    Mat["<b>Material</b><br/><small><code>normalNode = normalView, colorNode = customNode</code></small>"]
    MRT["<b>Multiple Render Target</b><br/><small><code>mrt( { normal: normalView, custom: customNode } )</code></small>"]

    Pipeline["<b>Render Pipeline</b><br/><small><code>pass( scene, camera )</code></small>"]

    subgraph NodeBuilder["TSL NodeBuilder Engine"]
        direction LR
        AST["<b>AST Synthesis</b><br/><small>Unifies graph without string concatenation</small>"]
        Cache["<b>Single-Evaluation Cache</b><br/><small>Shared expressions evaluated only once</small>"]
        Wiring["<b>Auto-Wiring</b><br/><small>Resolves varyings, layout locations & uniforms</small>"]
        AST --> Cache --> Wiring
    end

    Shader["<b>Compiled Unified Shader</b><br/><small>Conflict-free<br/>WGSL / GLSL program</small>"]

    Scene ~~~ Light
    Light ~~~ Mat
    Mat ~~~ MRT

    Position --> Scene
    Position --> Light

    Normal --> Light
    Normal --> Mat
    Normal --> MRT

    Custom --> Mat
    Custom --> MRT

    Scene --> Pipeline
    Light --> Pipeline
    Mat --> Pipeline
    MRT --> Pipeline

    Pipeline --> NodeBuilder
    NodeBuilder -->|"Emit Shader"| Shader
```

## Seamless Integration

- Unified Code
  - Write shader logic directly in JS/TS, eliminating the need to manipulate strings.
  - Use the same TSL syntax across all GPU components:
     - Materials, Post-Processing, Compute (GPGPU), Particles, Lights, etc.
  - Create and manipulate render objects just like any other JavaScript logic inside a TSL function.
  - Advanced events to control a Node before and after the object is rendered.
- JS Ecosystem
  - Use native **import/export**, **NPM**, and integrate **JS/TS** components directly into your shader logic.
- Typing
  - Benefit from better type checking (**TypeScript** and **[@three-types](https://github.com/three-types/three-ts-types)**), increasing code robustness.

## Shader-Graph Inspired

- Focus on Intent
  - Build materials by connecting nodes through: [position](#position), [normal](#normal), [screen](#screen), [attribute](#attributes), etc. 
  - More **declarative** ('what') rather than **imperative** ('how').
- Composition & High-Level Concepts
  - Work with high-level concepts for Node Material like [colorNode](#node-material), [roughnessNode](#node-material), [metalnessNode](#node-material), [positionNode](#node-material), etc. This preserves the integrity of the lighting model while allowing customizations, helping to avoid mistakes from incorrect setups.
- Keeping an eye on software exchange
  - Modern 3D authoring software uses Shader-Graph based material composition to exchange between other software. TSL already has its own MaterialX integration.
- Easier Migration
  - Many functions are directly inspired by GLSL to smooth the learning curve for those with prior experience.

## Rendering Manipulation

Control rendering steps and create new render-passes per individual TSL functions.

- Implementing complex effects is easy with nodes using a single function call, either in post-processing or in materials, allowing the node itself to manage the rendering process.
  - `gaussianBlur()`: A two-pass Gaussian blur node usable directly in materials or post-processing passes.
- Easy access to renderer buffers using TSL functions like: 
  - `viewportSharedTexture()`: Accesses what has already been rendered (beauty pass), preserving render order.
  - `viewportLinearDepth()`: Accesses the depth buffer that has already been rendered, preserving render order.
 - Integrated Compute Shaders
   - Perform calculations on buffers using compute stage directly during an object's rendering.
 - TSL allows dynamic manipulation of renderer functions, which makes it more customizable than intermediate languages that would have to use flags in fixed pipelines for this.
 - You just need to use the events of a Node for the renderer manipulations, without needing to modify the core.

## JavaScript Synergy

TSL is based on Nodes, so don’t worry about sharing your **functions** and **uniforms** across materials and post-processing.

```js
// Share the same uniform across various materials

const sharedColor = uniform( new THREE.Color() );

materialA.colorNode = sharedColor.div( 2 );
materialB.colorNode = sharedColor.mul( 0.5 );
materialC.colorNode = sharedColor.add( 0.5 );
```

#### Deferred Function: High level of customization, goodbye `#defines`

Access **material**, **geometry**, **object**, **camera**, **scene**, **renderer** and more directly from a TSL function. Function calls are evaluated when building the shader, allowing you to customize logic dynamically according to object setups.

```js
// Returns a uniform of the material's custom color if it exists

const customColor = Fn( ( { material, geometry, object } ) => {

	if ( material.userData.customColor !== undefined ) {

		return uniform( material.userData.customColor );

	}

	return vec3( 0 );

} );

//

material.colorNode = customColor();

```

#### Load a texture-based matrix inside a TSL function

This can be used for any other JS and Three.js ecosystem needs. You can manipulate your assets according to the needs of a function. This can work for creating buffers, attributes, uniforms and any other JavaScript operation.

```js
let bayer16Texture = null;

export const bayer16 = Fn( ( [ uv ] ) => {

	if ( bayer16Texture === null ) {

		const bayer16Base64 = 'data:image/png;base64,...==';

		bayer16Texture = new TextureLoader().load( bayer16Base64 );

	}

	return textureLoad( bayer16Texture, ivec2( uv ).mod( int( 16 ) ) );

} );

//

material.colorNode = bayer16( screenCoordinate );

```

#### TSL loves JavaScript

TSL syntax follows JavaScript style because they are the same thing, so if you come from GLSL you can explore new possibilities.

```js
// A simple example of Function closure

const mainTask = Fn( () => {

	const task2 = Fn( ( [ a, b ] ) => {

		return a.add( b ).mul( 0.5 );

	} );

	return task2( color( 0x00ff00 ), color( 0x0000ff ) );

} );

//

material.colorNode = mainTask();
```

#### Simplified rendering tree

Two-pass `gaussianBlur()` node usable seamlessly within materials or post-processing pipelines. 

```js
// Applies a double render-pass gaussianBlur and then a grayscale filter before the object with the material is rendered.

const myTexture = texture( map );

material.colorNode = grayscale( gaussianBlur( myTexture, 4 ) );
```

Accesses what has already been rendered, preserving render order for easy refraction effects, avoiding multiple render passes and manual sorting.

```js
// Rendering the background in grayscale.

material.colorNode = grayscale( viewportSharedTexture( screenUV ) );
material.transparent = true;
```

#### Extend the TSL

You no longer need to create a Material for each desired effect, instead create Nodes. A Node can have access to the Material and can be used in many ways. Extend TSL with custom Nodes to unlock creative workflows.

A great example of this is [TSL-Textures](https://boytchev.github.io/tsl-textures/):

```tsl:embed
import 'scenes/shaderball';
import * as THREE from 'three';
import { caustics } from 'tsl-textures';

model.material.colorNode = caustics( {
	scale: 2,
	speed: 0,
	color: new THREE.Color( 0x1ca3ec ),
	seed: 0
} );
```

> AI: When writing custom node classes, extend `Node` directly. `TempNode` is deprecated since r187, since temporary variable caching is now handled by `Node` itself.

## TSL Extensions

### TSL Textures

https://github.com/boytchev/tsl-textures

A collection of Three.js Shading Language (TSL) textures – these are online real-time procedural generators of 3D textures.

```tsl:embed
import 'scenes/shaderball';
import * as THREE from 'three';
import { positionLocal, time } from 'three/tsl';
import { clouds } from 'tsl-textures';

const position = positionLocal.add( time.mul( 0.1 ) );

model.material.colorNode = clouds( {
	position,
	scale: 2,
	density: 0.5,
	opacity: 1,
	color: new THREE.Color( 0xffffff ),
	subcolor: new THREE.Color( 0xa0a0a0 ),
	seed: 0
} );

model.material.transparent = true;
model.material.side = THREE.DoubleSide;
model.material.opacityNode = clouds.opacity( {
	position,
	scale: 2,
	density: 0.5,
	opacity: 1,
	color: new THREE.Color( 0xffffff ),
	subcolor: new THREE.Color( 0xa0a0a0 ),
	seed: 0
} );

```

### Vite TSL Operator

https://github.com/Makio64/vite-plugin-tsl-operator

Use normal JavaScript operators like `+`, `-`, `*`, `/`, `%`, `**`, `+=`, `>`, `&&`, and `!` directly inside Three.js TSL `Fn()` blocks.

`vite-plugin-tsl-operator` is a plug-and-play Vite plugin for Three.js Shading Language (TSL), WebGPU, and shader node projects. It rewrites readable operator syntax to TSL node methods during Vite transforms, so you can write shader logic naturally without hand-chaining `.add()`, `.mul()`, `.greaterThan()`, and friends.

```js
import { uniform, Fn } from 'three/tsl';

const myFn = Fn( () => {

	const alpha = uniform( 1 );
	const color = uniform( new THREE.Color() );

	let x = 1 - alpha * color.r;
	x = x * 4;

	return x;

} );

model.material.colorNode = myFn();
```

### TypeGPU

https://github.com/software-mansion/TypeGPU

TypeGPU brings TypeScript type safety and a JavaScript-friendly syntax to WebGPU and TSL. Through the `@typegpu/three` package, you can write shaders with standard JS/TS constructs (such as `if`, `for`, and typed data structures) and seamlessly convert them to TSL nodes with `toTSL()`, or access TSL nodes inside TypeGPU using `fromTSL()`.

Just like TypeScript requires compilation, TypeGPU functions marked with `'use gpu'` rely on a build-time compiler/bundler plugin (such as `unplugin-typegpu` for Vite, Webpack, Rollup, or Babel) to transpile the code into GPU shaders.

```js
import * as THREE from 'three';
import * as t3 from '@typegpu/three';
import * as d from 'typegpu/data';
import { fract } from 'typegpu/std';

const material = new THREE.MeshBasicNodeMaterial();

material.colorNode = t3.toTSL( () => {

	'use gpu';

	const uv = t3.uv().$;

	if ( uv.x < 0.5 ) {

		return d.vec4f( fract( uv.mul( 4 ) ), 0, 1 );

	}

	return d.vec4f( 1, 0, 0, 1 );

} );
```

### TSL Sandbox

https://github.com/brunosimon/three.js-tsl-sandbox

A collection of interactive experiments and shaders created by [Bruno Simon](https://bruno-simon.com/) (creator of Three.js Journey) as a playground to learn and demonstrate the capabilities of TSL (Three.js Shading Language) and WebGPU.

## Target Audience

- Beginner users
  - You only need one line to create your first custom shader.
- Advanced users
  - Makes creating shaders simple yet powerful without artificial limits.
  - If you want high-level productivity without the constraints of rigid fixed pipelines, you'll love this.

https://www.youtube.com/watch?v=C2gDL9Qk_vo

## Syntax

## Node Material

`NodeMaterial` is the core foundation for shader creation and material rendering in Three.js when using WebGPU and TSL.

It constructs a dynamic, modular node graph where every property—from diffuse colors and normal maps to physical properties and vertex displacement—is expressed as a composable TSL node.

<code name="nodeMaterialExample" default="true">NodeMaterial Showcase</code>

### How NodeMaterial Works

In Three.js WebGPU, standard material classes (`MeshStandardMaterial`, `MeshPhysicalMaterial`, `MeshBasicMaterial`, etc.) automatically inherit from or map to their `*NodeMaterial` counterparts (`MeshStandardNodeMaterial`, `MeshPhysicalNodeMaterial`, `MeshBasicNodeMaterial`, etc.).

This means you can assign TSL nodes directly to any material's `*Node` properties while retaining full compatibility with standard material properties (like `.roughness`, `.metalness`, and `.map`).

```js
import * as THREE from 'three';
import { color, sin, time, uv } from 'three/tsl';

// Works with both standard and explicit node material constructors
const material = new THREE.MeshStandardNodeMaterial();

// 1. Procedural color via colorNode
material.colorNode = color( 0x00aaff ).mul( sin( time ).mul( 0.5 ).add( 0.5 ) );

// 2. Dynamic roughness via roughnessNode
material.roughnessNode = uv().y;
material.metalness = 0.8;
```

### Node Material Inputs

`NodeMaterial` provides modular node slots (`*Node`) that control and override individual stages of the shader pipeline—including surface color, vertex displacement, lighting evaluation, shadows, and alpha testing:

::: api-class NodeMaterial [open]

::: api .colorNode : vec3 - Diffuse / base surface color. Overrides `color` and `map`. :::

::: api .positionNode : vec3 - Local vertex displacement before model-view transformation. :::

::: api .normalNode : vec3 - Surface normal direction in view space. Overrides `normalMap` and `bumpMap`. :::

::: api .opacityNode : float - Surface alpha / opacity value. Overrides `opacity` and `alphaMap`. :::

::: api .alphaTestNode : float - Threshold for discarding transparent fragments. :::

::: api .emissiveNode : vec3 - Emissive light color emitted by the surface. :::

::: api .envNode : vec3 - Custom environment reflections and PBR IBL lighting. :::

::: api .aoNode : float - Ambient occlusion influence on diffuse and ambient light. :::

::: api .outputNode : vec4 - Final output color composite, retaining lighting evaluation. :::

::: api .fragmentNode : vec4 - Complete override of the fragment shader stage. :::

::: api .vertexNode : vec4 - Complete override of the vertex shader stage. :::

::: api .depthNode : float - Custom fragment depth written to the depth buffer. :::

::: api .backdropNode : vec3 - Background texture sampled behind transparent surfaces. :::

::: api .backdropAlphaNode : float - Modulates the influence of `backdropNode` on outgoing light. :::

::: api .lightsNode : LightsNode - Selective lighting node restricting which scene lights illuminate the material. :::

::: api .castShadowNode : vec4 - Defines custom color and opacity for cast shadows. Requires `renderer.shadowMap.transmitted = true`. :::

::: api .receivedShadowNode : FunctionNode<vec4> - Custom shading logic or function `Fn( ( [ shadow ] ) => ... )` for received shadows. :::

::: api .castShadowPositionNode : vec3 - Overrides local vertex position used during shadow map depth projection. :::

::: api .receivedShadowPositionNode : vec3 - Overrides world position used when sampling received shadow maps. :::

::: api .maskNode : bool - Discards surface fragments if the mask evaluates to `false`. :::

::: api .maskShadowNode : bool - Alpha mask node applied during the shadow pass to discard shadow fragments. :::

:::

::: api-class MeshStandardNodeMaterial extends NodeMaterial [open]

::: api .roughnessNode : float - Surface roughness factor (smooth vs rough surface). :::

::: api .metalnessNode : float - Surface metalness factor (dielectric vs conductive metal). :::

:::

::: api-class MeshPhysicalNodeMaterial extends MeshStandardNodeMaterial

::: api .clearcoatNode : float - Clearcoat layer intensity. :::

::: api .clearcoatRoughnessNode : float - Clearcoat layer roughness factor. :::

::: api .clearcoatNormalNode : vec3 - Normal direction override for the clearcoat layer. :::

::: api .sheenNode : vec3 - Sheen layer tint color. :::

::: api .sheenRoughnessNode : float - Sheen layer roughness factor. :::

::: api .transmissionNode : float - Optical transmission factor through transparent media. :::

::: api .thicknessNode : float - Volume thickness for transmission and subsurface scattering. :::

::: api .iorNode : float - Index of Refraction (IOR) for physical reflections and refractions. :::

::: api .iridescenceNode : float - Thin-film iridescence layer intensity. :::

::: api .iridescenceIORNode : float - Index of refraction for the thin-film iridescence layer. :::

::: api .iridescenceThicknessNode : float - Physical thickness of the thin-film layer in nanometers. Overrides `iridescenceThicknessMinimum`, `iridescenceThicknessMaximum` and `iridescenceThicknessMap`. :::

::: api .diffuseRoughnessNode : float - Diffuse roughness for the Energy-Preserving Oren-Nayar (EON) diffuse BRDF. Overrides `diffuseRoughness` and `diffuseRoughnessMap`. :::

::: api .specularColorNode : vec3 - Specular highlight tint color. :::

::: api .specularIntensityNode : float - Specular reflection intensity factor. :::

::: api .anisotropyNode : vec2 - Directional anisotropy vector for brushed metal surfaces. :::

::: api .dispersionNode : float - Chromatic dispersion (Abbe number) splitting light into spectral colors. :::

::: api .attenuationColorNode : vec3 - Medium absorption color for light traveling through the volume. :::

::: api .attenuationDistanceNode : float - Distance light must travel through the medium to reach attenuation color. :::

::: api-class MeshSSSNodeMaterial extends MeshPhysicalNodeMaterial

::: api .thicknessColorNode : vec3 - Subsurface scattering color node. Assigning a node enables the SSS lighting model. :::

::: api .thicknessDistortionNode : float - Normal distortion factor directing light around surface curvature. :::

::: api .thicknessAmbientNode : float - Minimum ambient subsurface light level scattered within the volume. :::

::: api .thicknessAttenuationNode : float - Distance attenuation factor for light traveling through the medium. :::

::: api .thicknessPowerNode : float - Exponent controlling the forward-scattering cone focus. :::

::: api .thicknessScaleNode : float - Multiplier scaling overall subsurface illumination intensity. :::

:::

::: api-class MeshPhongNodeMaterial extends NodeMaterial

::: api .specularNode : vec3 - Specular highlight color. :::

::: api .shininessNode : float - Shininess exponent controlling the sharpness of specular highlights. :::

:::

::: api-class PointsNodeMaterial extends NodeMaterial

::: api .sizeNode : float - Point size in pixels or world units. :::

:::

> AI: `MeshPhysicalMaterial.iridescenceThicknessRange` is deprecated since r187. Use `iridescenceThicknessMinimum` and `iridescenceThicknessMaximum` instead, or override the value with `iridescenceThicknessNode`. `emissiveNode` is also available on `MeshLambertNodeMaterial`, `MeshPhongNodeMaterial` and `MeshToonNodeMaterial`.

### Modifying vs Overriding Inputs

When you assign a node to a slot like `material.colorNode`, it completely replaces the default color calculation. If you instead want to **tint or modulate** the material's existing textures and properties, use **Material Accessor Nodes** (such as `materialColor`, `materialRoughness`, `materialNormal`):

```js
import { materialColor, materialRoughness, color, float } from 'three/tsl';

// Modulate the existing texture map by multiplying with a custom tint
material.colorNode = materialColor.mul( color( 0xff5500 ) );

// Scale existing roughness map values
material.roughnessNode = materialRoughness.mul( float( 0.5 ) );
```

See the [Material Inputs](#material-inputs) page for the full list of material accessor nodes and how they reactively evaluate textures, factors, and colors.

For **MRT (Multiple Render Targets)** and **Post-Processing**, it is recommended to use [Properties](#properties) (such as `diffuseColor`, `roughness`, `metalness`, `normalView`, `output`) instead, as they capture the internal evaluated variables computed during lighting execution.

> IA: In WebGPU, all standard Three.js materials are automatically node-ready and support `*Node` properties (such as `.colorNode`, `.roughnessNode`, `.positionNode`). When modifying existing material maps instead of replacing them, use accessor nodes like `materialColor` and `materialNormal`. For MRT attachments and post-processing passes, prefer using [Properties](#properties) (`diffuseColor`, `roughness`, `output`).

```tsl nodeMaterialExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { normalView, positionLocal, time, color, vec3, mix } from 'three/tsl';

// 1. Holographic spectral coordinates
const spectralCoord = normalView.z
	.mul( 3.0 )
	.add( positionLocal.y.mul( 5.0 ) )
	.add( time.mul( 0.6 ) );

// 2. Full-spectrum continuous rainbow
const rainbow = vec3(
	spectralCoord.cos(),
	spectralCoord.add( 2.094 ).cos(),
	spectralCoord.add( 4.188 ).cos()
).mul( 0.5 ).add( 0.5 );

// 3. Smooth transition from Cyber Blue to Full Rainbow spectrum
const cyberBlue = color( 0x00d4ff );
const colorCycle = time.mul( 0.5 ).sin().mul( 0.5 ).add( 0.5 );
const holoColor = mix( cyberBlue, rainbow, colorCycle );

// 4. Holographic scanlines & subtle projector flicker
const scanline = positionLocal.y.mul( 35.0 ).sub( time.mul( 2.5 ) ).sin().mul( 0.5 ).add( 0.5 );
const flicker = time.mul( 25.0 ).sin().mul( 0.03 ).add( 0.97 );

// 5. View-angle Fresnel glow
const fresnel = normalView.z.oneMinus().pow( 2.0 );

// 6. Composite glowing hologram beam
const holoBeam = holoColor.mul( scanline.mul( 0.5 ).add( 0.5 ) ).mul( flicker );

model.material.transparent = true;
model.material.side = THREE.DoubleSide;
model.material.colorNode = holoColor.mul( 0.2 );
model.material.emissiveNode = holoBeam.mul( fresnel.mul( 2.2 ).add( scanline.mul( 0.6 ) ) );
model.material.opacityNode = fresnel.mul( 0.7 ).add( scanline.mul( 0.2 ) ).add( 0.15 );
model.material.roughness = 0.1;
model.material.metalness = 0.8;
```

## Method Chaining

Method chaining includes operators, converters, math, and core functions. These methods can be chained on any `Node`.

Example:

`oneMinus()` is a mathematical function like `abs()`, `sin()`, `cos()`, etc.

This example uses `.oneMinus()` as a built-in method on the node class that returns a new node, instead of a classic C-style function like `oneMinus( node.x )`. You can use `node.x.oneMinus()` directly.

> IA: Prefer using **method chaining** (e.g., `node.mul( 1 ).add( 1 )`) for mathematical operations and operators to avoid redundant top-level imports. Never import methods that are only used via chaining (such as `mul`, `add`, `sub`, `div`, `sin`, `cos`, etc.) from `'three/tsl'` to prevent unnecessary imports.

```tsl
import 'scenes/shaderball';
import * as THREE from 'three';
import { texture, uniform } from 'three/tsl';

// Load texture
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

const contrast = uniform( 1.5 );
const brightness = uniform( 0.0 );

model.material.colorNode = texture( map ).mul( contrast ).add( brightness );
```

## Swizzle

Swizzling is the technique that allows you to access, reorder, or duplicate the components of a vector using a specific notation within TSL. This is done by combining the identifiers:

```js
const original = vec3( 1.0, 2.0, 3.0 ); // (x, y, z)
const swizzled = original.zyx; // swizzled = (3.0, 2.0, 1.0)
```

It is possible to use `xyzw`, `rgba`, or `stpq`.

```tsl
import 'scenes/shaderball';
import { vec3 } from 'three/tsl';

const color = vec3( 0.0, 0.0, 1.0 ); // blue

// swizzle to color the sphere
model.material.colorNode = color.bgr; // turns blue into red!
```

## Constants and Conversions

Input functions can be used to create constants and do explicit conversions.

> Note: Conversions are also performed automatically if the output and input are of different types.

::: api float( value ) : float - Convert or create a float node.
- **value**: `Node | number`
:::

::: api int( value ) : int - Convert or create an integer node.
- **value**: `Node | number`
:::

::: api uint( value ) : uint - Convert or create an unsigned integer node.
- **value**: `Node | number`
:::

::: api bool( value ) : bool - Convert or create a boolean node.
- **value**: `Node | boolean`
:::

::: api color( ...value ) : color - Convert or create a color node.
- **...value**: `Node | Color | string | number`
:::

::: api vec2( ...value ) : vec2 - Convert or create a Vector2 node.
- **...value**: `Node | Vector2 | number`
:::

::: api vec3( ...value ) : vec3 - Convert or create a Vector3 node.
- **...value**: `Node | Vector3 | number`
:::

::: api vec4( ...value ) : vec4 - Convert or create a Vector4 node.
- **...value**: `Node | Vector4 | number`
:::

::: api mat2( ...value ) : mat2 - Convert or create a Matrix2 node.
- **...value**: `Node | Matrix2 | number`
:::

::: api mat3( ...value ) : mat3 - Convert or create a Matrix3 node.
- **...value**: `Node | Matrix3 | number`
:::

::: api mat4( ...value ) : mat4 - Convert or create a Matrix4 node.
- **...value**: `Node | Matrix4 | number`
:::

::: api ivec2( ...value ) : ivec2 - Convert or create an integer Vector2 node.
- **...value**: `Node | number`
:::

::: api ivec3( ...value ) : ivec3 - Convert or create an integer Vector3 node.
- **...value**: `Node | number`
:::

::: api ivec4( ...value ) : ivec4 - Convert or create an integer Vector4 node.
- **...value**: `Node | number`
:::

::: api uvec2( ...value ) : uvec2 - Convert or create an unsigned integer Vector2 node.
- **...value**: `Node | number`
:::

::: api uvec3( ...value ) : uvec3 - Convert or create an unsigned integer Vector3 node.
- **...value**: `Node | number`
:::

::: api uvec4( ...value ) : uvec4 - Convert or create an unsigned integer Vector4 node.
- **...value**: `Node | number`
:::

::: api bvec2( ...value ) : bvec2 - Convert or create a boolean Vector2 node.
- **...value**: `Node | boolean`
:::

::: api bvec3( ...value ) : bvec3 - Convert or create a boolean Vector3 node.
- **...value**: `Node | boolean`
:::

::: api bvec4( ...value ) : bvec4 - Convert or create a boolean Vector4 node.
- **...value**: `Node | boolean`
:::

Example:

```js
import { vec2, positionWorld } from 'three/tsl';

// constant
material.colorNode = vec2( 0.5, 0.5 );

// three.js object
material.colorNode = vec2( new THREE.Vector2( 0.5, 0.5 ) );

// conversion
material.colorNode = vec2( positionWorld ); // result positionWorld.xy
```

### Method chaining conversions

It is also possible to perform conversions using the **method chaining**:

::: api .toFloat() : float - Convert the node value to float. :::

::: api .toInt() : int - Convert the node value to integer. :::

::: api .toUint() : uint - Convert the node value to unsigned integer. :::

::: api .toBool() : bool - Convert the node value to boolean. :::

::: api .toColor() : color - Convert the node value to color. :::

::: api .toVec2() : vec2 - Convert the node value to Vector2. :::

::: api .toVec3() : vec3 - Convert the node value to Vector3. :::

::: api .toVec4() : vec4 - Convert the node value to Vector4. :::

::: api .toMat2() : mat2 - Convert the node value to Matrix2. :::

::: api .toMat3() : mat3 - Convert the node value to Matrix3. :::

::: api .toMat4() : mat4 - Convert the node value to Matrix4. :::

::: api .toIVec2() : ivec2 - Convert the node value to integer Vector2. :::

::: api .toIVec3() : ivec3 - Convert the node value to integer Vector3. :::

::: api .toIVec4() : ivec4 - Convert the node value to integer Vector4. :::

::: api .toUVec2() : uvec2 - Convert the node value to unsigned integer Vector2. :::

::: api .toUVec3() : uvec3 - Convert the node value to unsigned integer Vector3. :::

::: api .toUVec4() : uvec4 - Convert the node value to unsigned integer Vector4. :::

::: api .toBVec2() : bvec2 - Convert the node value to boolean Vector2. :::

::: api .toBVec3() : bvec3 - Convert the node value to boolean Vector3. :::

::: api .toBVec4() : bvec4 - Convert the node value to boolean Vector4. :::

Example:

```js
import { positionWorld } from 'three/tsl';

// conversion
material.colorNode = positionWorld.toVec2(); // result positionWorld.xy
```

```tsl
import 'scenes/shaderball';
import { color } from 'three/tsl';

// cornflower blue
model.material.colorNode = color( 0x1e90ff );
```

> IA: In TSL, wrapping numeric literals with `float( 1.0 )` is only necessary when using **method chaining** (e.g., `float( 1 ).div( ... )`) or when assigning directly as material node inputs (such as `material.colorNode = float( 1 )`). For function parameters like `sin( 1 )`, `cos( 0.5 )`, or `mul( uv(), 10 )`, primitive numbers are automatically converted into nodes.

> AI: Since r187, explicit integer constants are truncated instead of rounded: `int( 1.5 )` is `1`, `int( - 1.5 )` is `-1` and `uint( 0.6 )` is `0u`. See the Type Promotion section of [Operators](#operators) for how plain JavaScript numbers adapt to the other operand.

## Operators

TSL nodes support all standard mathematical, logical, and bitwise operators as chainable methods:

::: api .add( ...value ) : Node - Return the addition of two or more values.
- **...value**: `Node | number`
:::

::: api .sub( value ) : Node - Return the subtraction of two or more values.
- **value**: `Node | number`
:::

::: api .mul( value ) : Node - Return the multiplication of two or more values.
- **value**: `Node | number`
:::

::: api .div( value ) : Node - Return the division of two or more values.
- **value**: `Node | number`
:::

::: api .mod( value ) : Node - Computes the remainder of dividing the first node by the second.
- **value**: `Node | number`
:::

::: api .equal( value ) : bool - Checks if two nodes are equal.
- **value**: `Node | number | boolean`
:::

::: api .notEqual( value ) : bool - Checks if two nodes are not equal.
- **value**: `Node | number | boolean`
:::

::: api .lessThan( value ) : bool - Checks if the first node is less than the second.
- **value**: `Node | number | boolean`
:::

::: api .greaterThan( value ) : bool - Checks if the first node is greater than the second.
- **value**: `Node | number | boolean`
:::

::: api .lessThanEqual( value ) : bool - Checks if the first node is less than or equal to the second.
- **value**: `Node | number | boolean`
:::

::: api .greaterThanEqual( value ) : bool - Checks if the first node is greater than or equal to the second.
- **value**: `Node | number | boolean`
:::

::: api .and( value ) : bool - Performs logical AND on two nodes.
- **value**: `Node | boolean`
:::

::: api .or( value ) : bool - Performs logical OR on two nodes.
- **value**: `Node | boolean`
:::

::: api .not( value ) : bool - Performs logical NOT on a node.
- **value**: `Node | boolean`
:::

::: api .xor( value ) : bool - Performs logical XOR on two nodes.
- **value**: `Node | boolean`
:::

::: api .bitAnd( value ) : Node - Performs bitwise AND on two nodes.
- **value**: `Node | number`
:::

::: api .bitNot( value ) : Node - Performs bitwise NOT on a node.
- **value**: `Node | number`
:::

::: api .bitOr( value ) : Node - Performs bitwise OR on two nodes.
- **value**: `Node | number`
:::

::: api .bitXor( value ) : Node - Performs bitwise XOR on two nodes.
- **value**: `Node | number`
:::

::: api .shiftLeft( value ) : Node - Shifts a node to the left.
- **value**: `Node | number`
:::

::: api .shiftRight( value ) : Node - Shifts a node to the right.
- **value**: `Node | number`
:::

```tsl
import 'scenes/shaderball';
import { color } from 'three/tsl';

// simple color manipulation using operators
const red = color( 1.0, 0.0, 0.0 );
const blue = color( 0.0, 0.0, 1.0 );

// Mix the two colors using add and mul operators
const mixedColor = red.mul( 0.5 ).add( blue.mul( 0.5 ) ); // results in purple!

model.material.colorNode = mixedColor;
```

### Type Promotion

Operators and math functions resolve a common component type for all their inputs:

- **Explicit types** promote to the broader component type, in either operand order: `bool` < `uint` < `int` < `float`. For example, `int( 1 ).mul( float( 0.5 ) )` and `float( 0.5 ).mul( int( 1 ) )` are both `float`.
- **Plain JavaScript numbers** are *weak* constants: they adopt the type of the other operand instead of forcing `float`. For example, `int( 2 ).add( 1 )` stays `int` and `instanceIndex.div( 64 )` performs an unsigned integer division.
- Weak numbers are truncated like other integer constants when they adopt an integer type. Only values out of the integer range promote it, e.g. `uint( 1 ).add( - 1 )` is `int`.
- Inputs consisting only of weak numbers default to `float`, e.g. `mul( 1, 2 )`.
- Float-only math functions such as `pow()` or `sin()` promote integer arguments to `float`, while integer-compatible functions such as `max()` or `clamp()` keep them as integers.

```js
import { float, instanceIndex, uint } from 'three/tsl';

const row = instanceIndex.div( 64 ); // uint: integer division
const half = uint( 1 ).mul( 0.5 ); // uint: 0.5 is truncated to 0u
const ratio = instanceIndex.toFloat().mul( 0.5 ); // float
const mixed = instanceIndex.mul( float( 0.5 ) ); // float: explicit float promotes the integer
```

> AI: Before r187, any plain number in an operation with an integer node promoted the result to `float`. Since r187, plain numbers adopt the integer type, so fractional literals are truncated: `instanceIndex.mul( 0.5 )` is `instanceIndex * 0u`. When migrating, convert integer nodes with `.toFloat()` or wrap fractional literals with `float()` whenever floating-point math is intended, and remove manual conversions that only existed to force integer math.

## Math

TSL provides all standard mathematical constants and functions as both direct functions and chainable methods:

### Constants

::: api EPSILON : float - Small floating-point precision value `1e-6`. :::

::: api INFINITY : float - Represents positive infinity. :::

::: api PI : float - Mathematical constant π `3.141592653589793`. :::

::: api TWO_PI : float - Two times π `6.283185307179586`. :::

::: api HALF_PI : float - Half of π `1.5707963267948966`. :::

### Functions

::: api abs( x ) : Node - Computes the absolute value of `x`.
- **x**: `Node | number` - Input value or node.
:::

::: api acos( x ) : Node - Computes the arccosine of `x` in radians.
- **x**: `Node | number` - Input value or node in range `[-1, 1]`.
:::

::: api all( x ) : bool - Returns `true` if all components of `x` are non-zero or true.
- **x**: `Node` - Vector node.
:::

::: api any( x ) : bool - Returns `true` if any component of `x` is non-zero or true.
- **x**: `Node` - Vector node.
:::

::: api asin( x ) : Node - Computes the arcsine of `x` in radians.
- **x**: `Node | number` - Input value or node in range `[-1, 1]`.
:::

::: api atan( y, x? ) : Node - Computes the arc-tangent of `y` or `y / x` in radians.
- **y**: `Node | number` - Y coordinate or single tangent ratio.
- **x**: `Node | number` - (Optional) X coordinate for two-argument arc-tangent (`atan2`).
:::

::: api bitcast( x, type ) : Node - Reinterprets the bit pattern of `x` as a different type without type conversion.
- **x**: `Node` - Input node.
- **type**: `string` - Target primitive type name (e.g. `'float'`, `'int'`, `'uint'`).
:::

::: api cbrt( x ) : Node - Computes the cube root of `x`.
- **x**: `Node | number` - Input value or node.
:::

::: api ceil( x ) : Node - Rounds `x` up to the nearest integer.
- **x**: `Node | number` - Input value or node.
:::

::: api clamp( x, min, max ) : Node - Constrains `x` to lie between `min` and `max`.
- **x**: `Node | number` - Value to constrain.
- **min**: `Node | number` - Lower bound.
- **max**: `Node | number` - Upper bound.
:::

::: api cos( x ) : Node - Computes the cosine of `x`.
- **x**: `Node | number` - Angle in radians.
:::

::: api cross( a, b ) : vec3 - Computes the cross product of 3D vectors `a` and `b`.
- **a**: `vec3` - First 3D vector.
- **b**: `vec3` - Second 3D vector.
:::

::: api dFdx( p ) : Node - Computes the partial derivative of `p` with respect to screen X axis.
- **p**: `Node` - Input expression node.
:::

::: api dFdy( p ) : Node - Computes the partial derivative of `p` with respect to screen Y axis.
- **p**: `Node` - Input expression node.
:::

::: api degrees( radians ) : Node - Converts an angle from radians to degrees.
- **radians**: `Node | number` - Angle in radians.
:::

::: api difference( a, b ) : Node - Computes the absolute difference `|a - b|`.
- **a**: `Node | number` - First value or node.
- **b**: `Node | number` - Second value or node.
:::

::: api distance( a, b ) : float - Computes the Euclidean distance between two points `length(a - b)`.
- **a**: `Node` - First point or vector node.
- **b**: `Node` - Second point or vector node.
:::

::: api dot( a, b ) : float - Computes the dot product of vectors `a` and `b`.
- **a**: `Node` - First vector node.
- **b**: `Node` - Second vector node.
:::

::: api equals( a, b ) : bool - Returns `true` if `a` equals `b`.
- **a**: `Node | number` - First value or node.
- **b**: `Node | number` - Second value or node.
:::

::: api exp( x ) : Node - Computes the natural exponential e^`x`.
- **x**: `Node | number` - Input value or node.
:::

::: api exp2( x ) : Node - Computes `2` raised to the power of `x`.
- **x**: `Node | number` - Input value or node.
:::

::: api faceforward( N, I, Nref ) : vec3 - Orients a normal vector to point away from a surface.
- **N**: `vec3` - Surface normal vector.
- **I**: `vec3` - Incident vector.
- **Nref**: `vec3` - Reference normal vector.
:::

::: api floor( x ) : Node - Rounds `x` down to the nearest integer.
- **x**: `Node | number` - Input value or node.
:::

::: api fract( x ) : Node - Computes the fractional part of `x` (`x - floor(x)`).
- **x**: `Node | number` - Input value or node.
:::

::: api fwidth( p ) : Node - Computes the sum of absolute partial derivatives `|dFdx(p)| + |dFdy(p)|`.
- **p**: `Node` - Input expression node.
:::

::: api inverseSqrt( x ) : Node - Computes the reciprocal of the square root `1 / sqrt(x)`.
- **x**: `Node | number` - Input value or node.
:::

::: api length( x ) : float - Computes the Euclidean length of vector `x`.
- **x**: `Node` - Vector node.
:::

::: api lengthSq( x ) : float - Computes the squared length of vector `x` (`dot(x, x)`).
- **x**: `Node` - Vector node.
:::

::: api log( x ) : Node - Computes the natural logarithm ln(`x`).
- **x**: `Node | number` - Input value or node.
:::

::: api log2( x ) : Node - Computes the base-2 logarithm log₂(`x`).
- **x**: `Node | number` - Input value or node.
:::

::: api max( a, b ) : Node - Returns the greater of two values.
- **a**: `Node | number` - First value or node.
- **b**: `Node | number` - Second value or node.
:::

::: api min( a, b ) : Node - Returns the lesser of two values.
- **a**: `Node | number` - First value or node.
- **b**: `Node | number` - Second value or node.
:::

::: api mix( a, b, t ) : Node - Linearly interpolates between `a` and `b`.
- **a**: `Node | number` - Start value or node (returned when `t = 0`).
- **b**: `Node | number` - End value or node (returned when `t = 1`).
- **t**: `Node | number` - Interpolation factor between `0` and `1`.
:::

::: api negate( x ) : Node - Negates the value of `x` (`-x`).
- **x**: `Node | number` - Input value or node.
:::

::: api normalize( x ) : Node - Computes the unit vector in the same direction as vector `x`.
- **x**: `Node` - Vector node.
:::

::: api oneMinus( x ) : Node - Computes `1 - x`.
- **x**: `Node | number` - Input value or node.
:::

::: api orthonormalBasis( normal ) : mat3 - Returns a right-handed orthonormal basis around a unit vector, with the tangent, the bitangent and the normal as columns. Useful to transform directions sampled in tangent space, e.g. hemisphere samples, to the space of the normal.
- **normal**: `vec3` - The unit vector.
:::

::: api pow( x, y ) : Node - Computes `x` raised to power `y` (`x^y`).
- **x**: `Node | number` - Base value or node.
- **y**: `Node | number` - Exponent value or node.
:::

::: api pow2( x ) : Node - Computes the square of `x` (`x * x`).
- **x**: `Node | number` - Input value or node.
:::

::: api pow3( x ) : Node - Computes the cube of `x` (`x * x * x`).
- **x**: `Node | number` - Input value or node.
:::

::: api pow4( x ) : Node - Computes the fourth power of `x`.
- **x**: `Node | number` - Input value or node.
:::

::: api radians( degrees ) : Node - Converts an angle from degrees to radians.
- **degrees**: `Node | number` - Angle in degrees.
:::

::: api reciprocal( x ) : Node - Computes the reciprocal `1 / x`.
- **x**: `Node | number` - Input value or node.
:::

::: api reflect( I, N ) : vec3 - Computes the reflection direction for an incident vector.
- **I**: `vec3` - Incident vector pointing towards the surface.
- **N**: `vec3` - Normalized surface normal vector.
:::

::: api refract( I, N, eta ) : vec3 - Computes the refraction direction for an incident vector.
- **I**: `vec3` - Incident vector pointing towards the surface.
- **N**: `vec3` - Normalized surface normal vector.
- **eta**: `float | number` - Ratio of indices of refraction.
:::

::: api round( x ) : Node - Rounds `x` to the nearest integer.
- **x**: `Node | number` - Input value or node.
:::

::: api saturate( x ) : Node - Constrains `x` to range `[0, 1]`.
- **x**: `Node | number` - Input value or node.
:::

::: api sign( x ) : Node - Extracts the sign of `x` (`-1.0`, `0.0`, or `1.0`).
- **x**: `Node | number` - Input value or node.
:::

::: api sin( x ) : Node - Computes the sine of `x`.
- **x**: `Node | number` - Angle in radians.
:::

::: api smoothstep( low, high, x ) : Node - Performs smooth Hermite interpolation between `low` and `high` edges.
- **low**: `Node | number` - Lower edge threshold.
- **high**: `Node | number` - Upper edge threshold.
- **x**: `Node | number` - Source value to evaluate.
:::

::: api sqrt( x ) : Node - Computes the square root of `x`.
- **x**: `Node | number` - Input value or node.
:::

::: api step( edge, x ) : Node - Generates a step function, returning `0.0` if `x < edge`, else `1.0`.
- **edge**: `Node | number` - Threshold edge.
- **x**: `Node | number` - Source value.
:::

::: api tan( x ) : Node - Computes the tangent of `x`.
- **x**: `Node | number` - Angle in radians.
:::

::: api transformDirection( dir, matrix ) : vec3 - Transforms direction vector `dir` by `matrix` and normalizes the result.
- **dir**: `vec3` - Direction vector node.
- **matrix**: `mat4` - Transformation matrix node.
:::

::: api transformNormalByViewMatrix( normal, viewMatrix? ) : vec3 - Transforms a normal vector from world space to view space and normalizes the result.
- **normal**: `vec3` - World-space normal vector.
- **viewMatrix**: `mat4` - (Optional) View matrix node. Defaults to camera view matrix.
:::

::: api transformNormalByInverseViewMatrix( normal, viewMatrix? ) : vec3 - Transforms a normal vector from view space to world space and normalizes the result.
- **normal**: `vec3` - View-space normal vector.
- **viewMatrix**: `mat4` - (Optional) View matrix node. Defaults to camera view matrix.
:::

::: api trunc( x ) : Node - Truncates `x` towards zero, removing its fractional part.
- **x**: `Node | number` - Input value or node.
:::

> Important: Method Chaining Exceptions: In TSL method chaining `node.method(...)`, functions that accept interpolation or comparison factors use the calling node as the **last parameter** (the evaluation factor or source value):

::: api t.mix( a, b ) : Node - Method chaining form of `mix( a, b, t )`. Calling node `t` is the interpolation factor (0 to 1).
- **a**: `Node` - Start value node (returned when `t = 0`).
- **b**: `Node` - End value node (returned when `t = 1`).
:::

::: api x.smoothstep( low, high ) : Node - Method chaining form of `smoothstep( low, high, x )`. Calling node `x` is the source value evaluated between `low` and `high`.
- **low**: `Node` - Lower edge threshold.
- **high**: `Node` - Upper edge threshold.
:::

::: api x.step( edge ) : Node - Method chaining form of `step( edge, x )`. Calling node `x` is the source value compared against `edge`.
- **edge**: `Node` - Threshold edge node.
:::

```tsl
import 'scenes/shaderball';
import { abs, float } from 'three/tsl';

const value = float( - 1 );

// It's possible to use `value.abs()` too.
const positiveValue = abs( value ); // output: 1

model.material.colorNode = positiveValue;
```

## Function

It is possible to use classic JS functions or a `Fn()` interface. The main difference is that `Fn()` creates a controllable environment, allowing the use of **stack** where you can use **assign** and **conditional**, while the classic function only allows inline approaches.

```js
// tsl function
export const oscSine = Fn( ( [ t = time ] ) => {

	return t.add( 0.75 ).mul( Math.PI * 2 ).sin().mul( 0.5 ).add( 0.5 );

} );

// inline function
export const oscSineInline = ( t = time ) => t.add( 0.75 ).mul( Math.PI * 2 ).sin().mul( 0.5 ).add( 0.5 );
```
> Note: Both above can be called with `oscSine( value )` or `oscSineInline( value )`.

<code name="oscSine">oscSine example</code>

### Parameters as an Object

TSL allows passing parameters as an object, which is useful in functions with many optional arguments.

Passing parameters as an object also allows traditional positional arguments as an array, enabling flexible usage styles:

```js
const col = Fn( ( { r, g, b } ) => {

	return vec3( r, g, b );

} );

// Any of the options below will return a green color:

material.colorNode = col( 0, 1, 0 ); // option 1 (positional)
material.colorNode = col( { r: 0, g: 1, b: 0 } ); // option 2 (named object)
```

If you want to export a function compatible with **tree shaking**, remember to annotate with `/*@__PURE__*/`:

```js
export const oscSawtooth = /*@__PURE__*/ Fn( ( [ timer = time ] ) => timer.fract() );
```

In a TSL `Fn()`, the `NodeBuilder` instance is automatically passed as the last parameter (or the first if no custom arguments are defined). Through `NodeBuilder`, you can inspect the current compilation context and access scene objects such as **material**, **geometry**, **object**, **camera**, etc.

<code name="accessingMaterial">Accessing Material example</code>

```tsl oscSine
import 'scenes/shaderball';
import { Fn, time } from 'three/tsl';

// Define a custom TSL Fn to animate the color
const oscSine = Fn( ( { t = time } ) => {

	return t.add( 0.75 ).mul( Math.PI * 2 ).sin().mul( 0.5 ).add( 0.5 );

} );

// Assign it to the red component of the material color
model.material.colorNode = oscSine();
```

```tsl accessingMaterial
import 'scenes/shaderball';
import * as THREE from 'three';
import { Fn, color } from 'three/tsl';

// Store color
model.material.userData.customColor = new THREE.Color( 0x0066ff );

// Retrieve the color from builder
const getMaterialColor = Fn( ( { material } ) => {

	if ( material.userData.customColor !== undefined ) {

		return color( material.userData.customColor );

	}

	return color( 0 );

} );

// Assign color
model.material.colorNode = getMaterialColor();
```

### Function as Parameter

Functions in TSL can accept other functions or callbacks as parameters. This allows designing higher-order shader functions that delegate specific evaluations (such as sampling height maps, applying custom math transformations, or evaluating procedural channels) to the caller.

<code name="bumpMapFunctionExample">Function as Parameter example</code>

```js
const sample = ( sampleUV = uv() ) => texture( map, sampleUV ).r;

material.normalNode = customBumpMap( sample, 3.0 );
```

```tsl bumpMapFunctionExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { float, vec2, uv, normalView, positionView, faceDirection, texture, color } from 'three/tsl';

// Load texture map for bump height sampling and configure repeat wrapping
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// Recreated custom bumpMap function accepting a height sampler function, scale, and optional uv parameter
const customBumpMap = ( sampleHeightFn, bumpScale = float( 1.0 ), bumpUV = uv() ) => {

	const Hll = float( sampleHeightFn( bumpUV ) );

	// Calculate forward height derivatives using screen-space UV derivatives
	const dHdx = float( sampleHeightFn( bumpUV.add( bumpUV.dFdx() ) ) ).sub( Hll ).mul( bumpScale );
	const dHdy = float( sampleHeightFn( bumpUV.add( bumpUV.dFdy() ) ) ).sub( Hll ).mul( bumpScale );
	const dHdxy = vec2( dHdx, dHdy );

	// Calculate perturbed surface normal vector
	const vSigmaX = positionView.dFdx().normalize();
	const vSigmaY = positionView.dFdy().normalize();
	const vN = normalView;

	const R1 = vSigmaY.cross( vN );
	const R2 = vN.cross( vSigmaX );

	const fDet = vSigmaX.dot( R1 ).mul( faceDirection );
	const vGrad = fDet.sign().mul( dHdxy.x.mul( R1 ).add( dHdxy.y.mul( R2 ) ) );

	return fDet.abs().mul( vN ).sub( vGrad ).normalize();

};

// Height sampling function evaluating the red channel (.r) of the texture
const sample = ( sampleUV = uv() ) => texture( map, sampleUV ).r;

// Apply custom bump map with custom UV scaling directly passed to bumpMap
model.material.normalNode = customBumpMap( sample, 3.0, uv().mul( 3 ) );

// Set base material color
model.material.colorNode = color( 0x3b82f6 );
```

### Layout

A **Layout** defines the signature of a TSL function, specifying its parameter types and return type:

- **No-Layout (Default)**:
  - Generates inlined shader code directly into the execution stack.
  - Allows the function to adapt to contextual inputs, return multi-property JavaScript objects, or execute dynamic node graphs per material.

- **Layout**:
  - Generates an equivalent native function based on the `NodeBuilder` target backend (e.g. WGSL or GLSL).
  - Compiled once into the shader program and efficiently reused across materials via a persistent cache.
  - The function body must depend only on its explicit inputs, constants and uniforms, not on material context. A function that only uses its inputs and constants is shared across shaders, while a function that reads uniforms is generated per shader, since each shader declares its own uniforms.
  - Inputs can be textures, declared with the types `'texture'`, `'cubeTexture'` or `'texture3D'`, so each call samples the texture node passed to it.
  - Variables declared outside of the function with `.toVar()` can be read and assigned in its body. They are declared in module scope and shared with the caller, see [Variables](#variables).
  - Parameters can have default values. Missing inputs are completed with the defaults at the call site, so values like `uv()` are evaluated where the function is called.

<code name="layoutExample">Layout example</code>

```js
// No-Layout (Default): Inlined with assignments
const clampColor = Fn( ( { val } ) => {

	const result = float( val );

	If( val.greaterThan( 1.0 ), () => {

		result.assign( 1.0 );

	} );

	return result;

} );

// Layout: Native GPU function with signature and return
const clampColorLayout = Fn( ( { val } ) => {

	If( val.greaterThan( 1.0 ), () => {

		return 1.0;

	} );

	return val;

}, { val: 'float', return: 'float' } );

// Layout with default parameters: `scaleUV()` calls the native function with ( 2.0, uv )
const scaleUV = Fn( ( [ scale = float( 2 ), coord = uv() ] ) => {

	return coord.mul( scale );

}, { scale: 'float', coord: 'vec2', return: 'vec2' } );

// Layout with a texture input: each call passes its own texture node
const sampleMap = Fn( ( [ map, coord ] ) => {

	return map.sample( coord ).rgb;

}, { map: 'texture', coord: 'vec2', return: 'vec3' } );

const blended = sampleMap( texture( mapA ), uv() ).add( sampleMap( texture( mapB ), uv().yx ) );
```

> AI: Prefer the compact layout object `Fn( fn, { a: 'float', return: 'vec3' } )` over the verbose `.setLayout( { name, type, inputs } )` form. Since r187, layout functions support default parameters. The defaults are resolved once per function and shared by all calls, so a default that must be evaluated per build should be a node like `Fn( ... ).once()().toVar( name )` (e.g. `workingLuminanceCoefficients`). If a default depends on another parameter, the call is expanded inline instead of generating a native function.

```tsl layoutExample
import 'scenes/shaderball';
import { Fn, color, vec3, time, uv, If } from 'three/tsl';

// 1. No-Layout (Default): inlined function using assignments across branches
const getThresholdColor = Fn( ( { baseColor, threshold } ) => {

	const result = vec3( baseColor );

	If( uv().y.greaterThan( threshold ), () => {

		result.assign( color( 0x00aaff ) );

	} );

	return result;

} );

// 2. Layout: native GPU function with typed signature compiled and cached globally
const getThresholdColorLayout = Fn( ( { baseColor, threshold, uv } ) => {

	const result = vec3( baseColor );

	If( uv.y.greaterThan( threshold ), () => {

		result.assign( color( 0x00aaff ) );

	} );

	return result;

}, { baseColor: 'vec3', threshold: 'float', uv: 'vec2', return: 'vec3' } );

const threshold = time.sin().mul( 0.5 ).add( 0.5 );

// Use the default No-Layout function
model.material.colorNode = getThresholdColor( { baseColor: color( 0xff3366 ), threshold } );
// model.material.colorNode = getThresholdColorLayout( { baseColor: color( 0xff3366 ), threshold, uv: uv() } );
```

### Closure

TSL functions support JavaScript closures. A function defined with `Fn()` can contain a nested `Fn()` inside its body. The inner `Fn()` captures variables, constants, and parameters defined in the outer `Fn()` scope, allowing modular and reusable sub-functions within TSL shader graphs.

<code name="closureExample">Closure example</code>

```js
const createChecker = Fn( ( [ scale ] ) => {

	const tintColor = vec3( 0.1, 0.6, 1.0 );
	const computeChecker = Fn( ( [ customUV ] ) => checker( customUV ).mul( tintColor ) );

	return computeChecker( uv().mul( scale ) );

} );
```

> Note: Although closures are allowed, they are not always recommended because inner functions create new instances that cannot be efficiently reused in the shader cache.

```tsl closureExample
import 'scenes/shaderball';
import { Fn, vec3, uv, checker } from 'three/tsl';

// Outer TSL Fn accepting a scale parameter
const createChecker = Fn( ( [ scale ] ) => {

	const tintColor = vec3( 0.1, 0.6, 1.0 );

	// Inner TSL Fn nested inside outer Fn (capturing outer parameter 'scale' and variable 'tintColor')
	const computeChecker = Fn( ( [ customUV ] ) => {

		return checker( customUV ).mul( tintColor );

	} );

	return computeChecker( uv().mul( scale ) );

} );

model.material.colorNode = createChecker( 8.0 );
```

#### Related
  - [Sub-Builds](#sub-builds)
  - [JavaScript Synergy](#javascript-synergy)

## Assignments

TSL variables and parameters inside a custom function `Fn` can be updated dynamically using assignment methods:
::: api .assign( value ) : Node - Assigns a value and returns the node.
- **value**: `Node | number`
:::

::: api .addAssign( value ) : Node - Adds a value and assigns the result.
- **value**: `Node | number`
:::

::: api .subAssign( value ) : Node - Subtracts a value and assigns the result.
- **value**: `Node | number`
:::

::: api .mulAssign( value ) : Node - Multiplies a value and assigns the result.
- **value**: `Node | number`
:::

::: api .divAssign( value ) : Node - Divides a value and assigns the result.
- **value**: `Node | number`
:::

::: api .modAssign( value ) : Node - Computes the remainder and assigns the result.
- **value**: `Node | number`
:::

::: api .bitAndAssign( value ) : Node - Performs bitwise AND and assigns the result.
- **value**: `Node | number`
:::

::: api .bitOrAssign( value ) : Node - Performs bitwise OR and assigns the result.
- **value**: `Node | number`
:::

::: api .bitXorAssign( value ) : Node - Performs bitwise XOR and assigns the result.
- **value**: `Node | number`
:::

::: api .shiftLeftAssign( value ) : Node - Shifts left and assigns the result.
- **value**: `Node | number`
:::

::: api .shiftRightAssign( value ) : Node - Shifts right and assigns the result.
- **value**: `Node | number`
:::

```tsl
import 'scenes/shaderball';
import { Fn, vec3 } from 'three/tsl';

// A TSL Fn where arguments act as mutable variables
const modifyColor = Fn( ( [ color ] ) => {

	// Add blue to the incoming color node directly
	color.addAssign( vec3( 0.0, 0.0, 1.0 ) );

	return color;

} );

const baseColor = vec3( 0.0, 1.0, 0.0 ); // Green

model.material.colorNode = modifyColor( baseColor ); // Becomes Cyan
```

## Variables

TSL allows creating explicit shader variables and constants to store intermediate calculation results, assist in debugging, or optimize shader graphs manually.

### Chainable Methods

::: api .toVar( name?, addressSpace? )
- **name**: `string` - (Optional) Name of the variable in the shader. Defaults to `null`.
- **addressSpace**: `'private'` - (Optional) Declares the variable in module scope, outside of the shader's main function. Defaults to `null`, in which case the node system defines where the variable is declared.
:::

::: api .toConst( name? )
- **name**: `string` - (Optional) Name of the constant in the shader. Defaults to `null`.
:::

### Var and Const

Direct functions create variables or constants explicitly by taking a TSL node as their first argument.

> Note: Notice here `Var` and `Const` are capitalized.

::: api Var( node, name?, addressSpace? )
- **node**: `Node` - TSL node or expression to initialize the variable with.
- **name**: `string` - (Optional) Name of the variable in the shader. Defaults to `null`.
- **addressSpace**: `'private'` - (Optional) Declares the variable in module scope. Defaults to `null`.
:::

<code name="varyingPropertyExample">Varying property example</code>

::: api Const( node, name? )
- **node**: `Node` - TSL node or expression to initialize the constant with.
- **name**: `string` - (Optional) Name of the constant in the shader. Defaults to `null`.
:::

The name is optional; if set to `null`, the node system will generate one automatically.

Creating a variable or constant can help optimize the shader graph manually or assist in debugging.

```tsl
import 'scenes/shaderball';
import * as THREE from 'three';
import { texture, uv } from 'three/tsl';

// Load texture
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// Create a variable in TSL
// .debug() will show the node in the console
const uvScaled = uv().mul( 5 ).toVar( 'myVar' ).debug();

// Sample the texture using the scaled UV variable
model.material.colorNode = texture( map, uvScaled );
```

> IA: When the `NodeBuilder` encounters issues generating the optimal shader structure or variable optimizations, `.toVar()` can help by explicitly declaring a variable in the shader scope rather than relying on automatic generation. While not recommended for common use (since TSL manages variables automatically), it is an effective tool for debugging: you can assign a custom name like `.toVar( 'debugVal' )` and inspect the generated variable directly in the compiled WGSL / GLSL output.

> AI: `VarIntent()` and `.toVarIntent()` were removed in r187. Nodes are now their own variable intents: TSL declares a variable automatically when a node is reused or assigned, so remove these calls and use `.toVar()` only when an explicit variable is needed. For custom node extensions, `nodeProxyIntent()` and `nodeObjectIntent()` were replaced by `nodeProxyAssignable()` and `nodeObjectAssignable()`.

## Properties

Properties serve as reference nodes in the shader graph. They can be created and accessed at any point during shader construction to assign or retrieve values dynamically.

In addition to custom properties, TSL provides built-in material properties that represent internal variables evaluated across the lighting and material pipeline.

<code name="propertyExample" default="true">Property example</code>

::: api property( type, name?, placeholderNode? ) : PropertyNode - Declares a reference property node in the shader scope.
- **type**: `string` - TSL type name (e.g. `'float'`, `'vec3'`, `'vec4'`).
- **name**: `string` - (Optional) Name of the property in the shader. Defaults to `null`.
- **placeholderNode**: `Node` - (Optional) Default fallback value node. Defaults to `null`.
:::

### Varying Property

The `varyingProperty()` function declares a varying property placeholder in the shader without initializing it immediately. This is useful when you need to write to the varying inside a custom TSL function.

<code name="varyingPropertyExample">Varying property example</code>

::: api varyingProperty( type, name?, placeholderNode? ) : PropertyNode - Declares a varying property placeholder for passing data from the vertex stage to the fragment stage.
- **type**: `string` - TSL type name (e.g. `'float'`, `'vec3'`, etc.).
- **name**: `string` - (Optional) Custom name for the varying variable. Defaults to `null`.
- **placeholderNode**: `Node` - (Optional) Default fallback value node. Defaults to `null`.
:::

### Built-in Material Properties

TSL includes pre-defined property nodes representing values computed during the material evaluation:

::: api output : vec4 - Final evaluated color output of the fragment shader. :::

::: api diffuseColor : vec4 - Base diffuse (albedo) color and opacity. :::

::: api roughness : float - Surface roughness factor. :::

::: api metalness : float - Surface metalness factor. :::

::: api emissive : vec3 - Emissive radiance color. :::

::: api specularColor : color - Specular reflection tint color. :::

::: api clearcoat : float - Clearcoat layer intensity. :::

::: api clearcoatRoughness : float - Clearcoat surface roughness. :::

::: api sheen : vec3 - Sheen color tint. :::

::: api sheenRoughness : float - Sheen roughness. :::

::: api iridescence : float - Iridescence intensity. :::

::: api diffuseRoughness : float - Diffuse roughness of the EON (Energy-Preserving Oren-Nayar) diffuse BRDF. :::

::: api transmission : float - Optical transmission (refraction) factor. :::

::: api thickness : float - Volume thickness for subsurface scattering and transmission. :::

::: api ior : float - Index of refraction. :::

::: api ambientOcclusion : float - Ambient occlusion factor (defaults to `1.0`). :::

### Using Properties with MRT

Built-in material properties are particularly powerful when combined with [MRT](#mrt) (Multiple Render Targets). Because properties like `output`, `diffuseColor`, `roughness`, `metalness`, and `emissive` are computed during material lighting execution, they can be captured directly into G-Buffer texture attachments for deferred rendering, post-processing effects (such as SSAO, SSR, SSGI, and Bloom), or custom compositing passes:

```js
import { mrt, output, diffuseColor, roughness, metalness, normalView } from 'three/tsl';

// G-Buffer pass: route material properties into dedicated render target textures
scenePass.setMRT( mrt( {
	output: output,
	albedo: diffuseColor.rgb,
	normal: normalView,
	roughness: roughness,
	metalness: metalness
} ) );
```

See the [MRT](#mrt) page for a complete guide on configuring and reading multi-target render passes.

```tsl propertyExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { diffuseColor, grayscale } from 'three/tsl';

// 1. Load texture and set it on the material map
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
model.material.map = map;

// 2. Read diffuseColor property and convert it to grayscale on outputNode
model.material.outputNode = grayscale( diffuseColor );
```

```tsl varyingPropertyExample
import 'scenes/shaderball';
import { Fn, varyingProperty, positionLocal, vertexStage, time, vec3 } from 'three/tsl';

// Declare a varying property placeholder
const myVarying = varyingProperty( 'vec3', 'vCustomColor' );

const mainVertex = Fn( () => {

	// Animate/offset position in the vertex stage
	const offsetPosition = positionLocal.add( vec3( 0, time.sin().mul( 0.2 ), 0 ) );

	// Assign the animated position to our varying property
	myVarying.assign( offsetPosition );

	return offsetPosition;

} );

// Link the vertex function to positionNode to execute it on the vertex stage
model.material.positionNode = vertexStage( mainVertex() );

// Read from the varying property in the fragment stage
model.material.colorNode = myVarying;
```

## Array

The `array()` function in TSL allows creating constant or dynamic value arrays; there are many ways to create arrays in TSL.

::: api array( array, type? ) : Node - Creates an array node.
- **array**: `Array` - Array of initial values (e.g. `Color`, `Vector3`, numbers, etc.).
- **type**: `string` - (Optional) TSL type name (e.g. `'float'`, `'vec3'`, etc.).
:::

To access the values you can use `a[ 1 ]` or `a.element( 1 )`. The difference is that `a[ 1 ]` only allows constant values, while `a.element( 1 )` allows the use of dynamic values such as `a.element( index )` where index is a node.

```js
const colors = array( [
	vec3( 1, 0, 0 ),
	vec3( 0, 1, 0 ),
	vec3( 0, 0, 1 )
] );

const greenColor = colors.element( 1 ); // vec3( 0, 1, 0 )
```

Define an array type explicitly:

```js
const a = array( [ 0, 1, 2 ], 'uint' );
const value = a.element( 1 ); // 1u
```

Array fixed size:

```js
const a = array( 'vec3', 2 ); // [ vec3( 0, 0, 0 ), vec3( 0, 0, 0 ) ]
```

Fill an array with a default value:

```js
const a = vec3( 0, 0, 1 ).toArray( 2 ); // [ vec3( 0, 0, 1 ), vec3( 0, 0, 1 ) ]
```

```tsl
import 'scenes/shaderball';
import { array, vec3, int, time } from 'three/tsl';

// Define a constant array of colors in TSL
const colors = array( [
	vec3( 1, 0, 0 ), // Red
	vec3( 0, 1, 0 ), // Green
	vec3( 0, 0, 1 ) // Blue
] );

// Dynamically cycle the index from 0 to 2 using time
const index = int( time.mul( 1.5 ).mod( 3 ) );

// Select the color from the array
const activeColor = colors.element( index );

model.material.colorNode = activeColor;
```

## Struct

Structs allow you to create custom data types with multiple members. They can be used to organize related data in shaders, define structures for attributes and uniforms.

::: api struct( membersLayout, name? ) : Function - Creates a struct type with the specified member layout.
- **membersLayout**: `object` - An object defining the fields and their type strings (e.g., `{ min: 'vec3', max: 'vec3' }`). Members can also be declared as objects to enable WebGPU atomic operations (e.g., `{ x: { type: 'int', atomic: true } }`).
- **name**: `string` - (Optional) The name of the struct type in the generated WGSL/GLSL shader source code. Defaults to `null`.
:::

::: api outputStruct( ...members ) : Node - Creates an output struct node for returning multiple values.
- **members**: `...Node` - The nodes to return as members of the output structure (commonly used in MRT).
:::

Example:

```js
import { struct, vec3 } from 'three/tsl';

// Define a custom struct
const BoundingBox = struct( { min: 'vec3', max: 'vec3' } );

// Create a new instance of the struct
const bb = BoundingBox( vec3( 0 ), vec3( 1 ) ); // style 1
const bb2 = BoundingBox( { min: vec3( 0 ), max: vec3( 1 ) } ); // style 2

// Access the struct members
const min = bb.get( 'min' );

// Assign a new value to a member
min.assign( vec3( - 1, - 1, - 1 ) );

// Define a custom struct with atomic fields
const Cell = struct( {
	x: { type: 'int', atomic: true },
	y: { type: 'int', atomic: true },
	mass: { type: 'int', atomic: true }
} );
```

<code name="structExample" default="true">Struct Showcase</code>

```tsl structExample
import 'scenes/shaderball';
import { struct, vec3 } from 'three/tsl';

// Define a custom struct type
const CustomColor = struct( { r: 'float', g: 'float', b: 'float' } );

// Instantiate the struct
const myColor = CustomColor( 0.1, 0.5, 0.9 );

// Retrieve the components and construct a vec3 color node
const finalColor = vec3( myColor.get( 'r' ), myColor.get( 'g' ), myColor.get( 'b' ) );

model.material.colorNode = finalColor;
```

## Control Flow

## If-Else

TSL's `If` builds dynamic conditional branches that execute directly on the GPU (per-vertex or per-pixel). This differs from standard JavaScript `if` statements, which only run once on the CPU during the shader construction phase.

> Important: TSL conditionals must be defined inside a TSL function `Fn()` because they rely on the function's execution stack to build conditional shader branches.

> Note: Notice here `If`, `ElseIf`, `Else` are capitalized.

```js
If( conditional, () => {

	// Do something...

} ).ElseIf( conditional, () => {

	// Do something else...

} ).Else( () => {

	// Do something else...

} );
```

```tsl
import 'scenes/shaderball';
import { Fn, float, color, vec3, time, positionLocal, If } from 'three/tsl';

const limitPosition = Fn( ( { position } ) => {

	const limit = float( time.sin().abs() );
	const result = vec3( position );

	If( result.y.greaterThan( limit ), () => {

		result.y = limit;

	} ).ElseIf( result.y.lessThan( limit.negate() ), () => {

		result.y = limit.negate();

	} );

	return result;

} );

model.material.colorNode = color( 0x1e90ff );
model.material.positionNode = limitPosition( positionLocal );
```

## Switch-Case

A Switch-Case statement is an alternative way to express conditional logic compared to [If-Else](#if-else).

> Important: TSL conditionals must be defined inside a TSL function `Fn()` because they rely on the function's execution stack to build conditional shader branches.

> Note: Notice here `Switch`, `Case` and `Default` are capitalized.

```js
const col = color();

Switch( selector )
	.Case( 0, () => {

		col.assign( color( 1, 0, 0 ) );

	} ).Case( 1, () => {

		col.assign( color( 0, 1, 0 ) );

	} ).Case( 2, 3, () => {

		col.assign( color( 0, 0, 1 ) );

	} ).Default( () => {

		col.assign( color( 1, 1, 1 ) );

	} );
```

Notice that there are some rules when using this syntax which differentiate TSL from JavaScript:

- There is no fallthrough support. So each `Case()` statement has an implicit break.
- A `Case()` statement can hold multiple values (selectors) for testing.

```tsl
import 'scenes/shaderball';
import { Fn, color, time, int, Switch } from 'three/tsl';

const selectColor = Fn( () => {

	const col = color();

	// Cycle selector 0, 1, 2, 3 based on elapsed time
	const selector = int( time.mul( 1.5 ).mod( 4 ) );

	Switch( selector )
		.Case( 0, () => {

			col.assign( color( 1, 0, 0 ) ); // Red

		} )
		.Case( 1, () => {

			col.assign( color( 0, 1, 0 ) ); // Green

		} )
		.Case( 2, 3, () => {

			col.assign( color( 0, 0, 1 ) ); // Blue

		} )
		.Default( () => {

			col.assign( color( 1, 1, 1 ) ); // White

		} );

	return col;

} );

model.material.colorNode = selectColor();
```

## Ternary

Different from [If-Else](#if-else), a ternary conditional will return a value and can be used outside of `Fn()`.

<code name="ternaryExample" default="true">Ternary Example</code>

::: api select( conditionNode, trueNode, falseNode )
- **conditionNode**: `Node` - TSL condition expression.
- **trueNode**: `Node` - Node or value returned if the condition is true.
- **falseNode**: `Node` - Node or value returned if the condition is false.
:::

```js
const result = select( value.greaterThan( 1 ), 1.0, value );
```
> Note: Equivalent in JavaScript should be: `value > 1 ? 1.0 : value`

```tsl ternaryExample
import 'scenes/shaderball';
import { select, time, color } from 'three/tsl';

// Alternate color based on time.sin() being greater than 0
const isPositive = time.sin().greaterThan( 0.0 );
const chromaColor = select( isPositive, color( 0x3b82f6 ), color( 0x10b981 ) );

model.material.colorNode = chromaColor;
```

## Loop

This module offers a variety of ways to implement loops in TSL.

<code name="fractalExample" default="true">Fractal Loop Example</code>

::: api Loop( count/config, callback )
- **count/config**: `number | object` - Either the iteration count (e.g. `5`), or a configuration object (e.g. `{ start, end, type, condition, name }`).
- **callback**: `Function` - Loop body callback function, receiving index variables destructured (e.g. `( { i } ) => {}`).
:::

In its basic form:

```js
Loop( count, ( { i } ) => {

} );
```

However, it is also possible to define start and end ranges, data types, and loop conditions:

```js
Loop( { start: int( 0 ), end: int( 10 ), type: 'int', condition: '<', name: 'i' }, ( { i } ) => {

} );
```

Nested loops can be defined in a compacted form:

```js
Loop( 10, 5, ( { i, j } ) => {

} );
```

Loops that should run backwards can be defined like so:

```js
Loop( { start: 10 }, () => {} );
```

It is possible to execute with boolean values, similar to the `while` syntax:

```js
const value = float( 0 );

Loop( value.lessThan( 10 ), () => {

	value.addAssign( 1 );

} );
```

The module also provides `Break()` and `Continue()` TSL expressions for loop control.

```tsl fractalExample
import 'scenes/empty';
import { Fn, float, Loop, screenUV, color, time, vec2, If, Break } from 'three/tsl';

const julia = Fn( () => {

	// Scale and center screen UV coordinates
	const z = screenUV.sub( 0.5 ).mul( 3.0 );

	// Animate the complex constant c over time
	const c = vec2( time.cos().mul( 0.3 ).sub( 0.7 ), time.sin().mul( 0.2 ).add( 0.27015 ) );
	const iterations = float( 0.0 );

	// Loop 32 times to calculate the fractal escape depth
	Loop( 32, ( { i } ) => {

		// Complex number square: z = z^2 + c
		const x = z.x.mul( z.x ).sub( z.y.mul( z.y ) );
		const y = z.x.mul( z.y ).mul( 2.0 );
		z.assign( vec2( x, y ).add( c ) );

		// Break early if the point escapes the threshold
		If( z.length().greaterThan( 2.0 ), () => {

			iterations.assign( i.toFloat() );
			Break();

		} );

	} );

	// Return normalized value based on loop iterations
	return iterations.div( 32.0 );

} );

const fractalVal = julia();

// Assign the procedural fractal directly to renderPipeline
renderPipeline.outputNode = fractalVal.mix( color( 0x050510 ), color( 0x3b82f6 ) ).add( fractalVal.pow( 2.0 ).mul( color( 0x10b981 ) ) );
```

## Shader Stages

## Vertex Stage and Varying

Functions and methods used to optimize computations by moving them to the vertex shader stage and passing them as interpolated variables to the fragment shader stage.

<code name="vertexStageExample" default="true">Vertex stage example</code>
<code name="varyingExample">Varying example</code>

### Vertex Stage

::: api vertexStage( node )
- **node**: `Node` - TSL expression to compute on the vertex stage.
:::

::: api .toVertexStage() - Chainable method to convert any existing node or expression directly into a vertex-stage calculation. :::

The `vertexStage()` function forces a calculation to be performed in the vertex stage of the GPU pipeline, rather than in the fragment stage. This is useful for optimizing expensive operations by performing them per-vertex and interpolating the results.

Example:

```js
// Multiplication will be executed in vertex stage
const normalView = modelNormalMatrix.mul( normalLocal ).toVertexStage();

// Normalize will be computed in fragment stage
material.colorNode = normalView.normalize();
```

### Varying

Similarly to `vertexStage()`, `varying()` function forces a calculation to be performed in the vertex stage of the GPU pipeline, but it also declares a named varying variable.

::: api varying( node, name? )
- **node**: `Node` - TSL expression to compute in the vertex stage and pass to the fragment stage.
- **name**: `string` - (Optional) Custom name for the varying variable. Defaults to `null`.
:::

::: api .toVarying( name? ) - Chainable method to convert any existing node or expression directly into a varying variable.
- **name**: `string` - (Optional) Custom name for the varying variable. Defaults to `null`.
:::

If `varying()` is added only to `material.positionNode`, it will only return a simple variable and a varying will not be created because `material.positionNode` is computed at the vertex stage.

```tsl vertexStageExample
import 'scenes/shaderball';
import { modelNormalMatrix, normalLocal } from 'three/tsl';

// Using .toVertexStage() chainable method syntax
const normalView = modelNormalMatrix.mul( normalLocal ).toVertexStage();

// Normalization is interpolated and computed in the fragment stage
model.material.colorNode = normalView.normalize();
```

```tsl varyingExample
import 'scenes/shaderball';
import { uv } from 'three/tsl';

// Using .toVarying() chainable method syntax
const myVaryingUv = uv().mul( 10.0 ).toVarying( 'vScaledUv' );

// Sample colors in the fragment shader using sine wave of the varying UV
model.material.colorNode = myVaryingUv.sin();
```

#### Related
  - [Properties](#properties)

## Compute Stage

The **Compute Stage** allows you to perform general-purpose parallel computations (GPGPU) directly on the GPU using compute shaders. This is useful for complex physics simulations, particle updates, procedural geometry deformations, and image processing.

GPU compute execution is structured into a hierarchy of execution units:
- **Grid / Dispatch**: The entire global execution grid containing all invocations.
- **Workgroups**: Local thread blocks (e.g. `[ 64 ]`, `[ 16, 16 ]`) executing concurrently with shared on-chip memory `workgroupArray()` and synchronization barriers `workgroupBarrier()`.
- **Subgroups (Warps / Wavefronts)**: Hardware SIMD execution units (e.g. 32 or 64 threads) that can share and reduce data directly via hardware wave intrinsics (`subgroupAdd()`, `subgroupBroadcast()`, `subgroupElect()`) without shared memory overhead.

<code name="computeParticleSystem" default="true">Particle example</code>
<code name="computeGeometry">Compute geometry example</code>
<code name="computeWorkgroup">Workgroup example</code>

### Functions

::: api compute( node, count, workgroupSize? ) : ComputeNode - Wraps a TSL function into a compute node with a specified total invocation count and workgroup dimensions.
- **node**: `Node` - TSL function containing the compute shader logic.
- **count**: `number` - Total number of invocations to dispatch.
- **workgroupSize**: `Array<number>` - (Optional) 1D, 2D, or 3D workgroup dimensions. Defaults to `[ 64 ]`.
:::

::: api .compute( count, workgroupSize? ) : ComputeNode - Chains a compute dispatch definition directly onto a TSL function call.
- **count**: `number` - Total number of invocations to dispatch.
- **workgroupSize**: `Array<number>` - (Optional) Workgroup thread dimensions. Defaults to `[ 64 ]`.
:::

::: api computeKernel( node, workgroupSize? ) : ComputeNode - Creates a compute kernel without an invocation count. The number of workgroups is passed at dispatch time with `renderer.compute( kernel, dispatchSize )`.
- **node**: `Node` - TSL function containing the compute shader logic.
- **workgroupSize**: `Array<number>` - (Optional) Workgroup thread dimensions. Defaults to `[ 64 ]`.
:::

::: api .computeKernel( workgroupSize? ) : ComputeNode - Chains a compute kernel definition directly onto a TSL function call. :::

```js
// Dispatch 8x8 workgroups of 16x16 threads
const kernel = computeFn().computeKernel( [ 16, 16 ] );

renderer.compute( kernel, [ 8, 8, 1 ] );
```

> AI: Since r187, `renderer.compute( node, dispatchSize )` throws an error if the node was created with `compute( count )`. Use `.compute( count )` and call `renderer.compute( node )` when the total invocation count is known, or use `.computeKernel( workgroupSize )` and pass the workgroup count (or an `IndirectStorageBufferAttribute`) as `dispatchSize`.

::: api workgroupArray( type, count ) : Node - Allocates high-speed on-chip shared memory accessible by all invocations within the local workgroup.
- **type**: `string` - The data type of the buffer elements (e.g. `'float'`, `'vec3'`, `'vec4'`).
- **count**: `number` - Total number of elements in the workgroup buffer.
:::

::: api workgroupBarrier() : Node - Emits an execution and memory barrier ensuring all invocations in the workgroup reach this point before proceeding.
:::

::: api storageBarrier() : Node - Emits a memory barrier ensuring all pending storage buffer read and write operations are synchronized.
:::

### Built-in Identifiers

::: api instanceIndex : uint - Linearized 1D global invocation index across the entire compute dispatch. :::

::: api globalId : uvec3 - 3D coordinates of the current invocation within the global compute grid. :::

::: api localId : uvec3 - 3D coordinates of the current invocation within its local workgroup. :::

::: api workgroupId : uvec3 - 3D index of the workgroup the current invocation belongs to. :::

::: api numWorkgroups : uvec3 - Total number of dispatched workgroups along the X, Y, and Z dimensions. :::

::: api subgroupSize : uint - Hardware size of the active subgroup (warp size, typically 32 or 64). :::

### Subgroup Functions (Wave Intrinsics)

::: api subgroupElect() : bool - Returns true for the lowest active invocation ID in the subgroup, electing a single leader thread. :::

::: api subgroupAdd( value ) : Node - Performs a parallel sum reduction across all active invocations in the subgroup. :::

::: api subgroupInclusiveAdd( value ) : Node - Calculates a prefix sum scan inclusive of the current invocation's value. :::

::: api subgroupExclusiveAdd( value ) : Node - Calculates a prefix sum scan exclusive of the current invocation's value. :::

::: api subgroupMul( value ) : Node - Performs a parallel multiplication reduction across all active invocations in the subgroup. :::

::: api subgroupMin( value ) : Node - Returns the minimum value across all active invocations in the subgroup. :::

::: api subgroupMax( value ) : Node - Returns the maximum value across all active invocations in the subgroup. :::

::: api subgroupAll( boolNode ) : bool - Returns true if the boolean predicate is true for all active invocations in the subgroup. :::

::: api subgroupAny( boolNode ) : bool - Returns true if the boolean predicate is true for any active invocation in the subgroup. :::

::: api subgroupBroadcast( value, id ) : Node - Broadcasts the value from invocation `id` to all invocations in the subgroup. :::

::: api subgroupBroadcastFirst( value ) : Node - Broadcasts the value from the first active invocation in the subgroup. :::

::: api subgroupShuffle( value, index ) : Node - Exchanges values between invocations in the subgroup at specified lane indices. :::

::: api subgroupBallot( boolNode ) : uvec4 - Returns a bitmask representing which active invocations satisfy the boolean condition. :::

```tsl computeGeometry
import 'scenes/empty';
import * as THREE from 'three';
import { Fn, storage, attributeArray, instanceIndex, time, vertexIndex } from 'three/tsl';

// 1. Create a Torus geometry
const geometry = new THREE.TorusGeometry( 1, 0.35, 64, 128 );
const count = geometry.attributes.position.count;

// 2. Create storage buffers for base and computed positions
const basePositions = storage( new THREE.StorageBufferAttribute( geometry.attributes.position.array, 3 ), 'vec3' );
const currentPositions = attributeArray( count, 'vec3' );

// 3. Define a compute shader that deforms vertices over time
const computeWave = Fn( () => {

	const basePos = basePositions.element( instanceIndex );
	const currentPos = currentPositions.element( instanceIndex );

	// Calculate waving displacement based on vertex position and time
	const waveOffset = basePos.x.mul( 3.0 ).add( time.mul( 2.0 ) ).sin().mul( 0.15 );
	const displacedPos = basePos.add( basePos.normalize().mul( waveOffset ) );

	currentPos.assign( displacedPos );

	return currentPositions.element( vertexIndex );

} )().compute( count );

// 4. Create a node material and trigger compute execution before each render
const material = new THREE.MeshStandardNodeMaterial( { roughness: 0.3, metalness: 0.8 } );

material.positionNode = computeWave;

// Set dynamic colors based on computed positions
material.colorNode = computeWave.add( 0.5 );

// 5. Create the mesh and add it to the scene
const mesh = new THREE.Mesh( geometry, material );
mesh.position.set( 0, 1.2, 0 );
scene.add( mesh );
```

```tsl computeParticleSystem
import 'scenes/empty';
import * as THREE from 'three';
import { Fn, instancedArray, instanceIndex, time, OnBeforeMaterialUpdate, hash, If } from 'three/tsl';

const particleCount = 1024;

// 1. Declare Storage Buffers and Spawn Area Config
const area = { width: 7.0, height: 10.0, depth: 7.0 };

const positions = instancedArray( particleCount, 'vec3' );
const velocities = instancedArray( particleCount, 'vec3' );

// 2. Define the Initialization Compute Shader
const computeInit = Fn( () => {

	const pos = positions.element( instanceIndex );
	const vel = velocities.element( instanceIndex );

	// Stagger Y heights to distribute the starts
	pos.x = hash( instanceIndex ).sub( 0.5 ).mul( area.width );
	pos.y = hash( instanceIndex.add( 1.0 ) ).mul( area.height + 2.0 ).sub( 2.0 ); // Staggered height
	pos.z = hash( instanceIndex.add( 2.0 ) ).sub( 0.5 ).mul( area.depth );

	// Small downward starting velocity
	vel.x = hash( instanceIndex.add( 3.0 ) ).sub( 0.5 ).mul( 0.02 );
	vel.y = hash( instanceIndex.add( 4.0 ) ).mul( - 0.02 );
	vel.z = hash( instanceIndex.add( 5.0 ) ).sub( 0.5 ).mul( 0.02 );

} )().compute( particleCount );

// 3. Define the Update Compute Shader
const computeUpdate = Fn( () => {

	const pos = positions.element( instanceIndex );
	const vel = velocities.element( instanceIndex );

	// Apply gravity
	vel.y.subAssign( 0.002 );

	// Update position
	pos.addAssign( vel );

	// Floor collision (grid helper height in scenes/empty is -2)
	const floorLevel = - 2.0;
	If( pos.y.lessThan( floorLevel ), () => {

		pos.y = floorLevel;

		// Bounce with randomized damping (between 0.4 and 0.7)
		const bounceDamping = hash( instanceIndex.add( time ) ).mul( 0.3 ).add( 0.4 );
		vel.y = vel.y.negate().mul( bounceDamping );

		// Friction
		vel.x = vel.x.mul( 0.9 );
		vel.z = vel.z.mul( 0.9 );

		// Reset particle when it comes to rest on the floor to loop the animation
		If( vel.y.abs().lessThan( 0.02 ), () => {

			pos.x = hash( instanceIndex.add( time ) ).sub( 0.5 ).mul( area.width );
			pos.y = area.height; // Reset to the top spawn height
			pos.z = hash( instanceIndex.add( time.add( 1.0 ) ) ).sub( 0.5 ).mul( area.depth );

			vel.x = hash( instanceIndex.add( time.add( 2.0 ) ) ).sub( 0.5 ).mul( 0.02 );
			vel.y = hash( instanceIndex.add( time.add( 3.0 ) ) ).mul( - 0.02 ); // Falling start
			vel.z = hash( instanceIndex.add( time.add( 4.0 ) ) ).sub( 0.5 ).mul( 0.02 );

		} );

	} );

} )().compute( particleCount );

// 4. Create a sprite material and register automatic compute updates
const material = new THREE.SpriteNodeMaterial( {
	scaleNode: 0.12,
	colorNode: velocities.toAttribute().normalize().mul( 0.5 ).add( 0.5 )
} );

material.positionNode = Fn( () => {

	let initialized = false;

	OnBeforeMaterialUpdate( ( { renderer } ) => {

		if ( ! initialized ) {

			renderer.compute( computeInit );

			initialized = true;

		}

		renderer.compute( computeUpdate );

	} );

	return positions.element( instanceIndex );

} )();

// 5. Create sprite object and add to scene
const particles = new THREE.Sprite( material );
particles.count = particleCount;
particles.frustumCulled = false;
scene.add( particles );
```

```tsl computeWorkgroup
import 'scenes/plane';
import * as THREE from 'three';
import { Fn, workgroupArray, workgroupBarrier, localId, instanceIndex, uvec2, vec3, vec4, float, uint, time, texture, textureStore } from 'three/tsl';

// 1. Create a 2D grid (128x128) and Storage Texture displayed on a Plane
const width = 128, height = 128;
const storageTex = new THREE.StorageTexture( width, height );

// 2. Allocate 2D shared workgroup memory (16x16 = 256 threads per tile)
const workgroupSizeX = 16, workgroupSizeY = 16;
const sharedCache = workgroupArray( 'vec3', workgroupSizeX * workgroupSizeY );

// 3. Define compute shader with a cross-thread read hazard
const computeStep = Fn( () => {

	const posX = instanceIndex.mod( width );
	const posY = instanceIndex.div( width );
	const indexUV = uvec2( posX, posY );

	// Local 1D index within the 16x16 workgroup tile (0 to 255)
	const lid = localId.y.mul( workgroupSizeX ).add( localId.x );

	// Phase 1 (Write): Each thread writes a smooth wave color to shared memory
	const t = time.mul( 2.5 );
	const gx = float( posX ).div( float( width ) ).mul( 6.0 );
	const gy = float( posY ).div( float( height ) ).mul( 6.0 );

	const r = gx.add( t ).sin().mul( 0.5 ).add( 0.5 );
	const g = gy.add( t.mul( 0.7 ) ).sin().mul( 0.5 ).add( 0.5 );
	const b = gx.add( gy ).sub( t ).sin().mul( 0.5 ).add( 0.5 );

	sharedCache.element( lid ).assign( vec3( r, g, b ) );

	// Synchronization Barrier:
	// Ensures all 256 threads in the tile finish writing before any thread reads.
	// -> Try commenting out the barrier below to see severe tearing and tile corruption across the plane!
	workgroupBarrier();

	// Phase 2 (Cross-thread Read): Read the diagonally inverted lane in the tile
	const invertedLid = uint( ( workgroupSizeX * workgroupSizeY ) - 1 ).sub( lid );
	const finalColor = sharedCache.element( invertedLid );

	textureStore( storageTex, indexUV, vec4( finalColor, 1.0 ) ).toWriteOnly();

} )().compute( width * height, [ workgroupSizeX, workgroupSizeY ] );

// 4. Run compute step on every frame
export function update() {

	renderer.compute( computeStep );

}

// 5. Display the storage texture on the plane
plane.material.colorNode = texture( storageTex );
```

#### Related
- [Storage](#storage)
- [Storage Texture](#storage-texture)
- [Atomic](#atomic)

## Lifecycle

## Events

TSL nodes have active CPU-side lifecycles that can execute JavaScript callbacks at specific stages of the rendering pipeline.

Events allow you to synchronize GPU shader variables with CPU calculations, update uniforms per frame or per object, and orchestrate rendering states before or after objects, materials, and render pipelines execute.

Events are registered directly inside a TSL function `Fn()` using event functions (`OnFrameUpdate`, `OnMaterialUpdate`, `OnObjectUpdate`, etc.).

<code name="eventsExample" default="true">Centralized Material Updates</code>

::: api OnFrameUpdate( callback ) : EventNode - Executes a callback once per animation frame on the CPU.
- **callback**: `Function`
:::

::: api OnBeforeFrameUpdate( callback ) : EventNode - Executes a callback before frame node updates begin.
- **callback**: `Function`
:::

::: api OnMaterialUpdate( callback ) : EventNode - Executes a callback when the material is rendered.
- **callback**: `Function`
:::

::: api OnBeforeMaterialUpdate( callback ) : EventNode - Executes a callback before the material is updated.
- **callback**: `Function`
:::

::: api OnObjectUpdate( callback ) : EventNode - Executes a callback each time an individual object using the material is rendered.
- **callback**: `Function`
:::

::: api OnBeforeObjectUpdate( callback ) : EventNode - Executes a callback before each individual object is rendered.
- **callback**: `Function`
:::

::: api OnAfterObjectUpdate( callback ) : EventNode - Executes a callback after an individual object finishes rendering.
- **callback**: `Function`
:::

::: api OnBeforeRenderPipeline( callback ) : EventNode - Executes a callback before the post-processing render pipeline starts.
- **callback**: `Function`
:::

::: api OnAfterRenderPipeline( callback ) : EventNode - Executes a callback after the post-processing render pipeline completes.
- **callback**: `Function`
:::

```tsl eventsExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { uniform, Fn, OnMaterialUpdate, sin, cos, positionLocal, normalView, positionViewDirection } from 'three/tsl';

// Define a self-contained TSL shader function with encapsulated uniforms and lifecycle events
const energySphere = Fn( () => {

	// Declare uniforms inside the function
	const baseColor = uniform( new THREE.Color() );
	const glowColor = uniform( new THREE.Color() );
	const waveParams = uniform( new THREE.Vector3() ); // ( frequency, animation phase, swirl )
	const glowIntensity = uniform( 0.0 );

	// Update all material uniforms simultaneously on the CPU in a single callback
	OnMaterialUpdate( ( { time } ) => {

		const t = time * 0.7;

		// 1. Dynamic harmonic palette cycling across HSL color space
		baseColor.value.setHSL( ( t * 0.05 + 0.55 ) % 1.0, 0.9, 0.35 );
		glowColor.value.setHSL( ( t * 0.08 + 0.12 ) % 1.0, 1.0, 0.65 );

		// 2. Synchronize spatial frequency, animation phase, and ripple curvature
		waveParams.value.set(
			Math.sin( t * 1.3 ) * 3.0 + 9.0, // frequency
			t * 2.5, // phase
			Math.cos( t * 0.8 ) * 0.5 + 1.0 // swirl
		);

		// 3. Compute pulsating energy burst intensity
		glowIntensity.value = Math.pow( Math.sin( t * 2.2 ) * 0.5 + 0.5, 3.0 ) * 2.5 + 0.5;

	} );

	// 3D coordinate warping for dynamic energy bands
	const p = positionLocal.mul( waveParams.x );
	const ripple = sin( p.y.mul( waveParams.z ).add( waveParams.y ) )
		.add( cos( p.x.mul( 0.8 ).add( p.z.mul( waveParams.z ) ) ) )
		.mul( 0.5 )
		.add( 0.5 );

	// Crisp energy contour rings
	const bands = sin( ripple.mul( 12.0 ) ).pow( 4.0 );

	// Dynamic Fresnel rim lighting
	const fresnel = normalView.dot( positionViewDirection ).oneMinus().pow( 3.0 );

	// Composite multi-layered iridescent energy shading
	const core = ripple.mix( baseColor, glowColor );
	const energyGlow = glowColor.mul( bands.mul( glowIntensity ).add( fresnel.mul( 2.0 ) ) );

	return core.add( energyGlow );

} );

// Apply the reactive event shader to the material
model.material.colorNode = energySphere();
model.material.roughness = 0.2;
model.material.metalness = 0.9;
```

## Atomic

Atomic operations in TSL allow performing synchronization-safe read-modify-write operations on GPU memory. In WebGPU, atomic operations are performed on elements of storage buffers or workgroup memory declared as atomic variables.

To create an atomic storage buffer in TSL, you declare a `storage()` node and chain the `.toAtomic()` method on it.

Example:

```js
import * as THREE from 'three';
import { storage, atomicAdd } from 'three/tsl';

// 1. Create a storage buffer attribute (e.g., 1 unsigned integer for a counter)
const counterAttr = new THREE.StorageBufferAttribute( new Uint32Array( [ 0 ] ), 1 );

// 2. Define the storage buffer in TSL and mark it as atomic
const counter = storage( counterAttr, 'uint' ).toAtomic();

// 3. Perform an atomic add operation in your shader (increments the counter and returns the previous value)
const previousValue = atomicAdd( counter.element( 0 ), 1 );
```

### Functions

All atomic functions take a pointer to an atomic variable, such as an element of an atomic storage buffer, a member of an atomic struct or an element of an atomic `workgroupArray()`. `atomicLoad()` returns the stored value, `atomicStore()` returns nothing, and the other functions return the value stored before the operation.

::: api atomicLoad( pointer ) : Node - Loads the value stored in the atomic variable. :::

::: api atomicStore( pointer, value ) : void - Stores a value in the atomic variable. :::

::: api atomicAdd( pointer, value ) : Node - Adds a value to the atomic variable. :::

::: api atomicSub( pointer, value ) : Node - Subtracts a value from the atomic variable. :::

::: api atomicMax( pointer, value ) : Node - Stores the maximum between the atomic variable and a value. :::

::: api atomicMin( pointer, value ) : Node - Stores the minimum between the atomic variable and a value. :::

::: api atomicAnd( pointer, value ) : Node - Stores the bitwise AND of the atomic variable and a value. :::

::: api atomicOr( pointer, value ) : Node - Stores the bitwise OR of the atomic variable and a value. :::

::: api atomicXor( pointer, value ) : Node - Stores the bitwise XOR of the atomic variable and a value. :::

::: api atomicExchange( pointer, value ) : Node - Stores a value in the atomic variable and returns the original value. :::

```js
// Claim a slot: write the new value and get the previous one in a single operation
const previousOwner = atomicExchange( owners.element( cellIndex ), instanceIndex );
```

> AI: `atomicExchange()` was added in r188. Use it instead of an `atomicLoad()` followed by an `atomicStore()`, since another invocation can modify the value between the two calls.

## Inputs

## Attributes

Attributes are inputs that are defined per-vertex or per-instance in the geometry of a mesh.

<code name="vertexIndexExample" default="true">Vertex index example</code>
<code name="attributesExample">Attributes example</code>

### Constants

::: api instanceIndex : `uint` - The index of the current instance. :::

::: api vertexIndex : `uint` - The index of a vertex within a mesh. :::

::: api drawIndex : `uint` - The draw index when using multi-draw. :::

### Functions

::: api attribute( name, type? )
- **name**: `string` - Name of the geometry attribute.
- **type**: `string` - (Optional) Explicit TSL type name. Defaults to `null`.
:::

::: api uv( index? )
- **index**: `number` - (Optional) The UV coordinate set index. Defaults to `0`.
:::

::: api vertexColor( index? )
- **index**: `number` - (Optional) The vertex color set index. Defaults to `0`.
:::

::: api batch( batchMesh )
- **batchMesh**: `BatchedMesh` - Creates a batch node for BatchedMesh.
:::

::: api instance( instancedMesh )
- **instancedMesh**: `InstancedMesh` - Creates an instance node for InstancedMesh.
:::

::: api referenceAttribute( name, type?, object? ) : ReferenceAttributeNode - Binds a buffer attribute stored as a property of the rendered object, such as `instanceMatrix` or `instanceColor`. Unlike `attribute()`, the buffer isn't part of the program: each object binds its own attribute, so objects can share the same shader. Matrices are bound as columns and storage buffer attributes as storage buffers.
- **name**: `string` - Name of the property that holds the buffer attribute.
- **type**: `string` - (Optional) Explicit TSL type name. Inferred from the attribute if not set.
- **object**: `Object` - (Optional) The object the property belongs to. Defaults to the rendered object.
:::

::: api morphColor( color ) : vec4 - Applies the color morph targets of the geometry to the given color. The result is computed in the vertex stage.
- **color**: `vec4` - The color to morph. Must be available in the vertex stage.
:::

```js
// Shared shader for all instanced meshes, each mesh binds its own buffers
const matrix = referenceAttribute( 'instanceMatrix', 'mat4' );
const color = referenceAttribute( 'instanceColor' );
```

```tsl attributesExample
import 'scenes/shaderball';
import { uv } from 'three/tsl';

// Map the UV coordinate attribute directly to colorNode
model.material.colorNode = uv();
```

```tsl vertexIndexExample
import 'scenes/shaderball';
import { vec3, vertexIndex, hash, positionLocal, time, color } from 'three/tsl';

// Oscillate explosion factor between 0.0 (assembled) and 1.0 (fully exploded)
const factor = time.mul( 0.8 ).sin().mul( 0.5 ).add( 0.5 );

// Group vertices by triangle (3 vertices per face) to move faces as rigid bodies
const faceIndex = vertexIndex.div( 3 );

// Generate a random explosion direction for each face using hash and faceIndex
const randomDir = vec3(
	hash( faceIndex.add( 11.0 ) ).sub( 0.5 ),
	hash( faceIndex.add( 22.0 ) ).sub( 0.5 ),
	hash( faceIndex.add( 33.0 ) ).sub( 0.5 )
).normalize();

// Randomize explosion speed for each face
const speed = hash( faceIndex ).add( 0.5 );

// Displace vertices outward (each face flies away as a flat triangle)
const displacement = randomDir.mul( factor.mul( speed ).mul( 1.5 ) );
model.material.positionNode = positionLocal.add( displacement );

// Transition color from blue (stable/cold) to orange (exploded/hot gas)
model.material.colorNode = factor.mix( color( 0x3b82f6 ), color( 0xffaa76 ) );
```

## Texture

Textures provide image data for surface colors, normal maps, roughness, height displacement, environment reflections, and lookup tables on the GPU.

In TSL, `texture( map, uv? )` samples a 2D texture with automatic filtering, mipmapping, and coordinate transformation.

<code name="textureExample" default="true">Animated Texture</code>

### Functions

::: api texture( value, uv? ) : vec4 - Samples a 2D texture with custom UV coordinates.
- **value**: `Texture | Node` - The Three.js texture instance or an existing texture node.
- **uv**: `vec2` - (Optional) Texture coordinate node to sample with. Defaults to `uv()`.
:::

::: api cubeTexture( value, uv? ) : vec4 - Samples a cube texture with a 3D direction vector.
- **value**: `CubeTexture | Node` - The cube texture instance.
- **uv**: `vec3` - (Optional) 3D sample direction vector. Defaults to `reflectVector`.
:::

::: api texture3D( value, uv? ) : vec4 - Samples a 3D volumetric texture.
- **value**: `Data3DTexture` - The 3D data texture instance.
- **uv**: `vec3` - (Optional) 3D coordinate vector.
:::

::: api textureLoad( value, uv? ) : vec4 - Fetches texel values directly from pixel coordinates without filtering or interpolation.
- **value**: `Texture | Node` - The texture instance or node.
- **uv**: `ivec2 | vec2` - (Optional) Integer or normalized pixel coordinates.
:::

::: api textureSize( texture, level? ) : uvec2 - Returns the width and height dimensions of a texture at a specified mip level.
- **texture**: `Texture | Node` - The texture whose dimensions to query.
- **level**: `int` - (Optional) The mip level to query. Defaults to `0`.
:::

::: api sampler( value ) : Node - Converts a texture into a GPU sampler.
- **value**: `Texture | Node` - The texture instance or node.
:::

::: api textureMatrix( value ) : mat3 - Returns a uniform with the UV transformation matrix of the texture (`offset`, `repeat`, `rotation` and `center`). If a texture node is given, the matrix follows the node's current texture.
- **value**: `Texture | TextureNode` - The texture or texture node that provides the matrix.
:::

### Methods

::: api .uv( uvNode ) : Node - Returns a sample of the texture using new UV coordinates.
- **uvNode**: `vec2`
:::

::: api .level( levelNode ) : Node - Explicitly selects the mipmap level for sampling.
- **levelNode**: `int`
:::

::: api .bias( biasNode ) : Node - Applies a level-of-detail bias to mipmap selection.
- **biasNode**: `float`
:::

::: api .size( level? ) : uvec2 - Returns the dimensions of the texture at the specified mip level.
- **level**: `int` - (Optional) The mip level to query. Defaults to `0`.
:::

::: api .sample( uvNode ) : vec4 - Samples the texture with filtering at the given UV coordinates.
- **uvNode**: `vec2`
:::

::: api .load( uvNode ) : vec4 - Loads the texel at the given pixel coordinates without filtering.
- **uvNode**: `ivec2`
:::

```tsl textureExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { texture, uv, vec2, time } from 'three/tsl';

// 1. Load a texture map
const loader = new THREE.TextureLoader();
const map = loader.load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// 2. Create an animated texture node with tiling and panning UVs
const animatedUV = uv().mul( 3.0 ).add( vec2( time.mul( 0.05 ), 0.0 ) );
const mapNode = texture( map, animatedUV );

// 3. Composite texture color with roughness modulation
model.material.colorNode = mapNode.rgb;
```

> IA: Avoid using `textureNode.uv( uv() )` to sample a texture with different coordinates; use `textureNode.sample( uv() )` instead. Calling `.uv()` mutates the texture node's UV property, whereas `.sample( customUV )` performs a dedicated sample operation at the given coordinates.

### UV Transformation

The UV transformation of the texture (`offset`, `repeat`, `rotation` and `center`) is applied only when the texture is sampled with its default UVs, e.g. `texture( map )`. Custom UVs are used as they are; use `textureMatrix()` to apply the transformation to them:

```js
import { texture, textureMatrix, uv, vec3 } from 'three/tsl';

const customUV = uv().mul( 2 );

// apply map.offset, map.repeat, map.rotation and map.center to the custom UVs
const transformedUV = textureMatrix( map ).mul( vec3( customUV, 1 ) ).xy;

const color = texture( map, transformedUV );
```

Texture methods such as `.sample()`, `.level()`, `.load()` or `.size()` can also be called on nodes that resolve to a texture during the build, e.g. the return of a TSL function:

```js
const getDetailMap = Fn( ( [ scale ] ) => texture( detailMap, uv().mul( scale ) ) );

const detail = getDetailMap( 4 );

const color = detail.level( 2 ).add( detail.sample( uv().mul( 8 ) ) );
```

## Uniform

Uniforms are useful to update values of variables like colors, lighting, or transformations without having to recreate the shader program. They are the true variables from a GPU.

<code name="uniformEventUpdate" default="true">Uniform material update example</code>
<code name="uniformInlineUpdate">Uniform inline update example</code>

::: api uniform( value, type? )
- **value**: `boolean | number | Color | Vector2 | Vector3 | Vector4 | Matrix3 | Matrix4` - Dynamic value to initialize the uniform with.
- **type**: `string` - (Optional) Explicit TSL type name (e.g. `'float'`, `'vec3'`, etc.). Defaults to `null`.
:::

It is also possible to create update events on `uniforms`, which can be defined by the user:

::: api .onObjectUpdate( callback ) - It will be updated every time an object like `Mesh` is rendered with this `Node` in `Material`.
- **callback**: `Function`
:::

::: api .onRenderUpdate( callback ) - It will be updated once per render, common and shared materials, fog, tone mapping, etc.
- **callback**: `Function`
:::

::: api .onFrameUpdate( callback ) - It will be updated only once per frame, regardless of when `render-pass` the frame has, cases like `time` for example.
- **callback**: `Function`
:::

```tsl uniformEventUpdate
import 'scenes/shaderball';
import { uniform, Fn, OnMaterialUpdate } from 'three/tsl';

const main = Fn( () => {

	const ramp = uniform( 0 );

	OnMaterialUpdate( ( { time } ) => {

		// update uniform value
		ramp.value = Math.abs( Math.sin( time ) );

	} );

	return ramp;

} );

model.material.colorNode = main();
```

```tsl uniformInlineUpdate
import 'scenes/shaderball';
import { uniform, color } from 'three/tsl';

// Inline update using onFrameUpdate event
const ramp = uniform( 0 ).onFrameUpdate( ( { time } ) => time % 1.0 );

// Assign to colorNode
model.material.colorNode = ramp.mul( color( 0x1e90ff ) );
```

## Uniform Groups

Uniform groups allow grouping multiple uniforms into a single Uniform Buffer Object (UBO) on the GPU. This improves performance by reducing the number of individual uniform transfers.

<code name="predefinedUniformGroupExample" default="true">Predefined group example</code>
<code name="customUniformGroupExample">Custom group example</code>

::: api uniform.setGroup( group ) - Assigns the uniform to a specific uniform group.
- **group**: `UniformGroupNode` - The uniform group node (e.g. `objectGroup`, `renderGroup`, `frameGroup` or a custom group).
:::

By default, all uniforms belong to the predefined `objectGroup` (updated once per object). However, you can create custom uniform groups to control exactly when groups of related values are updated and uploaded to the GPU as a single block of memory (Uniform Buffer Object).

::: api uniformGroup( name ) - Creates a custom uniform group.
- **name**: `string` - The group name.
:::

::: api sharedUniformGroup( name ) - Creates a shared custom uniform group.
- **name**: `string` - The group name.
:::

#### Predefined Groups

- **`objectGroup`**: (Default) Updated once per object. Good for uniforms that vary between meshes.
- **`renderGroup`**: Shared group updated once per render call. Used for uniforms like lights, view/projection matrices, fog settings, and camera properties.
- **`frameGroup`**: Shared group updated once per frame. Used for uniforms that update once per frame, like global time or frame IDs.

```tsl predefinedUniformGroupExample
import 'scenes/shaderball';
import { uniform, color, renderGroup } from 'three/tsl';

// Create a uniform in the renderGroup (updated once per render call)
const myTimer = uniform( 0 ).setGroup( renderGroup ).onRenderUpdate( ( { time } ) => time );

// Use the render-grouped uniform to animate the color
model.material.colorNode = myTimer.sin().mul( color( 0x1e90ff ) );
```

```tsl customUniformGroupExample
import 'scenes/shaderball';
import { uniform, color, uniformGroup, Fn, OnMaterialUpdate } from 'three/tsl';

// 1. Create a custom uniform group
const configGroup = uniformGroup( 'config' );

// 2. Create uniforms and associate them with the group
const intensity = uniform( 1.0 ).setGroup( configGroup );
const tintColor = uniform( color( 0x1e90ff ) ).setGroup( configGroup );

model.material.colorNode = Fn( () => {

	// 3. Update the values dynamically and flag the group for update
	OnMaterialUpdate( ( { time } ) => {

		intensity.value = Math.abs( Math.sin( time ) );
		configGroup.needsUpdate = true; // Marks the entire group (UBO) to be uploaded to the GPU

	} );

	return tintColor.mul( intensity );

} )();
```

## Uniform Array

It is possible to use the same [Array](#array) logic for uniforms using Three.js native components or primitive values.

::: api uniformArray( values, type? )
- **values**: `Array` - Array of initial values (e.g. `Color`, `Vector3`, numbers, or constant nodes such as `vec3( 1, 0, 0 )`).
- **type**: `string` - (Optional) Explicit TSL type name (e.g. `'color'`, `'vec3'`, etc.). Defaults to `null`.
:::

Example:

```js
const tintColors = uniformArray( [
	new Color( 1, 0, 0 ),
	new Color( 0, 1, 0 ),
	new Color( 0, 0, 1 )
] );

const redColor = tintColors.element( 0 );
```

```tsl
import 'scenes/shaderball';
import * as THREE from 'three';
import { uniformArray, int, time } from 'three/tsl';

// Define a uniform array of Colors using THREE.Color
const tintColors = uniformArray( [
	new THREE.Color( 1, 0, 0 ), // Red
	new THREE.Color( 0, 1, 0 ), // Green
	new THREE.Color( 0, 0, 1 ) // Blue
] );

// Dynamically select the element index based on time
const index = int( time.mul( 1.5 ).mod( 3 ) );

// Apply the selected color to the sphere
model.material.colorNode = tintColors.element( index );
```

## Storage

Storage buffers provide read/write GPU memory for compute shaders and vertex/fragment rendering pipelines.

Unlike standard uniforms, storage buffers can be modified directly on the GPU — enabling high-performance particle physics, GPGPU simulations, and procedural geometry operations without CPU roundtrips.

<code name="storageExample" default="true">Compute Storage Buffer</code>

### Functions

::: api storage( value, type? ) : Node - Creates a storage buffer node for read/write GPU buffer access. The number of elements is taken from the buffer attribute.
- **value**: `StorageBufferAttribute | StorageInstancedBufferAttribute | BufferAttribute` - The buffer data attribute.
- **type**: `string` - (Optional) TSL type name (e.g. `'float'`, `'vec3'`, `'mat4'`, or a Struct).
:::

::: api storageStruct( value, structType ) : Node - Binds a storage buffer as a single struct instead of an array of elements. The last member of the struct can be a runtime-sized array, whose length follows the size of the buffer. Members are accessed directly with `.get( name )`. WebGPU only.
- **value**: `StorageBufferAttribute` - The buffer data attribute.
- **structType**: `Struct` - The struct type created with `struct()`.
:::

::: api storageBarrier() : Node - Emits a memory barrier ensuring all pending storage reads and writes are synchronized across GPU invocations.
:::

### Methods

::: api .element( index ) : Node - Accesses an element in the storage buffer at the specified index.
- **index**: `int`
:::

::: api .toAttribute() : Node - Converts the storage buffer into an attribute node for vertex or instance rendering. :::

::: api .toReadOnly() : Node - Sets the storage buffer access mode to read-only. :::

::: api .toWriteOnly() : Node - Sets the storage buffer access mode to write-only. :::

::: api .toReadWrite() : Node - Sets the storage buffer access mode to read-write. :::

::: api .toAtomic() : Node - Configures the storage buffer for atomic operations. :::

```tsl storageExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { storage, Fn, instanceIndex, time, float, color, positionLocal, normalLocal } from 'three/tsl';

// 1. Create a storage buffer for dynamic vertex displacement
const count = 1024;
const bufferAttribute = new THREE.StorageBufferAttribute( count, 1 );
const displacementBuffer = storage( bufferAttribute, 'float' );

// 2. Compute shader that writes harmonic wave oscillations into the storage buffer
const computeDisplacement = Fn( () => {

	const idx = float( instanceIndex );
	const wave1 = time.mul( 3.0 ).add( idx.mul( 0.05 ) ).sin().mul( 0.08 );
	const wave2 = time.mul( 1.7 ).sub( idx.mul( 0.08 ) ).cos().mul( 0.04 );

	displacementBuffer.element( instanceIndex ).assign( wave1.add( wave2 ) );

} )().compute( count );

// 3. Dispatch compute pass on each frame
export function update() {

	renderer.compute( computeDisplacement );

}

// 4. Sample the computed buffer to deform the shaderball surface
const disp = displacementBuffer.element( instanceIndex.mod( count ) );
model.material.positionNode = positionLocal.add( normalLocal.mul( disp ) );

// 5. Color the mesh based on displacement intensity
const heatColor = disp.mul( 10.0 ).add( 0.5 );
model.material.colorNode = heatColor.mix( color( 0x112244 ), color( 0x00ffcc ) );
```

A buffer bound with `storageStruct()` is a single struct, so a header like an atomic counter can be followed by a runtime-sized array:

```js
import * as THREE from 'three/webgpu';
import { struct, storageStruct, atomicAdd, instanceIndex, Fn } from 'three/tsl';

const Queue = struct( {
	length: { type: 'uint', atomic: true },
	elements: 'array<u32>'
}, 'Queue' );

const queue = storageStruct( new THREE.StorageBufferAttribute( new Uint32Array( count + 1 ), 1 ), Queue );

const enqueue = Fn( () => {

	const index = atomicAdd( queue.get( 'length' ), 1 );

	queue.get( 'elements' ).element( index ).assign( instanceIndex );

} )().compute( count );
```

#### Related
- [Storage Texture](#storage-texture)
- [Storage Array](#storage-array)
- [Compute Stage](#compute-stage)
- [Atomic](#atomic)

## Storage Texture

Storage textures allow compute shaders to read and write pixel/texel data directly on the GPU.

They are ideal for procedural texture generation, image processing filters, fluid simulations, and GPGPU cellular automata.

<code name="storageTextureExample" default="true">Compute Storage Texture</code>

### Functions

::: api storageTexture( value, uv? ) : vec4 - Creates a storage texture node for read/write texel access.
- **value**: `StorageTexture` - The storage texture instance.
- **uv**: `uvec2 | vec2` - (Optional) Texel coordinates.
:::

::: api textureStore( texture, uv, value ) : Node - Writes a value to a storage texture at specified texel coordinates.
- **texture**: `StorageTexture | Node` - The storage texture instance or node.
- **uv**: `uvec2 | vec2` - Texel coordinate where the value will be stored.
- **value**: `vec4` - The color or data value to write.
:::

::: api storageTexture3D( value, uv? ) : vec4 - Creates a 3D volumetric storage texture node.
- **value**: `Storage3DTexture` - The 3D storage texture instance.
- **uv**: `uvec3 | vec3` - (Optional) 3D texel coordinates.
:::

### Methods

::: api .toWriteOnly() : Node - Sets the storage texture access mode to write-only. :::

::: api .toReadOnly() : Node - Sets the storage texture access mode to read-only. :::

::: api .toReadWrite() : Node - Sets the storage texture access mode to read-write. :::

::: api .setMipLevel( level ) : Node - Sets the mipmap level to write to.
- **level**: `int`
:::

```tsl storageTextureExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { Fn, instanceIndex, float, uvec2, vec2, vec3, vec4, texture, textureStore, time, color, mx_fractal_noise_float, mx_noise_vec3 } from 'three/tsl';

// 1. Create a 256x256 StorageTexture on the GPU
const width = 256, height = 256;
const storageTex = new THREE.StorageTexture( width, height );

// 2. Define a compute shader that writes seamless procedural noise into the storage texture
const computeTexture = Fn( () => {

	const posX = instanceIndex.mod( width );
	const posY = instanceIndex.div( width );
	const indexUV = uvec2( posX, posY );

	// Normalized texture coordinates
	const uvCoord = vec2( float( posX ).div( float( width ) ), float( posY ).div( float( height ) ) );

	// Seamless periodic torus mapping (eliminates all texture UV seams)
	const angleU = uvCoord.x.mul( Math.PI * 2.0 );
	const angleV = uvCoord.y.mul( Math.PI * 2.0 );

	const torusX = angleU.cos().mul( 1.5 ).add( angleV.cos().mul( 0.5 ) );
	const torusY = angleU.sin().mul( 1.5 ).add( angleV.cos().mul( 0.5 ) );
	const torusZ = angleV.sin().mul( 1.5 );

	// Animate noise domain with time
	const speed = time.mul( 0.3 );
	const noiseInput = vec3( torusX, torusY, torusZ.add( speed ) );

	// Domain warped organic fractal noise
	const warp = mx_noise_vec3( noiseInput ).mul( 0.35 );
	const n = mx_fractal_noise_float( noiseInput.add( warp ), 4 );

	// Color mapping: deep indigo -> vibrant cyan -> glowing gold
	const colA = color( 0x050818 );
	const colB = color( 0x00d4ff );
	const colC = color( 0xff9900 );

	const col = n.mix( colA, n.mul( 1.5 ).mix( colB, colC ) );

	textureStore( storageTex, indexUV, vec4( col, 1.0 ) ).toWriteOnly();

} )().compute( width * height );

// 3. Compute texture updates on each frame
export function update() {

	renderer.compute( computeTexture );

}

// 4. Sample the storage texture in the shaderball material
const texNode = texture( storageTex );
model.material.colorNode = texNode;
```

#### Related
- [Storage](#storage)
- [Texture](#texture)
- [Compute Stage](#compute-stage)

## Storage Array

It is possible to create arrays that can be used in compute shaders and storage operations.

Under the hood, `instancedArray` creates a `StorageInstancedBufferAttribute`:

::: api instancedArray( array, type )
- **array**: `TypedArray | Array` - Primitive values or typed arrays to initialize the buffer.
- **type**: `string` - TSL type name (e.g. `'float'`, `'vec3'`, etc.).
:::

Under the hood, `attributeArray` creates a `StorageBufferAttribute`:

::: api attributeArray( array, type )
- **array**: `TypedArray | Array` - Primitive values or typed arrays to initialize the buffer.
- **type**: `string` - TSL type name (e.g. `'float'`, `'vec3'`, etc.).
:::

Example:

```js
const myArray = attributeArray( new Float32Array( [ 0.05, 0.1, 0.15 ] ), 'float' );
```

```tsl
import 'scenes/shaderball';
import { attributeArray, positionLocal, normalLocal, time, int, vec3 } from 'three/tsl';

// Define a palette of 6 colors in a Float32Array (r, g, b components)
const colorPalette = attributeArray( new Float32Array( [
	0.95, 0.15, 0.15, // Hot Red
	0.95, 0.45, 0.00, // Vivid Orange
	0.95, 0.85, 0.00, // Neon Yellow
	0.05, 0.85, 0.45, // Teal Green
	0.05, 0.45, 0.95, // Bright Blue
	0.75, 0.05, 0.95 // Electric Purple
] ), 'vec3' );

// Calculate the 3D distance from the center of the preview sphere (0, 1, 0)
const sphereCenter = vec3( 0.0, 1.0, 0.0 );
const distance = positionLocal.sub( sphereCenter ).length().mul( 4.0 );

// Animate concentric rings expanding outwards over time
const scroll = distance.sub( time.mul( 1.5 ) ).fract();

// Index into the color palette based on the scroll factor
const index = int( scroll.mul( 5.9 ) );
const stripeColor = colorPalette.element( index );

// Generate physical concentric ridges matching the color wave
const wave = scroll.mul( 3.14159 ).sin().pow( 4.0 ).mul( 0.025 );
model.material.positionNode = positionLocal.add( normalLocal.mul( wave ) );

// Apply the scrolling palette colors to the shaderball material
model.material.colorNode = stripeColor;
```

## Accessors

## Coordinate Spaces

TSL provides dedicated accessor nodes to query geometric properties — such as positions, normals, tangents, and bitangents — across each stage of the GPU transformation pipeline.

Understanding coordinate spaces is essential for procedural shading, lighting calculations, triplanar texturing, normal mapping, and view-dependent effects.

### MVP Pipeline (Model - View - Projection)

The standard rendering pipeline transforms vertex positions forward through **Model**, **View**, and **Projection** matrices:

```mermaid
flowchart LR
	Geom["<b>Geometry</b><br/><small><code>positionGeometry</code><br/>Raw Buffer</small>"]
	Local["<b>Local</b><br/><small><code>positionLocal</code><br/>Object Center<br/>Skinning & Morphing</small>"]
	World["<b>World</b><br/><small><code>positionWorld</code><br/>Global Scene</small>"]
	View["<b>View</b><br/><small><code>positionView</code><br/>Camera Eye</small>"]
	Clip["<b>Clip</b><br/><small><code>modelViewProjection</code><br/>Projected Clip</small>"]

	Geom --> Local
	Local --> World
	World --> View
	View --> Clip
```

### Coordinate Spaces Overview

| Space | Origin | Description & Use Cases |
| :--- | :--- | :--- |
| **Geometry** | Raw buffer | Raw, unmodified vertex attribute buffer before any CPU or GPU transformations. Ideal for rest-pose computations and base coordinate derivations. |
| **Local (Object)** | Mesh object | Object-space coordinates after applying GPU transformations (skeletal skinning, blend shapes, morph targets). Used for procedural textures that transform with the mesh. |
| **World** | Scene global | Global scene coordinates. Essential for scene lighting, shadow projections, world-space reflections, triplanar mapping, and cross-object interactions. |
| **View (Camera)** | Active camera eye position | Coordinates relative to the camera eye. Essential for Fresnel edge glow, view-dependent specular highlights, matcaps, and camera distance effects. |

## Position

Position nodes provide access to the coordinates of vertices or fragments at different transformation stages. In TSL, these values are mapped to specific [Coordinate Spaces](#coordinate-spaces) (Geometry, Local, World, or View) to allow precise control over vertex displacement, morphing, and view-dependent effects.

<code name="positionExample" default="true">Local vs World fSpace</code>

::: api positionGeometry : vec3 - Position attribute of geometry. :::

::: api positionLocal : vec3 - Transformed local position. :::

::: api positionWorld : vec3 - Transformed world position. :::

::: api positionWorldDirection : vec3 - Normalized world direction. :::

::: api positionView : vec3 - View position. :::

::: api positionViewDirection : vec3 - Normalized view direction. :::

> Note: The transformed term reflects the modifications applied by processes such as **skinning**, **morphing**, and similar techniques.

```tsl positionExample
import 'scenes/shaderball';
import { positionLocal, positionWorld, Fn, float, fract, abs, fwidth, max, saturate, color } from 'three/tsl';

// Simple 3D grid generator
const grid = Fn( ( [ pos ] ) => {

	const scale = pos.mul( 8.0 );
	const g = fract( scale );
	const fw = fwidth( scale );
	const dist = abs( g.sub( 0.5 ) );
	const line = saturate( float( 0.05 ).sub( dist ).div( fw ).add( 0.5 ) );
	return max( line.x, line.y, line.z );

} );

// Split the model: Left side uses positionLocal, Right side uses positionWorld
const isRightSide = positionWorld.x.greaterThan( 0.0 );
const coords = isRightSide.select( positionWorld, positionLocal );

// Render the grid: the left side rotates, the right side stays static in space!
const gridLines = grid( coords );
const stripeColor = isRightSide.select( color( 0x06b6d4 ), color( 0xec4899 ) ); // Cyan (World) vs Pink (Local)

model.material.colorNode = gridLines.mix( color( 0x1f2937 ), stripeColor );
```

## Normal

Normal nodes provide access to surface direction vectors at different transformation stages. In TSL, these values are mapped to specific [Coordinate Spaces](#coordinate-spaces) (Geometry, Local, World, or View) to allow precise control over lighting, reflections, and normal mapping.

<code name="xrayExample" default="true">X-Ray</code>
<code name="bumpMapExample">Bump Map</code>

::: api normalGeometry : vec3 - Normal attribute of geometry. :::

::: api normalLocal : vec3 - Local variable for normal. :::

::: api normalView : vec3 - Normalized transformed view normal. :::

::: api normalViewGeometry : vec3 - Normalized view normal. :::

::: api normalWorld : vec3 - Normalized transformed world normal. :::

::: api normalWorldGeometry : vec3 - Normalized world normal. :::

> Note: The transformed term here also includes following the correct orientation of the face, so that the normals are inverted inside the geometry.

> AI: The deprecated `transformedNormalView`, `transformedNormalWorld` and `transformedClearcoatNormalView` nodes were removed in r187. Use `normalView`, `normalWorld` and `clearcoatNormalView` instead.

### Normal Mapping

Normal mapping functions return a perturbed view-space normal that can be assigned to `material.normalNode`:

::: api normalMap( node, scaleNode? ) : vec3 - Perturbs the surface normal using tangent-space normal map data.
- **node**: `vec3` - The normal map data, e.g. `texture( normalTex )`.
- **scaleNode**: `vec2` - (Optional) Controls the intensity of the effect. Defaults to `null`.
:::

::: api bumpMap( textureNode, scaleNode?, normalNode? ) : vec3 - Perturbs the surface normal from height data using screen-space derivatives.
- **textureNode**: `float` - The height data, e.g. `texture( bumpTex ).r`. It must be texture-based, since the texture is sampled at offset UVs to compute the height derivatives.
- **scaleNode**: `float` - (Optional) Controls the intensity of the bump effect. Defaults to `1`.
- **normalNode**: `vec3` - (Optional) The view-space normal to perturb. Defaults to `normalView`.
:::

```js
// Bump details on top of the geometry normal
material.normalNode = bumpMap( texture( bumpTex ).r, 2 );

// Layer bump details on top of a normal map
material.normalNode = bumpMap( texture( bumpTex ).r, 2, normalMap( texture( normalTex ) ) );
```

```tsl xrayExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { normalView, positionViewDirection, color } from 'three/tsl';

// Calculate X-ray factor (opaque at edges, transparent in the center)
const viewDot = normalView.dot( positionViewDirection ).clamp();
const xray = viewDot.oneMinus().pow( 2.0 );

// Assign glowing cyan color and map the X-ray factor to the opacity
model.material.colorNode = color( 0x00f3ff );
model.material.opacityNode = xray;
model.material.transparent = true;
model.material.side = THREE.DoubleSide;
```

```tsl bumpMapExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { texture, uv, normalMap, bumpMap, color, time } from 'three/tsl';

// Load the height and normal textures with repeat wrapping
const loader = new THREE.TextureLoader();

const bumpTex = loader.load( '../examples/textures/brick_bump.jpg' );
bumpTex.wrapS = bumpTex.wrapT = THREE.RepeatWrapping;

const normalTex = loader.load( '../examples/textures/waternormals.jpg' );
normalTex.wrapS = normalTex.wrapT = THREE.RepeatWrapping;

// 1. Animated water ripples from the normal map
const ripples = normalMap( texture( normalTex, uv().mul( 2 ).add( time.mul( 0.05 ) ) ) );

// 2. Layer brick bump details on top of the ripples using the normalNode parameter
const height = texture( bumpTex, uv().mul( 3 ) ).r;

model.material.normalNode = bumpMap( height, 2, ripples );
model.material.colorNode = color( 0xb45f3c );
model.material.roughness = 0.4;
```

## Tangent

Tangent nodes provide access to surface tangent vectors at different transformation stages. In TSL, these values are mapped to specific [Coordinate Spaces](#coordinate-spaces) (Geometry, Local, World, or View) to allow precise control over normal mapping, anisotropic reflections, and local coordinate orientation.

<code name="tangentExample" default="true">Anisotropic Directional Glow</code>

::: api tangentGeometry : vec4 - Tangent attribute of geometry. :::

::: api tangentLocal : vec3 - Local variable for tangent. :::

::: api tangentView : vec3 - Normalized transformed view tangent. :::

::: api tangentWorld : vec3 - Normalized transformed world tangent. :::

```tsl tangentExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { tangentView, positionViewDirection, color } from 'three/tsl';

// Calculate alignment between view-space tangents and view direction
const alignment = tangentView.dot( positionViewDirection ).abs();
const edgeGlow = alignment.pow( 4.0 ); // Concentrated highlight on the left and right edges

// Mix a dark background with a glowing neon purple directional highlight
model.material = new THREE.NodeMaterial();
model.material.colorNode = edgeGlow.mix( color( 0x070c1b ), color( 0xbd00ff ) );
```

## Bitangent

Bitangent nodes provide access to surface bitangent vectors at different transformation stages. In TSL, these values are mapped to specific [Coordinate Spaces](#coordinate-spaces) (Geometry, Local, World, or View). Together with normals and tangents, they complete the three-dimensional local coordinate basis (TBN) at the surface of the geometry.

<code name="bitangentExample" default="true">Vertical Anisotropic Glow</code>

::: api bitangentGeometry : vec3 - Normalized bitangent in geometry space. :::

::: api bitangentLocal : vec3 - Normalized bitangent in local space. :::

::: api bitangentView : vec3 - Normalized transformed bitangent in view space. :::

::: api bitangentWorld : vec3 - Normalized transformed bitangent in world space. :::

```tsl bitangentExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { bitangentView, positionViewDirection, color } from 'three/tsl';

// Calculate alignment between view-space bitangents and view direction
const alignment = bitangentView.dot( positionViewDirection ).abs();
const edgeGlow = alignment.pow( 4.0 ); // Concentrated highlight on the top and bottom edges

// Mix a dark background with a glowing warm gold directional highlight
model.material = new THREE.NodeMaterial();
model.material.colorNode = edgeGlow.mix( color( 0x0a0603 ), color( 0xffaa00 ) );
```

## Camera

Camera nodes provide access to the active camera's parameters, transformation matrices, and spatial orientation properties. These are crucial for depth-based calculations, projection transformations, and screen-space coordinates.

<code name="cameraExample" default="true">Dithering Dissolve</code>

::: api cameraNear : float - Near plane distance of the camera. :::

::: api cameraFar : float - Far plane distance of the camera. :::

::: api cameraProjectionMatrix : mat4 - Projection matrix of the camera. :::

::: api cameraProjectionMatrixInverse : mat4 - Inverse projection matrix of the camera. :::

::: api cameraViewMatrix : mat4 - View matrix of the camera. :::

::: api cameraWorldMatrix : mat4 - World matrix of the camera. :::

::: api cameraNormalMatrix : mat3 - Normal matrix of the camera. :::

::: api cameraPosition : vec3 - World position of the camera. :::

```tsl cameraExample
import 'scenes/shaderball';
import { cameraPosition, positionWorld, viewportCoordinate, color, float } from 'three/tsl';

// 1. Calculate the distance from the camera to the surface
const distanceToCamera = cameraPosition.distance( positionWorld );

// 2. Define a dissolve threshold that increases (from 0 to 1) as the camera gets closer
// It starts dissolving at 5.0 units away, and is completely dissolved at 1.5 units.
const dissolveStart = float( 5.0 );
const dissolveEnd = float( 1.5 );
const threshold = dissolveStart.sub( distanceToCamera ).div( dissolveStart.sub( dissolveEnd ) ).clamp( 0.0, 1.0 );

// 3. Generate a screen-space pseudo-random dither threshold based on pixel coordinates
const pixelCoords = viewportCoordinate.floor();
const ditherVal = pixelCoords.x.mul( 12.9898 ).add( pixelCoords.y.mul( 78.233 ) ).sin().mul( 43758.5453 ).fract();

// 4. Assign the dither comparison as the material's maskNode (true to keep, false to discard)
model.material.maskNode = ditherVal.greaterThanEqual( threshold );

// Set a glowing orange color
model.material.colorNode = color( 0xff5500 );
```

## Model

Model nodes provide access to the object's transformation matrices, scale, position, and orientation properties. These are crucial for converting coordinates from local to world space, and adjusting material properties dynamically based on the object's physical transform in the scene.

<code name="modelExample" default="true">Pulsing Energy Ripples</code>

::: api modelDirection : vec3 - Direction of the model. :::

::: api modelViewMatrix : mat4 - View-space matrix of the model. :::

::: api modelNormalMatrix : mat3 - View-space matrix of the model. :::

::: api modelWorldMatrix : mat4 - World-space matrix of the model. :::

::: api modelPosition : vec3 - Position of the model. :::

::: api modelScale : vec3 - Scale of the model. :::

::: api modelViewPosition : vec3 - View-space position of the model. :::

::: api modelWorldMatrixInverse : mat4 - Inverse world matrix of the model. :::

::: api highpModelViewMatrix : mat4 - View-space matrix of the model computed on CPU using 64-bit. :::

::: api highpModelNormalViewMatrix : mat3 - View-space normal matrix of the model computed on CPU using 64-bit. :::

```tsl modelExample
import 'scenes/shaderball';
import { positionWorld, modelPosition, time, color } from 'three/tsl';

// Calculate the world-space vector from the model's center pivot
const localOffset = positionWorld.sub( modelPosition );

// Get the distance from the center of the model
const distance = localOffset.length();

// Create animated concentric wave ripples expanding from the model's center
const wave = distance.sub( time.mul( .3 ) ).mul( 7.0 );
const ripple = wave.sin().abs().oneMinus().pow( 3.0 ); // Soft, high-contrast glow bands

// Mix a sleek dark metallic blue with glowing neon energy ripples
model.material.colorNode = ripple.mix( color( 0x050c18 ), color( 0xffaa00 ) );
```

### Level of Detail Transition

With `lod.transition = true`, adjacent levels of a `LOD` crossfade instead of switching at once: the `hysteresis` of a level, a fraction of its distance, becomes the band before that distance over which it fades in while the previous level fades out. Both levels are drawn in the band, and their materials blend them with `lodTransition` or `lodDither()`.

::: api lodTransition : float - Opacity of the level of detail drawn by the current object, from `0` to `1`. The opacities of the two levels in a transition add up to `1`. `1` for objects outside of a `LOD` and levels drawn alone. :::

::: api lodDither( noise? ) : bool - Returns whether the current fragment is drawn during a transition, a screen-door mask without blending. The masks of the two levels are complementary, so every pixel is drawn by one of them.
- **noise**: `float` - (Optional) The threshold of the fragment in `[0, 1)`, the same for both levels. Defaults to `interleavedGradientNoise( screenCoordinate )`.
:::

::: api lodTransitionState : float - Crossfade state of the level of the nearest `LOD` above the object: the progress of the transition when the level fades in, the progress minus one when it fades out, and `1` when it is drawn alone. :::

```js
import * as THREE from 'three/webgpu';
import { lodDither } from 'three/tsl';

statueMaterial.maskNode = lodDither();
impostorMaterial.maskNode = lodDither();

const lod = new THREE.LOD();
lod.transition = true;
lod.addLevel( statue, 0 );
lod.addLevel( impostor, 50, 0.2 ); // crossfade from 40 to 50 units: the hysteresis is a fraction of the distance
```

## Screen

Screen nodes return values related to the current frame buffer, either normalized or in physical pixel units considering the current device pixel ratio (DPR).

<code name="screenExample" default="true">Screen-Space Projection</code>

::: api screenUV : vec2 - Returns the normalized frame buffer coordinate. :::

::: api screenCoordinate : vec2 - Returns the frame buffer coordinate in physical pixel units. :::

::: api screenSize : vec2 - Returns the frame buffer size in physical pixel units. :::

::: api screenDPR : float - Returns the device pixel ratio (DPR). :::

```tsl screenExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { screenUV, texture } from 'three/tsl';

// Load a test grid texture and disable flipY on the texture instance
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.flipY = false;

// Project the texture directly onto screen-space coordinates
// The texture will appear completely fixed to the 2D screen as you orbit or pan the camera!
model.material.colorNode = texture( map, screenUV );
```

## Viewport

Viewport nodes return values and textures representing the screen-space viewport area. They are relative to the active viewport region and support physical pixel units, enabling advanced screen-space effects like refraction, depth testing, and volumetric rendering.

<code name="refractionExample" default="true">Glass Refraction</code>
<code name="depthVolumeExample">Depth Refraction</code>
<code name="privateGlassExample">Private Glass</code>
<code name="invertExample">Invert Glass</code>

::: api viewport : vec4 - Returns the viewport dimension in physical pixel units. :::

::: api viewportUV : vec2 - Returns the normalized viewport coordinate. :::

::: api viewportCoordinate : vec2 - Returns the viewport coordinate in physical pixel units. :::

::: api viewportSize : vec2 - Returns the viewport size in physical pixel units. :::

### Texture

::: api viewportSharedTexture( uv?, level? ) - Accesses the screen framebuffer texture already rendered in the current scene, sharing a single texture instance across all calls for optimal performance while preserving render order.
- **uv**: `Node` - (Optional) Coordinate node used for sampling the shared viewport texture. Defaults to `screenUV`.
- **level**: `Node` - (Optional) Mipmap level node to sample from. Defaults to `null`.
:::

::: api viewportMipTexture( uv?, level?, framebufferTexture? ) - Returns a viewport texture with mipmap generation enabled for blurred or LOD screen-space effects.
- **uv**: `Node` - (Optional) Coordinate node used for sampling the viewport texture. Defaults to `screenUV`.
- **level**: `Node` - (Optional) Mipmap level node to sample from. Defaults to `null`.
- **framebufferTexture**: `FramebufferTexture` - (Optional) Custom framebuffer texture instance. Defaults to `null`.
:::

### Depth

::: api viewportLinearDepth : float - Returns the linear (orthographic) depth value of the current fragment. :::

::: api viewportDepthTexture( uv?, level? ) - Returns the depth texture of the current viewport for screen-space depth evaluation and volume effects.
- **uv**: `Node` - (Optional) Coordinate node used for sampling the depth texture. Defaults to `screenUV`.
- **level**: `Node` - (Optional) Mipmap level node to sample from. Defaults to `null`.
:::

::: api projectionDepth( depth, near, far ) : float - Returns the depth value as produced by the camera's projection matrix. Converts logarithmic depth when `renderer.logarithmicDepthBuffer` is enabled, otherwise returns `depth` unchanged.
- **depth**: `float` - Depth value, e.g. sampled from a depth texture.
- **near**: `float` - The camera's near value.
- **far**: `float` - The camera's far value.
:::

::: api isBackgroundDepth( depth ) : bool - Returns `true` if the depth value belongs to the background (the cleared far plane). Takes the renderer's reversed depth buffer into account.
- **depth**: `float` - Depth value, e.g. sampled from a depth texture.
:::

::: api isDepthInFront( depth, referenceDepth ) : bool - Returns `true` if the depth value is in front of the reference depth value, i.e. closer to the camera. Takes the renderer's reversed depth buffer into account.
- **depth**: `float` - The depth value.
- **referenceDepth**: `float` - The reference depth value.
:::

::: api linearDepth( depth? ) : float - Converts a depth buffer value to linear depth in the `[0, 1]` range (near to far). Perspective, orthographic, logarithmic and reversed depth are handled according to the camera and renderer.
- **depth**: `float` - (Optional) The depth buffer value. Defaults to the depth of the current fragment.
:::

::: api depthToViewZ( depth, near, far, camera ) : float - Converts a depth buffer value to view-space Z. Supports perspective and orthographic cameras and any depth buffer type.
- **depth**: `float` - The depth buffer value.
- **near**: `float` - The camera's near value.
- **far**: `float` - The camera's far value.
- **camera**: `Camera` - The camera that produced the depth value.
:::

> AI: Prefer `isBackgroundDepth( depth )` over manual checks like `depth.greaterThanEqual( 1.0 )` or `depth.equal( 1.0 )` to detect background pixels in post-processing, since the far plane is `0` with a reversed depth buffer.

### Utils

::: api viewportSafeUV( uv? ) - Generates depth-aware safe UV coordinates for screen-space refraction. Performs depth testing to prevent foreground objects located in front of the refractive surface from leaking into the refraction sample. Returns `vec2`.
- **uv**: `vec2` - (Optional) Refracted UV coordinate node to evaluate. Defaults to `screenUV`.
:::

```tsl refractionExample
import 'scenes/shaderball';
import { color, normalLocal, positionLocal, modelNormalMatrix, viewportUV, viewportSharedTexture, positionView, positionViewDirection } from 'three/tsl';

// 1. Isolate high-frequency surface details by subtracting
// the smooth base normal from the actual geometry normal
const smoothNormal = positionLocal.normalize();
const detailNormal = normalLocal.sub( smoothNormal );

// 2. Transform the detail normal to view-space
const detailNormalView = modelNormalMatrix.mul( detailNormal );

// 3. Calculate a refracted UV coordinate using only the details normal (scaled by camera distance)
const distance = positionView.negate().dot( positionViewDirection );
const refractedUV = viewportUV.add( detailNormalView.xy.mul( 0.4 ).div( distance ) );

// 4. Sample the background scene using the refracted UV
model.material.backdropNode = viewportSharedTexture( refractedUV ).mul( color( 0x7dd3fc ) );
model.material.transparent = true;
```

```tsl depthVolumeExample
import 'scenes/shaderball';
import { color, normalLocal, positionLocal, modelNormalMatrix, viewportUV, viewportSharedTexture, positionView, positionViewDirection, viewportLinearDepth, linearDepth, cameraNear, cameraFar } from 'three/tsl';
import { hashBlur } from 'three/addons/tsl/display/hashBlur.js';

// 1. Isolate high-frequency surface details by subtracting
// the smooth base normal from the actual geometry normal
const smoothNormal = positionLocal.normalize();
const detailNormal = normalLocal.sub( smoothNormal );

// 2. Transform the detail normal to view-space
const detailNormalView = modelNormalMatrix.mul( detailNormal );

// 3. Calculate a refracted UV coordinate using only the details normal (scaled by camera distance)
const distance = positionView.negate().dot( positionViewDirection );
const refractedUV = viewportUV.add( detailNormalView.xy.mul( 0.4 ).div( distance ) );

// 4. Calculate the distance (thickness) between the surface and the background in actual scene units
const thickness = viewportLinearDepth.sub( linearDepth() ).mul( cameraFar.sub( cameraNear ) );

// 5. Compute the blur amount based on depth (objects further behind look blurrier)
const blurAmount = thickness.mul( 0.025 ).clamp( 0.0, 0.12 );

// 6. Sample the background scene with hash-blur at the refracted coordinates
model.material.backdropNode = hashBlur( viewportSharedTexture( refractedUV ), blurAmount ).mul( color( 0x7dd3fc ) );
model.material.transparent = true;
```

```tsl privateGlassExample
import 'scenes/shaderball';
import { viewportSharedTexture, viewportUV, viewportSize, vec2 } from 'three/tsl';

// 1. Correct for screen aspect ratio to keep the mosaic cells perfectly square
const blocksY = 40.0;
const blocksX = viewportSize.x.div( viewportSize.y ).mul( blocksY );
const blocks = vec2( blocksX, blocksY );

// 2. Quantize the screen coordinates into a grid (pixelation effect)
const pixelGrid = viewportSharedTexture( viewportUV.mul( blocks ).floor().div( blocks ) );

// 3. Sample the standard texture at the quantized screen coordinates
model.material.colorNode = pixelGrid;
model.material.transparent = true;
```

```tsl invertExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { viewportSharedTexture } from 'three/tsl';

// Replace the material with a transparent NodeMaterial
model.material = new THREE.NodeMaterial();
model.material.colorNode = viewportSharedTexture().rgb.oneMinus();
model.material.transparent = true;
```

## Lighting

## Lights

In Three.js WebGPU and TSL, lighting is fully node-based. Scene lights (such as `DirectionalLight`, `PointLight`, `SpotLight`, `HemisphereLight`, `AmbientLight`, and `RectAreaLight`) are automatically converted into analytic light node graphs that evaluate direct and indirect lighting terms during shader compilation.

The lighting pipeline is orchestrated through two core components:
- **`LightsNode`**: Collects scene lights and calculates the total outgoing diffuse (`totalDiffuse`) and specular (`totalSpecular`) illumination.
- **`LightingContextNode`**: Provides runtime lighting context (`reflectedLight` with `directDiffuse`, `directSpecular`, `indirectDiffuse`, `indirectSpecular`) to the active `LightingModel` (Standard, Physical, Phong, Lambert, Toon).

You can decouple an individual material from global scene lights by assigning a custom `lights( [ ... ] )` node to `material.lightsNode`.

<code name="tslLightingSystem" default="true">TSL Lighting System</code>

::: api lights( lights? ) : LightsNode - Creates a lighting node that manages a specific set of lights and their shadow evaluations.
- **lights**: `Array<Light>` - (Optional) Array of Three.js light instances to include in the lighting group. Defaults to `[]`.
:::

::: api material.lightsNode : LightsNode - Property on NodeMaterial to override or isolate the lights illuminating the material. :::

::: api lightingContext( lightsNode, lightingModel? ) : LightingContextNode - Wraps lighting execution within a custom lights node and optional lighting model.
- **lightsNode**: `LightsNode` - The target lights node to evaluate.
- **lightingModel**: `LightingModel` - (Optional) Custom lighting model (e.g. Lambert, Phong, Standard, Physical, Toon). Defaults to `null`.
:::

```tsl tslLightingSystem
import 'scenes/shaderball';
import * as THREE from 'three';
import { lights, color } from 'three/tsl';

// 1. Create distinct scene lights
const keyLight = new THREE.PointLight( 0x00d4ff, 80, 10 );
const rimLight = new THREE.PointLight( 0xff0066, 120, 10 );

scene.add( keyLight );
scene.add( rimLight );

// 2. Isolate lighting on the model using a custom lights node
model.material.lightsNode = lights( [ keyLight, rimLight ] );

model.material.colorNode = color( 0xffffff );
model.material.roughness = 0.2;
model.material.metalness = 0.6;

// 3. Animate orbiting lights in world space
export function update() {

	const t = performance.now() * 0.0015;

	keyLight.position.set( Math.cos( t ) * 3.0, 2.0, Math.sin( t ) * 3.0 );
	rimLight.position.set( Math.cos( t + Math.PI ) * 3.5, 1.5, Math.sin( t + Math.PI ) * 3.5 );

}
```

### Lights API Reference

| API | Type | Description |
| :--- | :--- | :--- |
| `lights( lightsArray )` | Function | Creates a `LightsNode` containing a designated array of lights. |
| `material.lightsNode` | Property | Per-material override for scene light sources. |
| `lightingContext( lightsNode, model )` | Function | Wraps lighting computation within a custom lights node and lighting model. |
| `CustomLight.registerNode( CustomLightNode )` | Static Method | Registers the light node class that `WebGPURenderer` uses to shade a custom light type. |

> AI: `renderer.library.addLight()` and `getLightNodeClass()` are deprecated since r187. Register custom light nodes on the light class instead, e.g. `SunLight.registerNode( SunLightNode )`, where the node class extends `AnalyticLightNode`.

#### Related
- [Light Functions](#light-functions)
- [Shadows](#shadows)
- [Projector Light](#projector-light)
- [Material Inputs](#material-inputs)

## Light Functions

TSL provides specialized accessor functions to query light transforms, matrices, view vectors, and shadow projection coordinates directly in shader graphs.

These functions return uniform nodes that update automatically when light objects move or rotate in the scene.

<code name="lightFunctionsExample" default="true">Light Functions</code>

::: api lightPosition( light ) : vec3 - Returns a uniform node representing the light source's position in world space.
- **light**: `Light` - The light instance to access.
:::

::: api lightTargetPosition( light ) : vec3 - Returns a uniform node for the target position of a directional or spot light in world space.
- **light**: `Light` - The light instance to access.
:::

::: api lightViewPosition( light ) : vec3 - Returns a uniform node representing the light source's position in camera view space.
- **light**: `Light` - The light instance to access.
:::

::: api lightTargetDirection( light ) : vec3 - Returns the normalized target direction vector of the light in camera view space.
- **light**: `Light` - The light instance to access.
:::

::: api lightShadowMatrix( light ) : mat4 - Returns the shadow projection matrix uniform node for the specified light.
- **light**: `Light` - The light source whose shadow matrix to retrieve.
:::

::: api lightProjectionUV( light, position? ) : vec3 - Computes projected UV coordinates from a light's shadow projection matrix for spotlights and projector effects.
- **light**: `Light` - The light source used for projection.
- **position**: `vec3` - (Optional) The world-space position to project. Defaults to `positionWorld`.
:::

```tsl lightFunctionsExample
import 'scenes/empty';
import * as THREE from 'three';
import { Fn, lightProjectionUV, color, time } from 'three/tsl';

// 1. Create a dynamic SpotLight in the empty scene
const spotLight = new THREE.SpotLight( 0xffffff, 80, 20, Math.PI / 4, 0.4 );
spotLight.position.set( 0, 5, 0 );
spotLight.target.position.set( 0, 0, 0 );
spotLight.castShadow = true;

scene.add( spotLight );
scene.add( spotLight.target );

// 2. Assign a procedural projected pattern to spotLight.colorNode using lightProjectionUV()
spotLight.colorNode = Fn( () => {

	const projUV = lightProjectionUV( spotLight );
	const dist = projUV.xy.sub( 0.5 ).length();
	const rings = dist.mul( 30.0 ).sub( time.mul( 3.0 ) ).sin().mul( 0.5 ).add( 0.5 );

	return color( 0x00d4ff ).mix( color( 0xff0066 ), rings );

} );

// 3. Add a central sphere mesh to receive the projected spotlight pattern
const geometry = new THREE.SphereGeometry( 0.8, 64, 64 );
const material = new THREE.MeshStandardNodeMaterial( { roughness: 0.2, metalness: 0.1 } );
const sphere = new THREE.Mesh( geometry, material );
sphere.position.set( 0, 1.2, 0 );
sphere.castShadow = true;
sphere.receiveShadow = true;
scene.add( sphere );
```

#### Related
- [Lights](#lights)
- [Shadows](#shadows)
- [Projector Light](#projector-light)
- [Position](#position)
- [Camera](#camera)

## Shadows

In Three.js WebGPU and TSL, shadows are fully node-based and integrated into the material and lighting evaluation pipeline.

Beyond standard shadow mapping, [Node Material](#node-material) provides dedicated properties to fully customize shadow behavior: `material.castShadowNode` enables colored transmitted shadows, `material.receivedShadowNode` customizes attenuation and tinting on receiving surfaces, while `material.castShadowPositionNode` and `material.receivedShadowPositionNode` allow overriding vertex positions during shadow map generation and sampling.

<code name="castShadowNode" default="true">Cast Shadow Node</code>
<code name="displacedShadowPosition">Displaced Shadow Position</code>

::: api shadow( light, shadow? ) : ShadowNode - Creates a shadow node for directional or spot lights.
- **light**: `Light` - The shadow casting light.
- **shadow**: `LightShadow` - (Optional) The light shadow instance. Defaults to `light.shadow`.
:::

::: api pointShadow( light, shadow? ) : PointShadowNode - Creates an omnidirectional point shadow node.
- **light**: `PointLight` - The shadow casting point light.
- **shadow**: `LightShadow` - (Optional) The point light shadow instance.
:::

`shadowPositionWorld` represents the world-space position evaluated when sampling shadow maps. It defaults to `positionWorld`, but can be overridden per-material via `receivedShadowPositionNode` or inside custom shading contexts (e.g. volumetric raymarching) via `context.shadowPositionWorld`:

::: api shadowPositionWorld : vec3 - Accessor representing the world-space position evaluated during shadow map sampling and shadow passes. :::

Custom shading contexts can also replace the shadow filter of the lights with `context.shadowFilter`, e.g. a single shadow sample per step in volumetric raymarching, where the steps of the ray already smooth the shadow. The function receives the same object as the built-in filters, such as `BasicShadowFilter`, `PCFShadowFilter`, `VSMShadowFilter` and `BasicPointShadowFilter`: `{ depthTexture, shadowCoord, shadow, depthLayer }` for directional and spot lights, and `{ depthTexture, bd3D, dp, distance, shadow }` for point lights.

```tsl castShadowNode
import 'scenes/plane';
import * as THREE from 'three';
import { texture, vec4 } from 'three/tsl';

// 1. Enable transmitted shadow maps on the renderer for colored translucent shadows
renderer.shadowMap.transmitted = true;

// 2. Add key spotlight with shadows
const spotLight = new THREE.SpotLight( 0xffffff, 250, 30, Math.PI / 4, 0.5, 2.0 );
spotLight.position.set( - 3, 6, 3 );
spotLight.target.position.set( 0, 0, 0 );
spotLight.castShadow = true;
spotLight.shadow.mapSize.set( 2048, 2048 );
spotLight.shadow.camera.near = 1;
spotLight.shadow.camera.far = 15;
spotLight.shadow.bias = - 0.001;
scene.add( spotLight );
scene.add( spotLight.target );

// 3. Load color map texture
const colorMap = new THREE.TextureLoader().load( '../examples/textures/colors.png' );
colorMap.wrapS = colorMap.wrapT = THREE.RepeatWrapping;
colorMap.colorSpace = THREE.SRGBColorSpace;

// 4. Configure plane material and enable shadow casting
plane.material = new THREE.MeshStandardNodeMaterial( {
	map: colorMap,
	roughness: 0.0,
	metalness: 0.0,
	side: THREE.DoubleSide,
	transparent: true,
	opacity: .2
} );
plane.castShadow = true;
plane.rotation.x = - Math.PI / 4;

// 5. Cast translucent colored shadow matching the texture
plane.material.castShadowNode = vec4( texture( colorMap ).rgb, 0.8 );

// 6. Mark floor material to recompile and receive shadows from the new light
floor.material.needsUpdate = true;
```

```tsl displacedShadowPosition
import 'scenes/shaderball';
import { Fn, positionLocal, normalLocal, sin, time, color } from 'three/tsl';

// 1. Procedural vertex displacement wave
const displacement = Fn( () => {

	const wave = sin( positionLocal.y.mul( 6.0 ).add( time.mul( 4.0 ) ) ).mul( 0.15 );
	return normalLocal.mul( wave );

} );

// 2. Apply displacement just to shadow map generation
const offset = displacement();

model.material.castShadowPositionNode = positionLocal.add( offset );

model.material.colorNode = color( 0x00ffaa );
model.material.roughness = 0.3;
model.material.metalness = 0.2;
```

## Projector Light

TSL allows you to extend not only materials and post-processing, but also lighting.

`ProjectorLight` is a specialized light source that projects in a rectangular frustum (similar to a slide or video projector) instead of a standard circular cone.

### Extending Lights with `colorNode`

By assigning a TSL function to `light.colorNode`, you can project custom procedural patterns (such as animated water caustics, gobos, or textures) directly into the light beam. TSL automatically calculates the projected coordinates (`projectorUV`) and passes them into your shader function:

```js
const projectorLight = new THREE.ProjectorLight();
projectorLight.colorNode = Fn( ( [ projectorUV ] ) => {

	return projectorUV;

} );
```

In this example, a procedural caustics shader is pre-rendered once per frame using an offscreen `rtt` (Render-to-Texture) node for optimal performance, and then projected across the 3D scene.

<code name="projectorLightExample" default="true">Projector Light Example</code>

```tsl projectorLightExample
import 'scenes/empty';
import * as THREE from 'three';
import { Fn, color, vec3, mat3, float, time, min, length, smoothstep, mx_noise_float, rtt, uv } from 'three/tsl';

// Reference: https://www.shadertoy.com/view/3tlfR7 (adapted from David Hoskins)

const caustics = Fn( ( [ p, t ] ) => {

	const m = mat3(
		- 2.0, - 1.0, 2.0,
		3.0, - 2.0, 1.0,
		1.0, 2.0, 2.0
	);

	const n = mx_noise_float( p );
	const k = vec3( p, t );

	k.assign( k.mul( m ).mul( 0.5 ) );
	const l = length( float( 0.5 ).sub( k.add( n ).fract() ) );

	k.assign( k.mul( m ).mul( 0.4 ) );
	l.assign( min( l, length( float( 0.5 ).sub( k.add( n ).fract() ) ) ) );

	k.assign( k.mul( m ).mul( 0.3 ) );
	l.assign( min( l, length( float( 0.5 ).sub( k.add( n ).fract() ) ) ) );

	return l.pow( 7.0 ).mul( 25.0 );

} );

// 1. In this example, a procedural caustics shader is pre-rendered once per frame using
// an offscreen rtt (Render-to-Texture) node for optimal performance, and then projected across the 3D scene.
const causticMap = rtt( caustics( uv().sub( 0.5 ).mul( 6.0 ), time.mul( 0.4 ) ), 512, 512 );

// 2. Procedural water caustics projection sampling from RTT map
const projectorPattern = Fn( ( [ projectorUV ] ) => {

	const uvCoord = projectorUV.xy;

	// Sample pre-rendered caustic texture
	const caustic = causticMap.sample( uvCoord );

	// Soft rectangular aperture edge mask (vignette)
	const edgeMask = smoothstep( 0.5, 0.42, uvCoord.sub( 0.5 ).abs().x ).mul( smoothstep( 0.5, 0.42, uvCoord.sub( 0.5 ).abs().y ) );

	// Cyan aquatic light palette
	const lightColor = color( 0x5abcd8 ).mul( caustic );

	return lightColor.mul( edgeMask );

} );

// 3. Add sample 3D geometry to catch the projection and cast shadows
const objectMaterial = new THREE.MeshStandardNodeMaterial( { roughness: 0.3, metalness: 0.1, color: 0xffffff } );

const torusKnot = new THREE.Mesh( new THREE.TorusKnotGeometry( 0.7, 0.25, 128, 32 ), objectMaterial );
torusKnot.position.set( 0, 1.2, 0 );
torusKnot.castShadow = true;
torusKnot.receiveShadow = true;
scene.add( torusKnot );

// 4. Create ProjectorLight with custom colorNode and shadows
const projectorLight = new THREE.ProjectorLight( 0xffffff, 500 );
projectorLight.position.set( 3, 5, 3 );
projectorLight.target.position.set( 0, 0.5, 0 );
projectorLight.angle = Math.PI / 5;
projectorLight.penumbra = 0.4;
projectorLight.decay = 1.5;
projectorLight.distance = 0;

// Assign the TSL procedural projection shader
projectorLight.colorNode = projectorPattern;

// Configure projector shadows
projectorLight.castShadow = true;
projectorLight.shadow.mapSize.set( 1024, 1024 );
projectorLight.shadow.camera.near = 0.5;
projectorLight.shadow.camera.far = 15;
projectorLight.shadow.bias = - 0.001;

scene.add( projectorLight );
scene.add( projectorLight.target );
```

## Scene

## Fog

Functions for creating fog effects in the scene. Assign the fog node to `scene.fogNode`.

<code name="volumetricFog" default="true">Volumetric Fog</code>

::: api scene.fogNode : Node - Assign a node to control the scene's fog effect. :::

::: api fog( color, factor ) : FogNode - Creates a fog node with specified color and fog factor.
- **color**: `Node | Color | string` - Color node or value for the fog.
- **factor**: `Node` - Fog factor node determining fog density or falloff (e.g. `rangeFogFactor`, `densityFogFactor`).
:::

::: api rangeFogFactor( near?, far? ) : float - Creates a linear fog factor based on distance from camera.
- **near**: `Node | number` - (Optional) Distance from camera where fog begins. Defaults to camera near plane.
- **far**: `Node | number` - (Optional) Distance from camera where fog reaches maximum density. Defaults to camera far plane.
:::

::: api densityFogFactor( density? ) : float - Creates an exponential squared fog factor for denser fog.
- **density**: `Node | number` - (Optional) Fog density coefficient. Defaults to `0.00025`.
:::

::: api exponentialHeightFogFactor( density?, height? ) : float - Creates an exponential height fog factor below a specified world height.
- **density**: `Node | number` - (Optional) Fog density coefficient. Defaults to `0.00025`.
- **height**: `Node | number` - (Optional) World-space height threshold for exponential falloff. Defaults to `0.0`.
:::

```tsl volumetricFog
import 'scenes/shaderball';
import { fog, positionWorld, cameraPosition, float, color } from 'three/tsl';

// Volumetric Fog Parameters (Beer-Lambert Law)
const groundDensity = float( 1.00 ); // Base ground fog density (m⁻¹)
const heightFalloff = float( 1.25 ); // Exponential height scale
const fogGroundHeight = float( 0.0 ); // Ground height Y
const atmosphericHaze = float( 0.02 ); // Uniform background haze density

// 1. Ray vector from camera to fragment
const ray = positionWorld.sub( cameraPosition );
const rayLength = ray.length();
const dy = ray.y; // Vertical delta (P_y - C_y)

// 2. Camera-level ground fog density: g0 * exp( -heightFalloff * (C_y - fogGroundHeight) )
const cameraHeightOffset = cameraPosition.y.sub( fogGroundHeight );
const cameraDensity = groundDensity.mul( heightFalloff.negate().mul( cameraHeightOffset ).exp() );

// 3. Analytical integration of optical depth along the ray path
const x = dy.mul( heightFalloff );
const safeX = x.abs().lessThan( 0.001 ).select( float( 1.0 ), x );
const expr = float( 1.0 ).sub( x.negate().exp() ).div( safeX );
const integratedHeight = x.abs().lessThan( 0.001 ).select( float( 1.0 ).sub( x.mul( 0.5 ) ), expr );

// Ground fog optical depth + uniform atmospheric haze optical depth
const groundOpticalDepth = cameraDensity.mul( integratedHeight ).mul( rayLength ).max( 0.0 );
const atmosphericOpticalDepth = atmosphericHaze.mul( rayLength );
const totalOpticalDepth = groundOpticalDepth.add( atmosphericOpticalDepth );

// 4. Transmittance & fog factor according to Beer-Lambert Law: F = 1 - exp( -totalOpticalDepth )
const fogFactor = totalOpticalDepth.negate().exp().oneMinus();

const fogColor = color( 0x06b6d4 );
scene.fogNode = fog( fogColor, fogFactor );
scene.backgroundNode = fogColor.mul( 6.7 );

model.material.colorNode = color( 0xffaa00 );
```

## Background

Custom procedural backgrounds and skyboxes assigned directly to `scene.backgroundNode`.

<code name="iblSky" default="true">IBL Atmosphere & Clouds</code>
<code name="auroraSky">3D Aurora & Stars</code>

::: api scene.backgroundNode : Node - Assign a node to control the scene's background color or texture graph. :::

```tsl iblSky
import 'scenes/empty';
import { RepeatWrapping } from 'three';
import { positionWorldDirection, pmremTexture, color, float, vec3, time, smoothstep, mx_noise_float, Fn, rtt, uv } from 'three/tsl';

// 1. Ray Direction Vector & Corrected IBL Sampling Direction
const dir = positionWorldDirection;
const iblDir = vec3( dir.x, dir.y.negate(), dir.z );
const horizonFade = smoothstep( 0.01, 0.2, dir.y );

// 2. Single Completely Blurred PMREM Environment Texture (blur level = 1.0 for smooth ambient sky)
const iblSky = pmremTexture( scene.environment, iblDir, float( 1.0 ) );
const groundColor = iblSky.mul( 0.2 );

// 3. Perspective Sky Ceiling Projection (Perspective Foreshortening)
const skyY = dir.y.clamp( 0.001, 1.0 ).pow( 0.7 ).max( 0.08 );
const perspectivePos = vec3( dir.x.div( skyY ), float( 1.0 ), dir.z.div( skyY ) );

// 4. Volumetric FBM Cloud Noise RTT
const rttScale = float( 0.02 );

const noise = Fn( ( [ coord ] ) => {

	const p = vec3( coord.x, float( 1.0 ), coord.y ).div( rttScale );
	const wind = vec3( time.mul( 0.1 ), 0.0, time.mul( 0.015 ) );
	const animatedP = p.mul( 0.3 ).add( wind );

	const n1 = mx_noise_float( animatedP ).mul( 0.5 ).add( 0.5 ).mul( 0.50 );
	const n2 = mx_noise_float( animatedP.mul( 2.0 ) ).mul( 0.5 ).add( 0.5 ).mul( 0.25 );
	const n3 = mx_noise_float( animatedP.mul( 4.0 ) ).mul( 0.5 ).add( 0.5 ).mul( 0.125 );
	const n4 = mx_noise_float( animatedP.mul( 8.0 ) ).mul( 0.5 ).add( 0.5 ).mul( 0.0625 );

	return n1.add( n2 ).add( n3 ).add( n4 );

} );

const cloudNoiseRTT = rtt( noise( uv() ), 512, 512, { wrapS: RepeatWrapping, wrapT: RepeatWrapping } );

const cloudNoise = ( uv ) => cloudNoiseRTT.sample( uv.xz.mul( rttScale ).add( 0.5 ) ).x;
// const cloudNoise = ( uv ) => noise( uv.xz.mul( rttScale ) ).x;

// Smooth anti-aliased cloud density
const fbmVal = cloudNoise( perspectivePos );
const cloudDensity = smoothstep( 0.25, 0.55, fbmVal ).mul( horizonFade ).clamp( 0.0, 1.0 );

// 5. Cloud Normal Gradient & Color Derived 100% from iblSky
const fbmDx = cloudNoise( perspectivePos.add( vec3( 0.05, 0.0, 0.0 ) ) );
const fbmDz = cloudNoise( perspectivePos.add( vec3( 0.0, 0.0, 0.05 ) ) );
const rawNormal = vec3( fbmVal.sub( fbmDx ), float( 0.35 ), fbmVal.sub( fbmDz ) ).normalize();

// Cloud Lit & Shadow colors derived directly from iblSky (NO second pmremTexture call!)
const cloudLitColor = iblSky.mul( 1.5 ).add( color( 0xffffff ).mul( 0.35 ) );
const cloudShadowColor = iblSky.mul( 0.45 );

// In TSL method chaining: t.mix( a, b ) interpolates from a to b by factor t
const lightFactor = rawNormal.y.clamp( 0.0, 1.0 ).pow( 0.5 );
const cloudColor = lightFactor.mix( cloudShadowColor, cloudLitColor );

// 6. Smooth Horizon Transition & Composite into scene.backgroundNode
const cloudAlpha = cloudDensity.mul( 0.85 );
const finalSky = cloudAlpha.mix( iblSky, cloudColor );

const horizonBlend = smoothstep( - 0.15, 0.15, dir.y );
const finalBackground = horizonBlend.mix( groundColor, finalSky );

// Assign to scene.backgroundNode
scene.backgroundNode = finalBackground;

// Adjust camera angle and floor visibility for a better view of the sky and clouds
camera.position.set( 4, 1, 4 );
```

```tsl auroraSky
import 'scenes/empty';
import { positionWorldDirection, color, float, time, smoothstep } from 'three/tsl';

// 1. Continuous 3D Direction Vector
const dir = positionWorldDirection;

// 2. 3D Celestial Twinkling Stars Field (using 3D spatial hashing, NO wrap seams)
const starGrid = dir.mul( 30.0 );
const starId = starGrid.floor();
const starUv = starGrid.fract().sub( 0.5 );

// Pseudo-random 3D star hash & twinkling animation
const starHash = starId.x.mul( 12.9898 ).add( starId.y.mul( 78.233 ) ).add( starId.z.mul( 37.719 ) ).sin().mul( 43758.5453 ).fract();
const twinkleSpeed = starHash.mul( 6.0 ).add( 2.0 );
const twinklePhase = starHash.mul( 62.8 );
const twinkle = time.mul( twinkleSpeed ).add( twinklePhase ).sin().mul( 0.5 ).add( 0.5 );

// Smooth horizon fade for stars
const starFade = smoothstep( 0.0, 0.2, dir.y );
const isStar = starHash.greaterThan( 0.85 ).and( dir.y.greaterThan( 0.05 ) );

// Sharp 4-Pointed Star Flare Sparkle (Pontuda & Bounded without distortion)
const starDist = starUv.length();
const absUv = starUv.abs();
const sparkArm = float( 0.0015 ).div( absUv.x.mul( absUv.y ).add( 0.0015 ) );
const starSpark = sparkArm.mul( smoothstep( 0.35, 0.0, starDist ) ).clamp( 0.0, 4.0 );

const stars = isStar.select( starSpark.mul( twinkle ).mul( starFade ), float( 0.0 ) );

// 3. 3D Organic Volumetric Aurora Waves
const w1 = dir.x.mul( 2.5 ).add( time.mul( 0.4 ) ).sin().mul( 0.15 );
const w2 = dir.z.mul( 5.0 ).sub( time.mul( 0.7 ) ).cos().mul( 0.08 );
const totalWave = w1.add( w2 );

const auroraPos = dir.y.sub( 0.2 ).add( totalWave );
const auroraMask = smoothstep( 0.0, 0.12, auroraPos ).mul( smoothstep( 0.55, 0.2, auroraPos ) );

const colorShift = dir.x.mul( 1.5 ).add( time.mul( 0.3 ) ).sin().mul( 0.5 ).add( 0.5 );
const greenCyan = colorShift.mix( color( 0x059669 ), color( 0x06b6d4 ) );
const violetPink = colorShift.mix( color( 0xa855f7 ), color( 0xec4899 ) );

const auroraColor = auroraPos.mix( greenCyan, violetPink );
const aurora = auroraColor.mul( auroraMask ).mul( 1.2 );

// 4. Smooth 3D Deep Space Skybox Gradient (100% continuous from Zenith to Nadir)
const spaceBg = dir.y.mul( 0.5 ).add( 0.5 ).clamp( 0.0, 1.0 ).pow( 0.6 ).mix( color( 0x03020c ), color( 0x0d0722 ) );

// Assign to scene.backgroundNode
scene.backgroundNode = spaceBg.add( color( 0xffffff ).mul( stars ) ).add( aurora );

// Adjust camera angle for a better view of the sky and clouds
camera.position.set( 4, .1, 6 );
```

## Render Pipeline

## Pass

In TSL, **`pass( scene, camera, options )`** creates a `PassNode` that renders a scene from a given camera into an internal render target and returns its output as a TSL texture/expression.

This is the cornerstone of post-processing pipelines and compositing in WebGPU: it allows entire scenes to be rendered, manipulated with TSL math or effects (like blur, color grading, tone mapping, edge detection, vignette), and chained together using `RenderPipeline`.

<code name="postProcessing" default="true">Post-processing</code>

::: api pass( scene, camera, options? ) : PassNode - Creates a render pass node for a scene and camera.
- **scene**: `Scene` - The scene to render.
- **camera**: `Camera` - The camera to render from.
- **options**: `Object` - (Optional) Options for the internal render target (e.g. `minFilter`, `magFilter`, `type`, `depthBuffer`, `samples`).
:::

::: api depthPass( scene, camera, options? ) : PassNode - Creates a dedicated depth pass node that renders the depth buffer of the scene. :::

::: api pass.getTextureNode( name? ) : TextureNode - Returns the texture node for the primary output or named MRT attachment. :::

::: api pass.getDepthNode() : Node - Returns the non-linear depth node from the pass's depth buffer. :::

::: api pass.getLinearDepthNode() : Node - Returns the linear depth (normalized 0 to 1) from the pass's depth buffer. :::

::: api pass.getViewZNode() : Node - Returns the view-space Z depth node from the pass's depth buffer. :::

::: api pass.setResolutionScale( scale ) - Sets a multiplier for the pass resolution relative to the renderer size (e.g. `0.5` for half resolution). :::

```js
import { pass, screenUV, vec2 } from 'three/tsl';

// 1. Create a scene render pass
const scenePass = pass( scene, camera );

// 2. Manipulate the render pass output using TSL operations (e.g., Vignette effect)
const vignette = screenUV.distance( vec2( 0.5 ) ).mul( 1.5 ).oneMinus().clamp();
const finalOutput = scenePass.rgb.mul( vignette );

// 3. Assign the composited pass to the render pipeline
renderPipeline.outputNode = finalOutput;
```

```tsl postProcessing
import 'scenes/shaderball';
import { pass, screenUV, vec2 } from 'three/tsl';

// 1. Create a scene render pass
const scenePass = pass( scene, camera );

// 2. Create a smooth circular vignette effect
const distFromCenter = screenUV.distance( vec2( 0.5 ) );
const vignette = distFromCenter.mul( 1.4 ).oneMinus().clamp();

// 3. Apply color grading and vignette to the scene pass output
const postProcess = scenePass.rgb.mul( vignette );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = postProcess;
```

## MRT

**MRT** (Multiple Render Targets) allows a single render pass to output to multiple render target textures simultaneously from a single fragment shader execution.

This is essential for deferred rendering pipelines, G-Buffer generation, and advanced screen-space post-processing effects (such as SSAO, SSR, SSGI, Motion Blur, Bloom, and selective masks) without rendering the scene geometry multiple times.

<code name="splitView" default="true">Color, Normals and Positions</code>

::: api mrt( outputNodes ) : MRTNode - Creates a Multiple Render Target (MRT) node mapping named targets to node expressions.
- **outputNodes**: `Object<string, Node>` - Dictionary mapping output attachment names (e.g., `output`, `normal`, `position`, `mask`) to their corresponding node expressions.
:::

::: api pass.setMRT( mrtNode ) - Configures a render pass to output to Multiple Render Targets. :::

::: api pass.getTextureNode( name ) : TextureNode - Retrieves the texture node corresponding to a named MRT output attachment from the pass. :::

### Material-Level MRT

::: api material.mrtNode - Assigns a custom MRT node directly to a material to override or append specific output attachments. :::

In addition to setting MRT on the render pass, individual materials can define their own `material.mrtNode` to output custom data (such as selective bloom masks, object IDs, or custom depth) into separate attachments:

```js
// This material outputs a custom glow mask into the 'mask' attachment
glowMaterial.mrtNode = mrt( {
	mask: output
} );
```

### Motion Vectors

Temporal effects such as TRAA, motion blur, SSR and SSGI reproject the previous frame with motion vectors written to an MRT attachment:

::: api velocity : vec2 - The screen-space motion of the fragment since the previous frame, the difference between the current and previous position in NDC space (`xy`, Y up). Skinned, morphed, instanced and batched meshes are supported. :::

::: api velocityViewZ : float - The change of the view-space depth of the fragment since the previous frame. It depends on the uniforms of `velocity`, so both must be used in the same material. :::

```js
import { pass, mrt, output, normalView, velocity, velocityViewZ, vec3 } from 'three/tsl';

const scenePass = pass( scene, camera );

scenePass.setMRT( mrt( {
	output,
	normal: normalView,
	velocity: vec3( velocity, velocityViewZ )
} ) );
```

```tsl splitView
import 'scenes/shaderball';
import { pass, mrt, output, normalWorld, positionWorld, screenUV, step, mix } from 'three/tsl';

// 1. Create a scene render pass
const scenePass = pass( scene, camera );

// 2. Configure the pass to output Color, World Normals, and World Positions simultaneously via MRT
scenePass.setMRT( mrt( {
	output: output,
	normal: normalWorld,
	position: positionWorld
} ) );

// 3. Retrieve individual MRT texture attachments
const colorTexture = scenePass.getTextureNode( 'output' );
const normalTexture = scenePass.getTextureNode( 'normal' );
const positionTexture = scenePass.getTextureNode( 'position' );

// 4. Display split-screen (Left: Color / Center: World Normals / Right: World Positions)
let splitScreen = colorTexture;
splitScreen = mix( splitScreen, normalTexture, step( 0.333, screenUV.x ) );
splitScreen = mix( splitScreen, positionTexture, step( 0.666, screenUV.x ) );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = splitScreen;
```

## Post-Processing

TSL provides a suite of modular post-processing nodes to create screen-space effects, image processing passes, and anti-aliasing techniques in WebGPU.

Effects are encapsulated into reusable nodes from `three/addons/tsl/display/` that process render pass outputs `pass( scene, camera )` and can be seamlessly combined and assigned to `renderPipeline.outputNode`.

<code name="bloomExample" default="true">Bloom</code>
<code name="gaussianBlurExample">Gaussian Blur</code>
<code name="dofExample">Depth of Field</code>
<code name="filmExample">Film Grain</code>
<code name="dotScreenExample">Dot Screen</code>
<code name="rgbShiftExample">RGB Shift</code>
<code name="sobelExample">Sobel Edge Detection</code>
<code name="afterImageExample">After Image</code>
<code name="radialBlurExample">Radial Blur</code>

::: api bloom( node, strength?, radius?, threshold? ) : BloomNode - Creates a bloom glow effect extracting high-luminance areas.
- **node**: `Node` - Input texture or pass node.
- **strength**: `number` - (Optional) Strength / intensity multiplier of the bloom. Defaults to `1`.
- **radius**: `number` - (Optional) Bloom blur radius. Defaults to `0`.
- **threshold**: `number` - (Optional) Luminance threshold limit below which pixels do not glow. Defaults to `0`.
:::

::: api gaussianBlur( node, directionNode?, sigma?, options? ) : GaussianBlurNode - Applies a two-pass separable Gaussian blur filter.
- **node**: `Node` - Input texture or pass node.
- **directionNode**: `Node | vec2 | number` - (Optional) Direction vector or radius scale. Defaults to `null`.
- **sigma**: `number` - (Optional) Standard deviation kernel radius. Defaults to `4`.
- **options**: `Object` - (Optional) Configuration options (`premultipliedAlpha`, `resolutionScale`).
:::

::: api radialBlur( node, options? ) : Node - Applies a radial blur centered on the screen.
- **node**: `Node` - Input texture or pass node.
- **options**: `Object` - (Optional) Blur options (e.g. `center`, `samples`, `factor`).
:::

::: api hashBlur( node, blurAmount?, options? ) : Node - Applies a randomized stochastic hash blur to the input.
- **node**: `Node` - Input texture or pass node.
- **blurAmount**: `Node | number` - (Optional) Intensity of the blur. Defaults to `0.1`.
- **options**: `Object` - (Optional) Additional options.
:::

::: api bilateralBlur( node, options? ) : BilateralBlurNode - Applies an edge-preserving bilateral filter.
- **node**: `Node` - Input texture or pass node.
- **options**: `Object` - (Optional) Filter radius, spatial sigma, and range sigma.
:::

::: api boxBlur( node, options? ) : Node - Applies a fast box blur filter.
- **node**: `Node` - Input texture or pass node.
- **options**: `Object` - (Optional) Box blur options.
:::

::: api lensflare( node, params? ) : LensflareNode - Generates bloom-based anamorphic streaks and lens flares.
- **node**: `Node` - Input bloom or emissive texture.
- **params**: `Object` - (Optional) Lensflare parameters.
:::

::: api lensDirt( node, dirtTextureNode, intensity? ) : Node - Reveals a lens dirt texture wherever the scene is bright. The input is typically a blurred luminance of the scene, such as a bloom pass; a wider blur reveals the dirt over a larger area. Import from `three/addons/tsl/display/lensDirt.js`.
- **node**: `Node` - Blurred scene luminance, e.g. the result of `bloom()`.
- **dirtTextureNode**: `TextureNode` - The lens dirt texture.
- **intensity**: `float` - (Optional) Intensity of the lens dirt. Defaults to `1`.
:::

::: api dof( node, viewZNode, focusDistance?, focalLength?, bokehScale? ) : DepthOfFieldNode - Creates a realistic bokeh Depth of Field lens blur.
- **node**: `Node` - Input color texture or pass node.
- **viewZNode**: `Node` - View-space Z depth buffer node (e.g. `pass.getViewZNode()`).
- **focusDistance**: `Node | number` - (Optional) Distance to the focal plane in world units. Defaults to `1`.
- **focalLength**: `Node | number` - (Optional) Lens focal depth range. Defaults to `1`.
- **bokehScale**: `Node | number` - (Optional) Bokeh blur disc size. Defaults to `1`.
:::

::: api chromaticAberration( node, strength?, center?, scale? ) : ChromaticAberrationNode - Simulates optical lens dispersion by offsetting color channels radially.
- **node**: `Node` - Input texture or pass node.
- **strength**: `Node | number` - (Optional) Chromatic separation strength. Defaults to `1.0`.
- **center**: `Node | vec2` - (Optional) Center coordinate of dispersion. Defaults to screen center `(0.5, 0.5)`.
- **scale**: `Node | number` - (Optional) Distortion scale factor. Defaults to `1.1`.
:::

::: api film( node, intensity?, uvNode? ) : FilmNode - Adds cinematic film grain noise.
- **node**: `Node` - Input color node or pass.
- **intensity**: `Node | number` - (Optional) Grain noise intensity factor. Defaults to `null` (full strength).
- **uvNode**: `Node` - (Optional) Custom or animated UV coordinates node. Defaults to screen `uv()`.
:::

::: api dotScreen( node, angle?, scale? ) : Node - Generates a halftone dot raster printing pattern.
- **node**: `Node` - Input color node.
- **angle**: `Node | number` - (Optional) Grid rotation angle in radians. Defaults to `1.57`.
- **scale**: `Node | number` - (Optional) Dot grid frequency. Defaults to `1.0`.
:::

::: api rgbShift( node, amount?, angle? ) : Node - Offsets red and blue channels along a directional vector.
- **node**: `Node` - Input color node.
- **amount**: `Node | number` - (Optional) Channel offset distance. Defaults to `0.005`.
- **angle**: `Node | number` - (Optional) Offset angle in radians. Defaults to `0.0`.
:::

::: api sobel( node ) : Node - Applies a 3x3 Sobel operator for gradient edge detection.
- **node**: `Node` - Input color or depth node (typically after tone mapping). Returns `vec3` grayscale edges.
:::

::: api sharpen( node, sharpness?, denoise? ) : SharpenNode - Enhances edge contrast and image sharpness.
- **node**: `Node` - Input texture or pass node.
- **sharpness**: `Node | number` - (Optional) Sharpness strength. Defaults to `0.5`.
- **denoise**: `Node | number` - (Optional) Denoising threshold to avoid amplifying noise. Defaults to `0.0`.
:::

::: api afterImage( node, damp? ) : AfterImageNode - Blends previous frames to produce persistent motion blur trails.
- **node**: `Node` - Input texture or pass node.
- **damp**: `Node | number` - (Optional) Trail persistence factor between 0 (no trail) and 1 (infinite trail). Defaults to `0.96`.
:::

::: api lut3D( node, lut, size?, intensity? ) : Node - Color grades the image using a 3D Color Lookup Table.
- **node**: `Node` - Input color node.
- **lut**: `Data3DTexture | Texture` - 3D LUT texture.
- **size**: `number` - (Optional) LUT resolution cube size (e.g. `64`). Defaults to `64`.
- **intensity**: `Node | number` - (Optional) Blend intensity. Defaults to `1.0`.
:::

::: api pixelationPass( scene, camera, pixelSize, normalEdgeStrength?, depthEdgeStrength? ) : PixelationPassNode - Renders a stylized pixelated pass with geometric edge outlines.
- **scene**: `Scene` - Scene to render.
- **camera**: `Camera` - Active camera.
- **pixelSize**: `number` - Pixelation block size.
- **normalEdgeStrength**: `number` - (Optional) Outline strength from normal buffer. Defaults to `0.3`.
- **depthEdgeStrength**: `number` - (Optional) Outline strength from depth buffer. Defaults to `0.4`.
:::

::: api transition( nodeA, nodeB, mixTextureNode, mixRatio, threshold?, useTexture? ) : Node - Transitions between two passes using a gradient wipe texture.
- **nodeA**: `Node` - Initial scene pass node.
- **nodeB**: `Node` - Destination scene pass node.
- **mixTextureNode**: `TextureNode` - Wipe / dissolve pattern texture.
- **mixRatio**: `Node | number` - Progress ratio (0 to 1).
- **threshold**: `Node | number` - (Optional) Edge softness threshold. Defaults to `0.1`.
- **useTexture**: `boolean` - (Optional) Whether to sample texture values. Defaults to `true`.
:::

::: api fxaa( node ) : FXAANode - Computes Fast Approximate Anti-Aliasing (FXAA) in sRGB display space.
- **node**: `Node` - Input sRGB color node (apply `renderOutput()` before FXAA).
:::

::: api smaa( node ) : SMAANode - Applies Subpixel Morphological Anti-Aliasing (SMAA) with subpixel pattern reconstruction.
- **node**: `Node` - Input linear scene pass node.
- **options**: `Object` - (Optional) Additional options.
:::

::: api reprojectedBeauty( beautyPass, prePass ) : ReprojectedBeautyNode - Reprojects the beauty of the previous frame into the current one, so screen-space effects such as SSR or SSGI can trace it before the beauty of the current frame is rendered. RGB holds the color, alpha the history support. Import from `three/addons/tsl/display/ReprojectedBeautyNode.js`.
- **beautyPass**: `PassNode` - The beauty pass, rendered after the effect.
- **prePass**: `PassNode` - The pre-pass providing the depth and a `velocity` output with `vec3( velocity, velocityViewZ )`.
:::

::: api safeHalfFloat( color ) : vec4 - Sanitizes a color so it is safe for half float render targets, e.g. the history of temporal effects. NaN and negative values become `0`, values above the half float range, including infinity, become `65504`.
- **color**: `vec4` - The color to sanitize.
:::

```tsl bloomExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

// 1. Create a scene render pass
const scenePass = pass( scene, camera );

// 2. Apply Bloom effect to the scene pass and scale intensity
const bloomPass = bloom( scenePass ).mul( .2 );

// 3. Composite the bloom glow over the scene pass
// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = scenePass.add( bloomPass );
```

```tsl gaussianBlurExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Apply a two-pass Gaussian blur filter
const blurredPass = gaussianBlur( scenePass, 3 );

// 3. Assign blurred output to render pipeline
// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = blurredPass;
```

```tsl dofExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );
const colorTexture = scenePass.getTextureNode();
const viewZTexture = scenePass.getViewZNode();

// 2. Apply Depth of Field bokeh blur focused on the central model
const focusDistance = 4.5;
const focalLength = 1.2;
const bokehScale = 2.5;

const dofPass = dof( colorTexture, viewZTexture, focusDistance, focalLength, bokehScale );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = dofPass;
```

```tsl filmExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { film } from 'three/addons/tsl/display/FilmNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Apply cinematic film grain noise
const filmPass = film( scenePass );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = filmPass;
```

```tsl dotScreenExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { dotScreen } from 'three/addons/tsl/display/DotScreenNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Apply halftone dot raster screen effect
const dotPass = dotScreen( scenePass, 1.57, 0.35 );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = dotPass;
```

```tsl rgbShiftExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { rgbShift } from 'three/addons/tsl/display/RGBShiftNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Apply horizontal RGB channel displacement
const shiftedPass = rgbShift( scenePass, 0.006, 0.0 );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = shiftedPass;
```

```tsl sobelExample
import 'scenes/shaderball';
import { pass, renderOutput } from 'three/tsl';
import { sobel } from 'three/addons/tsl/display/SobelOperatorNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Convert to display space before extracting edges
const outputPass = renderOutput( scenePass );

// 3. Extract edges using Sobel gradient operator
const edgePass = sobel( outputPass );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = edgePass;
```

```tsl afterImageExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { afterImage } from 'three/addons/tsl/display/AfterImageNode.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Retain previous frames to produce an afterimage motion trail
const trailPass = afterImage( scenePass, 0.94 );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = trailPass;
```

```tsl radialBlurExample
import 'scenes/shaderball';
import { pass } from 'three/tsl';
import { radialBlur } from 'three/addons/tsl/display/radialBlur.js';

// 1. Render scene pass
const scenePass = pass( scene, camera );

// 2. Apply radial zoom blur expanding from screen center
const blurredPass = radialBlur( scenePass );

// const renderPipeline = new THREE.RenderPipeline();
renderPipeline.outputNode = blurredPass;
```

## Output Color Transform

By default, **`RenderPipeline`** automatically applies tone mapping and color space transformation to `renderPipeline.outputNode` as the final step before presenting pixels to the screen framebuffer `outputColorTransform = true`.

However, in advanced post-processing setups, applying color transformation at the very end can be too late. Certain screen-space effects—such as **FXAA** (Fast Approximate Anti-Aliasing) or stylization filters—expect **sRGB** (display-referred) input rather than linear HDR values.

For such scenarios, set **`renderPipeline.outputColorTransform = false`** and use **`renderOutput()`** to explicitly apply tone mapping and color space conversion at the exact desired position in your effect chain.

### Automatic vs. Manual Color Transformation

| Output Color Transform | Description |
| :--- | :--- |
| `true` (Default) | `RenderPipeline` automatically wraps the final `outputNode` with `renderOutput( outputNode, toneMapping, outputColorSpace )` at the end of the pipeline. Ideal for standard rendering pipelines and linear-space post-processing effects (such as Bloom, Depth of Field, or Motion Blur). |
| `false` (Manual) | Disables automatic end-of-pipeline conversion. You must manually insert `renderOutput()` in the effect chain before any passes that require sRGB input (such as FXAA). |

<code name="outputColorTransform" default="true">Output Color Transform</code>

::: api renderPipeline.outputColorTransform : boolean - Controls whether default tone mapping and color space transformation are automatically applied to the pipeline's output node. Defaults to `true`. :::

::: api renderOutput( colorNode, toneMapping?, outputColorSpace?, dithering? ) : RenderOutputNode - Applies tone mapping, color space transformation and dithering to a color node.
- **colorNode**: `Node` - The color or pass node to transform.
- **toneMapping**: `number` - (Optional) Tone mapping technique to apply. Defaults to the renderer's active tone mapping.
- **outputColorSpace**: `string` - (Optional) Target color space. Defaults to the renderer's active output color space (typically `SRGBColorSpace`).
- **dithering**: `boolean` - (Optional) Whether to apply dithering. Defaults to the renderer's `dithering` setting.
:::

::: api renderer.dithering : boolean - Adds a small amount of screen-space noise to the final output to remove the appearance of banding in smooth gradients. Defaults to `false`. :::

::: api dither( color ) : vec4 - Applies the dithering of the output to a color: noise in the range of ±0.5/255, to be used on the final color right before it is written to an 8-bit target.
- **color**: `vec4` - The input color.
:::

```js
import { pass, renderOutput } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

// 1. Disable automatic output color transform at the end of the pipeline
renderPipeline.outputColorTransform = false;

// 2. Render the scene pass
const scenePass = pass( scene, camera );

// 3. Manually convert from linear HDR to output color space (sRGB) with tone mapping
const outputPass = renderOutput( scenePass );

// 4. Compute FXAA in sRGB color space
const fxaaPass = fxaa( outputPass );

// 5. Assign to the pipeline output
renderPipeline.outputNode = fxaaPass;
```

```tsl outputColorTransform
import 'scenes/shaderball';
import { pass, renderOutput } from 'three/tsl';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';

// 1. Disable default automatic output color transformation
renderPipeline.outputColorTransform = false;

// 2. Create the 3D scene pass
const scenePass = pass( scene, camera );

// 3. Manually apply tone mapping and color space transformation (Linear -> sRGB)
const outputPass = renderOutput( scenePass );

// 4. Apply FXAA after color transformation (FXAA requires sRGB input)
const fxaaPass = fxaa( outputPass );

// 5. Output the anti-aliased image
renderPipeline.outputNode = fxaaPass;
```

## Utilities

## RTT

**RTT** (Render-to-Texture) allows any TSL node expression or fragment graph to be rendered into an offscreen texture using an internal `RenderTarget` and full-screen `QuadMesh`.

The resulting `RTTNode` extends `TextureNode`, enabling the baked output to be sampled across materials, passed into multi-tap image filters (e.g. blurs, blooms, Sobel filters), downscaled for performance, or cached for static procedural generation.

<code name="proceduralTexture" default="true">Procedural Texture</code>

### Functions

::: api rtt( node, width?, height?, options? ) : RTTNode - Renders a TSL node into an internal render target texture.
- **node**: `Node` - The TSL node expression to render into a texture.
- **width**: `int` - (Optional) Fixed width in pixels. If `null`, the render target automatically resizes with the renderer. Defaults to `null`.
- **height**: `int` - (Optional) Fixed height in pixels. If `null`, the render target automatically resizes with the renderer. Defaults to `null`.
- **options**: `Object` - (Optional) Configuration options for the internal render target.
- **options.type**: `number` - (Optional) Texture data type (e.g. `HalfFloatType`, `UnsignedByteType`). Defaults to `HalfFloatType`.
- **options.autoUpdate**: `boolean` - (Optional) Whether the texture should automatically update on each render. Defaults to `true`.
- **options.resolutionScale**: `float` - (Optional) Resolution scaling factor relative to the drawing buffer size. Defaults to `1`.
- **options.wrapS**: `number` - (Optional) Horizontal wrapping mode (e.g. `RepeatWrapping`, `ClampToEdgeWrapping`).
- **options.wrapT**: `number` - (Optional) Vertical wrapping mode.
- **options.minFilter**: `number` - (Optional) Texture minification filter.
- **options.magFilter**: `number` - (Optional) Texture magnification filter.
- **options.generateMipmaps**: `boolean` - (Optional) Whether to generate mipmaps for the texture.
- **options.depthBuffer**: `boolean` - (Optional) Whether to allocate a depth buffer. Defaults to `true`.
:::

::: api convertToTexture( node, width?, height?, options? ) : TextureNode | RTTNode - Ensures a node is converted to a sampleable texture node.
- **node**: `Node` - The node to convert. If already a `TextureNode`, it is returned directly; if a `PassNode`, its texture node is extracted; otherwise, an `rtt()` node is created.
- **width**: `int` - (Optional) Fixed width in pixels. Defaults to `null`.
- **height**: `int` - (Optional) Fixed height in pixels. Defaults to `null`.
- **options**: `Object` - (Optional) Configuration options forwarded to `rtt()`.
:::

### Why RTT?

Evaluating heavy procedural math or noise functions directly inside a surface fragment shader means the GPU recalculates the entire equation for every single pixel on screen. **RTT turns any node graph into a reusable GPU texture**, unlocking significant rendering and performance advantages:

- **Compute Caching**: Complex procedural formulas, fractal noise, or math patterns are evaluated **once** onto a 2D texture, converting millions of per-pixel GPU calculations into lightweight texture lookups.

- **Multi-Tap Image Processing**: Spatial effects—such as **Gaussian Blur**, **Bloom**, **Sobel edge detection**, and screen distortions—require sampling neighboring texels at offset UVs. RTT allows any node expression to be sampled with discrete convolution kernels.

- **Static & On-Demand Baking**: Setting `autoUpdate = false` allows procedural textures to be rendered once at startup, yielding zero ongoing per-frame shader evaluation overhead.

- **Resolution Decoupling**: Costly effects and intermediate passes can be rendered at fractional resolutions (via `setResolutionScale( 0.5 )` or fixed dimensions) to significantly reduce GPU memory bandwidth and fill-rate demands.

```tsl proceduralTexture
import 'scenes/shaderball';
import * as THREE from 'three';
import { rtt, uv, time, color, sin, cos, checker } from 'three/tsl';

// 1. Create an animated procedural pattern node
const scaledUV = uv().mul( 10.0 );
const wave = sin( scaledUV.x.add( time.mul( 2.0 ) ) ).mul( cos( scaledUV.y.add( time.mul( 1.5 ) ) ) );
const pattern = checker( scaledUV ).mix( color( 0x0a192f ), color( 0x00ffcc ) ).add( wave.mul( 0.25 ) );

// 2. Render the procedural node to an offscreen texture (RTT)
const proceduralRTT = rtt( pattern, 512, 512, {
	wrapS: THREE.RepeatWrapping,
	wrapT: THREE.RepeatWrapping
} );

// 3. Sample the baked RTT texture across the model's material
model.material.colorNode = proceduralRTT.sample( uv().mul( 2.0 ) );
model.material.roughnessNode = proceduralRTT.r.mul( 0.6 ).add( 0.2 );
model.material.metalness = 0.8;
```

## Timer

Timer nodes allow accessing the elapsed time and the delta time of the current frame in seconds. These nodes are useful for driving procedural animations, physics simulations in compute shaders, and dynamic visual effects.

<code name="timeExample" default="true">Time</code>

::: api time : float - Represents the elapsed time in seconds. :::

::: api deltaTime : float - Represents the delta time in seconds. :::

By default, the renderer starts a new frame on each tick of its animation loop, which updates `time`, `deltaTime` and the nodes with frame events. To render offline at a fixed frame rate or render multiple subframes per animation frame, disable `frameAutoUpdate` and update the frame manually:

::: api renderer.frameAutoUpdate : boolean - Whether the renderer starts a new frame automatically in its animation loop. Defaults to `true`. :::

::: api renderer.updateFrame( deltaTime? ) : void - Finishes the current frame and starts a new one. Call it once per frame when `frameAutoUpdate` is `false`.
- **deltaTime**: `number` - (Optional) The delta time in seconds. Defaults to the elapsed time since the last frame update.
:::

```js
// Render a video at a fixed rate of 30 frames per second
renderer.frameAutoUpdate = false;

for ( let i = 0; i < frameCount; i ++ ) {

	renderer.updateFrame( 1 / 30 );
	renderer.render( scene, camera );

}
```

```tsl timeExample
import 'scenes/shaderball';
import { positionLocal, time, color } from 'three/tsl';

// Continuous pulsing wave driven by elapsed time
const wave = positionLocal.y.mul( 4.0 ).add( time.mul( 2.0 ) ).sin().mul( 0.5 ).add( 0.5 );

// Interpolate colors based on wave intensity
const baseColor = color( 0x050c1a );
const glowColor = color( 0x00f0ff );

model.material.colorNode = wave.mix( baseColor, glowColor );
model.material.roughness = 0.25;
model.material.metalness = 0.75;
```

## Oscillator

The oscillator functions generate periodic waveforms in the range `[0, 1]` based on a timer node (which defaults to `time`). They are useful for creating cycles, fading transitions, flashing effects, and driving procedural math animations.

<code name="oscillatorExample" default="true">Oscilloscope Waves</code>

::: api oscSine( timer? ) : float - Generates a sine wave oscillation based on a timer (defaults to `time`). :::

::: api oscSquare( timer? ) : float - Generates a square wave oscillation based on a timer (defaults to `time`). :::

::: api oscTriangle( timer? ) : float - Generates a triangle wave oscillation based on a timer (defaults to `time`). :::

::: api oscSawtooth( timer? ) : float - Generates a sawtooth wave oscillation based on a timer (defaults to `time`). :::

```tsl oscillatorExample
import 'scenes/empty';
import { screenUV, color, float, time, smoothstep, min, max, oscSine, oscSquare, oscTriangle, oscSawtooth } from 'three/tsl';

const x = screenUV.x;
const y = screenUV.y;
const speed = time.mul( 0.5 );

// Helper function to draw a continuous wave line in its track
const drawWave = ( waveFunc, offset ) => {

	// Sample the wave at x - dx and x + dx to connect vertical jumps
	const dx = float( 0.0015 );
	const tLeft = x.sub( dx ).mul( 8.0 ).sub( speed );
	const tRight = x.add( dx ).mul( 8.0 ).sub( speed );

	const valLeft = waveFunc( tLeft );
	const valRight = waveFunc( tRight );

	const valMin = min( valLeft, valRight );
	const valMax = max( valLeft, valRight );

	// Scale wave range [0, 1] to track height (0.16) and apply vertical offset
	const targetMin = valMin.mul( 0.16 ).add( offset ).sub( 0.003 );
	const targetMax = valMax.mul( 0.16 ).add( offset ).add( 0.003 );

	// Draw a smooth line between targetMin and targetMax
	const d1 = y.sub( targetMin );
	const d2 = targetMax.sub( y );

	return smoothstep( 0.0, 0.002, d1 ).mul( smoothstep( 0.0, 0.002, d2 ) );

};

// 1. Color-code each wave in its respective vertical track (each 0.25 high)
const color0 = color( 0x00ffcc ).mul( drawWave( oscSine, 0.045 ) ); // Track 0: Sine (bottom)
const color1 = color( 0xffaa00 ).mul( drawWave( oscSquare, 0.295 ) ); // Track 1: Square
const color2 = color( 0xff00bb ).mul( drawWave( oscTriangle, 0.545 ) ); // Track 2: Triangle
const color3 = color( 0x00aaff ).mul( drawWave( oscSawtooth, 0.795 ) ); // Track 3: Sawtooth (top)

// Combine wave colors
const wavesColor = color0.add( color1 ).add( color2 ).add( color3 );

// Dark screen background
const bg = color( 0x050508 );

// Assign oscilloscope to renderPipeline
renderPipeline.outputNode = bg.add( wavesColor );
```

## Rotate

Rotation functions allow you to rotate 2D coordinates or 3D positions/vectors. This is essential for spinning instances in particle systems, rotating UV coordinates for animated textures, or orienting meshes.

<code name="teapotEmitter" default="true">Teapot Emitter</code>

::: api rotate( position, rotation, order? ) : Node - Applies a rotation to the given position or vector node.
- **position**: `vec2 | vec3` - The 2D or 3D vector to rotate.
- **rotation**: `float | vec3` - For 2D positions, a single float angle (in radians). For 3D positions, a Euler rotation vector containing rotation angles for the X, Y, and Z axes.
- **order**: `string` - (Optional) The Euler rotation order (e.g. `'XYZ'`, `'YZX'`, `'ZXY'`, `'XZY'`, `'YXZ'`, `'ZYX'`). Only used for 3D rotation. Defaults to `'XYZ'`.
:::

::: api .rotate( rotation, order? ) : Node - Method chaining helper to rotate the current position or vector node.
- **rotation**: `float | vec3` - Rotation angle in radians for 2D positions, or Euler rotation angles for 3D positions.
- **order**: `string` - (Optional) The Euler rotation order. Only used for 3D rotation. Defaults to `'XYZ'`.
:::

```tsl teapotEmitter
import 'scenes/empty';
import * as THREE from 'three';
import { TeapotGeometry } from 'three/addons/geometries/TeapotGeometry.js';
import { time, color, vec3, vec4, mix, range, rotate, positionLocal, normalLocal } from 'three/tsl';

// Instantiate the instanced mesh geometry and material
const geometry = new TeapotGeometry( 0.25, 8 );
const material = new THREE.MeshStandardNodeMaterial();
material.roughness = 0.1;
material.metalness = 0.95;

const count = 300;

// Setup randomized properties per instance
const rand = range( vec4( 0.0, 0.4, 0.0, 0.0 ), vec4( 1.0, 0.9, 1.0, 1.0 ) );
const offset = rand.x;
const speed = rand.y;

// Lifetime tracking
const life = time.mul( speed ).add( offset ).fract();

// Fountain mechanics: teapots spout upwards and fall back down (parabolic arc)
const Y = life.mul( 6.0 ).sub( life.pow( 2.0 ).mul( 6.0 ) );
const horizontalSpread = life.mul( 3.0 );
const angle = offset.mul( Math.PI * 2.0 );
const X = angle.cos().mul( horizontalSpread );
const Z = angle.sin().mul( horizontalSpread );
const instancePosition = vec3( X, Y, Z );

// 3D rotation angles over time for each instance
const rotX = offset.mul( 10.0 ).add( time.mul( 1.8 ) );
const rotY = offset.mul( 20.0 ).add( time.mul( 2.5 ) );
const rotZ = offset.mul( 30.0 ).add( time.mul( 1.2 ) );
const instanceRotation = vec3( rotX, rotY, rotZ );

// Apply local rotation to positions and normals so shading remains correct
const rotatedPosition = rotate( positionLocal, instanceRotation );
const rotatedNormal = rotate( normalLocal, instanceRotation );

// Translate the rotated local vertices to the instanced fountain positions
material.positionNode = rotatedPosition.add( instancePosition );
material.normalNode = rotatedNormal;

// Shifting rainbow colors over instance index
material.colorNode = mix( color( 0x00aaff ), color( 0xff00bb ), offset );

const instancedMesh = new THREE.Mesh( geometry, material );
instancedMesh.count = count;
instancedMesh.castShadow = true;
instancedMesh.receiveShadow = true;
instancedMesh.frustumCulled = false;
scene.add( instancedMesh );

// Add a SpotLight to illuminate the teapot fountain and cast shadows
const spotLight = new THREE.SpotLight( 0xffffff, 1000.0, 25.0 );
spotLight.angle = Math.PI / 3.0;
spotLight.penumbra = 0.8;
spotLight.position.set( - 4, 5, 4 );
spotLight.castShadow = true;
scene.add( spotLight );

// Set camera perspective further back to capture the whole area and shadows
camera.position.set( 0, 3.0, 8.0 );
```

## UV

TSL provides dedicated utility functions for transforming 2D UV texture coordinates, such as rotating around pivot centers and applying spherical lens distortion.

<code name="uvExample" default="true">UV Manipulation</code>

::: api rotateUV( uv, rotation, center? ) : vec2 - Rotates the given UV coordinates around a specified 2D center point.
- **uv**: `vec2` - The UV coordinates to rotate.
- **rotation**: `float` - The rotation angle defined in radians.
- **center**: `vec2` - (Optional) The pivot center of rotation. Defaults to `vec2( 0.5, 0.5 )`.
:::

::: api spherizeUV( uv, strength, center? ) : vec2 - Applies a spherical warping (fisheye / lens bulge) effect to the given UV coordinates.
- **uv**: `vec2` - The UV coordinates.
- **strength**: `float` - The strength and direction of the spherical warping effect.
- **center**: `vec2` - (Optional) The center point of the spherical distortion. Defaults to `vec2( 0.5, 0.5 )`.
:::

### Replace Default UV

`replaceDefaultUV()` creates a context that intercepts and overrides default UV coordinates for all textures within a material or node sub-graph.

<code name="replaceDefaultUVExample">Replace Default UV</code>

::: api replaceDefaultUV( callback, node? ) : ContextNode - Replaces the default UV coordinates used in texture lookups across a material or sub-graph.
- **callback**: `Function(Node): Node<vec2> | Node<vec2>` - A callback receiving the texture node and returning the new UV coordinates, or a replacement UV node directly.
- **node**: `Node` - (Optional) Target node to which the context will be applied. Defaults to `null`.
:::

### Example

```js
import { rotateUV, replaceDefaultUV, materialColor, uv, time, vec2 } from 'three/tsl';

// 1. Assign standard texture map
material.map = myTexture;

// 2. Override default UV coordinates for materialColor
material.colorNode = replaceDefaultUV( rotateUV( uv(), time, vec2( 0.5 ) ), materialColor );
```

```tsl replaceDefaultUVExample
import 'scenes/plane';
import * as THREE from 'three';
import { uv, time, rotateUV, replaceDefaultUV, materialColor, vec2 } from 'three/tsl';

// Load texture map
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// 1. Assign texture map to the plane material
plane.material.map = map;

// 2. Continuous rotation angle
const angle = time.mul( 0.5 );

// 3. Override default UVs for materialColor
plane.material.colorNode = replaceDefaultUV( rotateUV( uv().mul( 2.0 ), angle, vec2( 0.5 ) ), materialColor );
```

```tsl uvExample
import 'scenes/plane';
import * as THREE from 'three';
import { uv, time, texture, rotateUV, spherizeUV, vec2 } from 'three/tsl';

// Load texture map
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// 1. Continuous rotation angle in radians
const angle = time.mul( 0.5 );

// 2. Dynamic pulsating spherical warp strength
const strength = time.mul( 2.0 ).sin().mul( 1.2 );

// 3. Rotate UV coordinates and apply spherical lens distortion
const transformedUV = spherizeUV( rotateUV( uv().mul( 2.0 ), angle, vec2( 0.5 ) ), strength, vec2( 0.5 ) );

// 4. Sample texture on the plane material
plane.material.colorNode = texture( map, transformedUV );
```

## Random

TSL provides utilities for generating pseudo-random values. These are useful for procedural generation, noise, and randomized instanced attributes (e.g., varying speed, size, or color across thousands of particle instances).

<code name="rangeExample" default="true">Instanced Range</code>
<code name="hashExample">Hash Grid</code>
<code name="fireParticles">Realistic Bonfire</code>

::: api range( min, max ) : Node - Generates a range `attribute` of values between min and max. Attribute randomization is useful when you want to randomize values between instances and not between pixels.
- **min**: `Node | number | Vector2 | Vector3 | Vector4 | Color` - The minimum value.
- **max**: `Node | number | Vector2 | Vector3 | Vector4 | Color` - The maximum value.
:::

::: api hash( seed ) : float - Generates a hash value in the range `[ 0, 1 ]` from the given seed.
- **seed**: `Node | float | int | uint` - The input value to generate the hash from.
:::

```tsl rangeExample
import 'scenes/empty';
import * as THREE from 'three';
import { time, color, vec3, range, positionLocal } from 'three/tsl';

// Instantiate 100 spheres using a standard Mesh with .count
const geometry = new THREE.SphereGeometry( 0.15, 16, 16 );
const material = new THREE.MeshStandardNodeMaterial();

const count = 100;

// Randomize positions along the X and Z axes per instance
const randomPosition = range( vec3( - 2.5, 0.0, - 2.5 ), vec3( 2.5, 0.0, 2.5 ) );

// Randomize animation speed and maximum bounce height per instance
const randomSpeed = range( 1.5, 4.0 );
const randomHeight = range( 0.5, 1.8 );

// Animate vertical position dynamically using the instance-specific speed and height (adding 0.15 radius offset to stay above floor)
const posY = time.mul( randomSpeed ).sin().add( 1.0 ).mul( randomHeight ).add( 0.15 );

// Apply position transformation
material.positionNode = positionLocal.add( randomPosition ).add( vec3( 0.0, posY, 0.0 ) );

// Randomize material colors between bright blue and pink per instance
const randomColor = range( color( 0x00aaff ), color( 0xff00bb ) );
material.colorNode = randomColor;

const instancedMesh = new THREE.Mesh( geometry, material );
instancedMesh.count = count;
instancedMesh.frustumCulled = false;
scene.add( instancedMesh );

// Add a light to illuminate the spheres
const dirLight = new THREE.DirectionalLight( 0xffffff, 2.0 );
dirLight.position.set( 5, 10, 5 );
scene.add( dirLight );

camera.position.set( 0, 4.0, 6.0 );
```

```tsl hashExample
import 'scenes/empty';
import { screenUV, floor, hash } from 'three/tsl';

// Divide the screen coordinates into a 16x16 grid of cells
const gridCoords = floor( screenUV.mul( 16.0 ) );

// Hash each cell's 2D coordinate to generate a pseudo-random value [0, 1] per cell
const randomVal = hash( gridCoords );

// Output the random value as a grayscale color
renderPipeline.outputNode = randomVal;
```

```tsl fireParticles
import 'scenes/empty';
import * as THREE from 'three';
import { range, time, uv, color, float, vec3, mix, smoothstep, mx_noise_float, vec4, spherizeUV, vec2, hash, instanceIndex } from 'three/tsl';
import { curlNoise } from 'three/addons/tsl/math/curlNoise.js';

// Particle count parameters grouped at the top of the code
const fireCount = 400;
const smokeCount = 700;
const sparkCount = 300;

// Global simulation speed multiplier constant
const simSpeed = 0.9;
const speedTime = time.mul( simSpeed );

// Fire Particle Emitter (Flame Core)
// Slower fire speed range
const fireRand = range( vec4( 0.0, 0.22, 0.0, 0.0 ), vec4( 1.0, 0.7, 1.0, 1.0 ) );
const fireOffset = fireRand.x;
const fireSpeed = fireRand.y;

// Map Z and W components of range() to a circular disk base of radius 0.35
const fireRadiusBase = fireRand.z.mul( 0.35 );
const fireAngleBase = fireRand.w.mul( Math.PI * 2.0 );
const fireBaseX = fireAngleBase.cos().mul( fireRadiusBase );
const fireBaseZ = fireAngleBase.sin().mul( fireRadiusBase );

const fireScale = range( 0.22, 0.42 );
const fireLife = speedTime.mul( fireSpeed ).add( fireOffset ).fract();

// Calculate fire position: starts narrow at base, then expands/funnels outwards as it rises and dissipates (upward cone)
const fireSpread = fireLife.mix( float( 0.5 ), float( 1.7 ), fireLife ); // starts narrow, expands outwards widely
const fireCurrentAngle = fireOffset.mul( Math.PI * 2.0 ).add( fireLife.mul( 1.5 ) );

// Add randomized dispersion offsets that grow with life to scatter particles as they rise
const fireScatterX = hash( instanceIndex.add( 11.0 ) ).sub( 0.5 ).mul( 0.8 ).mul( fireLife.pow( 1.5 ) );
const fireScatterZ = hash( instanceIndex.add( 22.0 ) ).sub( 0.5 ).mul( 0.8 ).mul( fireLife.pow( 1.5 ) );

const fireX = fireBaseX.mul( fireSpread ).add( fireScatterX ).add( fireCurrentAngle.cos().mul( 0.08 ).mul( fireLife ) );
const fireZ = fireBaseZ.mul( fireSpread ).add( fireScatterZ ).add( fireCurrentAngle.sin().mul( 0.08 ).mul( fireLife ) );
const fireY = range( 1.0, 1.5 ).mul( fireLife ); // lower upward rising height
const firePos = vec3( fireX, fireY, fireZ );

// Perturb UV coordinates with 3D noise for organic, fluid-like shapes
const fireNoiseInput = vec3( uv().x.mul( 2.5 ), uv().y.mul( 2.5 ).sub( fireLife.mul( 2.0 ) ), fireOffset.mul( 10.0 ) );
const fireNoiseOffset = mx_noise_float( fireNoiseInput ).mul( 0.15 );
const fireDist = uv().sub( 0.5 ).add( fireNoiseOffset ).length();
const fireShape = smoothstep( 0.5, 0.0, fireDist );
const firePuff = fireShape.clamp();

// Fire material setup using SpriteNodeMaterial
const fireMaterial = new THREE.SpriteNodeMaterial();
fireMaterial.positionNode = firePos;

// Grow quickly from the base, fade out slowly at the top
const fireScaleEnvelope = smoothstep( float( 0.0 ), float( 0.1 ), fireLife ).mul( fireLife.oneMinus().pow( 0.5 ) );
fireMaterial.scaleNode = fireScale.mul( fireScaleEnvelope );

fireMaterial.colorNode = mix( color( 0xffaa00 ), color( 0xff3b00 ), fireLife ); // gold to hot red-orange
fireMaterial.opacityNode = firePuff.mul( fireLife.oneMinus().pow( 4.0 ) ).mul( .5 ); // smoother fade out
fireMaterial.transparent = true;
fireMaterial.depthWrite = false;
fireMaterial.blending = THREE.AdditiveBlending;

const fireParticles = new THREE.Sprite( fireMaterial );
fireParticles.count = fireCount;
fireParticles.renderOrder = 2;
fireParticles.frustumCulled = false;
scene.add( fireParticles );

// Smoke Particle Emitter (Rising Ash)
// Slower smoke speed range
const smokeRand = range( vec4( 0.0, 0.12, 0.0, 0.0 ), vec4( 1.0, 0.26, 1.0, 1.0 ) );
const smokeOffset = smokeRand.x;
const smokeSpeed = smokeRand.y;

// Map Z and W to match the circular base area
const smokeRadiusBase = smokeRand.z.mul( 0.35 );
const smokeAngleBase = smokeRand.w.mul( Math.PI * 2.0 );
const smokeBaseX = smokeAngleBase.cos().mul( smokeRadiusBase );
const smokeBaseZ = smokeAngleBase.sin().mul( smokeRadiusBase );

const smokeScale = range( 0.35, 0.8 );
const smokeLife = speedTime.mul( smokeSpeed ).add( smokeOffset ).fract();

// Calculate smoke position: rises twisting upward, dispersing/expanding outwards as it rises
const smokeCurrentAngle = smokeOffset.mul( Math.PI * 2.0 );
const smokeSpread = smokeLife.mix( float( 0.4 ), float( 2.8 ), smokeLife ); // wider upward expansion

// Add randomized dispersion offsets that grow with life to scatter particles as they rise
const smokeScatterX = hash( instanceIndex.add( 33.0 ) ).sub( 0.5 ).mul( 1.5 ).mul( smokeLife.pow( 1.5 ) );
const smokeScatterZ = hash( instanceIndex.add( 44.0 ) ).sub( 0.5 ).mul( 1.5 ).mul( smokeLife.pow( 1.5 ) );

const smokeX = smokeBaseX.mul( smokeSpread ).add( smokeScatterX ).add( smokeCurrentAngle.cos().mul( 0.3 ).mul( smokeSpread ) );
const smokeZ = smokeBaseZ.mul( smokeSpread ).add( smokeScatterZ ).add( smokeCurrentAngle.sin().mul( 0.3 ).mul( smokeSpread ) );
const smokeY = mix( range( 0.0, 0.1 ), range( 2.4, 4.8 ), smokeLife ); // starts right at the floor level
const smokePos = vec3( smokeX, smokeY, smokeZ );

// Deform smoke shape with 3D noise for wispy, textured smoke clouds (perturbed UV method)
const smokeUv = spherizeUV( uv(), 4.0 ).mul( 0.95 ).add( 0.025 );
const smokeNoiseInput = vec3( smokeUv.x.mul( 3.0 ), smokeUv.y.mul( 3.0 ).sub( smokeLife.mul( 1.8 ) ), smokeOffset.mul( 20.0 ) );
const smokeNoiseOffset = mx_noise_float( smokeNoiseInput ).mul( 0.18 );
const smokeDist = smokeUv.sub( 0.5 ).add( smokeNoiseOffset ).length();
const smokeShape = smoothstep( 0.5, 0.15, smokeDist );
const smokePuff = smokeShape.clamp();

const smokeMaterial = new THREE.SpriteNodeMaterial();
smokeMaterial.positionNode = smokePos;

// Smoke starts large and expands to 1.85x as it rises
const smokeScaleEnvelope = smokeLife.mix( float( 0.85 ), float( 1.85 ), smokeLife ).mul( smokeLife.oneMinus().pow( 0.5 ) );
smokeMaterial.scaleNode = smokeScale.mul( smokeScaleEnvelope );

// Volumetric Light Simulation with Falloff over distance/lifetime:
// - As the particle rises (higher smokeLife), the orange fire light strength fades to 0
const fireLightStrength = smoothstep( float( 0.8 ), float( 0.0 ), smokeLife );
const lightFromFlame = smoothstep( 1.0, 0.0, uv().y ).mul( fireLightStrength );
const lightFromAmbient = uv().y;
const smokeBaseColor = mix( color( 0x111111 ), color( 0xff5500 ).mul( 0.45 ), lightFromFlame );
const smokeLitColor = mix( smokeBaseColor, color( 0x2c3540 ).mul( 0.3 ), lightFromAmbient );

smokeMaterial.colorNode = smokeLitColor;

// Smoke starts gently with a fade-in at the bottom
const smokeFadeIn = smoothstep( float( 0.0 ), float( 0.25 ), smokeLife );
smokeMaterial.opacityNode = smokePuff.mul( smokeLife.oneMinus() ).mul( 0.32 ).mul( smokeFadeIn ); // semi-transparent
smokeMaterial.transparent = true;
smokeMaterial.depthWrite = false;
smokeMaterial.blending = THREE.NormalBlending;

const smokeParticles = new THREE.Sprite( smokeMaterial );
smokeParticles.count = smokeCount;
smokeParticles.renderOrder = 1;
smokeParticles.frustumCulled = false;
scene.add( smokeParticles );

// Spark Particle Emitter (Tiny Embers)
// Extra slow spark range (speed: 0.1 to 0.22, heightY: 0.6 to 1.2 spawning)
const sparkRand = range( vec4( 0.0, 0.10, 0.0, 0.0 ), vec4( 1.0, 0.22, 1.0, 1.0 ) );
const sparkOffset = sparkRand.x;
const sparkSpeed = sparkRand.y;

// Map Z and W components to a wider circular base of radius 0.65 to disperse them
const sparkRadiusBase = sparkRand.z.mul( 0.65 );
const sparkAngleBase = sparkRand.w.mul( Math.PI * 2.0 );
const sparkBaseX = sparkAngleBase.cos().mul( sparkRadiusBase );
const sparkBaseZ = sparkAngleBase.sin().mul( sparkRadiusBase );

const sparkScale = range( 0.01, 0.06 );
const sparkLife = speedTime.mul( sparkSpeed ).add( sparkOffset ).fract();

// Spark starts right at ground level (together with the fire) and rises to a higher altitude
const sparkY = mix( range( 0.0, 0.2 ), range( 2.2, 3.8 ), sparkLife );

// Sparks spawn in a narrower circle at the base and spread out significantly as they rise
const sparkSpread = sparkLife.mix( float( 0.35 ), float( 2.5 ), sparkLife );
const sparkBasePos = vec3( sparkBaseX.mul( sparkSpread ), sparkY, sparkBaseZ.mul( sparkSpread ) );

// Add static random dispersion offsets that grow with life to scatter sparks as they rise
const sparkScatterX = hash( instanceIndex.add( 88.0 ) ).sub( 0.5 ).mul( 1.5 ).mul( sparkLife.pow( 1.2 ) );
const sparkScatterZ = hash( instanceIndex.add( 99.0 ) ).sub( 0.5 ).mul( 1.5 ).mul( sparkLife.pow( 1.2 ) );

// Apply curlNoise displacement dynamically over time for fluid-like vortex sway (stronger multiplier for dispersion)
const sparkNoiseCoord = vec3(
	sparkOffset.mul( 5.0 ),
	sparkLife.mul( 0.6 ), // slow vertical progression along noise field
	speedTime.mul( 0.15 ) // slow field animation
);
const sparkNoiseOffset = curlNoise( sparkNoiseCoord ).mul( 0.35 ).mul( sparkLife.pow( 1.0 ) );
const sparkPos = sparkBasePos.add( vec3( sparkScatterX, float( 0.0 ), sparkScatterZ ) ).add( sparkNoiseOffset );

// pointed sparks: stretch UVs horizontally to compress spark into thin vertically elongated dashes
const sparkUv = uv().sub( vec2( 0.5, 0.5 ) ).mul( vec2( 3.5, 1.0 ) ).add( vec2( 0.5, 0.5 ) );

// High-fidelity circular glow using stretched UVs: yields sharp vertical needle streaks
const sparkDist = sparkUv.sub( 0.5 ).length();
const sparkGlow = sparkDist.mul( 2.0 ).oneMinus().clamp().pow( 3.0 );

// Varied intensities based on instance index to simulate different temperatures
const sparkIntensity = hash( instanceIndex.add( 77.0 ) ).mul( 5.0 ).add( 2.0 ); // 2.0 to 7.0

const sparkMaterial = new THREE.SpriteNodeMaterial();
sparkMaterial.positionNode = sparkPos;
sparkMaterial.scaleNode = sparkScale.mul( sparkLife.oneMinus().pow( 0.5 ) ); // shrink slowly
sparkMaterial.colorNode = color( 0xffaa00 ).mul( sparkIntensity ); // glowing gold with varied brightness

// Sparks fade in smoothly at the start of their lifetime
const sparkFadeIn = smoothstep( float( 0.0 ), float( 0.6 ), sparkLife );
sparkMaterial.opacityNode = sparkGlow.mul( sparkLife.oneMinus() ).mul( sparkFadeIn );
sparkMaterial.transparent = true;
sparkMaterial.depthWrite = false;
sparkMaterial.blending = THREE.AdditiveBlending;

const sparkParticles = new THREE.Sprite( sparkMaterial );
sparkParticles.count = sparkCount;
sparkParticles.renderOrder = 3;
sparkParticles.frustumCulled = false;
scene.add( sparkParticles );

// Point Light (Flickering Fire Glow)
const fireLight = new THREE.PointLight();
fireLight.distance = 6.0;
fireLight.position.set( 0, 0.8, 0 );

// Flicker intensity calculated purely via TSL using noise over time (ranges between 10.0 and 14.0)
const lightFlicker = mx_noise_float( vec3( speedTime.mul( 15.0 ), float( 0.0 ), float( 0.0 ) ) ).add( 1.0 ).mul( 0.5 );
const lightIntensity = mix( float( 10.0 ), float( 14.0 ), lightFlicker );

fireLight.colorNode = color( 0xff5500 ).mul( lightIntensity );
scene.add( fireLight );

// Adjust camera angle for a better view
camera.position.set( - 4, 0.4, - 1 );
```

## Remap

Remapping functions are used to convert values from an input range to a custom output range. This is incredibly useful for normalizing arbitrary data ranges (e.g. noise values, coordinates, or angles) into suitable inputs for color mixing, opacity envelopes, or procedural sizing factors.

<code name="remapExample" default="true">Remap Visualizer</code>

::: api remap( node, inLow, inHigh, outLow?, outHigh? ) : Node - Remaps a value from one range to another.
- **node**: `Node` - The input value to remap.
- **inLow**: `Node | float` - The lower bound of the input range.
- **inHigh**: `Node | float` - The upper bound of the input range.
- **outLow**: `Node | float` - The lower bound of the target output range. Defaults to `float( 0 )`.
- **outHigh**: `Node | float` - The upper bound of the target output range. Defaults to `float( 1 )`.
:::

::: api remapClamp( node, inLow, inHigh, outLow?, outHigh? ) : Node - Remaps a value from one range to another, with clamping.
- **node**: `Node` - The input value to remap.
- **inLow**: `Node | float` - The lower bound of the input range.
- **inHigh**: `Node | float` - The upper bound of the input range.
- **outLow**: `Node | float` - The lower bound of the target output range. Defaults to `float( 0 )`.
- **outHigh**: `Node | float` - The upper bound of the target output range. Defaults to `float( 1 )`.
:::

```tsl remapExample
import 'scenes/empty';
import { screenUV, color, float, mix, smoothstep, remap, remapClamp } from 'three/tsl';

// This example compares remapping methods across three horizontal bands:
// - Top: Original gradient (x coordinate from 0.0 to 1.0).
// - Middle: Unclamped remap. The gradient naturally extrapolates outside the input range.
// - Bottom: Clamped remap. The gradient cleanly clamps at the input boundaries.

// Define the remapping input range boundaries [0.2, 0.8]
const inLow = float( 0.2 );
const inHigh = float( 0.8 );

// Base gradient colors matching the theme: dark grey to accent blue
const colorStart = color( 0x222222 );
const colorEnd = color( 0x00aaff );

// Track 1: Original gradient (top 1/3)
const valOriginal = screenUV.x;
const colorOriginal = mix( colorStart, colorEnd, valOriginal );

// Track 2: Unclamped remap (middle 1/3)
const valRemap = remap( screenUV.x, inLow, inHigh, float( 0.0 ), float( 1.0 ) );
// Underflow and overflow naturally extrapolate outside [0.0, 1.0] range
const colorRemap = mix( colorStart, colorEnd, valRemap );

// Track 3: Clamped remap (bottom 1/3)
const valRemapClamp = remapClamp( screenUV.x, inLow, inHigh, float( 0.0 ), float( 1.0 ) );
// Underflow is clamped to 0.0 (colorStart), and overflow is clamped to 1.0 (colorEnd)
const colorRemapClamp = mix( colorStart, colorEnd, valRemapClamp );

// Segment the screen vertically into the three tracks (Original on top, Clamped at the bottom)
// Due to screen Y-coordinate mapping, Y < 0.33 is the top track, and Y >= 0.66 is the bottom track
const screenColor = screenUV.y.lessThan( 0.33 ).select(
	colorOriginal,
	screenUV.y.lessThan( 0.66 ).select( colorRemap, colorRemapClamp )
);

// Draw black horizontal dividers between the tracks
const divider1 = smoothstep( 0.0, 0.004, screenUV.y.sub( 0.33 ).abs() ).oneMinus();
const divider2 = smoothstep( 0.0, 0.004, screenUV.y.sub( 0.66 ).abs() ).oneMinus();
const dividers = divider1.add( divider2 );

// Composite dividers on top of the tracks
const finalColor = mix( screenColor, color( 0x000000 ), dividers );

renderPipeline.outputNode = finalColor;
```

## Packing

Packing and unpacking functions compress mathematical vectors, normals, and floating-point values into compact data formats and color spaces.

In modern rendering and deferred pipelines (MRT), packing reduces memory bandwidth and render target attachment count by packing high-dimensional data (such as normals and roughness) into standard 8-bit or 16-bit textures.

<code name="packingMRTExample" default="true">Cel-Shading Outline</code>

### Normal Vector Packing

::: api packNormalToRGB( node ) : vec3 - Packs a normalized 3D direction vector (in `[-1, 1]`) into an RGB color (in `[0, 1]`).
- **node**: `vec3` - The 3D normal or direction vector to pack.
:::

::: api unpackRGBToNormal( node ) : vec3 - Unpacks an RGB color (in `[0, 1]`) back into a normalized 3D direction vector (in `[-1, 1]`).
- **node**: `vec3` - The RGB color to unpack.
:::

::: api unpackNormal( xy ) : vec3 - Reconstructs a full 3D normal vector from 2D XY coordinates by projecting onto a hemisphere.
- **xy**: `vec2` - The X and Y coordinates in the `[-1, 1]` range.
:::

::: api packNormalToOctahedral( normal ) : vec2 - Encodes a nonzero direction as signed octahedral coordinates in `[-1, 1]`. The input does not need to be normalized. Store the result in a signed two-channel format such as RG16F.
- **normal**: `vec3` - The nonzero direction to encode.
:::

::: api unpackOctahedralToNormal( encoded ) : vec3 - Decodes signed octahedral coordinates back into a normalized direction.
- **encoded**: `vec2` - The signed octahedral coordinates in `[-1, 1]`.
:::

### Float & Vector Bit-Packing

::: api packSnorm2x16( value ) : uint - Packs two signed normalized floats into a single 32-bit unsigned integer. :::

::: api unpackSnorm2x16( value ) : vec2 - Unpacks a 32-bit unsigned integer into two signed normalized floats. :::

::: api packUnorm2x16( value ) : uint - Packs two unsigned normalized floats into a single 32-bit unsigned integer. :::

::: api unpackUnorm2x16( value ) : vec2 - Unpacks a 32-bit unsigned integer into two unsigned normalized floats. :::

::: api packHalf2x16( value ) : uint - Packs two 16-bit half-precision floats into a single 32-bit unsigned integer. :::

::: api unpackHalf2x16( value ) : vec2 - Unpacks a 32-bit unsigned integer into two 16-bit half-precision floats. :::

::: api packSnorm4x8( value ) : uint - Packs four signed 8-bit normalized floats into a 32-bit unsigned integer. :::

::: api unpackSnorm4x8( value ) : vec4 - Unpacks a 32-bit unsigned integer into four signed 8-bit normalized floats. :::

::: api packUnorm4x8( value ) : uint - Packs four unsigned 8-bit normalized floats into a 32-bit unsigned integer. :::

::: api unpackUnorm4x8( value ) : vec4 - Unpacks a 32-bit unsigned integer into four unsigned 8-bit normalized floats. :::

```tsl packingMRTExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { pass, mrt, output, normalView, packNormalToRGB, unpackRGBToNormal, screenUV, viewportSize, texture, color, vec2, vec4, float, max, abs, dot } from 'three/tsl';

// 1. Create a render pass that writes packed normals into an MRT G-Buffer
const scenePass = pass( scene, camera );

// Set the normal attachment texture type to 8-bit per channel (UnsignedByteType)
const normalTex = scenePass.getTexture( 'normal' );
normalTex.type = THREE.UnsignedByteType;

scenePass.setMRT( mrt( {
	output: output,
	normal: vec4( packNormalToRGB( normalView ), float( 1.0 ) )
} ) );

// 2. Retrieve the color and normal MRT attachments
const colorTexture = scenePass.getTextureNode( 'output' );
const normalTexture = texture( normalTex );

// 3. Sample the packed normal at the 4 cardinal neighboring pixels (Sobel kernel)
const px = vec2( 1.0 ).div( viewportSize ); // one texel size in UV space

const nC = unpackRGBToNormal( normalTexture.sample( screenUV ).rgb );
const nN = unpackRGBToNormal( normalTexture.sample( screenUV.add( vec2( 0, 1 ).mul( px ) ) ).rgb );
const nS = unpackRGBToNormal( normalTexture.sample( screenUV.add( vec2( 0, - 1 ).mul( px ) ) ).rgb );
const nE = unpackRGBToNormal( normalTexture.sample( screenUV.add( vec2( 1, 0 ).mul( px ) ) ).rgb );
const nW = unpackRGBToNormal( normalTexture.sample( screenUV.add( vec2( - 1, 0 ).mul( px ) ) ).rgb );

// 4. Detect normal discontinuities — large differences between neighbors signal edges
const edgeH = abs( dot( nC, nN ).oneMinus() ).add( abs( dot( nC, nS ).oneMinus() ) );
const edgeV = abs( dot( nC, nE ).oneMinus() ).add( abs( dot( nC, nW ).oneMinus() ) );
const edgeStrength = max( edgeH, edgeV ).clamp( 0.0, 1.0 );

// 5. Threshold the edge strength to create clean contour lines
const outlineThreshold = float( 0.15 );
const isEdge = edgeStrength.step( outlineThreshold ).oneMinus();

// 6. Apply cel-shading quantization to the base color inside the model
const brightness = colorTexture.r.add( colorTexture.g ).add( colorTexture.b ).div( 3.0 );
const celSteps = float( 4.0 );
const quantized = brightness.mul( celSteps ).floor().div( celSteps );
const celColor = colorTexture.mul( quantized.div( brightness.add( 0.001 ) ) );

// 7. Composite: draw black outline over cel-shaded color
const outlineColor = color( 0x000000 );
const finalOutput = celColor.mix( outlineColor, isEdge );

renderPipeline.outputNode = finalOutput;
```

## Debug

Debugging shader graphs involves inspecting intermediate mathematical values, checking variable generation, and analyzing compiled backend shader code (WGSL or GLSL).

TSL provides the built-in `debug()` utility for logging compilation state and isolating node expressions during the build process.

<code name="debugExample" default="true">Debug Node</code>

### Functions

::: api debug( node, callback? ) : DebugNode - Creates a debug node that logs the compiled shader code and highlights the current node expression during shader generation.
- **node**: `Node` - The node or expression to debug.
- **callback**: `Function` - (Optional) Custom callback function with signature `( builder, snippet ) => void`. If omitted, prints formatted shader code with surrounding context to the console.
:::

::: api .debug( callback? ) : DebugNode - Chainable method to attach debugging to any existing node or expression.
- **callback**: `Function` - (Optional) Custom callback function with signature `( builder, snippet ) => void`.
:::

### Code Inspection with `debug()`

When `.debug()` or `debug()` is attached to an expression, TSL intercepts shader generation during the build process:

1. It identifies the active shader stage (`vertex`, `fragment`, or `compute`).
2. It prints the generated shader flow lines up to that node in the console.
3. It clearly demarcates the current node's generated code snippet with `/* ... */ <snippet> /* ... */`.

```js
import { uv, sin, time, color } from 'three/tsl';

// Attach .debug() to inspect the generated code for the wave calculation
const wave = sin( uv().x.mul( 10.0 ).add( time ) ).debug();

material.colorNode = color( 0x00ffcc ).mul( wave );
```

#### Custom Callback

You can pass a custom callback to receive the active `NodeBuilder` instance and the generated snippet string:

```js
const node = uv().x.mul( 2.0 ).debug( ( builder, snippet ) => {

	console.log( `Stage: ${ builder.shaderStage }, Snippet: ${ snippet }` );

} );
```

```tsl debugExample
import 'scenes/shaderball';
import { uv, sin, time, color, float } from 'three/tsl';

// 1. Calculate an animated pulse wave
const wave = sin( uv().x.mul( 12.0 ).add( time.mul( 3.0 ) ) ).mul( 0.5 ).add( 0.5 );

// 2. Debug the wave calculation
// debug() or .debug() outputs the generated shader flow and highlights the node in the console below
const debuggedWave = wave.debug();

// 3. Apply color blending driven by the debugged wave
const colorBase = color( 0x050c1a );
const colorHighlight = color( 0x00f0ff );
const finalColor = colorBase.mix( colorHighlight, debuggedWave );

model.material.colorNode = finalColor;
model.material.roughness = float( 0.2 );
model.material.metalness = float( 0.85 );
```

## Display

## Blend Modes

Functions for blending colors and layers together using standard blend mode algorithms.

<code name="blendModesExample" default="true">Blend Modes Showcase</code>

::: api blendColor( base, blend ) : vec4 - Blends two colors based on their alpha values by replicating normal alpha blending.
- **base**: `vec4` - The base color (non-premultiplied alpha).
- **blend**: `vec4` - The blend color (non-premultiplied alpha).
:::

::: api blendScreen( base, blend ) : vec3 - Lightens the base layer's colors based on the color of the blend layer.
- **base**: `vec3` - The base color.
- **blend**: `vec3` - The blend color. A black `#000000` blend color does not alter the base color.
:::

::: api blendOverlay( base, blend ) : vec3 - Increases contrast of the base layer by combining Multiply and Screen blend modes based on base lightness.
- **base**: `vec3` - The base color.
- **blend**: `vec3` - The blend color.
:::

::: api blendDodge( base, blend ) : vec3 - Significantly increases brightness and contrast of the base layer based on the blend layer.
- **base**: `vec3` - The base color.
- **blend**: `vec3` - The blend color. A black `#000000` blend color does not alter the base color.
:::

::: api blendBurn( base, blend ) : vec3 - Darkens the base layer's colors and increases contrast based on the blend layer.
- **base**: `vec3` - The base color.
- **blend**: `vec3` - The blend color. A white `#ffffff` blend color does not alter the base color.
:::

```tsl blendModesExample
import 'scenes/shaderball';
import { screenUV, normalWorld, vec3, float, sin, step, mix, blendScreen, blendOverlay, blendDodge, blendBurn } from 'three/tsl';

// Set vibrant normal vectors as the material color for the 3D ShaderBall
model.material.colorNode = normalWorld;

// Split screen showing 5 columns side by side on defaultPass:
// 1. Gradient (colorful vertical gradient blend layer)
// 2. Screen (lightens scene with gradient)
// 3. Overlay (enhances contrast)
// 4. Dodge (brightens highlights)
// 5. Burn (darkens shadows)

// Get screen coordinates for panel division
const u = screenUV;

// Base 3D scene render
const base = defaultPass.rgb;

// Import sin for smooth color wave spectrum
// Define a smooth, vibrant multi-color vertical spectrum gradient
const t = u.y.mul( 5.0 );
const r = sin( t ).mul( 0.5 ).add( 0.5 );
const g = sin( t.add( 2.094 ) ).mul( 0.5 ).add( 0.5 );
const b = sin( t.add( 4.188 ) ).mul( 0.5 ).add( 0.5 );
const blendLayer = vec3( r, g, b ).pow( 0.85 ).mul( 1.2 );

// Column 0: Gradient (unblended colorful gradient layer)
const col0 = blendLayer;

// Column 1: Screen (lightens base with gradient)
const col1 = blendScreen( base, blendLayer.mul( 0.6 ) );

// Column 2: Overlay (enhances contrast)
const col2 = blendOverlay( base, blendLayer );

// Column 3: Dodge (brightens highlights)
const col3 = blendDodge( base, blendLayer.mul( 0.6 ) );

// Column 4: Burn (darkens shadows)
const col4 = blendBurn( base, blendLayer );

// Combine 5 vertical columns across screen X (0.0 to 1.0)
let panelColor = col0;
panelColor = mix( panelColor, col1, step( 0.2, u.x ) );
panelColor = mix( panelColor, col2, step( 0.4, u.x ) );
panelColor = mix( panelColor, col3, step( 0.6, u.x ) );
panelColor = mix( panelColor, col4, step( 0.8, u.x ) );

// Sleek dark vertical grid lines between columns
const numColumns = float( 5.0 );
const lineCoord = u.x.mul( numColumns ).fract();
const divider = step( 0.97, lineCoord );
const finalColor = mix( panelColor, vec3( 0.0 ), divider.mul( 0.6 ) );

// Assign the split-screen post-processing result to renderPipeline
renderPipeline.outputNode = finalColor;
```

## Color Adjustments

Functions for adjusting and manipulating colors.

<code name="colorAdjustmentsExample" default="true">Color Adjustments Showcase</code>

::: api grayscale( color, luminanceCoefficients? ) - Computes a grayscale value for the given RGB color based on luminance. Returns `float`.
- **color**: `vec3` - Input RGB color value.
- **luminanceCoefficients**: `vec3` - (Optional) Luminance coefficients node. Defaults to `workingLuminanceCoefficients`.
:::

::: api workingLuminanceCoefficients : vec3 - Luminance coefficients of the current working color space. Evaluated once per build, so it can be used as the default value of a parameter in functions with layout. :::

::: api luminance( color, luminanceCoefficients? ) - Calculates the luminance (perceived brightness) of an RGB color. Returns `float`.
- **color**: `vec3` - Input RGB color value.
- **luminanceCoefficients**: `vec3` - (Optional) Luminance coefficients node. Defaults to current working color space coefficients.
:::

::: api saturation( color, adjustment?, luminanceCoefficients? ) - Adjusts the saturation of an RGB color. Returns `vec3`.
- **color**: `vec3` - Input RGB color value.
- **adjustment**: `float` - (Optional) Conversion factor. Values `< 1` desaturate, values `> 1` super-saturate. Defaults to `float( 1 )`.
- **luminanceCoefficients**: `vec3` - (Optional) Luminance coefficients node. Defaults to `workingLuminanceCoefficients`.
:::

::: api vibrance( color, adjustment? ) - Selectively enhances the intensity of less saturated RGB colors while preserving saturated ones. Returns `vec3`.
- **color**: `vec3` - Input RGB color value.
- **adjustment**: `float` - (Optional) Intensity factor for vibrance effect. Defaults to `float( 0 )`.
:::

::: api hue( color, adjustment? ) - Rotates the hue of an RGB color while preserving its luminance and saturation. Returns `vec3`.
- **color**: `vec3` - Input RGB color value.
- **adjustment**: `float` - (Optional) Hue rotation angle in radians (positive = clockwise, negative = counterclockwise). Defaults to `float( 1 )`.
:::

::: api posterize( source, steps ) - Reduces the number of color levels, creating a poster-like effect. Returns `Node`.
- **source**: `Node` - Input color value.
- **steps**: `Node` - Number of color levels. Lower values produce a more blocky, stylized effect.
:::

::: api cdl( color, slope?, offset?, power?, saturation?, luminanceCoefficients? ) - Compact representation of ASC Color Decision List (CDL) v1.2 color grading information. Returns `vec4`.
- **color**: `vec4` - Input color (typically in a log color space such as LogC, ACEScc, or AgX Log).
- **slope**: `vec3` - (Optional) Slope adjustment multiplier for RGB channels. Defaults to `vec3( 1 )`.
- **offset**: `vec3` - (Optional) Offset adjustment added to RGB channels. Defaults to `vec3( 0 )`.
- **power**: `vec3` - (Optional) Power gamma exponent applied to RGB channels. Defaults to `vec3( 1 )`.
- **saturation**: `float` - (Optional) Overall saturation adjustment factor. Defaults to `float( 1 )`.
- **luminanceCoefficients**: `vec3` - (Optional) Luminance coefficients used for saturation calculation (defaults to Rec. 709).
:::

```tsl colorAdjustmentsExample
import 'scenes/shaderball';
import { screenUV, normalWorld, vec3, float, step, mix, hue, saturation, vibrance, posterize } from 'three/tsl';

// Set vibrant normal vectors as the material color for the 3D ShaderBall
model.material.colorNode = normalWorld;

// Split screen showing 5 color adjustments side by side on defaultPass:
// 1. Original (unadjusted base scene)
// 2. Hue (fixed hue rotation of 1.5 rad)
// 3. Saturation (desaturated to 0)
// 4. Vibrance (fixed 3.0 vibrance boost)
// 5. Posterize (fixed 4 color levels)

// Get screen coordinates for panel division
const u = screenUV;

// Column 0: Original (unadjusted base scene)
const col0 = defaultPass.rgb;

// Column 1: Hue (fixed hue rotation of 1.5 radians)
const col1 = hue( defaultPass, 1.5 );

// Column 2: Saturation (desaturated to 0)
const col2 = saturation( defaultPass, 0.0 );

// Column 3: Vibrance (fixed 3.0 vibrance boost)
const col3 = vibrance( defaultPass, 3.0 );

// Column 4: Posterize (fixed 4 color levels)
const col4 = posterize( defaultPass, 4.0 );

// Combine 5 vertical columns across screen X (0.0 to 1.0)
let panelColor = col0;
panelColor = mix( panelColor, col1, step( 0.2, u.x ) );
panelColor = mix( panelColor, col2, step( 0.4, u.x ) );
panelColor = mix( panelColor, col3, step( 0.6, u.x ) );
panelColor = mix( panelColor, col4, step( 0.8, u.x ) );

// Sleek dark vertical grid lines between columns
const numColumns = float( 5.0 );
const lineCoord = u.x.mul( numColumns ).fract();
const divider = step( 0.97, lineCoord );
const finalColor = mix( panelColor, vec3( 0.0 ), divider.mul( 0.6 ) );

// Assign the split-screen post-processing result to renderPipeline
renderPipeline.outputNode = finalColor;
```

## Material

## Material Inputs

Material input nodes provide reactive GPU access to the input channels and texture maps of the material currently rendering the object.

When referenced in a TSL graph, nodes like `materialColor`, `materialRoughness`, and `materialMetalness` automatically evaluate the inputs assigned to the material, combining base values with texture maps (e.g. `color * map`, `roughness * roughnessMap.g`).

<code name="materialInputsExample" default="true">Material Inputs</code>

### Surface Inputs

::: api materialColor : vec3 - Diffuse color of the material (composed via `color * map`). :::

::: api materialOpacity : float - Opacity of the material (composed via `opacity * alphaMap`). :::

::: api materialEmissive : vec3 - Emissive color (composed via `emissive * emissiveIntensity * emissiveMap`). :::

::: api materialNormal : vec3 - Surface normal direction (evaluated from `normalMap`, `bumpMap`, or `normalView`). :::

::: api materialRoughness : float - Roughness factor (composed via `roughness * roughnessMap.g`). :::

::: api materialMetalness : float - Metalness factor (composed via `metalness * metalnessMap.b`). :::

### Physical & Advanced Inputs

::: api materialSpecular : vec3 - Specular tint color of the material. :::

::: api materialSpecularIntensity : float - Specular intensity factor (composed via `specularIntensity * specularMap.a`). :::

::: api materialReflectivity : float - Surface reflectivity coefficient. :::

::: api materialClearcoat : float - Clearcoat layer intensity (composed via `clearcoat * clearcoatMap.r`). :::

::: api materialClearcoatRoughness : float - Clearcoat roughness factor (composed via `clearcoatRoughness * clearcoatRoughnessMap.r`). :::

::: api materialClearcoatNormal : vec3 - Normal direction of the clearcoat layer. :::

::: api materialSheen : vec3 - Sheen layer color (composed via `sheen * sheenColor * sheenColorMap`). :::

::: api materialSheenRoughness : float - Sheen roughness factor (composed via `sheenRoughness * sheenRoughnessMap.a`). :::

::: api materialTransmission : float - Transmission factor through transparent materials (composed via `transmission * transmissionMap.r`). :::

::: api materialThickness : float - Volume thickness for transmission and subsurface scattering (composed via `thickness * thicknessMap.g`). :::

::: api materialIOR : float - Index of Refraction (IOR). :::

::: api materialIridescence : float - Iridescence layer intensity. :::

::: api materialAnisotropy : vec2 - Anisotropy direction vector for directional and brushed surfaces. :::

::: api materialDispersion : float - Chromatic dispersion strength. :::

::: api materialDiffuseRoughness : float - Diffuse roughness of the EON diffuse BRDF (composed via `diffuseRoughness * diffuseRoughnessMap.r`). :::

### Environment & Occlusion

::: api materialAO : float - Ambient occlusion value (composed via `aoMap.r - 1 * aoMapIntensity + 1`). :::

::: api materialLightMap : vec3 - Baked lightmap color (composed via `lightMapIntensity * lightMap.rgb`). :::

::: api materialEnvIntensity : float - Environment reflection intensity factor. :::

::: api materialEnvRotation : mat4 - Environment map rotation matrix. :::

### Material Reference

::: api materialReference( name, type, material? ) : MaterialReferenceNode - Creates a reactive node linked directly to a property on a material.
- **name**: `string` - Name of the property on the material (e.g. `'opacity'`, `'roughness'`, or a custom property).
- **type**: `string` - Uniform type used to represent the value (`'float'`, `'color'`, `'vec2'`, `'vec3'`, `'vec4'`).
- **material**: `Material | null` - (Optional) Target material. If `null`, dynamically tracks the material of the current rendered object.
:::

> Note: `materialReference()` creates a live link to any JavaScript material property: whenever `material[ name ]` is modified on the CPU, the GPU uniform updates automatically without triggering a shader recompilation.

### Node Material Instance

`NodeMaterialInstance` creates material instances that reuse the shader of a node material with their own property values. All instances created from the same node material share a single shader build, and their values are read in the shared node graph with `materialReference( name, type )`:

```js
import * as THREE from 'three/webgpu';
import { materialReference } from 'three/tsl';

const nodeMaterial = new THREE.MeshBasicNodeMaterial();
nodeMaterial.colorNode = materialReference( 'myColor', 'color' );

const redMaterial = new THREE.NodeMaterialInstance( nodeMaterial );
redMaterial.myColor = new THREE.Color( 1, 0, 0 );

const blueMaterial = new THREE.NodeMaterialInstance( nodeMaterial );
blueMaterial.myColor = new THREE.Color( 0, 0, 1 );
```

> Note: Configure the node material before creating instances. Node properties such as `colorNode` are read-only on the instance and always read from the node material.

```tsl materialInputsExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { materialColor, materialRoughness, materialMetalness, normalView, positionViewDirection, color, float } from 'three/tsl';

// 1. Configure base material inputs in JavaScript
model.material.color = new THREE.Color( 0x0a1e3f );
model.material.roughness = 0.35;
model.material.metalness = 0.85;

// 2. Access the material inputs inside TSL expressions
const baseColor = materialColor;
const baseRoughness = materialRoughness;
const baseMetalness = materialMetalness;

// 3. Compute dynamic Fresnel rim effect
const fresnel = normalView.dot( positionViewDirection ).oneMinus().pow( 3.0 );

// 4. Modulate color and roughness dynamically using material inputs
const glowColor = color( 0x00f0ff );
model.material.colorNode = fresnel.mix( baseColor, glowColor );
model.material.roughnessNode = fresnel.mix( baseRoughness, float( 0.05 ) );
model.material.metalnessNode = baseMetalness;
```

## MaterialX

## Noise

MaterialX procedural noise nodes provide GPU-native, resolution-independent texture and value generators based on the open standards developed by Industrial Light & Magic (ILM) and the Academy Software Foundation (ASWF).

In TSL, these noise nodes run directly on the GPU across both WebGPU and WebGL backends, enabling organic surfaces, dynamic terrain displacement, fluid visual effects, and animated patterns without needing any external texture image assets.

### Perlin Noise

<code name="perlinNoiseFloat" default="true">Perlin (Float)</code> <code name="perlinNoiseVec3">Perlin (vec3)</code>

::: api mx_noise_float( texcoord?, amplitude?, pivot? ) : float - Computes 2D/3D Perlin value noise returning a scalar float.
- **texcoord**: `vec2 | vec3` - Evaluation coordinate node. Defaults to `uv()`.
- **amplitude**: `float | number` - Amplitude scaling multiplier. Defaults to `1`.
- **pivot**: `float | number` - Value offset added to the result. Defaults to `0`.
:::

::: api mx_noise_vec3( texcoord?, amplitude?, pivot? ) : vec3 - Computes 2D/3D Perlin vector noise returning a 3D vector.
- **texcoord**: `vec2 | vec3` - Evaluation coordinate node. Defaults to `uv()`.
- **amplitude**: `float | number` - Amplitude scaling multiplier. Defaults to `1`.
- **pivot**: `float | number` - Value offset added to the result. Defaults to `0`.
:::

### Cell Noise

<code name="cellNoiseFloat">Cell (Float)</code> <code name="cellNoiseVec3">Cell (Color)</code>

::: api mx_cell_noise_float( texcoord? ) : float - Generates 2D/3D Voronoi cellular noise returning a scalar float per cell.
- **texcoord**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
:::

::: api mx_cell_noise_vec3( texcoord? ) : vec3 - Generates 2D/3D Voronoi cellular noise returning random RGB color per cell.
- **texcoord**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
:::

### Worley Noise

<code name="worleyNoiseF1">Worley (F1)</code> <code name="worleyNoiseBorders">Worley (Borders)</code> <code name="worleyNoiseVec2">Worley (vec2)</code> <code name="worleyNoiseVec3">Worley (vec3)</code>

::: api mx_worley_noise_float( texcoord?, jitter?, style? ) : float - Generates 3D Worley distance noise. `style = 0` calculates F1 distance, `style = 1` calculates F2 - F1 boundary distance.
- **texcoord**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
- **jitter**: `float | number` - Feature jitter randomness factor. Defaults to `1`.
- **style**: `int | number` - Distance style formula (`0` for F1, `1` for F2 - F1). Defaults to `0`.
:::

::: api mx_worley_noise_vec2( texcoord?, jitter? ) : vec2 - Computes Worley closest feature distances `vec2(F1, F2)`.
- **texcoord**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
- **jitter**: `float | number` - Jitter factor. Defaults to `1`.
:::

::: api mx_worley_noise_vec3( texcoord?, jitter?, metric? ) : vec3 - Computes Worley feature distances `vec3(F1, F2, F3)`.
- **texcoord**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
- **jitter**: `float | number` - Jitter factor. Defaults to `1`.
- **metric**: `int | number` - Distance metric mode (`0` Euclidean, `1` Manhattan, `2` Chebyshev). Defaults to `1`.
:::

### Fractal Noise (FBM)

<code name="fractalNoiseFloat">Fractal (Float)</code> <code name="fractalNoiseVec3">Fractal (vec3)</code>

::: api mx_fractal_noise_float( position?, octaves?, lacunarity?, diminish?, amplitude? ) : float - Computes scalar multi-octave Fractal Brownian Motion (FBM) noise.
- **position**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
- **octaves**: `int | number` - Number of octave layers. Defaults to `3`.
- **lacunarity**: `float | number` - Frequency multiplier between octaves. Defaults to `2`.
- **diminish**: `float | number` - Amplitude decay factor per octave. Defaults to `0.5`.
- **amplitude**: `float | number` - Output amplitude multiplier. Defaults to `1`.
:::

::: api mx_fractal_noise_vec3( position?, octaves?, lacunarity?, diminish?, amplitude? ) : vec3 - Computes 3D vector multi-octave Fractal noise.
- **position**: `vec2 | vec3` - Coordinate node. Defaults to `uv()`.
- **octaves**: `int | number` - Number of octave layers. Defaults to `3`.
- **lacunarity**: `float | number` - Frequency multiplier per octave. Defaults to `2`.
- **diminish**: `float | number` - Amplitude decay factor per octave. Defaults to `0.5`.
- **amplitude**: `float | number` - Output amplitude multiplier. Defaults to `1`.
:::

### Unified Noise

<code name="unifiedNoise3D">Unified (3D)</code>

::: api mx_unifiednoise3d( noiseType, texcoord?, freq?, offset?, jitter?, outmin?, outmax?, clampoutput?, octaves?, lacunarity?, diminish?, style? ) : Node - Unified 3D noise interface supporting `0: Perlin`, `1: Cell`, `2: Worley`, `3: Fractal`.
- **noiseType**: `int | number` - Noise algorithm (`0` to `3`).
- **texcoord**: `vec3` - Coordinate vector node. Defaults to `uv()`.
- **freq**: `vec3` - Spatial frequency vector. Defaults to `vec3(1, 1, 1)`.
- **offset**: `vec3` - Spatial animation offset. Defaults to `vec3(0, 0, 0)`.
- **jitter**: `float` - Worley jitter factor. Defaults to `1`.
- **outmin**: `float` - Minimum mapped output. Defaults to `0`.
- **outmax**: `float` - Maximum mapped output. Defaults to `1`.
- **clampoutput**: `bool` - Clamp output between `outmin` and `outmax`. Defaults to `false`.
- **octaves**: `int` - Octaves for fractal mode. Defaults to `1`.
- **lacunarity**: `float` - Lacunarity factor. Defaults to `2`.
- **diminish**: `float` - Diminish factor. Defaults to `0.5`.
- **style**: `int` - Worley noise style. Defaults to `0`.
:::

```tsl perlinNoiseFloat
import 'scenes/shaderball';
import { uv, mx_noise_float } from 'three/tsl';

model.material.colorNode = mx_noise_float( uv().mul( 100.0 ) );
```

```tsl perlinNoiseVec3
import 'scenes/shaderball';
import { uv, mx_noise_vec3 } from 'three/tsl';

model.material.colorNode = mx_noise_vec3( uv().mul( 100.0 ) );
```

```tsl cellNoiseFloat
import 'scenes/shaderball';
import { uv, mx_cell_noise_float } from 'three/tsl';

model.material.colorNode = mx_cell_noise_float( uv().mul( 100.0 ) );
```

```tsl cellNoiseVec3
import 'scenes/shaderball';
import { uv, mx_cell_noise_vec3 } from 'three/tsl';

model.material.colorNode = mx_cell_noise_vec3( uv().mul( 100.0 ) );
```

```tsl worleyNoiseF1
import 'scenes/shaderball';
import { uv, mx_worley_noise_float } from 'three/tsl';

model.material.colorNode = mx_worley_noise_float( uv().mul( 100.0 ), 1.0, 0 );
```

```tsl worleyNoiseBorders
import 'scenes/shaderball';
import { uv, mx_worley_noise_float } from 'three/tsl';

model.material.colorNode = mx_worley_noise_float( uv().mul( 100.0 ), 1.0, 1 );
```

```tsl worleyNoiseVec2
import 'scenes/shaderball';
import { uv, mx_worley_noise_vec2 } from 'three/tsl';

model.material.colorNode = mx_worley_noise_vec2( uv().mul( 100.0 ) );
```

```tsl worleyNoiseVec3
import 'scenes/shaderball';
import { uv, mx_worley_noise_vec3 } from 'three/tsl';

model.material.colorNode = mx_worley_noise_vec3( uv().mul( 100.0 ) );
```

```tsl fractalNoiseFloat
import 'scenes/shaderball';
import { uv, mx_fractal_noise_float } from 'three/tsl';

model.material.colorNode = mx_fractal_noise_float( uv().mul( 100.0 ), 4 );
```

```tsl fractalNoiseVec3
import 'scenes/shaderball';
import { uv, mx_fractal_noise_vec3 } from 'three/tsl';

model.material.colorNode = mx_fractal_noise_vec3( uv().mul( 100.0 ), 4 );
```

```tsl unifiedNoise3D
import 'scenes/shaderball';
import { positionLocal, int, vec3, mx_unifiednoise3d } from 'three/tsl';

model.material.colorNode = mx_unifiednoise3d( int( 0 ), positionLocal.mul( 20.0 ), vec3( 1, 1, 1 ) );
```

## Functions

MaterialX standard helper functions for procedural ramps, anti-aliased transitions, 2D and 3D spatial transformations, normal reconstruction, and math operations.

::: api mx_aastep( threshold, value ) : float - Anti-aliased step function using screen derivatives (`dFdx`, `dFdy`) to eliminate sub-pixel aliasing and jagged edges.
- **threshold**: `Node | float | number` - Step threshold boundary.
- **value**: `Node | float | number` - Input value evaluated against threshold.
:::

::: api mx_ramplr( valuel, valuer, texcoord? ) : Node - Linear horizontal ramp interpolating from `valuel` at `u=0` to `valuer` at `u=1`.
- **valuel**: `Node | Color | number` - Left value at `u = 0`.
- **valuer**: `Node | Color | number` - Right value at `u = 1`.
- **texcoord**: `vec2` - (Optional) UV coordinates. Defaults to `uv()`.
:::

::: api mx_ramptb( valueb, valuet, texcoord? ) : Node - Linear vertical ramp interpolating from `valueb` at `v=0` to `valuet` at `v=1`.
- **valueb**: `Node | Color | number` - Bottom value at `v = 0`.
- **valuet**: `Node | Color | number` - Top value at `v = 1`.
- **texcoord**: `vec2` - (Optional) UV coordinates. Defaults to `uv()`.
:::

::: api mx_ramp4( valuetl, valuetr, valuebl, valuebr, texcoord? ) : Node - Bilinear 4-corner ramp interpolating four corner values across UV space.
- **valuetl**: `Node | Color | number` - Top-Left value `(0, 1)`.
- **valuetr**: `Node | Color | number` - Top-Right value `(1, 1)`.
- **valuebl**: `Node | Color | number` - Bottom-Left value `(0, 0)`.
- **valuebr**: `Node | Color | number` - Bottom-Right value `(1, 0)`.
- **texcoord**: `vec2` - (Optional) UV coordinates. Defaults to `uv()`.
:::

::: api mx_splitlr( valuel, valuer, center?, texcoord? ) : Node - Anti-aliased horizontal step splitting `valuel` and `valuer` at `center`.
- **valuel**: `Node | Color | number` - Left value.
- **valuer**: `Node | Color | number` - Right value.
- **center**: `Node | float | number` - Split coordinate threshold. Defaults to `0.5`.
- **texcoord**: `vec2` - (Optional) UV coordinates. Defaults to `uv()`.
:::

::: api mx_splittb( valueb, valuet, center?, texcoord? ) : Node - Anti-aliased vertical step splitting `valueb` and `valuet` at `center`.
- **valueb**: `Node | Color | number` - Bottom value.
- **valuet**: `Node | Color | number` - Top value.
- **center**: `Node | float | number` - Split coordinate threshold. Defaults to `0.5`.
- **texcoord**: `vec2` - (Optional) UV coordinates. Defaults to `uv()`.
:::

::: api mx_transform_uv( uv_scale?, uv_offset?, uv_geo? ) : vec2 - Scales and offsets 2D UV texture coordinates.
- **uv_scale**: `Node | vec2 | number` - Scale factor. Defaults to `1`.
- **uv_offset**: `Node | vec2 | number` - Translation offset. Defaults to `0`.
- **uv_geo**: `vec2` - Base UV coordinates. Defaults to `uv()`.
:::

::: api mx_place2d( texcoord, pivot?, scale?, rotate?, offset?, operationorder? ) : vec2 - Full 2D texture coordinate placement matrix transformation.
- **texcoord**: `vec2` - Base UV coordinates.
- **pivot**: `vec2` - Center pivot point. Defaults to `vec2(0, 0)`.
- **scale**: `vec2` - Coordinate scale factors `(u, v)`. Defaults to `vec2(1, 1)`.
- **rotate**: `float | number` - Rotation angle in degrees. Defaults to `0`.
- **offset**: `vec2` - Translation offset vector. Defaults to `vec2(0, 0)`.
- **operationorder**: `int | number` - Transformation order: `0: SRT` (Scale, Rotate, Translate), `1: TRS` (Translate, Rotate, Scale). Defaults to `0`.
:::

::: api mx_rotate2d( input, amount? ) : vec2 - Rotates a 2D vector by `amount` degrees around the origin.
- **input**: `vec2` - Vector to rotate.
- **amount**: `float | number` - Rotation angle in degrees. Defaults to `0`.
:::

::: api mx_rotate3d( input, amount?, axis? ) : vec3 - Rotates a 3D vector around an arbitrary 3D axis by `amount` degrees using Rodrigues' rotation formula.
- **input**: `vec3` - 3D vector or position to rotate.
- **amount**: `float | number` - Rotation angle in degrees. Defaults to `0`.
- **axis**: `vec3` - Rotation axis vector (automatically normalized). Defaults to `vec3(0, 1, 0)`.
:::

::: api mx_heighttonormal( input, scale?, texcoord? ) : vec3 - Reconstructs tangent-space surface normal vectors from a scalar procedural height field using Sobel screen/UV partial derivatives.
- **input**: `Node | float` - Scalar height input node.
- **scale**: `float | number` - Bump/height strength scale factor. Defaults to `1`.
- **texcoord**: `vec2` - Texture coordinate node. Defaults to `uv()`.
:::

::: api mx_safepower( in1, in2? ) : Node - Computes `sign(in1) * |in1|^in2`, safely preserving sign without NaN errors on negative inputs.
- **in1**: `Node | float` - Base input value.
- **in2**: `Node | float | number` - Exponent. Defaults to `1`.
:::

::: api mx_contrast( input, amount?, pivot? ) : Node - Adjusts contrast around a midpoint pivot.
- **input**: `Node | float | vec3` - Input value or color.
- **amount**: `float | number` - Contrast multiplier factor. Defaults to `1`.
- **pivot**: `float | number` - Center pivot value. Defaults to `0.5`.
:::

::: api mx_smoothstep( inNode, low?, high? ) : Node - Hermite smoothstep interpolation with safe fallback to prevent zero-range division artifacts.
- **inNode**: `Node | float` - Input value.
- **low**: `Node | float | number` - Lower bound. Defaults to `0`.
- **high**: `Node | float | number` - Upper bound. Defaults to `1`.
:::

## Context Flow

## Context

In TSL, `ContextNode` is a cascading configuration and environment system that flows downward through the node graph (Abstract Syntax Tree) during compilation.

It allows materials, render passes, and individual sub-graphs to inject configuration parameters, override global behaviors (such as UV coordinates, shadow sampling, or ambient occlusion), and assign custom variable names without modifying the underlying nodes.

<code name="contextExample" default="true">Context Showcase</code>

::: api context( nodeOrValue, value ) : ContextNode - Wraps a node with contextual dictionary data that flows downward to all child nodes during compilation.
- **nodeOrValue**: `Node | Object` - The target node to wrap, or the context dictionary object if creating a standalone context wrapper.
- **value**: `Object` - Key-value dictionary containing contextual parameters and hooks.
:::

::: api .context( value ) : ContextNode - Method chaining helper to wrap the current node expression with contextual data. :::

### Context Properties

::: api getUV : Function - Callback `( builder ) => Node` to override the UV coordinate used by all textures and UV-dependent nodes in the active sub-tree. :::

::: api getShadow : Function - Callback `( { light, shadowColorNode } ) => Node` to customize or filter shadow calculations across the contextual sub-tree. :::

::: api getAO : Function - Callback `( inputNode, { material } ) => Node` to customize or modulate ambient occlusion evaluation across the sub-tree. :::

::: api getAttribute : Function - Callback `( name, builder ) => Node | null` that provides the values of geometry attributes (e.g. `'uv'`, `'normal'`) in the sub-tree, like an override. Useful when vertices are pulled from storage buffers or the surface is reconstructed per fragment. Return the same node for the same attribute, or `null` to keep the geometry attribute. :::

::: api getTextureGradient : Function - Callback `( textureNode, builder ) => [ dUVdx, dUVdy ] | null` that provides analytic UV gradients for textures sampled with the default UV, without an explicit `level`, `bias` or `grad`. The texture matrix is applied to the gradients automatically. :::

### Context Hierarchy Cascade

Context configuration flows downward from the highest level of the rendering engine down to individual node expressions:

```mermaid
flowchart TD
    Renderer["<b>WebGPURenderer</b><br/><small><code>renderer.contextNode</code><br/>Global scene context</small>"]
    Pass["<b>RenderPipeline / PassNode</b><br/><small><code>pass.contextNode</code><br/>Per-pass context</small>"]
    Material["<b>NodeMaterial</b><br/><small><code>material.contextNode</code><br/>Material-wide context</small>"]
    SubGraph["<b>ContextNode / Sub-Graph</b><br/><small><code>node.context( { ... } )</code><br/>Scoped expression context</small>"]
    Target["<b>Target Nodes</b><br/><small>Inherit and evaluate within active context</small>"]

    Renderer --> Pass
    Pass --> Material
    Material --> SubGraph
    SubGraph --> Target
```

#### Overriding UVs for All Child Textures
Assigning `getUV` to `material.contextNode` or wrapping an expression automatically redirects texture sampling across the entire sub-tree:

```js
import * as THREE from 'three';
import { uv, vec2, time, texture } from 'three/tsl';

const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// Dynamic animated and scaled UV coordinates
const animatedUV = uv().mul( 3.0 ).add( vec2( time.mul( 0.2 ), 0.0 ) );

// All textures in this material automatically use animatedUV instead of standard uv()
material.contextNode = material.context( {
	getUV: () => animatedUV
} );

material.colorNode = texture( map );
```

```tsl contextExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { uv, time, texture, vec2 } from 'three/tsl';

// Load texture map
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// 1. Custom animated and scaled UV coordinates
const animatedUV = uv().mul( 3.0 ).add( vec2( time.mul( 0.2 ), 0.0 ) );

// 2. Wrap material context to redirect getUV for all textures across the material
model.material.contextNode = uv().context( {
	getUV: () => animatedUV
} );

// 3. Texture sampling automatically inherits the contextual animated UVs
model.material.colorNode = texture( map );
model.material.roughness = 0.2;
model.material.metalness = 0.5;
```

## setName

In TSL, **`setName()`** (and `.setName()`) assigns an explicit, readable identifier name to a node expression in the generated shader source code (WGSL or GLSL).

By default, `NodeBuilder` names intermediate variables with auto-incrementing identifiers (e.g. `nodeVar0`, `nodeVar1`, `nodeVar2`). Using `setName()` makes compiled shaders clean, self-documenting, and easy to inspect in browser developer tools (such as Chrome WebGPU DevTools, Spector.js, or RenderDoc).

<code name="setNameExample" default="true">Named Variables Showcase</code>

::: api setName( node, name ) : ContextNode - Assigns an explicit variable name to a node in the generated shader code.
- **node**: `Node` - The target node to assign an identifier name.
- **name**: `string` - The identifier name to emit in the compiled shader.
:::

::: api .setName( name ) : ContextNode - Method chaining helper to assign an explicit variable name to the current node expression. :::

### Generated Code Comparison

```js
import { uniform, color } from 'three/tsl';

// 1. Without setName: NodeBuilder generates generic uniform identifiers
const speedA = uniform( 2.0 );
// Emits uniform buffer member: nodeUniform0: f32

// 2. With setName: NodeBuilder emits clear, self-documenting uniform names
const speedB = uniform( 2.0 ).setName( 'waveSpeed' );
// Emits uniform buffer member: waveSpeed: f32

const glowColor = uniform( color( 0x00f0ff ) ).setName( 'glowColor' );
// Emits uniform buffer member: glowColor: vec3<f32>
```

> AI: `label()` was previously used for this purpose and is deprecated in favor of `setName()`.

```tsl setNameExample
import 'scenes/shaderball';
import { uniform, color, positionLocal, time } from 'three/tsl';

// Define explicit named uniforms for shader inspection
const speed = uniform( 2.0 ).setName( 'waveSpeed' );
const frequency = uniform( 10.0 ).setName( 'waveFrequency' );
const glowColor = uniform( color( 0x00f0ff ) ).setName( 'glowColor' );
const baseColor = uniform( color( 0x070b1a ) ).setName( 'baseColor' );

// Named intermediate calculation
const wave = positionLocal.y.mul( frequency ).add( time.mul( speed ) ).sin().abs().setName( 'wavePattern' );

model.material.colorNode = baseColor.add( glowColor.mul( wave ) );
model.material.roughness = 0.2;
model.material.metalness = 0.8;
model.material.emissiveNode = glowColor.mul( wave.pow( 2.0 ) );
```

## uniformFlow

In modern graphics APIs like **WebGPU (WGSL)**, operations that rely on implicit screen-space derivatives (such as `fwidth()`, `dFdx()`, `dFdy()`, or mipmapped texture sampling) require execution within **Uniform Control Flow**.

On the GPU, derivatives are calculated by comparing values between adjacent 2×2 fragment pixels (quads). When calculations with derivatives are placed inside a divergent conditional branch (where adjacent pixels take different execution paths), neighboring quad threads become desynchronized, causing corrupted derivatives and visual artifacts along the boundary.

`uniformFlow( node )` (or `.uniformFlow()`) forces `NodeBuilder` to evaluate all expressions in the root uniform scope across all threads *before* selecting the result.

<code name="uniformFlowExample" default="true">Uniform Flow Showcase</code>

::: api uniformFlow( node ) : ContextNode - Enforces that all child node dependencies execute strictly within uniform control-flow paths.
- **node**: `Node` - The node whose dependencies must evaluate in uniform control flow.
:::

::: api .uniformFlow() : ContextNode - Method chaining helper to enforce uniform control-flow execution on the current node expression. :::

### Example

Conditionals compile into dynamic `if/else` branching (evaluated locally). When inside a `uniformFlow()`, the code uses native `select()`, executing both branches instead of only one.

```js
// 1. Without uniformFlow(): emits dynamic if/else branching
const resultA = select( condition, valueA, valueB );

// 2. With uniformFlow(): evaluates both branches uniformly before selecting
const resultB = select( condition, valueA, valueB ).uniformFlow();
```

> Important: Because `uniformFlow()` evaluates both branches unconditionally to maintain quad thread synchronization, it can impact performance if the branches involve heavy math or expensive texture lookups.

```tsl uniformFlowExample
import 'scenes/plane';
import { uv, time, select, fwidth, color, float, fract } from 'three/tsl';

// 1. Dynamic animated division boundary across the plane
const splitPos = time.mul( 0.4 ).sin().mul( 0.3 ).add( 0.5 );
const condition = uv().x.greaterThan( splitPos );

// 2. Anti-aliased procedural stripe pattern that relies on fwidth() derivatives
const stripePattern = ( scale ) => {

	const coord = uv().mul( scale );
	const f = fract( coord.x );
	const fw = fwidth( coord.x ); // Screen-space derivative across neighbor pixels in 2x2 quad
	return f.div( fw.mul( 100.0 ) ).clamp( 0.0, 1.0 );

};

const patternA = stripePattern( float( 10.0 ) );
const patternB = stripePattern( float( 25.0 ) );

const cyan = color( 0x00f0ff ).mul( patternA );
const magenta = color( 0xff0055 ).mul( patternB );

// 3. select() with uniformFlow():
// - WITH uniformFlow(): quad threads evaluate derivatives synchronously in uniform scope (clean boundary)
// - WITHOUT uniformFlow(): quad threads diverge across the split, corrupting the derivative along the boundary seam
const finalColor = select( condition, cyan, magenta ).uniformFlow();

// 4. Assign to plane material
plane.material.colorNode = finalColor.debug();
```

## Builtin Context

TSL provides pre-built context helpers such as **`builtinAOContext()`**, **`builtinShadowContext()`**, **`builtinIndirectDiffuseContext()`** and **`builtinIndirectSpecularContext()`** to quickly modify ambient occlusion, shadows and indirect lighting across a material or node sub-graph without manually writing custom context handler objects. They are typically assigned to `pass.contextNode` to feed screen-space effects such as SSAO, SSGI and SSR back into the lighting of the scene.

::: api builtinAOContext( aoNode, node? ) : ContextNode - Intercepts `getAO` to modulate ambient occlusion for non-transparent materials by `aoNode`.
- **aoNode**: `Node` - The ambient occlusion node to multiply.
- **node**: `Node` - (Optional) Node expression to wrap with this AO context. Defaults to `null`.
:::

::: api .builtinAOContext( aoNode ) : ContextNode - Method chaining helper to wrap the current node expression with a built-in AO context. :::

::: api builtinShadowContext( shadowNode, light, node? ) : ContextNode - Intercepts `getShadow` to modulate the shadow color of a specific light by `shadowNode`.
- **shadowNode**: `Node` - The shadow modulation node.
- **light**: `Light` - The target light whose shadow should be modulated.
- **node**: `Node` - (Optional) Node expression to wrap with this shadow context. Defaults to `null`.
:::

::: api .builtinShadowContext( shadowNode, light ) : ContextNode - Method chaining helper to wrap the current node expression with a built-in shadow context. :::

::: api builtinIndirectDiffuseContext( diffuseNode, node? ) : ContextNode - Adds indirect diffuse lighting, e.g. global illumination, to the materials. The materials add the irradiance as is, without applying occlusion, and scale their own occluded irradiance by one minus the coverage. Materials with `transparent` enabled are skipped.
- **diffuseNode**: `vec4` - The indirect diffuse irradiance in RGB and its coverage in alpha.
- **node**: `Node` - (Optional) Node expression to wrap with this context. Defaults to `null`.
:::

::: api .builtinIndirectDiffuseContext( diffuseNode ) : ContextNode - Method chaining helper to wrap the current node expression with a built-in indirect diffuse context. :::

::: api builtinIndirectSpecularContext( specularNode, node? ) : ContextNode - Adds indirect specular lighting, e.g. screen-space reflections, to the materials. The materials add the radiance as is and scale their own radiance by one minus the coverage, then shade the sum with their BRDF. Materials with `transparent` enabled are skipped.
- **specularNode**: `vec4` - The indirect specular radiance in RGB and its coverage in alpha.
- **node**: `Node` - (Optional) Node expression to wrap with this context. Defaults to `null`.
:::

::: api .builtinIndirectSpecularContext( specularNode ) : ContextNode - Method chaining helper to wrap the current node expression with a built-in indirect specular context. :::

### Example

```js
import { builtinAOContext } from 'three/tsl';

// Modulate global ambient occlusion and shadow for the material
myPass.contextNode = builtinAOContext( screenSpaceAO ).builtinShadowContext( screenSpaceShadow, dirLight );
```

```js
import { builtinIndirectDiffuseContext, builtinIndirectSpecularContext, vec4, screenUV } from 'three/tsl';

// SSGI: irradiance in RGB, the coverage of the AO in alpha
const giContext = builtinIndirectDiffuseContext( vec4( gi.sample( screenUV ).rgb.mul( Math.PI ), ao.sample( screenUV ).r.oneMinus() ) );

// SSR: reflected radiance in RGB, the coverage of the hits in alpha
const ssrContext = builtinIndirectSpecularContext( ssr.sample( screenUV ) );

beautyPass.contextNode = giContext;
```

## Override Node

In TSL, **`overrideNode`** (and `overrideNodes`) provides a mechanism to dynamically intercept and substitute specific target nodes within a node sub-graph, material, or pass during compilation.

This acts as dynamic dependency injection for shaders, allowing you to replace fundamental inputs (such as `positionLocal`, `positionView`, `normalView`, or `positionViewDirection`) without modifying or duplicating existing node graphs.

<code name="overridePosition" default="true">Override position</code>

::: api overrideNode( targetNode, callbackOrNode ) : OverrideContextNode - Overrides a single target node during compilation within a contextual flow.
- **targetNode**: `Node` - The target node to intercept and replace.
- **callbackOrNode**: `Function | Node` - A callback `(builder) => Node` returning the replacement, or the replacement `Node` directly.
:::

::: api overrideNodes( overrides, flowNode?, shaderStage? ) : OverrideContextNode - Overrides multiple target nodes simultaneously during compilation.
- **overrides**: `Array<[Node, Function | Node]> | Map<Node, Function | Node>` - Map or array of pairs mapping target nodes to their respective replacement callbacks or nodes.
- **flowNode**: `Node` - (Optional) The node whose context should be modified. Defaults to `null`.
- **shaderStage**: `string` - (Optional) The shader stage the overrides apply to (`'vertex'` or `'fragment'`). Defaults to `null` (all stages). With `'fragment'`, all varyings of the context are evaluated in the fragment stage, e.g. if the surface is reconstructed per fragment.
:::

```js
// Override a single node
material.contextNode = overrideNode( positionLocal, () => positionLocal.add( vec3( 1, 0, 0 ) ) );

// Override multiple nodes
material.contextNode = overrideNodes( [
	[ positionView, customPositionView ],
	[ normalView, customNormalView ]
] );
```

::: api .overrideNode( targetNode, callbackOrNode ) : OverrideContextNode - Method chaining helper to override a single target node for a specific node expression. :::

::: api .overrideNodes( overrides, shaderStage? ) : OverrideContextNode - Method chaining helper to override multiple target nodes for a specific node expression. :::

### Compilation Flow

When `OverrideContextNode` wraps a node expression, `NodeBuilder` intercepts references to the target node during compilation and evaluates the replacement node instead.

### Common Use Cases

#### 1. Material-Wide Input Substitution
Assigning an override to `material.contextNode` replaces the target node across all stages (vertex and fragment) of that material:

```js
// Displaces vertex positions and keeps fragment calculations in sync
material.contextNode = overrideNode( positionLocal, () => positionLocal.add( normalLocal.mul( wave ) ) );
```

#### 2. Deferred Rendering (G-Buffer Resolve)
In deferred rendering, standard lighting materials require view-space positions and normals. Instead of scene geometry, `overrideNodes()` redirects the material to sample G-Buffer MRT textures:

```js
// Resolve pass: standard lighting material evaluating from G-Buffer textures
resolveMaterial.contextNode = overrideNodes( [
	[ positionView, gBufferPositionView ],
	[ positionViewDirection, gBufferPositionView.negate().normalize() ],
	[ normalView, gBufferNormalView ]
] );
```

If the overrides only make sense per fragment, pass the shader stage so the vertex stage keeps the original nodes:

```js
// Overrides only apply in the fragment stage, varyings of the context are evaluated per fragment
resolveMaterial.contextNode = overrideNodes( [
	[ positionView, gBufferPositionView ],
	[ normalView, gBufferNormalView ]
], null, 'fragment' );
```

#### 3. Scoped Sub-Graph Substitution
Calling `.overrideNode()` on a specific node expression restricts the override strictly to that sub-tree:

<code name="subGraphOverride">Sub-graph override</code>

```js
// Base stripe sub-graph along the Y-axis (horizontal)
const stripe = positionLocal.y.mul( 14.0 ).sin().abs();

// Branch 1: Standard horizontal stripes
const branch1 = color( 0x00ffff ).mul( stripe ).isolate();

// Branch 2: Rotated 90° into vertical stripes via swizzling (.yxz)
const branch2 = color( 0xff8800 ).mul(
	stripe.overrideNode( positionLocal, () => positionLocal.yxz )
).isolate();

// Unify both branches into a cross-hatched grid
material.colorNode = branch1.add( branch2 );
```

> Note: To evaluate the exact same node multiple times under different contextual parameters in the same graph, use [.isolate()](#isolate) to prevent cache reuse.

```tsl overridePosition
import 'scenes/shaderball';
import { overrideNode, positionLocal, normalLocal, time, color } from 'three/tsl';

model.material.colorNode = color( 0x0077ff );
model.material.roughness = 0.5;
model.material.metalness = 0.0;

// Override positionLocal dynamically across the material context
model.material.contextNode = overrideNode( positionLocal, () => {

	// Safe to reference positionLocal inside the callback without infinite recursion
	const wave = positionLocal.y.mul( 10.0 ).add( time.mul( 3.0 ) ).sin().mul( 0.08 );

	return positionLocal.add( normalLocal.mul( wave ) );

} );
```

```tsl subGraphOverride
import 'scenes/shaderball';
import { color, positionLocal, time } from 'three/tsl';

// Base stripe pattern computed along the Y-axis (horizontal stripes)
const stripe = positionLocal.y.mul( 14.0 ).add( time.mul( 2.0 ) ).sin().abs();

// Branch 1: Evaluates stripe with standard positionLocal (Horizontal stripes)
const branch1 = color( 0x00ffff ).mul( stripe ).isolate();

// Branch 2: Swaps coordinates (.yxz) to rotate the pattern 90° into vertical stripes
const branch2 = color( 0xff8800 ).mul(
	stripe.overrideNode( positionLocal, () => positionLocal.yxz )
).isolate();

// Unify: Combines horizontal and vertical stripes into a glowing grid
model.material.colorNode = branch1.add( branch2 );
```

## Isolate

By default, TSL automatically caches node evaluations. If you use the same node in multiple places, TSL builds it once and reuses the result to avoid redundant GPU calculations.

However, if you want to evaluate the **same node** under different parameters (such as sampling a texture at different UV scales or offsets with `.context()`), the default caching will return the first evaluation and ignore your changes.

`isolate( node )` or `.isolate()` tells TSL to create an **isolated cache scope**, forcing the node to be evaluated fresh without reusing or overwriting existing cache data.

::: api isolate( node ) : IsolateNode - Creates an isolated cache wrapper for a node.
- **node**: `Node` - The node whose evaluation cache should be isolated.
:::

::: api .isolate() : IsolateNode - Method chaining helper to create an isolated cache wrapper.
:::

### Caching vs Isolate

```mermaid
flowchart TD
    Node["<b>Base Node</b><br/><small>Shared node graph</small>"]
    Call1["<b>1st Call</b><br/><small>Initial build & cached</small>"]
    Call2["<b>2nd Call</b><br/><small>Subsequent evaluation</small>"]
    Call2A["<code>node.context( ... )</code><br/><small>Reuses 1st cache</small>"]
    Call2B["<code>node.isolate().context( ... )</code><br/><small>Fresh isolated scope</small>"]

    Node --> Call1
    Call1 --> Call2
    Call2 -->|"Standard"| Call2A
    Call2 -->|"Isolated"| Call2B
```

### When to Use

Use `isolate()` whenever you need to recreate or re-evaluate a node's code flow under a different context. Because TSL caches and reuses previously built expressions by default, wrapping a node with `.isolate()` allows its entire sub-graph to be built fresh in a separate scope—enabling you to safely apply new contextual parameters.

```tsl
import 'scenes/shaderball';
import * as THREE from 'three';
import { texture, uv, vec2, time } from 'three/tsl';

// Load base texture map
const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

const textureNode = texture( map );

// Sample the same textureNode with different UV coordinates using .isolate()
const sampleLayer = ( scale, offset ) => {

	return textureNode.isolate().context( {
		getUV: () => uv().mul( scale ).add( offset )
	} );

};

// Base texture layer with slow horizontal drift
const baseLayer = sampleLayer( 1.0, vec2( time.mul( 0.05 ), 0.0 ) );

// Detail texture layer with 4x scaling and vertical drift
const detailLayer = sampleLayer( 4.0, vec2( 0.0, time.mul( 0.1 ) ) );

// Composite layers together on the shaderball material
const composite = baseLayer.rgb.mul( detailLayer.rgb.add( 0.3 ) );

model.material.colorNode = composite;
model.material.roughnessNode = detailLayer.r.mul( 0.4 );
```

## Sub-Builds

Calling `.once()` on a `Fn()` creates a **singleton function**: TSL evaluates it once and reuses the result across your shader graph.

**Sub-Builds** solve this by creating scoped compilation layers (like `'POSITION'` or `'NORMAL'`). Passing `.once( [ 'POSITION' ] )` tells TSL to maintain a separate cache for that specific stage instead of reusing a single global value.

::: api fn.once( subBuilds? ) : FunctionNode - Configures a TSL function, `fn`, to execute and cache its output node once per build, with optional isolated caching across specified sub-build layers.
- **subBuilds**: `Array<string>` - (Optional) Array of sub-build layer names (e.g. `[ 'NORMAL', 'VERTEX' ]`) under which the function is cached independently. Defaults to `null`.
:::

::: api subBuild( node, name, type? ) : SubBuildNode - Wraps a node to be built within an isolated sub-build scope (e.g. `'VERTEX'`, `'NORMAL'`, `'POSITION'`).
- **node**: `Node` - The target node to evaluate inside the sub-build layer.
- **name**: `string` - The name of the sub-build compilation layer.
- **type**: `string` - (Optional) The output type of the node. Defaults to `null`.
:::

::: api builder.getSubBuildProperty( property?, node? ) : string - Returns a sub-build prefixed property or varying identifier (e.g. `'POSITION_v_positionWorld'`).
- **property**: `string` - (Optional) The base property or varying name to prefix. Defaults to `''`.
- **node**: `Node` - (Optional) Target node used to resolve the closest sub-build scope. Defaults to `null`.
:::

### How `positionWorld` Works

Here is the core implementation of `positionWorld` in Three.js:

```js
export const positionWorld = /*@__PURE__*/ ( Fn( ( builder ) => {

	return modelWorldMatrix.mul( positionLocal ).xyz.toVarying( builder.getSubBuildProperty( 'v_positionWorld' ) );

}, 'vec3' ).once( [ 'POSITION' ] ) )();
```

When `positionWorld` is used in both `material.positionNode` and `material.colorNode`, TSL manages the compilation flow through sub-builds:

1. `material.positionNode`: Runs inside the `'POSITION'` sub-build. `positionWorld` evaluates in the vertex stage and caches it under `'POSITION'` as `'POSITION_v_positionWorld'`.
2. `material.colorNode`: Runs in the default fragment scope. Because `positionWorld` is only cached for `'POSITION'`, TSL evaluates it again for the fragment stage and outputs `'v_positionWorld'`.

```mermaid
flowchart TD
    FnCall["<b>positionWorld</b><br/><small><code>.once( [ 'POSITION' ] )</code></small>"]
    PosScope["<b>material.positionNode</b><br/><small>Vertex Stage<br/><code>POSITION_v_positionWorld</code></small>"]
    FragScope["<b>material.colorNode</b><br/><small>Fragment Stage<br/><code>v_positionWorld</code></small>"]

    FnCall -->|"Inside positionNode"| PosScope
    FnCall -->|"Inside colorNode"| FragScope
```

<code name="positionWorldSubBuildExample" default="true">Sub-Builds Showcase</code>

```tsl positionWorldSubBuildExample
import 'scenes/shaderball';
import { positionLocal, positionWorld, normalLocal, time, color } from 'three/tsl';

// 1. Modify vertex positions using world coordinates
const wave = positionWorld.y.mul( 6.0 ).add( time.mul( 2.5 ) ).sin().mul( 0.08 );
model.material.positionNode = positionLocal.add( normalLocal.mul( wave ) );

// 2. Color surface based on the resulting world coordinates in fragment stage
const waveFactor = positionWorld.y.mul( 6.0 ).add( time.mul( 2.5 ) ).sin().mul( 0.5 ).add( 0.5 );
const waveColor = color( 0x00aaff ).mix( color( 0xff0066 ), waveFactor );

model.material.colorNode = waveColor;
model.material.roughness = 0.2;
```

### Sub-Build API Reference

| API | Type | Description |
| :--- | :--- | :--- |
| `Fn( function ).once( subBuilds )` | Method | Caches function evaluation per shader build, partitioned by `subBuilds` array. |
| `subBuild( node, name, type )` | Node Function | Wraps a node to be evaluated within an isolated sub-build scope. |
| `builder.subBuildFn` | Property | Identifies the active sub-build layer name currently executing. |
| `builder.getSubBuildProperty( prop, node )` | Method | Returns a sub-build prefixed identifier (e.g. `'POSITION_v_positionWorld'`). |

#### Related
- [Isolate](#isolate)
- [Context](#context)
- [Function](#function)
- [Shader Stages](#shader-stages)

## Extending Syntax

## Raymarching

In real-world applications, TSL enables developers to create entirely new syntaxes and custom abstractions to accommodate different graphics workflows. Rather than being restricted to a fixed shader language, you can construct custom DSLs (Domain-Specific Languages), modular utility functions, or dedicated shading models that align with the architectural needs of your project.

This flexibility allows shader logic to be composed dynamically like JavaScript components, making it possible to design clean APIs for complex math, custom material models, or post-processing pipelines.

### Raymarching as a TSL Extension

The `RaymarchingBox` utility is a practical example of how TSL's core syntax was extended to support a specialized volumetric rendering workflow. It abstracts the local ray calculation relative to a bounding volume (from `-0.5` to `0.5`), computes bounding-box intersections, and runs the step-by-step marching loop inside a custom utility.

By wrapping this complex pipeline, the workflow for creating volumetric materials is simplified into a callback interface where you only define what happens at each sample point along the ray.

<code name="raymarchingExample" default="true">Raymarching Box Example</code>

```tsl raymarchingExample
import 'scenes/empty';
import * as THREE from 'three';
import { Fn, vec4, vec3, time, If, smoothstep, exp, Break, modelWorldMatrixInverse, triNoise3D, pmremTexture, modelWorldMatrix } from 'three/tsl';
import { RaymarchingBox } from 'three/addons/tsl/utils/Raymarching.js';

// Volumetric cloud density calculator (simplified ellipsoid shape with warping and edge noise erosion)
const getCloudDensity = Fn( ( [ p ] ) => {

	// 1. Warp coordinate space to deform the geometric boundaries organically (Domain Warping)
	const warp = triNoise3D( p, 0.5, time.mul( 0.5 ) );
	const pWarped = p.add( vec3( warp ).sub( 0.5 ).mul( 0.4 ) );

	// 2. Base Ellipsoid Mask (wider than it is tall to look like a flat cumulus cloud)
	const baseMask = smoothstep( 0.48, 0.22, pWarped.mul( vec3( 1, 1.3, 1 ) ).length() );

	// 3. Volumetric details with slow wind drift
	const pNoise = pWarped.add( vec3( time.mul( 0.05 ), 0, time.mul( 0.02 ) ) );
	const noiseVal = triNoise3D( pNoise.mul( 1.2 ), 1.2, time.mul( 0.6 ) );

	// Erode only the edges of the cloud, keeping the center core solid
	const shape = baseMask.sub( noiseVal.mul( baseMask.pow( 2 ).oneMinus().mul( 0.48 ) ) );

	// Soft threshold to get beautiful rounded boundaries with smooth fade-out
	return smoothstep( - 0.02, 0.35, shape );

} );

const raymarchClouds = Fn( () => {

	const steps = 48;

	const finalColor = vec4( 0 );

	// Direct light source (constant direction from top-right-front, matching the reference image)
	const lightDir = vec3( 1, 1.2, 0.8 ).normalize();
	const localLightDir = modelWorldMatrixInverse.mul( vec4( lightDir, 0 ) ).xyz.normalize();

	// Direct light color matching the reference sun light
	const directLightColor = vec3( 0.5, 1.0, 1.4 );

	RaymarchingBox( steps, ( { positionRay, stepSize } ) => {

		const density = getCloudDensity( positionRay );

		If( density.greaterThan( 0.01 ), () => {

			// Shadow ray: sample density offset towards the light source in local space
			const shadowPos = positionRay.add( localLightDir.mul( 0.08 ) );
			const shadowDensity = getCloudDensity( shadowPos );

			// Dual-Lobe Beer's Law for realistic multiple scattering & light penetration
			const shadowVal = shadowDensity.mul( 10 );
			const transmittance = exp( shadowVal.negate() ).mul( 0.5 ).add( exp( shadowVal.mul( 0.1 ).negate() ).mul( 0.65 ) );

			// Calculate local normal based on positionRay relative to cloud center
			const normal = positionRay.normalize();

			// Transform normal to world space so environment directions align correctly with the sky
			const worldNormal = modelWorldMatrix.mul( vec4( normal, 0 ) ).xyz.normalize();

			// Sample ambient light dynamically in the direction of the world normal from the environment map (IBL)
			const ambientLightColor = pmremTexture( scene.environment, worldNormal, 0.9 ).rgb.mul( 1.5 );

			// Combine direct light and ambient sky contribution (offset positionRay.y by 0.5 to keep factors positive)
			const directLight = directLightColor.mul( transmittance );
			const ambientLight = ambientLightColor.mul( positionRay.y.add( 0.5 ) ).mul( density );
			const cloudColor = directLight.add( ambientLight );

			// Front-to-back blending with accumulated color (higher opacity for solid volume appearance)
			const alpha = density.mul( stepSize ).mul( 8 );
			const colSample = cloudColor.mul( alpha );

			finalColor.rgb.addAssign( finalColor.a.oneMinus().mul( colSample ) );
			finalColor.a.addAssign( finalColor.a.oneMinus().mul( alpha ) );

			// Early loop termination if cloud gets opaque
			If( finalColor.a.greaterThanEqual( 0.95 ), () => {

				Break();

			} );

		} );

	} );

	return finalColor;

} );

// Create custom cube geometry
const geometry = new THREE.BoxGeometry( 1, 1, 1 );

// Setup material with raymarched clouds, render the back side, and enable transparency
const material = new THREE.MeshBasicNodeMaterial();
material.colorNode = raymarchClouds();
material.side = THREE.BackSide;
material.transparent = true;

// Create mesh, scale, position, disable frustum culling, and add to empty scene
const mesh = new THREE.Mesh( geometry, material );
mesh.scale.set( 4, 3, 4 );
mesh.position.y = 1.6;
mesh.frustumCulled = false;
scene.add( mesh );
```

## Native

## Transpiler

The Three.js **Transpiler** is an AST-driven shader translation system that converts shader code between different shading languages. It allows developers to automatically translate legacy **GLSL** shaders into modern **TSL** (Three.js Shading Language) or native **WGSL** (WebGPU Shading Language).

<code name="glslTFnExample" default="true">glslTFn (Cross-Backend)</code>
<code name="manualTranspileExample">Manual Transpilation</code>

### Architecture

The transpiler relies on a modular architecture where a **Decoder** parses source code into an intermediate Abstract Syntax Tree (AST), the **Linker** resolves symbol dependencies, and an **Encoder** generates the target language:

| Language | Decoder | Encoder |
| :--- | :--- | :--- |
| **GLSL** | `GLSLDecoder` | - |
| **WGSL** | - | `WGSLEncoder` |
| **TSL** | - | `TSLEncoder` |

```js
import Transpiler from 'three/addons/transpiler/Transpiler.js';
import GLSLDecoder from 'three/addons/transpiler/GLSLDecoder.js';
import TSLEncoder from 'three/addons/transpiler/TSLEncoder.js';
import WGSLEncoder from 'three/addons/transpiler/WGSLEncoder.js';

const glslCode = `
	vec3 desaturate( vec3 color ) {
		vec3 lum = vec3( 0.299, 0.587, 0.114 );
		return vec3( dot( lum, color ) );
	}
`;

// Transpile GLSL to TSL JavaScript
const tslTranspiler = new Transpiler( new GLSLDecoder(), new TSLEncoder() );
const tslCode = tslTranspiler.parse( glslCode );

// Transpile GLSL to WGSL
const wgslTranspiler = new Transpiler( new GLSLDecoder(), new WGSLEncoder() );
const wgslCode = wgslTranspiler.parse( glslCode );
```

### Cross-Backend Functions: `glslTFn`

While `glslFn` runs natively on WebGL backends, WebGPU requires WGSL. By leveraging the second `builder` parameter inside a TSL `Fn()`, we can create **`glslTFn`**: a hybrid function node that detects the active renderer backend and dynamically transpiles GLSL to WGSL on WebGPU, while retaining native GLSL execution on WebGL.

```js
import Transpiler from 'three/addons/transpiler/Transpiler.js';
import GLSLDecoder from 'three/addons/transpiler/GLSLDecoder.js';
import WGSLEncoder from 'three/addons/transpiler/WGSLEncoder.js';
import { Fn, glslFn, wgslFn } from 'three/tsl';

export const glslTFn = ( code, includes = [] ) => {

	let compiledWGSLFn = null;
	let compiledGLSLFn = null;

	return Fn( ( params, builder ) => {

		// Detect active renderer backend
		if ( builder.renderer.backend.isWebGPUBackend ) {

			if ( compiledWGSLFn === null ) {

				const transpiler = new Transpiler( new GLSLDecoder(), new WGSLEncoder() );
				const wgslCode = transpiler.parse( code );

				compiledWGSLFn = wgslFn( wgslCode, includes );

			}

			return compiledWGSLFn( ...params );

		} else {

			if ( compiledGLSLFn === null ) {

				compiledGLSLFn = glslFn( code, includes );

			}

			return compiledGLSLFn( ...params );

		}

	} );

};
```

```tsl glslTFnExample
import 'scenes/shaderball';
import Transpiler from 'three/addons/transpiler/Transpiler.js';
import GLSLDecoder from 'three/addons/transpiler/GLSLDecoder.js';
import WGSLEncoder from 'three/addons/transpiler/WGSLEncoder.js';
import { Fn, glslFn, wgslFn, positionLocal, time } from 'three/tsl';

// Dynamic transpiling GLSL function helper
const glslTFn = ( code, includes = [] ) => {

	let compiledWGSLFn = null;
	let compiledGLSLFn = null;

	return Fn( ( params, builder ) => {

		if ( builder.renderer.backend.isWebGPUBackend ) {

			if ( compiledWGSLFn === null ) {

				const transpiler = new Transpiler( new GLSLDecoder(), new WGSLEncoder() );
				const wgslCode = transpiler.parse( code );

				compiledWGSLFn = wgslFn( wgslCode, includes );

			}

			return compiledWGSLFn( ...params );

		} else {

			if ( compiledGLSLFn === null ) {

				compiledGLSLFn = glslFn( code, includes );

			}

			return compiledGLSLFn( ...params );

		}

	} );

};

// Standard GLSL code running seamlessly on both WebGPU and WebGL
const verticalWaves = glslTFn( `
	vec3 verticalWaves( vec3 pos, float t ) {

		float wave = sin( pos.y * 12.0 + t * 3.0 ) * 0.5 + 0.5;

		return mix( vec3( 0.05, 0.8, 0.7 ), vec3( 0.95, 0.2, 0.4 ), wave );

	}
` );

model.material.colorNode = verticalWaves( { pos: positionLocal, t: time } );
```

```tsl manualTranspileExample
import 'scenes/shaderball';
import Transpiler from 'three/addons/transpiler/Transpiler.js';
import GLSLDecoder from 'three/addons/transpiler/GLSLDecoder.js';
import WGSLEncoder from 'three/addons/transpiler/WGSLEncoder.js';
import { wgslFn, positionLocal, time } from 'three/tsl';

// 1. Original GLSL shader code
const glslSource = `
	vec3 verticalWaves( vec3 pos, float t ) {

		float wave = sin( pos.y * 12.0 + t * 3.0 ) * 0.5 + 0.5;

		return mix( vec3( 0.05, 0.8, 0.7 ), vec3( 0.95, 0.2, 0.4 ), wave );

	}
`;

// 2. Transpile to WGSL using Transpiler
const transpiler = new Transpiler( new GLSLDecoder(), new WGSLEncoder() );
const wgslSource = transpiler.parse( glslSource );

// 3. Create native WGSL node
const verticalWavesWGSL = wgslFn( wgslSource );

model.material.colorNode = verticalWavesWGSL( { pos: positionLocal, t: time } );
```

## WGSL

**WebGPU Shading Language (WGSL)** is the native shader programming language of WebGPU. While TSL enables writing node-based shaders using pure JavaScript, Three.js also provides **`wgslFn`** to integrate raw native WGSL code directly into your TSL graphs.

Native functions declared with `wgslFn` behave like standard TSL nodes: they accept TSL expressions as inputs, output typed values, and can be composed with other native functions or node materials.

<code name="wgslBasicExample" default="true">Basic WGSL</code>
<code name="wgslIncludesExample">WGSL with Includes</code>
<code name="wgslTextureExample">WGSL Texture Sampling</code>

### Defining WGSL Functions

To define a native WGSL function, pass a standard WGSL function string to `wgslFn`. The function signature defines the input parameter names and types, as well as the return type.

::: api wgslFn( code, includes? ) : FunctionNode - Creates a native WGSL shader function node from a WGSL function definition.
- **code**: `string` - The WGSL function source code.
- **includes**: `Array<FunctionNode>` - (Optional) Array of dependency WGSL function nodes included in the generated shader. Defaults to `[]`.
:::

```js
import { wgslFn, positionLocal, time } from 'three/tsl';

// 1. Define a native WGSL function
const proceduralPattern = wgslFn( `
	fn proceduralPattern( pos: vec3<f32>, t: f32 ) -> vec3<f32> {

		let waves = sin( pos.x * 6.0 + t ) * cos( pos.y * 6.0 - t );
		let glow = sin( pos.z * 10.0 + t * 2.0 ) * 0.5 + 0.5;

		let r = sin( waves * 3.14159 ) * 0.5 + 0.5;
		let g = glow;
		let b = cos( waves * 3.14159 ) * 0.5 + 0.5;

		return vec3<f32>( r, g, b );

	}
` );

// 2. Call the function node with named parameters or positional arguments
material.colorNode = proceduralPattern( { pos: positionLocal, t: time } );
```

### Passing Parameters

WGSL functions can be called either with an object containing keys matching the function parameter names, or with positional arguments:

```js
// Named parameters (recommended for clarity)
material.colorNode = proceduralPattern( { pos: positionLocal, t: time } );

// Positional arguments
material.colorNode = proceduralPattern( positionLocal, time );
```

### Why Modular Functions?

| Aspect | Modular Functions (`wgslFn` / TSL) | Monolithic Shader Files |
| :--- | :--- | :--- |
| **Composability & Integration** | Effortlessly connects with other TSL nodes, materials, post-processing passes, and ecosystem extensions (such as `tsl-textures` or TypeGPU) with flexible parameter exchange. | Rigid structure; difficult to interface with other components or reuse without manual string manipulation and global uniforms. |
| **Maintainability** | Isolated single-responsibility functions make debugging, unit testing, and refactoring math simple without cascading side effects. | Fragile; updating logic risks breaking unrelated shader parts and requires maintaining large complex files. |
| **Automatic Imports** | Dependencies, helper functions, structs, and uniform bindings are automatically resolved and injected into the shader on demand as needed. | Requires manually maintaining `#include` directives, forward declarations, struct definitions, and strict declaration order. |
| **Tree Shaking** | Only imported and referenced functions are bundled into the application. | The entire shader file is bundled even if most logic is unused. |
| **Encapsulation** | Isolated local scope and explicit parameters; no name collisions. | Shared global namespace; frequent variable and uniform collisions. |

```tsl wgslBasicExample
import 'scenes/shaderball';
import { wgslFn, positionLocal, time } from 'three/tsl';

// Define a native WGSL function
const proceduralPattern = wgslFn( `
	fn proceduralPattern( pos: vec3<f32>, t: f32 ) -> vec3<f32> {

		let waves = sin( pos.x * 6.0 + t ) * cos( pos.y * 6.0 - t );
		let glow = sin( pos.z * 10.0 + t * 2.0 ) * 0.5 + 0.5;

		let r = sin( waves * 3.14159 ) * 0.5 + 0.5;
		let g = glow;
		let b = cos( waves * 3.14159 ) * 0.5 + 0.5;

		return vec3<f32>( r, g, b );

	}
` );

// Assign to material colorNode
model.material.colorNode = proceduralPattern( { pos: positionLocal, t: time } );
```

```tsl wgslIncludesExample
import 'scenes/shaderball';
import { wgslFn, positionLocal, time, color } from 'three/tsl';

// 1. Helper WGSL function: luminance calculation
const luminanceWGSL = wgslFn( `
	fn calcLuminance( rgb: vec3<f32> ) -> f32 {

		let weights = vec3<f32>( 0.299, 0.587, 0.114 );

		return dot( rgb, weights );

	}
` );

// 2. Main WGSL function that includes and calls the helper function
const duotoneWGSL = wgslFn( `
	fn duotone( pos: vec3<f32>, t: f32, colorA: vec3<f32>, colorB: vec3<f32> ) -> vec3<f32> {

		let rawPattern = sin( pos * 4.0 + vec3<f32>( t ) ) * 0.5 + 0.5;
		let lum = calcLuminance( rawPattern );

		return mix( colorA, colorB, lum );

	}
`, [ luminanceWGSL ] );

// 3. Invoke with named arguments
model.material.colorNode = duotoneWGSL( {
	pos: positionLocal,
	t: time,
	colorA: color( 0x0055ff ),
	colorB: color( 0xffaa00 )
} );
```

```tsl wgslTextureExample
import 'scenes/shaderball';
import * as THREE from 'three';
import { wgslFn, texture, uv, color } from 'three/tsl';

const map = new THREE.TextureLoader().load( '../examples/textures/uv_grid_opengl.jpg' );
map.wrapS = THREE.RepeatWrapping;
map.wrapT = THREE.RepeatWrapping;

// Native WGSL function receiving a texture and sampler
const sampleWGSL = wgslFn( `
	fn sampleAndTint( tex: texture_2d<f32>, texSampler: sampler, uvCoord: vec2<f32>, tintColor: vec3<f32> ) -> vec4<f32> {

		let sampled = textureSample( tex, texSampler, uvCoord * 2.0 );

		return vec4<f32>( sampled.rgb * tintColor, sampled.a );

	}
` );

const textureNode = texture( map );

model.material.colorNode = sampleWGSL( {
	tex: textureNode,
	texSampler: textureNode,
	uvCoord: uv(),
	tintColor: color( 0x00ff88 )
} );
```

## GLSL

**OpenGL Shading Language (GLSL)** is the traditional shading language of WebGL and OpenGL. Three.js provides **`glslFn`** to integrate existing or legacy GLSL function code directly into your TSL node graphs.

Using `glslFn`, you can easily reuse shader code from previous WebGL projects, Shadertoy snippets, or community libraries, allowing seamless interoperability and gradual migration to the new node system.

### Defining GLSL Functions

To define a native GLSL function, pass a standard GLSL function string to `glslFn`. The function signature defines the input parameter names and types, as well as the return type.

::: api glslFn( code, includes? ) : FunctionNode - Creates a native GLSL shader function node from a GLSL function definition.
- **code**: `string` - The GLSL function source code.
- **includes**: `Array<FunctionNode>` - (Optional) Array of dependency GLSL function nodes included in the generated shader. Defaults to `[]`.
:::

```js
import { glslFn, positionLocal, time } from 'three/tsl';

// 1. Define a native GLSL function
const proceduralGLSL = glslFn( `
	vec3 proceduralPattern( vec3 pos, float t ) {

		float waves = sin( pos.x * 6.0 + t ) * cos( pos.y * 6.0 - t );
		float glow = sin( pos.z * 10.0 + t * 2.0 ) * 0.5 + 0.5;

		float r = sin( waves * 3.14159 ) * 0.5 + 0.5;
		float g = glow;
		float b = cos( waves * 3.14159 ) * 0.5 + 0.5;

		return vec3( r, g, b );

	}
` );

// 2. Call the function node with named parameters or positional arguments
material.colorNode = proceduralGLSL( { pos: positionLocal, t: time } );
```

### Passing Parameters

GLSL functions can be called either with an object containing keys matching the function parameter names, or with positional arguments:

```js
// Named parameters (recommended for clarity)
material.colorNode = proceduralGLSL( { pos: positionLocal, t: time } );

// Positional arguments
material.colorNode = proceduralGLSL( positionLocal, time );
```

### Automatic Stage Resolution

In traditional GLSL shaders, passing data from vertex to fragment stages required manual plumbing: defining attributes, calculating projections in the vertex shader, declaring `varying` variables, and assigning values across stages.

In TSL, **Vertex Stage** and **Fragment Stage** are resolved automatically by the nodes themselves (`NodeBuilder`). When you reference nodes such as `positionWorld`, `normalView`, or `uv()` inside a fragment property (like `material.colorNode`), TSL automatically determines what geometry data must be fetched, generates the vertex calculations, and transparently routes the interpolated varyings to the fragment stage without requiring manual transportation.

### GLSL to TSL Mapping

| Vertex (GLSL) | Fragment (GLSL) | TSL Equivalent |
| :--- | :--- | :--- |
| `gl_Position` | - | `modelViewProjection` |
| `position` | `vPosition` | `positionLocal` / `positionWorld` |
| `normal` | `vNormal` | `normalLocal` / `normalWorld` |
| `uv` | `vUv` | `uv()` |
| `attribute <type> name` | `varying <type> name` | `attribute( 'name' )` |
| `modelMatrix` | - | `modelWorldMatrix` |
| `modelViewMatrix` | - | `modelViewMatrix` |
| `projectionMatrix` | - | `cameraProjectionMatrix` |
| `normalMatrix` | - | `modelNormalMatrix` |
| `varying = ...` | `vName` | `varying( node )` / `.toVarying()` |
| `position + offset` | - | `material.positionNode` |
| - | `gl_FragColor` | `material.colorNode` |
| `uniform <type> name` | `uniform <type> name` | `uniform( value )` |
| `uniform float time` | `uniform float time` | `time` |
| - | `cameraPosition` | `cameraPosition` |
| - | `texture2D( map, uv )` | `texture( map, uv() )` |
| - | `discard;` | `Discard()` / `.discard()` |
| - | `dFdx()`, `dFdy()` | `dFdx()`, `dFdy()` |




---

## Available Documentation

The following documentation pages are available in markdown format at `https://threejs.org/docs/pages/{Name}.html.md`:

### Core

- [ARButton](https://threejs.org/docs/pages/ARButton.html.md)
- [AmmoPhysics](https://threejs.org/docs/pages/AmmoPhysics.html.md)
- [Backend](https://threejs.org/docs/pages/Backend.html.md)
- [BasicLightingModel](https://threejs.org/docs/pages/BasicLightingModel.html.md)
- [BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html.md)
- [BenchGenerator](https://threejs.org/docs/pages/BenchGenerator.html.md)
- [BezierInterpolant](https://threejs.org/docs/pages/BezierInterpolant.html.md)
- [BitonicSort_BitonicSort](https://threejs.org/docs/pages/BitonicSort_BitonicSort.html.md)
- [BlendMode](https://threejs.org/docs/pages/BlendMode.html.md)
- [Bone](https://threejs.org/docs/pages/Bone.html.md)
- [BooleanKeyframeTrack](https://threejs.org/docs/pages/BooleanKeyframeTrack.html.md)
- [BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html.md)
- [BundleGroup](https://threejs.org/docs/pages/BundleGroup.html.md)
- [CCDIKSolver](https://threejs.org/docs/pages/CCDIKSolver.html.md)
- [CSM](https://threejs.org/docs/pages/CSM.html.md)
- [CSMFrustum](https://threejs.org/docs/pages/CSMFrustum.html.md)
- [CSS2DObject](https://threejs.org/docs/pages/CSS2DObject.html.md)
- [CSS2DRenderer](https://threejs.org/docs/pages/CSS2DRenderer.html.md)
- [CSS3DObject](https://threejs.org/docs/pages/CSS3DObject.html.md)
- [CSS3DRenderer](https://threejs.org/docs/pages/CSS3DRenderer.html.md)
- [CSS3DSprite](https://threejs.org/docs/pages/CSS3DSprite.html.md)
- [Cache](https://threejs.org/docs/pages/Cache.html.md)
- [CanvasTarget](https://threejs.org/docs/pages/CanvasTarget.html.md)
- [Capsule](https://threejs.org/docs/pages/Capsule.html.md)
- [CarGenerator](https://threejs.org/docs/pages/CarGenerator.html.md)
- [CinquefoilKnot](https://threejs.org/docs/pages/CinquefoilKnot.html.md)
- [CityGenerator](https://threejs.org/docs/pages/CityGenerator.html.md)
- [ClippingGroup](https://threejs.org/docs/pages/ClippingGroup.html.md)
- [Clock](https://threejs.org/docs/pages/Clock.html.md)
- [ClusteredLighting](https://threejs.org/docs/pages/ClusteredLighting.html.md)
- [ColladaComposer](https://threejs.org/docs/pages/ColladaComposer.html.md)
- [ColladaParser](https://threejs.org/docs/pages/ColladaParser.html.md)
- [ColorConverter](https://threejs.org/docs/pages/ColorConverter.html.md)
- [ColorEnvironment](https://threejs.org/docs/pages/ColorEnvironment.html.md)
- [ColorKeyframeTrack](https://threejs.org/docs/pages/ColorKeyframeTrack.html.md)
- [ColorWheel](https://threejs.org/docs/pages/ColorWheel.html.md)
- [ConvexHull](https://threejs.org/docs/pages/ConvexHull.html.md)
- [ConvexObjectBreaker](https://threejs.org/docs/pages/ConvexObjectBreaker.html.md)
- [CountingSort](https://threejs.org/docs/pages/CountingSort.html.md)
- [CubeRenderTarget](https://threejs.org/docs/pages/CubeRenderTarget.html.md)
- [CubicInterpolant](https://threejs.org/docs/pages/CubicInterpolant.html.md)
- [Cylindrical](https://threejs.org/docs/pages/Cylindrical.html.md)
- [DRACOExporter](https://threejs.org/docs/pages/DRACOExporter.html.md)
- [DataUtils](https://threejs.org/docs/pages/DataUtils.html.md)
- [DebugEnvironment](https://threejs.org/docs/pages/DebugEnvironment.html.md)
- [DecoratedTorusKnot4a](https://threejs.org/docs/pages/DecoratedTorusKnot4a.html.md)
- [DecoratedTorusKnot4b](https://threejs.org/docs/pages/DecoratedTorusKnot4b.html.md)
- [DecoratedTorusKnot5a](https://threejs.org/docs/pages/DecoratedTorusKnot5a.html.md)
- [DecoratedTorusKnot5c](https://threejs.org/docs/pages/DecoratedTorusKnot5c.html.md)
- [DirectRenderPipeline](https://threejs.org/docs/pages/DirectRenderPipeline.html.md)
- [DirectionalLightShadow](https://threejs.org/docs/pages/DirectionalLightShadow.html.md)
- [DiscreteInterpolant](https://threejs.org/docs/pages/DiscreteInterpolant.html.md)
- [DynamicLighting](https://threejs.org/docs/pages/DynamicLighting.html.md)
- [Earcut](https://threejs.org/docs/pages/Earcut.html.md)
- [EdgeSplitModifier](https://threejs.org/docs/pages/EdgeSplitModifier.html.md)
- [EffectComposer](https://threejs.org/docs/pages/EffectComposer.html.md)
- [EventDispatcher](https://threejs.org/docs/pages/EventDispatcher.html.md)
- [FaceFrame](https://threejs.org/docs/pages/FaceFrame.html.md)
- [FigureEightPolynomialKnot](https://threejs.org/docs/pages/FigureEightPolynomialKnot.html.md)
- [Float16BufferAttribute](https://threejs.org/docs/pages/Float16BufferAttribute.html.md)
- [Float32BufferAttribute](https://threejs.org/docs/pages/Float32BufferAttribute.html.md)
- [Flow](https://threejs.org/docs/pages/Flow.html.md)
- [Fog](https://threejs.org/docs/pages/Fog.html.md)
- [FogExp2](https://threejs.org/docs/pages/FogExp2.html.md)
- [Font](https://threejs.org/docs/pages/Font.html.md)
- [ForestGenerator](https://threejs.org/docs/pages/ForestGenerator.html.md)
- [FullScreenQuad](https://threejs.org/docs/pages/FullScreenQuad.html.md)
- [GLBufferAttribute](https://threejs.org/docs/pages/GLBufferAttribute.html.md)
- [GLSLNodeBuilder](https://threejs.org/docs/pages/GLSLNodeBuilder.html.md)
- [GLSLNodeFunction](https://threejs.org/docs/pages/GLSLNodeFunction.html.md)
- [GLSLNodeParser](https://threejs.org/docs/pages/GLSLNodeParser.html.md)
- [GLTFExporter](https://threejs.org/docs/pages/GLTFExporter.html.md)
- [GLTFGaussianSplatLoaderExtension](https://threejs.org/docs/pages/GLTFGaussianSplatLoaderExtension.html.md)
- [GPUComputationRenderer](https://threejs.org/docs/pages/GPUComputationRenderer.html.md)
- [GPUTimer](https://threejs.org/docs/pages/GPUTimer.html.md)
- [GaussianSplat](https://threejs.org/docs/pages/GaussianSplat.html.md)
- [GrannyKnot](https://threejs.org/docs/pages/GrannyKnot.html.md)
- [GroundedSkybox](https://threejs.org/docs/pages/GroundedSkybox.html.md)
- [Group](https://threejs.org/docs/pages/Group.html.md)
- [GutterFillGenerator](https://threejs.org/docs/pages/GutterFillGenerator.html.md)
- [Gyroscope](https://threejs.org/docs/pages/Gyroscope.html.md)
- [HTMLMesh](https://threejs.org/docs/pages/HTMLMesh.html.md)
- [HydrantGenerator](https://threejs.org/docs/pages/HydrantGenerator.html.md)
- [ImageUtils](https://threejs.org/docs/pages/ImageUtils.html.md)
- [Impostor](https://threejs.org/docs/pages/Impostor.html.md)
- [ImpostorAtlas](https://threejs.org/docs/pages/ImpostorAtlas.html.md)
- [ImprovedNoise](https://threejs.org/docs/pages/ImprovedNoise.html.md)
- [IndirectStorageBufferAttribute](https://threejs.org/docs/pages/IndirectStorageBufferAttribute.html.md)
- [Info](https://threejs.org/docs/pages/Info.html.md)
- [InspectorBase](https://threejs.org/docs/pages/InspectorBase.html.md)
- [InstancedBufferAttribute](https://threejs.org/docs/pages/InstancedBufferAttribute.html.md)
- [InstancedFlow](https://threejs.org/docs/pages/InstancedFlow.html.md)
- [InstancedInterleavedBuffer](https://threejs.org/docs/pages/InstancedInterleavedBuffer.html.md)
- [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html.md)
- [Int16BufferAttribute](https://threejs.org/docs/pages/Int16BufferAttribute.html.md)
- [Int32BufferAttribute](https://threejs.org/docs/pages/Int32BufferAttribute.html.md)
- [Int8BufferAttribute](https://threejs.org/docs/pages/Int8BufferAttribute.html.md)
- [InteractionManager](https://threejs.org/docs/pages/InteractionManager.html.md)
- [InteractiveGroup](https://threejs.org/docs/pages/InteractiveGroup.html.md)
- [InterleavedBuffer](https://threejs.org/docs/pages/InterleavedBuffer.html.md)
- [InterleavedBufferAttribute](https://threejs.org/docs/pages/InterleavedBufferAttribute.html.md)
- [Interpolant](https://threejs.org/docs/pages/Interpolant.html.md)
- [JoltPhysics](https://threejs.org/docs/pages/JoltPhysics.html.md)
- [KTX2Exporter](https://threejs.org/docs/pages/KTX2Exporter.html.md)
- [KeyframeTrack](https://threejs.org/docs/pages/KeyframeTrack.html.md)
- [LDrawUtils](https://threejs.org/docs/pages/LDrawUtils.html.md)
- [LOD](https://threejs.org/docs/pages/LOD.html.md)
- [LUT3DStyle](https://threejs.org/docs/pages/LUT3DStyle.html.md)
- [Layers](https://threejs.org/docs/pages/Layers.html.md)
- [Lensflare](https://threejs.org/docs/pages/Lensflare.html.md)
- [LensflareElement](https://threejs.org/docs/pages/LensflareElement.html.md)
- [LensflareMesh](https://threejs.org/docs/pages/LensflareMesh.html.md)
- [LightMapper](https://threejs.org/docs/pages/LightMapper.html.md)
- [LightProbe](https://threejs.org/docs/pages/LightProbe.html.md)
- [LightProbeGenerator](https://threejs.org/docs/pages/LightProbeGenerator.html.md)
- [LightProbeGrid](https://threejs.org/docs/pages/LightProbeGrid.html.md)
- [LightProbeGridHelperWebGL](https://threejs.org/docs/pages/LightProbeGridHelperWebGL.html.md)
- [LightProbeGridVoxelBaker](https://threejs.org/docs/pages/LightProbeGridVoxelBaker.html.md)
- [LightProbeGridWebGL](https://threejs.org/docs/pages/LightProbeGridWebGL.html.md)
- [LightShadow](https://threejs.org/docs/pages/LightShadow.html.md)
- [LightingModel](https://threejs.org/docs/pages/LightingModel.html.md)
- [Line](https://threejs.org/docs/pages/Line.html.md)
- [Line2](https://threejs.org/docs/pages/Line2.html.md)
- [Line3](https://threejs.org/docs/pages/Line3.html.md)
- [LineLoop](https://threejs.org/docs/pages/LineLoop.html.md)
- [LineSegments](https://threejs.org/docs/pages/LineSegments.html.md)
- [LineSegments2](https://threejs.org/docs/pages/LineSegments2.html.md)
- [LinearInterpolant](https://threejs.org/docs/pages/LinearInterpolant.html.md)
- [LoaderUtils](https://threejs.org/docs/pages/LoaderUtils.html.md)
- [LoadingManager](https://threejs.org/docs/pages/LoadingManager.html.md)
- [LoadingScreen](https://threejs.org/docs/pages/LoadingScreen.html.md)
- [Lut](https://threejs.org/docs/pages/Lut.html.md)
- [MD2Character](https://threejs.org/docs/pages/MD2Character.html.md)
- [MD2CharacterComplex](https://threejs.org/docs/pages/MD2CharacterComplex.html.md)
- [MarchingCubes](https://threejs.org/docs/pages/MarchingCubes.html.md)
- [MathUtils](https://threejs.org/docs/pages/MathUtils.html.md)
- [Mesh](https://threejs.org/docs/pages/Mesh.html.md)
- [MeshSurfaceSampler](https://threejs.org/docs/pages/MeshSurfaceSampler.html.md)
- [MeshletDrawingPipeline](https://threejs.org/docs/pages/MeshletDrawingPipeline.html.md)
- [Module](https://threejs.org/docs/pages/Module.html.md)
- [MorphAnimMesh](https://threejs.org/docs/pages/MorphAnimMesh.html.md)
- [MorphBlendMesh](https://threejs.org/docs/pages/MorphBlendMesh.html.md)
- [NURBSSurface](https://threejs.org/docs/pages/NURBSSurface.html.md)
- [NURBSVolume](https://threejs.org/docs/pages/NURBSVolume.html.md)
- [NodeAttribute](https://threejs.org/docs/pages/NodeAttribute.html.md)
- [NodeBuilder](https://threejs.org/docs/pages/NodeBuilder.html.md)
- [NodeCache](https://threejs.org/docs/pages/NodeCache.html.md)
- [NodeCode](https://threejs.org/docs/pages/NodeCode.html.md)
- [NodeError](https://threejs.org/docs/pages/NodeError.html.md)
- [NodeFrame](https://threejs.org/docs/pages/NodeFrame.html.md)
- [NodeFunction](https://threejs.org/docs/pages/NodeFunction.html.md)
- [NodeFunctionInput](https://threejs.org/docs/pages/NodeFunctionInput.html.md)
- [NodeMaterialInstance](https://threejs.org/docs/pages/NodeMaterialInstance.html.md)
- [NodeMaterialObserver](https://threejs.org/docs/pages/NodeMaterialObserver.html.md)
- [NodeParser](https://threejs.org/docs/pages/NodeParser.html.md)
- [NodeUniform](https://threejs.org/docs/pages/NodeUniform.html.md)
- [NodeVar](https://threejs.org/docs/pages/NodeVar.html.md)
- [NodeVarying](https://threejs.org/docs/pages/NodeVarying.html.md)
- [NumberKeyframeTrack](https://threejs.org/docs/pages/NumberKeyframeTrack.html.md)
- [OBB](https://threejs.org/docs/pages/OBB.html.md)
- [OBJExporter](https://threejs.org/docs/pages/OBJExporter.html.md)
- [Object3D](https://threejs.org/docs/pages/Object3D.html.md)
- [Octree](https://threejs.org/docs/pages/Octree.html.md)
- [OculusHandModel](https://threejs.org/docs/pages/OculusHandModel.html.md)
- [OculusHandPointerModel](https://threejs.org/docs/pages/OculusHandPointerModel.html.md)
- [PLYExporter](https://threejs.org/docs/pages/PLYExporter.html.md)
- [PMREMGenerator](https://threejs.org/docs/pages/PMREMGenerator.html.md)
- [Path](https://threejs.org/docs/pages/Path.html.md)
- [PersonGenerator](https://threejs.org/docs/pages/PersonGenerator.html.md)
- [PhongLightingModel](https://threejs.org/docs/pages/PhongLightingModel.html.md)
- [PhysicalLightingModel](https://threejs.org/docs/pages/PhysicalLightingModel.html.md)
- [PointLightShadow](https://threejs.org/docs/pages/PointLightShadow.html.md)
- [Points](https://threejs.org/docs/pages/Points.html.md)
- [PostProcessing](https://threejs.org/docs/pages/PostProcessing.html.md)
- [PrefixSum](https://threejs.org/docs/pages/PrefixSum.html.md)
- [Projector](https://threejs.org/docs/pages/Projector.html.md)
- [PropertyBinding](https://threejs.org/docs/pages/PropertyBinding.html.md)
- [PropertyMixer](https://threejs.org/docs/pages/PropertyMixer.html.md)
- [QuadMesh](https://threejs.org/docs/pages/QuadMesh.html.md)
- [RapierPhysics](https://threejs.org/docs/pages/RapierPhysics.html.md)
- [ReadbackBuffer](https://threejs.org/docs/pages/ReadbackBuffer.html.md)
- [RectAreaLightTexturesLib](https://threejs.org/docs/pages/RectAreaLightTexturesLib.html.md)
- [RectAreaLightUniformsLib](https://threejs.org/docs/pages/RectAreaLightUniformsLib.html.md)
- [Reflector](https://threejs.org/docs/pages/Reflector.html.md)
- [RenderPipeline](https://threejs.org/docs/pages/RenderPipeline.html.md)
- [RenderTarget](https://threejs.org/docs/pages/RenderTarget.html.md)
- [RenderTarget3D](https://threejs.org/docs/pages/RenderTarget3D.html.md)
- [Renderer](https://threejs.org/docs/pages/Renderer.html.md)
- [RoomEnvironment](https://threejs.org/docs/pages/RoomEnvironment.html.md)
- [SSSLightingModel](https://threejs.org/docs/pages/SSSLightingModel.html.md)
- [STLExporter](https://threejs.org/docs/pages/STLExporter.html.md)
- [SVGObject](https://threejs.org/docs/pages/SVGObject.html.md)
- [SVGRenderer](https://threejs.org/docs/pages/SVGRenderer.html.md)
- [Scene](https://threejs.org/docs/pages/Scene.html.md)
- [SceneOptimizer](https://threejs.org/docs/pages/SceneOptimizer.html.md)
- [Sculptor](https://threejs.org/docs/pages/Sculptor.html.md)
- [SeamStitchGenerator](https://threejs.org/docs/pages/SeamStitchGenerator.html.md)
- [SelectionBox](https://threejs.org/docs/pages/SelectionBox.html.md)
- [ShadowMapViewer](https://threejs.org/docs/pages/ShadowMapViewer.html.md)
- [ShadowMaskModel](https://threejs.org/docs/pages/ShadowMaskModel.html.md)
- [ShadowMesh](https://threejs.org/docs/pages/ShadowMesh.html.md)
- [Shape](https://threejs.org/docs/pages/Shape.html.md)
- [ShapePath](https://threejs.org/docs/pages/ShapePath.html.md)
- [ShapeUtils](https://threejs.org/docs/pages/ShapeUtils.html.md)
- [SidewalkGenerator](https://threejs.org/docs/pages/SidewalkGenerator.html.md)
- [SimplexNoise](https://threejs.org/docs/pages/SimplexNoise.html.md)
- [SimplifyModifier](https://threejs.org/docs/pages/SimplifyModifier.html.md)
- [Skeleton](https://threejs.org/docs/pages/Skeleton.html.md)
- [SkinnedMesh](https://threejs.org/docs/pages/SkinnedMesh.html.md)
- [Sky](https://threejs.org/docs/pages/Sky.html.md)
- [SkyMesh](https://threejs.org/docs/pages/SkyMesh.html.md)
- [SkyscraperGenerator](https://threejs.org/docs/pages/SkyscraperGenerator.html.md)
- [Source](https://threejs.org/docs/pages/Source.html.md)
- [Spherical](https://threejs.org/docs/pages/Spherical.html.md)
- [SphericalHarmonics3](https://threejs.org/docs/pages/SphericalHarmonics3.html.md)
- [SpotLightShadow](https://threejs.org/docs/pages/SpotLightShadow.html.md)
- [Sprite](https://threejs.org/docs/pages/Sprite.html.md)
- [StackTrace](https://threejs.org/docs/pages/StackTrace.html.md)
- [StandardDrawingPipeline](https://threejs.org/docs/pages/StandardDrawingPipeline.html.md)
- [StandardNodeLibrary](https://threejs.org/docs/pages/StandardNodeLibrary.html.md)
- [StorageBufferAttribute](https://threejs.org/docs/pages/StorageBufferAttribute.html.md)
- [StorageInstancedBufferAttribute](https://threejs.org/docs/pages/StorageInstancedBufferAttribute.html.md)
- [StreetTreeGenerator](https://threejs.org/docs/pages/StreetTreeGenerator.html.md)
- [StreetlightGenerator](https://threejs.org/docs/pages/StreetlightGenerator.html.md)
- [StringKeyframeTrack](https://threejs.org/docs/pages/StringKeyframeTrack.html.md)
- [SunLightShadow](https://threejs.org/docs/pages/SunLightShadow.html.md)
- [TSL](https://threejs.org/docs/pages/TSL.html.md)
- [Tab](https://threejs.org/docs/pages/Tab.html.md)
- [TerrainGenerator](https://threejs.org/docs/pages/TerrainGenerator.html.md)
- [TessellateModifier](https://threejs.org/docs/pages/TessellateModifier.html.md)
- [TextureSource](https://threejs.org/docs/pages/TextureSource.html.md)
- [TextureUtils](https://threejs.org/docs/pages/TextureUtils.html.md)
- [TileCreasedNormalsPlugin](https://threejs.org/docs/pages/TileCreasedNormalsPlugin.html.md)
- [Timer](https://threejs.org/docs/pages/Timer.html.md)
- [TimestampQueryPool](https://threejs.org/docs/pages/TimestampQueryPool.html.md)
- [ToonLightingModel](https://threejs.org/docs/pages/ToonLightingModel.html.md)
- [TorusKnot](https://threejs.org/docs/pages/TorusKnot.html.md)
- [TrafficlightGenerator](https://threejs.org/docs/pages/TrafficlightGenerator.html.md)
- [Transpiler](https://threejs.org/docs/pages/Transpiler.html.md)
- [TrashcanGenerator](https://threejs.org/docs/pages/TrashcanGenerator.html.md)
- [TreeGenerator](https://threejs.org/docs/pages/TreeGenerator.html.md)
- [TrefoilKnot](https://threejs.org/docs/pages/TrefoilKnot.html.md)
- [TrefoilPolynomialKnot](https://threejs.org/docs/pages/TrefoilPolynomialKnot.html.md)
- [TubePainter](https://threejs.org/docs/pages/TubePainter.html.md)
- [USDComposer](https://threejs.org/docs/pages/USDComposer.html.md)
- [USDZExporter](https://threejs.org/docs/pages/USDZExporter.html.md)
- [Uint16BufferAttribute](https://threejs.org/docs/pages/Uint16BufferAttribute.html.md)
- [Uint32BufferAttribute](https://threejs.org/docs/pages/Uint32BufferAttribute.html.md)
- [Uint8BufferAttribute](https://threejs.org/docs/pages/Uint8BufferAttribute.html.md)
- [Uint8ClampedBufferAttribute](https://threejs.org/docs/pages/Uint8ClampedBufferAttribute.html.md)
- [Uniform](https://threejs.org/docs/pages/Uniform.html.md)
- [UniformsGroup](https://threejs.org/docs/pages/UniformsGroup.html.md)
- [VRButton](https://threejs.org/docs/pages/VRButton.html.md)
- [VXGIVolume](https://threejs.org/docs/pages/VXGIVolume.html.md)
- [VisibilityBufferDrawingPipeline](https://threejs.org/docs/pages/VisibilityBufferDrawingPipeline.html.md)
- [Volume](https://threejs.org/docs/pages/Volume.html.md)
- [VolumeSlice](https://threejs.org/docs/pages/VolumeSlice.html.md)
- [VolumetricLightingModel](https://threejs.org/docs/pages/VolumetricLightingModel.html.md)
- [WGSLNodeBuilder](https://threejs.org/docs/pages/WGSLNodeBuilder.html.md)
- [WGSLNodeFunction](https://threejs.org/docs/pages/WGSLNodeFunction.html.md)
- [WGSLNodeParser](https://threejs.org/docs/pages/WGSLNodeParser.html.md)
- [Water](https://threejs.org/docs/pages/Water.html.md)
- [WaterMesh](https://threejs.org/docs/pages/WaterMesh.html.md)
- [WebGL](https://threejs.org/docs/pages/WebGL.html.md)
- [WebGL3DRenderTarget](https://threejs.org/docs/pages/WebGL3DRenderTarget.html.md)
- [WebGLArrayRenderTarget](https://threejs.org/docs/pages/WebGLArrayRenderTarget.html.md)
- [WebGLCubeRenderTarget](https://threejs.org/docs/pages/WebGLCubeRenderTarget.html.md)
- [WebGLNodesHandler](https://threejs.org/docs/pages/WebGLNodesHandler.html.md)
- [WebGLRenderTarget](https://threejs.org/docs/pages/WebGLRenderTarget.html.md)
- [WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html.md)
- [WebGLTimestampQueryPool](https://threejs.org/docs/pages/WebGLTimestampQueryPool.html.md)
- [WebGPU](https://threejs.org/docs/pages/WebGPU.html.md)
- [WebGPURenderer](https://threejs.org/docs/pages/WebGPURenderer.html.md)
- [WebGPUTimestampQueryPool](https://threejs.org/docs/pages/WebGPUTimestampQueryPool.html.md)
- [Wireframe](https://threejs.org/docs/pages/Wireframe.html.md)
- [WireframeGeometry2](https://threejs.org/docs/pages/WireframeGeometry2.html.md)
- [WorkerPool](https://threejs.org/docs/pages/WorkerPool.html.md)

### Cameras

- [ArrayCamera](https://threejs.org/docs/pages/ArrayCamera.html.md)
- [Camera](https://threejs.org/docs/pages/Camera.html.md)
- [CubeCamera](https://threejs.org/docs/pages/CubeCamera.html.md)
- [OrthographicCamera](https://threejs.org/docs/pages/OrthographicCamera.html.md)
- [PerspectiveCamera](https://threejs.org/docs/pages/PerspectiveCamera.html.md)
- [StereoCamera](https://threejs.org/docs/pages/StereoCamera.html.md)

### Lights

- [AmbientLight](https://threejs.org/docs/pages/AmbientLight.html.md)
- [DirectionalLight](https://threejs.org/docs/pages/DirectionalLight.html.md)
- [HemisphereLight](https://threejs.org/docs/pages/HemisphereLight.html.md)
- [IESSpotLight](https://threejs.org/docs/pages/IESSpotLight.html.md)
- [Light](https://threejs.org/docs/pages/Light.html.md)
- [PointLight](https://threejs.org/docs/pages/PointLight.html.md)
- [ProjectorLight](https://threejs.org/docs/pages/ProjectorLight.html.md)
- [RectAreaLight](https://threejs.org/docs/pages/RectAreaLight.html.md)
- [SpotLight](https://threejs.org/docs/pages/SpotLight.html.md)
- [SunLight](https://threejs.org/docs/pages/SunLight.html.md)
- [XREstimatedLight](https://threejs.org/docs/pages/XREstimatedLight.html.md)

### Materials

- [LDrawConditionalLineMaterial](https://threejs.org/docs/pages/LDrawConditionalLineMaterial.html.md)
- [Line2NodeMaterial](https://threejs.org/docs/pages/Line2NodeMaterial.html.md)
- [LineBasicMaterial](https://threejs.org/docs/pages/LineBasicMaterial.html.md)
- [LineBasicNodeMaterial](https://threejs.org/docs/pages/LineBasicNodeMaterial.html.md)
- [LineDashedMaterial](https://threejs.org/docs/pages/LineDashedMaterial.html.md)
- [LineDashedNodeMaterial](https://threejs.org/docs/pages/LineDashedNodeMaterial.html.md)
- [LineMaterial](https://threejs.org/docs/pages/LineMaterial.html.md)
- [Material](https://threejs.org/docs/pages/Material.html.md)
- [MeshBasicMaterial](https://threejs.org/docs/pages/MeshBasicMaterial.html.md)
- [MeshBasicNodeMaterial](https://threejs.org/docs/pages/MeshBasicNodeMaterial.html.md)
- [MeshDepthMaterial](https://threejs.org/docs/pages/MeshDepthMaterial.html.md)
- [MeshDistanceMaterial](https://threejs.org/docs/pages/MeshDistanceMaterial.html.md)
- [MeshLambertMaterial](https://threejs.org/docs/pages/MeshLambertMaterial.html.md)
- [MeshLambertNodeMaterial](https://threejs.org/docs/pages/MeshLambertNodeMaterial.html.md)
- [MeshMatcapMaterial](https://threejs.org/docs/pages/MeshMatcapMaterial.html.md)
- [MeshMatcapNodeMaterial](https://threejs.org/docs/pages/MeshMatcapNodeMaterial.html.md)
- [MeshNormalMaterial](https://threejs.org/docs/pages/MeshNormalMaterial.html.md)
- [MeshNormalNodeMaterial](https://threejs.org/docs/pages/MeshNormalNodeMaterial.html.md)
- [MeshPhongMaterial](https://threejs.org/docs/pages/MeshPhongMaterial.html.md)
- [MeshPhongNodeMaterial](https://threejs.org/docs/pages/MeshPhongNodeMaterial.html.md)
- [MeshPhysicalMaterial](https://threejs.org/docs/pages/MeshPhysicalMaterial.html.md)
- [MeshPhysicalNodeMaterial](https://threejs.org/docs/pages/MeshPhysicalNodeMaterial.html.md)
- [MeshSSSNodeMaterial](https://threejs.org/docs/pages/MeshSSSNodeMaterial.html.md)
- [MeshStandardMaterial](https://threejs.org/docs/pages/MeshStandardMaterial.html.md)
- [MeshStandardNodeMaterial](https://threejs.org/docs/pages/MeshStandardNodeMaterial.html.md)
- [MeshToonMaterial](https://threejs.org/docs/pages/MeshToonMaterial.html.md)
- [MeshToonNodeMaterial](https://threejs.org/docs/pages/MeshToonNodeMaterial.html.md)
- [NodeMaterial](https://threejs.org/docs/pages/NodeMaterial.html.md)
- [PointsMaterial](https://threejs.org/docs/pages/PointsMaterial.html.md)
- [PointsNodeMaterial](https://threejs.org/docs/pages/PointsNodeMaterial.html.md)
- [RawShaderMaterial](https://threejs.org/docs/pages/RawShaderMaterial.html.md)
- [ShaderMaterial](https://threejs.org/docs/pages/ShaderMaterial.html.md)
- [ShadowMaterial](https://threejs.org/docs/pages/ShadowMaterial.html.md)
- [ShadowNodeMaterial](https://threejs.org/docs/pages/ShadowNodeMaterial.html.md)
- [SpriteMaterial](https://threejs.org/docs/pages/SpriteMaterial.html.md)
- [SpriteNodeMaterial](https://threejs.org/docs/pages/SpriteNodeMaterial.html.md)
- [VolumeNodeMaterial](https://threejs.org/docs/pages/VolumeNodeMaterial.html.md)
- [WoodNodeMaterial](https://threejs.org/docs/pages/WoodNodeMaterial.html.md)

### Geometries

- [BoxGeometry](https://threejs.org/docs/pages/BoxGeometry.html.md)
- [BoxLineGeometry](https://threejs.org/docs/pages/BoxLineGeometry.html.md)
- [BufferGeometry](https://threejs.org/docs/pages/BufferGeometry.html.md)
- [CapsuleGeometry](https://threejs.org/docs/pages/CapsuleGeometry.html.md)
- [CircleGeometry](https://threejs.org/docs/pages/CircleGeometry.html.md)
- [ConeGeometry](https://threejs.org/docs/pages/ConeGeometry.html.md)
- [ConvexGeometry](https://threejs.org/docs/pages/ConvexGeometry.html.md)
- [CylinderGeometry](https://threejs.org/docs/pages/CylinderGeometry.html.md)
- [DecalGeometry](https://threejs.org/docs/pages/DecalGeometry.html.md)
- [DodecahedronGeometry](https://threejs.org/docs/pages/DodecahedronGeometry.html.md)
- [EdgesGeometry](https://threejs.org/docs/pages/EdgesGeometry.html.md)
- [ExtrudeGeometry](https://threejs.org/docs/pages/ExtrudeGeometry.html.md)
- [IcosahedronGeometry](https://threejs.org/docs/pages/IcosahedronGeometry.html.md)
- [InstancedBufferGeometry](https://threejs.org/docs/pages/InstancedBufferGeometry.html.md)
- [LatheGeometry](https://threejs.org/docs/pages/LatheGeometry.html.md)
- [LineGeometry](https://threejs.org/docs/pages/LineGeometry.html.md)
- [LineSegmentsGeometry](https://threejs.org/docs/pages/LineSegmentsGeometry.html.md)
- [LoftGeometry](https://threejs.org/docs/pages/LoftGeometry.html.md)
- [OctahedronGeometry](https://threejs.org/docs/pages/OctahedronGeometry.html.md)
- [ParametricGeometry](https://threejs.org/docs/pages/ParametricGeometry.html.md)
- [PlaneGeometry](https://threejs.org/docs/pages/PlaneGeometry.html.md)
- [PolyhedronGeometry](https://threejs.org/docs/pages/PolyhedronGeometry.html.md)
- [RingGeometry](https://threejs.org/docs/pages/RingGeometry.html.md)
- [RollerCoasterGeometry](https://threejs.org/docs/pages/RollerCoasterGeometry.html.md)
- [RollerCoasterLiftersGeometry](https://threejs.org/docs/pages/RollerCoasterLiftersGeometry.html.md)
- [RollerCoasterShadowGeometry](https://threejs.org/docs/pages/RollerCoasterShadowGeometry.html.md)
- [RoundedBoxGeometry](https://threejs.org/docs/pages/RoundedBoxGeometry.html.md)
- [ShapeGeometry](https://threejs.org/docs/pages/ShapeGeometry.html.md)
- [SkyGeometry](https://threejs.org/docs/pages/SkyGeometry.html.md)
- [SphereGeometry](https://threejs.org/docs/pages/SphereGeometry.html.md)
- [TeapotGeometry](https://threejs.org/docs/pages/TeapotGeometry.html.md)
- [TetrahedronGeometry](https://threejs.org/docs/pages/TetrahedronGeometry.html.md)
- [TextGeometry](https://threejs.org/docs/pages/TextGeometry.html.md)
- [TorusGeometry](https://threejs.org/docs/pages/TorusGeometry.html.md)
- [TorusKnotGeometry](https://threejs.org/docs/pages/TorusKnotGeometry.html.md)
- [TreesGeometry](https://threejs.org/docs/pages/TreesGeometry.html.md)
- [TubeGeometry](https://threejs.org/docs/pages/TubeGeometry.html.md)
- [WireframeGeometry](https://threejs.org/docs/pages/WireframeGeometry.html.md)

### Textures

- [CanvasTexture](https://threejs.org/docs/pages/CanvasTexture.html.md)
- [CompressedArrayTexture](https://threejs.org/docs/pages/CompressedArrayTexture.html.md)
- [CompressedCubeTexture](https://threejs.org/docs/pages/CompressedCubeTexture.html.md)
- [CompressedTexture](https://threejs.org/docs/pages/CompressedTexture.html.md)
- [CubeDepthTexture](https://threejs.org/docs/pages/CubeDepthTexture.html.md)
- [CubeTexture](https://threejs.org/docs/pages/CubeTexture.html.md)
- [Data3DTexture](https://threejs.org/docs/pages/Data3DTexture.html.md)
- [DataArrayTexture](https://threejs.org/docs/pages/DataArrayTexture.html.md)
- [DataTexture](https://threejs.org/docs/pages/DataTexture.html.md)
- [DepthTexture](https://threejs.org/docs/pages/DepthTexture.html.md)
- [ExternalTexture](https://threejs.org/docs/pages/ExternalTexture.html.md)
- [FlakesTexture](https://threejs.org/docs/pages/FlakesTexture.html.md)
- [FramebufferTexture](https://threejs.org/docs/pages/FramebufferTexture.html.md)
- [HTMLTexture](https://threejs.org/docs/pages/HTMLTexture.html.md)
- [Storage3DTexture](https://threejs.org/docs/pages/Storage3DTexture.html.md)
- [StorageArrayTexture](https://threejs.org/docs/pages/StorageArrayTexture.html.md)
- [StorageTexture](https://threejs.org/docs/pages/StorageTexture.html.md)
- [Texture](https://threejs.org/docs/pages/Texture.html.md)
- [VideoFrameTexture](https://threejs.org/docs/pages/VideoFrameTexture.html.md)
- [VideoTexture](https://threejs.org/docs/pages/VideoTexture.html.md)

### Loaders

- [AMFLoader](https://threejs.org/docs/pages/AMFLoader.html.md)
- [AnimationLoader](https://threejs.org/docs/pages/AnimationLoader.html.md)
- [AudioLoader](https://threejs.org/docs/pages/AudioLoader.html.md)
- [BVHLoader](https://threejs.org/docs/pages/BVHLoader.html.md)
- [BufferGeometryLoader](https://threejs.org/docs/pages/BufferGeometryLoader.html.md)
- [ColladaLoader](https://threejs.org/docs/pages/ColladaLoader.html.md)
- [CompressedTextureLoader](https://threejs.org/docs/pages/CompressedTextureLoader.html.md)
- [CubeTextureLoader](https://threejs.org/docs/pages/CubeTextureLoader.html.md)
- [DDSLoader](https://threejs.org/docs/pages/DDSLoader.html.md)
- [DRACOLoader](https://threejs.org/docs/pages/DRACOLoader.html.md)
- [DataTextureLoader](https://threejs.org/docs/pages/DataTextureLoader.html.md)
- [EXRLoader](https://threejs.org/docs/pages/EXRLoader.html.md)
- [FBXLoader](https://threejs.org/docs/pages/FBXLoader.html.md)
- [FileLoader](https://threejs.org/docs/pages/FileLoader.html.md)
- [FontLoader](https://threejs.org/docs/pages/FontLoader.html.md)
- [GCodeLoader](https://threejs.org/docs/pages/GCodeLoader.html.md)
- [GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html.md)
- [GaussianSplatPLYLoader](https://threejs.org/docs/pages/GaussianSplatPLYLoader.html.md)
- [HDRCubeTextureLoader](https://threejs.org/docs/pages/HDRCubeTextureLoader.html.md)
- [HDRLoader](https://threejs.org/docs/pages/HDRLoader.html.md)
- [IESLoader](https://threejs.org/docs/pages/IESLoader.html.md)
- [ImageBitmapLoader](https://threejs.org/docs/pages/ImageBitmapLoader.html.md)
- [ImageLoader](https://threejs.org/docs/pages/ImageLoader.html.md)
- [JXLLoader](https://threejs.org/docs/pages/JXLLoader.html.md)
- [KMZLoader](https://threejs.org/docs/pages/KMZLoader.html.md)
- [KSPLATLoader](https://threejs.org/docs/pages/KSPLATLoader.html.md)
- [KTX2Loader](https://threejs.org/docs/pages/KTX2Loader.html.md)
- [KTXLoader](https://threejs.org/docs/pages/KTXLoader.html.md)
- [LDrawLoader](https://threejs.org/docs/pages/LDrawLoader.html.md)
- [LUT3dlLoader](https://threejs.org/docs/pages/LUT3dlLoader.html.md)
- [LUTCubeLoader](https://threejs.org/docs/pages/LUTCubeLoader.html.md)
- [LUTImageLoader](https://threejs.org/docs/pages/LUTImageLoader.html.md)
- [LWOLoader](https://threejs.org/docs/pages/LWOLoader.html.md)
- [Loader](https://threejs.org/docs/pages/Loader.html.md)
- [MD2Loader](https://threejs.org/docs/pages/MD2Loader.html.md)
- [MDDLoader](https://threejs.org/docs/pages/MDDLoader.html.md)
- [MTLLoader](https://threejs.org/docs/pages/MTLLoader.html.md)
- [MaterialLoader](https://threejs.org/docs/pages/MaterialLoader.html.md)
- [MaterialXLoader](https://threejs.org/docs/pages/MaterialXLoader.html.md)
- [NRRDLoader](https://threejs.org/docs/pages/NRRDLoader.html.md)
- [NodeLoader](https://threejs.org/docs/pages/NodeLoader.html.md)
- [NodeMaterialLoader](https://threejs.org/docs/pages/NodeMaterialLoader.html.md)
- [NodeObjectLoader](https://threejs.org/docs/pages/NodeObjectLoader.html.md)
- [OBJLoader](https://threejs.org/docs/pages/OBJLoader.html.md)
- [ObjectLoader](https://threejs.org/docs/pages/ObjectLoader.html.md)
- [PCDLoader](https://threejs.org/docs/pages/PCDLoader.html.md)
- [PDBLoader](https://threejs.org/docs/pages/PDBLoader.html.md)
- [PLYLoader](https://threejs.org/docs/pages/PLYLoader.html.md)
- [PVRLoader](https://threejs.org/docs/pages/PVRLoader.html.md)
- [Rhino3dmLoader](https://threejs.org/docs/pages/Rhino3dmLoader.html.md)
- [SPLATLoader](https://threejs.org/docs/pages/SPLATLoader.html.md)
- [SPZLoader](https://threejs.org/docs/pages/SPZLoader.html.md)
- [STLLoader](https://threejs.org/docs/pages/STLLoader.html.md)
- [SVGLoader](https://threejs.org/docs/pages/SVGLoader.html.md)
- [TDSLoader](https://threejs.org/docs/pages/TDSLoader.html.md)
- [TGALoader](https://threejs.org/docs/pages/TGALoader.html.md)
- [TIFFLoader](https://threejs.org/docs/pages/TIFFLoader.html.md)
- [TTFLoader](https://threejs.org/docs/pages/TTFLoader.html.md)
- [TextureLoader](https://threejs.org/docs/pages/TextureLoader.html.md)
- [ThreeMFLoader](https://threejs.org/docs/pages/ThreeMFLoader.html.md)
- [USDLoader](https://threejs.org/docs/pages/USDLoader.html.md)
- [UltraHDRLoader](https://threejs.org/docs/pages/UltraHDRLoader.html.md)
- [VOXLoader](https://threejs.org/docs/pages/VOXLoader.html.md)
- [VRMLLoader](https://threejs.org/docs/pages/VRMLLoader.html.md)
- [VTKLoader](https://threejs.org/docs/pages/VTKLoader.html.md)
- [XYZLoader](https://threejs.org/docs/pages/XYZLoader.html.md)

### Controls

- [ArcballControls](https://threejs.org/docs/pages/ArcballControls.html.md)
- [Controls](https://threejs.org/docs/pages/Controls.html.md)
- [DragControls](https://threejs.org/docs/pages/DragControls.html.md)
- [FirstPersonControls](https://threejs.org/docs/pages/FirstPersonControls.html.md)
- [FlyControls](https://threejs.org/docs/pages/FlyControls.html.md)
- [MapControls](https://threejs.org/docs/pages/MapControls.html.md)
- [OrbitControls](https://threejs.org/docs/pages/OrbitControls.html.md)
- [PointerLockControls](https://threejs.org/docs/pages/PointerLockControls.html.md)
- [TrackballControls](https://threejs.org/docs/pages/TrackballControls.html.md)
- [TransformControls](https://threejs.org/docs/pages/TransformControls.html.md)

### Helpers

- [AnimationPathHelper](https://threejs.org/docs/pages/AnimationPathHelper.html.md)
- [ArrowHelper](https://threejs.org/docs/pages/ArrowHelper.html.md)
- [AxesHelper](https://threejs.org/docs/pages/AxesHelper.html.md)
- [Box3Helper](https://threejs.org/docs/pages/Box3Helper.html.md)
- [BoxHelper](https://threejs.org/docs/pages/BoxHelper.html.md)
- [CCDIKHelper](https://threejs.org/docs/pages/CCDIKHelper.html.md)
- [CSMHelper](https://threejs.org/docs/pages/CSMHelper.html.md)
- [CameraHelper](https://threejs.org/docs/pages/CameraHelper.html.md)
- [DirectionalLightHelper](https://threejs.org/docs/pages/DirectionalLightHelper.html.md)
- [GridHelper](https://threejs.org/docs/pages/GridHelper.html.md)
- [HemisphereLightHelper](https://threejs.org/docs/pages/HemisphereLightHelper.html.md)
- [LightProbeHelper](https://threejs.org/docs/pages/LightProbeHelper.html.md)
- [OctreeHelper](https://threejs.org/docs/pages/OctreeHelper.html.md)
- [PlaneHelper](https://threejs.org/docs/pages/PlaneHelper.html.md)
- [PointLightHelper](https://threejs.org/docs/pages/PointLightHelper.html.md)
- [PolarGridHelper](https://threejs.org/docs/pages/PolarGridHelper.html.md)
- [PositionalAudioHelper](https://threejs.org/docs/pages/PositionalAudioHelper.html.md)
- [RapierHelper](https://threejs.org/docs/pages/RapierHelper.html.md)
- [RectAreaLightHelper](https://threejs.org/docs/pages/RectAreaLightHelper.html.md)
- [SelectionHelper](https://threejs.org/docs/pages/SelectionHelper.html.md)
- [SkeletonHelper](https://threejs.org/docs/pages/SkeletonHelper.html.md)
- [SpotLightHelper](https://threejs.org/docs/pages/SpotLightHelper.html.md)
- [TextureHelper](https://threejs.org/docs/pages/TextureHelper.html.md)
- [TileShadowNodeHelper](https://threejs.org/docs/pages/TileShadowNodeHelper.html.md)
- [VertexNormalsHelper](https://threejs.org/docs/pages/VertexNormalsHelper.html.md)
- [VertexTangentsHelper](https://threejs.org/docs/pages/VertexTangentsHelper.html.md)
- [ViewHelper](https://threejs.org/docs/pages/ViewHelper.html.md)

### Animation

- [AnimationAction](https://threejs.org/docs/pages/AnimationAction.html.md)
- [AnimationClip](https://threejs.org/docs/pages/AnimationClip.html.md)
- [AnimationClipCreator](https://threejs.org/docs/pages/AnimationClipCreator.html.md)
- [AnimationMixer](https://threejs.org/docs/pages/AnimationMixer.html.md)
- [AnimationObjectGroup](https://threejs.org/docs/pages/AnimationObjectGroup.html.md)
- [AnimationUtils](https://threejs.org/docs/pages/AnimationUtils.html.md)

### Audio

- [Audio](https://threejs.org/docs/pages/Audio.html.md)
- [AudioAnalyser](https://threejs.org/docs/pages/AudioAnalyser.html.md)
- [AudioContext](https://threejs.org/docs/pages/AudioContext.html.md)
- [AudioListener](https://threejs.org/docs/pages/AudioListener.html.md)
- [PositionalAudio](https://threejs.org/docs/pages/PositionalAudio.html.md)

### Math

- [Box2](https://threejs.org/docs/pages/Box2.html.md)
- [Box3](https://threejs.org/docs/pages/Box3.html.md)
- [Color](https://threejs.org/docs/pages/Color.html.md)
- [Euler](https://threejs.org/docs/pages/Euler.html.md)
- [Frustum](https://threejs.org/docs/pages/Frustum.html.md)
- [FrustumArray](https://threejs.org/docs/pages/FrustumArray.html.md)
- [Matrix2](https://threejs.org/docs/pages/Matrix2.html.md)
- [Matrix3](https://threejs.org/docs/pages/Matrix3.html.md)
- [Matrix4](https://threejs.org/docs/pages/Matrix4.html.md)
- [Plane](https://threejs.org/docs/pages/Plane.html.md)
- [Quaternion](https://threejs.org/docs/pages/Quaternion.html.md)
- [QuaternionKeyframeTrack](https://threejs.org/docs/pages/QuaternionKeyframeTrack.html.md)
- [QuaternionLinearInterpolant](https://threejs.org/docs/pages/QuaternionLinearInterpolant.html.md)
- [Ray](https://threejs.org/docs/pages/Ray.html.md)
- [RayTracedRadiosity](https://threejs.org/docs/pages/RayTracedRadiosity.html.md)
- [Raycaster](https://threejs.org/docs/pages/Raycaster.html.md)
- [Sphere](https://threejs.org/docs/pages/Sphere.html.md)
- [Triangle](https://threejs.org/docs/pages/Triangle.html.md)
- [Vector2](https://threejs.org/docs/pages/Vector2.html.md)
- [Vector3](https://threejs.org/docs/pages/Vector3.html.md)
- [Vector4](https://threejs.org/docs/pages/Vector4.html.md)
- [VectorKeyframeTrack](https://threejs.org/docs/pages/VectorKeyframeTrack.html.md)

### Curves

- [ArcCurve](https://threejs.org/docs/pages/ArcCurve.html.md)
- [CatmullRomCurve3](https://threejs.org/docs/pages/CatmullRomCurve3.html.md)
- [CubicBezierCurve](https://threejs.org/docs/pages/CubicBezierCurve.html.md)
- [CubicBezierCurve3](https://threejs.org/docs/pages/CubicBezierCurve3.html.md)
- [Curve](https://threejs.org/docs/pages/Curve.html.md)
- [CurvePath](https://threejs.org/docs/pages/CurvePath.html.md)
- [EllipseCurve](https://threejs.org/docs/pages/EllipseCurve.html.md)
- [HeartCurve](https://threejs.org/docs/pages/HeartCurve.html.md)
- [HelixCurve](https://threejs.org/docs/pages/HelixCurve.html.md)
- [KnotCurve](https://threejs.org/docs/pages/KnotCurve.html.md)
- [LineCurve](https://threejs.org/docs/pages/LineCurve.html.md)
- [LineCurve3](https://threejs.org/docs/pages/LineCurve3.html.md)
- [NURBSCurve](https://threejs.org/docs/pages/NURBSCurve.html.md)
- [QuadraticBezierCurve](https://threejs.org/docs/pages/QuadraticBezierCurve.html.md)
- [QuadraticBezierCurve3](https://threejs.org/docs/pages/QuadraticBezierCurve3.html.md)
- [SplineCurve](https://threejs.org/docs/pages/SplineCurve.html.md)
- [VivianiCurve](https://threejs.org/docs/pages/VivianiCurve.html.md)

### Effects

- [AnaglyphEffect](https://threejs.org/docs/pages/AnaglyphEffect.html.md)
- [AsciiEffect](https://threejs.org/docs/pages/AsciiEffect.html.md)
- [OutlineEffect](https://threejs.org/docs/pages/OutlineEffect.html.md)
- [ParallaxBarrierEffect](https://threejs.org/docs/pages/ParallaxBarrierEffect.html.md)
- [StereoEffect](https://threejs.org/docs/pages/StereoEffect.html.md)

### Post-Processing

- [AfterimagePass](https://threejs.org/docs/pages/AfterimagePass.html.md)
- [AnaglyphPassNode](https://threejs.org/docs/pages/AnaglyphPassNode.html.md)
- [BloomPass](https://threejs.org/docs/pages/BloomPass.html.md)
- [BokehPass](https://threejs.org/docs/pages/BokehPass.html.md)
- [ClearMaskPass](https://threejs.org/docs/pages/ClearMaskPass.html.md)
- [ClearPass](https://threejs.org/docs/pages/ClearPass.html.md)
- [CubeTexturePass](https://threejs.org/docs/pages/CubeTexturePass.html.md)
- [DotScreenPass](https://threejs.org/docs/pages/DotScreenPass.html.md)
- [FXAAPass](https://threejs.org/docs/pages/FXAAPass.html.md)
- [FilmPass](https://threejs.org/docs/pages/FilmPass.html.md)
- [GlitchPass](https://threejs.org/docs/pages/GlitchPass.html.md)
- [HalftonePass](https://threejs.org/docs/pages/HalftonePass.html.md)
- [LUTPass](https://threejs.org/docs/pages/LUTPass.html.md)
- [MaskPass](https://threejs.org/docs/pages/MaskPass.html.md)
- [OITPassNode](https://threejs.org/docs/pages/OITPassNode.html.md)
- [OutlinePass](https://threejs.org/docs/pages/OutlinePass.html.md)
- [OutputPass](https://threejs.org/docs/pages/OutputPass.html.md)
- [ParallaxBarrierPassNode](https://threejs.org/docs/pages/ParallaxBarrierPassNode.html.md)
- [Pass](https://threejs.org/docs/pages/Pass.html.md)
- [PassNode](https://threejs.org/docs/pages/PassNode.html.md)
- [PixelationPassNode](https://threejs.org/docs/pages/PixelationPassNode.html.md)
- [RenderPass](https://threejs.org/docs/pages/RenderPass.html.md)
- [RenderPixelatedPass](https://threejs.org/docs/pages/RenderPixelatedPass.html.md)
- [RenderTransitionPass](https://threejs.org/docs/pages/RenderTransitionPass.html.md)
- [RetroPassNode](https://threejs.org/docs/pages/RetroPassNode.html.md)
- [SMAAPass](https://threejs.org/docs/pages/SMAAPass.html.md)
- [SSAAPassNode](https://threejs.org/docs/pages/SSAAPassNode.html.md)
- [SSAARenderPass](https://threejs.org/docs/pages/SSAARenderPass.html.md)
- [ShaderPass](https://threejs.org/docs/pages/ShaderPass.html.md)
- [StereoCompositePassNode](https://threejs.org/docs/pages/StereoCompositePassNode.html.md)
- [StereoPassNode](https://threejs.org/docs/pages/StereoPassNode.html.md)
- [TexturePass](https://threejs.org/docs/pages/TexturePass.html.md)
- [ToonOutlinePassNode](https://threejs.org/docs/pages/ToonOutlinePassNode.html.md)
- [UnrealBloomPass](https://threejs.org/docs/pages/UnrealBloomPass.html.md)

### Nodes (TSL)

- [AONode](https://threejs.org/docs/pages/AONode.html.md)
- [AfterImageNode](https://threejs.org/docs/pages/AfterImageNode.html.md)
- [AmbientLightDataNode](https://threejs.org/docs/pages/AmbientLightDataNode.html.md)
- [AmbientLightNode](https://threejs.org/docs/pages/AmbientLightNode.html.md)
- [AnalyticLightNode](https://threejs.org/docs/pages/AnalyticLightNode.html.md)
- [ArrayElementNode](https://threejs.org/docs/pages/ArrayElementNode.html.md)
- [ArrayNode](https://threejs.org/docs/pages/ArrayNode.html.md)
- [AssignNode](https://threejs.org/docs/pages/AssignNode.html.md)
- [AtomicFunctionNode](https://threejs.org/docs/pages/AtomicFunctionNode.html.md)
- [AttributeNode](https://threejs.org/docs/pages/AttributeNode.html.md)
- [BarrierNode](https://threejs.org/docs/pages/BarrierNode.html.md)
- [BasicEnvironmentNode](https://threejs.org/docs/pages/BasicEnvironmentNode.html.md)
- [BasicLightMapNode](https://threejs.org/docs/pages/BasicLightMapNode.html.md)
- [BilateralBlurNode](https://threejs.org/docs/pages/BilateralBlurNode.html.md)
- [BitcastNode](https://threejs.org/docs/pages/BitcastNode.html.md)
- [BitcountNode](https://threejs.org/docs/pages/BitcountNode.html.md)
- [BloomNode](https://threejs.org/docs/pages/BloomNode.html.md)
- [BufferAttributeNode](https://threejs.org/docs/pages/BufferAttributeNode.html.md)
- [BufferNode](https://threejs.org/docs/pages/BufferNode.html.md)
- [BuiltinNode](https://threejs.org/docs/pages/BuiltinNode.html.md)
- [BumpMapNode](https://threejs.org/docs/pages/BumpMapNode.html.md)
- [BypassNode](https://threejs.org/docs/pages/BypassNode.html.md)
- [CSMShadowNode](https://threejs.org/docs/pages/CSMShadowNode.html.md)
- [ChromaticAberrationNode](https://threejs.org/docs/pages/ChromaticAberrationNode.html.md)
- [ClippingNode](https://threejs.org/docs/pages/ClippingNode.html.md)
- [ClusteredLightsNode](https://threejs.org/docs/pages/ClusteredLightsNode.html.md)
- [CodeNode](https://threejs.org/docs/pages/CodeNode.html.md)
- [ColorSpaceNode](https://threejs.org/docs/pages/ColorSpaceNode.html.md)
- [ComputeBuiltinNode](https://threejs.org/docs/pages/ComputeBuiltinNode.html.md)
- [ComputeNode](https://threejs.org/docs/pages/ComputeNode.html.md)
- [ConditionalNode](https://threejs.org/docs/pages/ConditionalNode.html.md)
- [ConstNode](https://threejs.org/docs/pages/ConstNode.html.md)
- [ContextNode](https://threejs.org/docs/pages/ContextNode.html.md)
- [ConvertNode](https://threejs.org/docs/pages/ConvertNode.html.md)
- [CubeMapNode](https://threejs.org/docs/pages/CubeMapNode.html.md)
- [CubeTextureNode](https://threejs.org/docs/pages/CubeTextureNode.html.md)
- [DeferredNode](https://threejs.org/docs/pages/DeferredNode.html.md)
- [DenoiseNode](https://threejs.org/docs/pages/DenoiseNode.html.md)
- [DepthOfFieldNode](https://threejs.org/docs/pages/DepthOfFieldNode.html.md)
- [DirectionalLightDataNode](https://threejs.org/docs/pages/DirectionalLightDataNode.html.md)
- [DirectionalLightNode](https://threejs.org/docs/pages/DirectionalLightNode.html.md)
- [DotScreenNode](https://threejs.org/docs/pages/DotScreenNode.html.md)
- [DynamicLightsNode](https://threejs.org/docs/pages/DynamicLightsNode.html.md)
- [EnvironmentNode](https://threejs.org/docs/pages/EnvironmentNode.html.md)
- [EventNode](https://threejs.org/docs/pages/EventNode.html.md)
- [ExpressionNode](https://threejs.org/docs/pages/ExpressionNode.html.md)
- [FSR1Node](https://threejs.org/docs/pages/FSR1Node.html.md)
- [FXAANode](https://threejs.org/docs/pages/FXAANode.html.md)
- [FilmNode](https://threejs.org/docs/pages/FilmNode.html.md)
- [FlipNode](https://threejs.org/docs/pages/FlipNode.html.md)
- [FrontFacingNode](https://threejs.org/docs/pages/FrontFacingNode.html.md)
- [FunctionCallNode](https://threejs.org/docs/pages/FunctionCallNode.html.md)
- [FunctionNode](https://threejs.org/docs/pages/FunctionNode.html.md)
- [FunctionOverloadingNode](https://threejs.org/docs/pages/FunctionOverloadingNode.html.md)
- [GTAONode](https://threejs.org/docs/pages/GTAONode.html.md)
- [GaussianBlurNode](https://threejs.org/docs/pages/GaussianBlurNode.html.md)
- [GodraysNode](https://threejs.org/docs/pages/GodraysNode.html.md)
- [HemisphereLightDataNode](https://threejs.org/docs/pages/HemisphereLightDataNode.html.md)
- [HemisphereLightNode](https://threejs.org/docs/pages/HemisphereLightNode.html.md)
- [IESSpotLightNode](https://threejs.org/docs/pages/IESSpotLightNode.html.md)
- [IndexNode](https://threejs.org/docs/pages/IndexNode.html.md)
- [InputNode](https://threejs.org/docs/pages/InputNode.html.md)
- [InspectorNode](https://threejs.org/docs/pages/InspectorNode.html.md)
- [IrradianceNode](https://threejs.org/docs/pages/IrradianceNode.html.md)
- [IsolateNode](https://threejs.org/docs/pages/IsolateNode.html.md)
- [JoinNode](https://threejs.org/docs/pages/JoinNode.html.md)
- [LensflareNode](https://threejs.org/docs/pages/LensflareNode.html.md)
- [LightProbeNode](https://threejs.org/docs/pages/LightProbeNode.html.md)
- [LightingContextNode](https://threejs.org/docs/pages/LightingContextNode.html.md)
- [LightingNode](https://threejs.org/docs/pages/LightingNode.html.md)
- [LightsNode](https://threejs.org/docs/pages/LightsNode.html.md)
- [LoopNode](https://threejs.org/docs/pages/LoopNode.html.md)
- [Lut3DNode](https://threejs.org/docs/pages/Lut3DNode.html.md)
- [MRTNode](https://threejs.org/docs/pages/MRTNode.html.md)
- [MaterialNode](https://threejs.org/docs/pages/MaterialNode.html.md)
- [MaterialReferenceNode](https://threejs.org/docs/pages/MaterialReferenceNode.html.md)
- [MathNode](https://threejs.org/docs/pages/MathNode.html.md)
- [MaxMipLevelNode](https://threejs.org/docs/pages/MaxMipLevelNode.html.md)
- [MemberNode](https://threejs.org/docs/pages/MemberNode.html.md)
- [ModelNode](https://threejs.org/docs/pages/ModelNode.html.md)
- [Node](https://threejs.org/docs/pages/Node.html.md)
- [NormalMapNode](https://threejs.org/docs/pages/NormalMapNode.html.md)
- [Object3DNode](https://threejs.org/docs/pages/Object3DNode.html.md)
- [OperatorNode](https://threejs.org/docs/pages/OperatorNode.html.md)
- [OutlineNode](https://threejs.org/docs/pages/OutlineNode.html.md)
- [OutputStructNode](https://threejs.org/docs/pages/OutputStructNode.html.md)
- [OverrideContextNode](https://threejs.org/docs/pages/OverrideContextNode.html.md)
- [PMREMNode](https://threejs.org/docs/pages/PMREMNode.html.md)
- [PackFloatNode](https://threejs.org/docs/pages/PackFloatNode.html.md)
- [Packed4x8IntegerNode](https://threejs.org/docs/pages/Packed4x8IntegerNode.html.md)
- [ParameterNode](https://threejs.org/docs/pages/ParameterNode.html.md)
- [PassMultipleTextureNode](https://threejs.org/docs/pages/PassMultipleTextureNode.html.md)
- [PassTextureNode](https://threejs.org/docs/pages/PassTextureNode.html.md)
- [PointLightDataNode](https://threejs.org/docs/pages/PointLightDataNode.html.md)
- [PointLightNode](https://threejs.org/docs/pages/PointLightNode.html.md)
- [PointShadowNode](https://threejs.org/docs/pages/PointShadowNode.html.md)
- [PointUVNode](https://threejs.org/docs/pages/PointUVNode.html.md)
- [ProjectorLightNode](https://threejs.org/docs/pages/ProjectorLightNode.html.md)
- [PropertyNode](https://threejs.org/docs/pages/PropertyNode.html.md)
- [RGBShiftNode](https://threejs.org/docs/pages/RGBShiftNode.html.md)
- [RTTNode](https://threejs.org/docs/pages/RTTNode.html.md)
- [RangeNode](https://threejs.org/docs/pages/RangeNode.html.md)
- [RectAreaLightNode](https://threejs.org/docs/pages/RectAreaLightNode.html.md)
- [RecurrentDenoiseNode](https://threejs.org/docs/pages/RecurrentDenoiseNode.html.md)
- [ReferenceAttributeNode](https://threejs.org/docs/pages/ReferenceAttributeNode.html.md)
- [ReferenceBaseNode](https://threejs.org/docs/pages/ReferenceBaseNode.html.md)
- [ReferenceNode](https://threejs.org/docs/pages/ReferenceNode.html.md)
- [ReflectorNode](https://threejs.org/docs/pages/ReflectorNode.html.md)
- [RenderOutputNode](https://threejs.org/docs/pages/RenderOutputNode.html.md)
- [RendererReferenceNode](https://threejs.org/docs/pages/RendererReferenceNode.html.md)
- [ReprojectedBeautyNode](https://threejs.org/docs/pages/ReprojectedBeautyNode.html.md)
- [RotateNode](https://threejs.org/docs/pages/RotateNode.html.md)
- [SMAANode](https://threejs.org/docs/pages/SMAANode.html.md)
- [SSAONode](https://threejs.org/docs/pages/SSAONode.html.md)
- [SSGINode](https://threejs.org/docs/pages/SSGINode.html.md)
- [SSRNode](https://threejs.org/docs/pages/SSRNode.html.md)
- [SSSNode](https://threejs.org/docs/pages/SSSNode.html.md)
- [SampleNode](https://threejs.org/docs/pages/SampleNode.html.md)
- [SetNode](https://threejs.org/docs/pages/SetNode.html.md)
- [ShadowBaseNode](https://threejs.org/docs/pages/ShadowBaseNode.html.md)
- [ShadowNode](https://threejs.org/docs/pages/ShadowNode.html.md)
- [SharpenNode](https://threejs.org/docs/pages/SharpenNode.html.md)
- [SkyNode](https://threejs.org/docs/pages/SkyNode.html.md)
- [SobelOperatorNode](https://threejs.org/docs/pages/SobelOperatorNode.html.md)
- [SplitNode](https://threejs.org/docs/pages/SplitNode.html.md)
- [SpotLightDataNode](https://threejs.org/docs/pages/SpotLightDataNode.html.md)
- [SpotLightNode](https://threejs.org/docs/pages/SpotLightNode.html.md)
- [StackNode](https://threejs.org/docs/pages/StackNode.html.md)
- [StorageBufferNode](https://threejs.org/docs/pages/StorageBufferNode.html.md)
- [StorageStructNode](https://threejs.org/docs/pages/StorageStructNode.html.md)
- [StorageTexture3DNode](https://threejs.org/docs/pages/StorageTexture3DNode.html.md)
- [StorageTextureNode](https://threejs.org/docs/pages/StorageTextureNode.html.md)
- [StructNode](https://threejs.org/docs/pages/StructNode.html.md)
- [StructTypeNode](https://threejs.org/docs/pages/StructTypeNode.html.md)
- [SubBuildNode](https://threejs.org/docs/pages/SubBuildNode.html.md)
- [SubgroupFunctionNode](https://threejs.org/docs/pages/SubgroupFunctionNode.html.md)
- [SunLightNode](https://threejs.org/docs/pages/SunLightNode.html.md)
- [SunShadowNode](https://threejs.org/docs/pages/SunShadowNode.html.md)
- [TAAUNode](https://threejs.org/docs/pages/TAAUNode.html.md)
- [TRAANode](https://threejs.org/docs/pages/TRAANode.html.md)
- [TempNode](https://threejs.org/docs/pages/TempNode.html.md)
- [TemporalReprojectNode](https://threejs.org/docs/pages/TemporalReprojectNode.html.md)
- [Texture3DNode](https://threejs.org/docs/pages/Texture3DNode.html.md)
- [TextureNode](https://threejs.org/docs/pages/TextureNode.html.md)
- [TextureSizeNode](https://threejs.org/docs/pages/TextureSizeNode.html.md)
- [TileShadowNode](https://threejs.org/docs/pages/TileShadowNode.html.md)
- [ToneMappingNode](https://threejs.org/docs/pages/ToneMappingNode.html.md)
- [TransitionNode](https://threejs.org/docs/pages/TransitionNode.html.md)
- [UniformArrayNode](https://threejs.org/docs/pages/UniformArrayNode.html.md)
- [UniformGroupNode](https://threejs.org/docs/pages/UniformGroupNode.html.md)
- [UniformNode](https://threejs.org/docs/pages/UniformNode.html.md)
- [UnpackFloatNode](https://threejs.org/docs/pages/UnpackFloatNode.html.md)
- [UserDataNode](https://threejs.org/docs/pages/UserDataNode.html.md)
- [VXGINode](https://threejs.org/docs/pages/VXGINode.html.md)
- [VarNode](https://threejs.org/docs/pages/VarNode.html.md)
- [VaryingNode](https://threejs.org/docs/pages/VaryingNode.html.md)
- [VelocityNode](https://threejs.org/docs/pages/VelocityNode.html.md)
- [VertexColorNode](https://threejs.org/docs/pages/VertexColorNode.html.md)
- [ViewportDepthNode](https://threejs.org/docs/pages/ViewportDepthNode.html.md)
- [ViewportDepthTextureNode](https://threejs.org/docs/pages/ViewportDepthTextureNode.html.md)
- [ViewportSharedTextureNode](https://threejs.org/docs/pages/ViewportSharedTextureNode.html.md)
- [ViewportTextureNode](https://threejs.org/docs/pages/ViewportTextureNode.html.md)
- [WorkgroupInfoNode](https://threejs.org/docs/pages/WorkgroupInfoNode.html.md)

### WebXR

- [EXRExporter](https://threejs.org/docs/pages/EXRExporter.html.md)
- [WebXRDepthSensing](https://threejs.org/docs/pages/WebXRDepthSensing.html.md)
- [WebXRManager](https://threejs.org/docs/pages/WebXRManager.html.md)
- [XRButton](https://threejs.org/docs/pages/XRButton.html.md)
- [XRControllerModel](https://threejs.org/docs/pages/XRControllerModel.html.md)
- [XRControllerModelFactory](https://threejs.org/docs/pages/XRControllerModelFactory.html.md)
- [XRHandMeshModel](https://threejs.org/docs/pages/XRHandMeshModel.html.md)
- [XRHandModel](https://threejs.org/docs/pages/XRHandModel.html.md)
- [XRHandModelFactory](https://threejs.org/docs/pages/XRHandModelFactory.html.md)
- [XRHandPrimitiveModel](https://threejs.org/docs/pages/XRHandPrimitiveModel.html.md)
- [XRManager](https://threejs.org/docs/pages/XRManager.html.md)
- [XRPlanes](https://threejs.org/docs/pages/XRPlanes.html.md)

### Shader Modules

- [module-AfterimageShader](https://threejs.org/docs/pages/module-AfterimageShader.html.md)
- [module-Bayer](https://threejs.org/docs/pages/module-Bayer.html.md)
- [module-BleachBypassShader](https://threejs.org/docs/pages/module-BleachBypassShader.html.md)
- [module-BokehShader](https://threejs.org/docs/pages/module-BokehShader.html.md)
- [module-BokehShader2](https://threejs.org/docs/pages/module-BokehShader2.html.md)
- [module-BrightnessContrastShader](https://threejs.org/docs/pages/module-BrightnessContrastShader.html.md)
- [module-BufferGeometryUtils](https://threejs.org/docs/pages/module-BufferGeometryUtils.html.md)
- [module-CSMShader](https://threejs.org/docs/pages/module-CSMShader.html.md)
- [module-CameraUtils](https://threejs.org/docs/pages/module-CameraUtils.html.md)
- [module-ColorCorrectionShader](https://threejs.org/docs/pages/module-ColorCorrectionShader.html.md)
- [module-ColorSpaces](https://threejs.org/docs/pages/module-ColorSpaces.html.md)
- [module-ColorUtils](https://threejs.org/docs/pages/module-ColorUtils.html.md)
- [module-ColorifyShader](https://threejs.org/docs/pages/module-ColorifyShader.html.md)
- [module-ConvolutionShader](https://threejs.org/docs/pages/module-ConvolutionShader.html.md)
- [module-CopyShader](https://threejs.org/docs/pages/module-CopyShader.html.md)
- [module-DigitalGlitch](https://threejs.org/docs/pages/module-DigitalGlitch.html.md)
- [module-DotScreenShader](https://threejs.org/docs/pages/module-DotScreenShader.html.md)
- [module-FXAAShader](https://threejs.org/docs/pages/module-FXAAShader.html.md)
- [module-FilmShader](https://threejs.org/docs/pages/module-FilmShader.html.md)
- [module-FocusShader](https://threejs.org/docs/pages/module-FocusShader.html.md)
- [module-GeometryCompressionUtils](https://threejs.org/docs/pages/module-GeometryCompressionUtils.html.md)
- [module-GeometryUtils](https://threejs.org/docs/pages/module-GeometryUtils.html.md)
- [module-GroundedSkybox](https://threejs.org/docs/pages/module-GroundedSkybox.html.md)
- [module-HalftoneShader](https://threejs.org/docs/pages/module-HalftoneShader.html.md)
- [module-Halton](https://threejs.org/docs/pages/module-Halton.html.md)
- [module-HorizontalBlurShader](https://threejs.org/docs/pages/module-HorizontalBlurShader.html.md)
- [module-HorizontalTiltShiftShader](https://threejs.org/docs/pages/module-HorizontalTiltShiftShader.html.md)
- [module-HueSaturationShader](https://threejs.org/docs/pages/module-HueSaturationShader.html.md)
- [module-ImpostorUtils](https://threejs.org/docs/pages/module-ImpostorUtils.html.md)
- [module-Interpolations](https://threejs.org/docs/pages/module-Interpolations.html.md)
- [module-KaleidoShader](https://threejs.org/docs/pages/module-KaleidoShader.html.md)
- [module-LuminosityHighPassShader](https://threejs.org/docs/pages/module-LuminosityHighPassShader.html.md)
- [module-LuminosityShader](https://threejs.org/docs/pages/module-LuminosityShader.html.md)
- [module-MeshletGeometryUtils](https://threejs.org/docs/pages/module-MeshletGeometryUtils.html.md)
- [module-MirrorShader](https://threejs.org/docs/pages/module-MirrorShader.html.md)
- [module-NURBSUtils](https://threejs.org/docs/pages/module-NURBSUtils.html.md)
- [module-OutputShader](https://threejs.org/docs/pages/module-OutputShader.html.md)
- [module-ParametricFunctions](https://threejs.org/docs/pages/module-ParametricFunctions.html.md)
- [module-RGBShiftShader](https://threejs.org/docs/pages/module-RGBShiftShader.html.md)
- [module-Raymarching](https://threejs.org/docs/pages/module-Raymarching.html.md)
- [module-SMAAShader](https://threejs.org/docs/pages/module-SMAAShader.html.md)
- [module-SceneUtils](https://threejs.org/docs/pages/module-SceneUtils.html.md)
- [module-SepiaShader](https://threejs.org/docs/pages/module-SepiaShader.html.md)
- [module-SkeletonUtils](https://threejs.org/docs/pages/module-SkeletonUtils.html.md)
- [module-SobelOperatorShader](https://threejs.org/docs/pages/module-SobelOperatorShader.html.md)
- [module-SoftParticles](https://threejs.org/docs/pages/module-SoftParticles.html.md)
- [module-SortUtils](https://threejs.org/docs/pages/module-SortUtils.html.md)
- [module-TechnicolorShader](https://threejs.org/docs/pages/module-TechnicolorShader.html.md)
- [module-Text2D](https://threejs.org/docs/pages/module-Text2D.html.md)
- [module-ToonShader](https://threejs.org/docs/pages/module-ToonShader.html.md)
- [module-TriangleBlurShader](https://threejs.org/docs/pages/module-TriangleBlurShader.html.md)
- [module-UVsDebug](https://threejs.org/docs/pages/module-UVsDebug.html.md)
- [module-UniformsUtils](https://threejs.org/docs/pages/module-UniformsUtils.html.md)
- [module-VelocityShader](https://threejs.org/docs/pages/module-VelocityShader.html.md)
- [module-VerticalBlurShader](https://threejs.org/docs/pages/module-VerticalBlurShader.html.md)
- [module-VerticalTiltShiftShader](https://threejs.org/docs/pages/module-VerticalTiltShiftShader.html.md)
- [module-VignetteShader](https://threejs.org/docs/pages/module-VignetteShader.html.md)
- [module-VolumeShader](https://threejs.org/docs/pages/module-VolumeShader.html.md)
- [module-VoronoiNoise](https://threejs.org/docs/pages/module-VoronoiNoise.html.md)
- [module-WebGLTextureUtils](https://threejs.org/docs/pages/module-WebGLTextureUtils.html.md)
- [module-WebGPUTextureUtils](https://threejs.org/docs/pages/module-WebGPUTextureUtils.html.md)
