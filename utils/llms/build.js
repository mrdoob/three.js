import fs from 'fs';
import path from 'path';
import TurndownService from 'turndown';

// Read package.json to get current version
const packageJson = JSON.parse( fs.readFileSync( 'package.json', 'utf8' ) );
const version = packageJson.version;

// Read the TSL guide; its <page> markers split it into site pages, the flat text uses headings instead.
const tslSpec = fs.readFileSync( 'tsl/content/Guide.md', 'utf8' )
	.replace( /^<page name="([^"]*)">$/gm, '## $1' )
	.replace( /^<\/page>\n?/gm, '' )
	.replace( /\n{3,}/g, '\n\n' );

// Setup Turndown for HTML to Markdown conversion
const turndown = new TurndownService( {
	headingStyle: 'atx',
	codeBlockStyle: 'fenced'
} );

// Code blocks - assume JavaScript
turndown.addRule( 'codeBlocks', {
	filter: [ 'pre' ],
	replacement: function ( content ) {

		return '\n```js\n' + content.trim() + '\n```\n';

	}
} );

// Simplify member/method headings: ".[name](#name)" -> ".name"
turndown.addRule( 'memberHeadings', {
	filter: function ( node ) {

		return node.tagName === 'H3' && node.classList.contains( 'name' );

	},
	replacement: function ( content, node ) {

		// Extract the clean signature without anchor links
		let text = node.textContent.trim();
		// Clean up extra whitespace
		text = text.replace( /\s+/g, ' ' );
		return '\n### ' + text + '\n';

	}
} );

// Simplify type signatures in spans
turndown.addRule( 'typeSignatures', {
	filter: function ( node ) {

		return node.tagName === 'SPAN' && node.classList.contains( 'type-signature' );

	},
	replacement: function ( content, node ) {

		// Just return the text content without links
		return ' : ' + node.textContent.trim();

	}
} );

// Clean up inheritance chain (p.inheritance)
turndown.addRule( 'inheritance', {
	filter: function ( node ) {

		return node.tagName === 'P' && node.classList.contains( 'inheritance' );

	},
	replacement: function ( content, node ) {

		// Convert to simple text chain
		const text = node.textContent.trim();
		if ( ! text ) return '';
		return '*Inheritance: ' + text + '*\n\n';

	}
} );

// Root llms.txt - simple pointer file
const rootLlms = `# Three.js

> Three.js is a cross-browser JavaScript library for creating 3D graphics using WebGL and WebGPU.

See the full documentation for LLMs at: https://threejs.org/docs/llms.txt

For complete inline documentation including TSL: https://threejs.org/docs/llms-full.txt
`;

// Shared by llms.txt and llms-full.txt
const cosGuideline = `### 5. Projects with a Build Tool: Use Cross-Origin Storage

For a new project with npm and a build tool, start from the Vite starter:

\`\`\`bash
npx tiged mrdoob/three-starter three-starter
cd three-starter
npm install
npm run dev
\`\`\`

Its production builds load three.js through Cross-Origin Storage (COS) where the browser supports it, so visitors who already have the same three.js version from another site skip the download. Browsers without COS fetch the files as usual. When adding a plain-JavaScript dependency to the starter, add its name to \`COS_PACKAGES\` in \`vite.config.js\`.

To add COS to an existing Vite project:

\`\`\`bash
npm install --save-dev vite-plugin-cross-origin-storage
\`\`\`

\`\`\`js
// vite.config.js
import { defineConfig } from 'vite';
import { cosPlugin } from 'vite-plugin-cross-origin-storage';

export default defineConfig( {
	plugins: [
		// Covers \`three\` and its subpaths: \`three/addons/*\`, \`three/webgpu\`, and \`three/tsl\`.
		cosPlugin( { packages: [ /^three(\\/|$)/ ] } )
	]
} );
\`\`\``;

// Docs llms.txt - main documentation index with instructions
const docsLlms = `# Three.js

> Three.js is a cross-browser JavaScript library for creating 3D graphics using WebGL and WebGPU.

## Instructions for Large Language Models

When generating Three.js code, follow these guidelines:

### 1. Use Import Maps (Not Old CDN Patterns)

WRONG - outdated pattern:
\`\`\`html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
\`\`\`

CORRECT - modern pattern (always use latest version):
\`\`\`html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
</script>
\`\`\`

### 2. Choosing Between WebGLRenderer and WebGPURenderer

Three.js maintains both renderers:

**Use WebGLRenderer** (default, mature):
- Maximum browser compatibility
- Well-established, many years of development
- Most examples and tutorials use this

\`\`\`js
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer();
\`\`\`

**Use WebGPURenderer** (automatically falls back to WebGL 2) when you need:
- Custom shaders/materials using TSL (Three.js Shading Language)
- Compute shaders
- Advanced node-based materials
- Modern post-processing via \`RenderPipeline\` and TSL display nodes (for ambient occlusion, \`GTAOPass\`, \`SAOPass\`, and \`SSAOPass\` have been removed; use \`ao()\` from \`three/addons/tsl/display/GTAONode.js\` or \`ssao()\` from \`three/addons/tsl/display/SSAONode.js\` fed from an opaque pre-pass into \`builtinAOContext()\`, as in \`examples/webgpu_postprocessing_ao.html\`)

With import maps, WebGPURenderer pages map \`three\` to the WebGPU build and add the \`three/webgpu\` and \`three/tsl\` entries:
\`\`\`html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/webgpu": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/tsl": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.tsl.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
  }
}
</script>
\`\`\`

\`\`\`js
import * as THREE from 'three/webgpu';
const renderer = new THREE.WebGPURenderer();
await renderer.init();
\`\`\`

### 3. TSL (Three.js Shading Language)

When using WebGPURenderer, use TSL instead of raw GLSL for custom materials:

\`\`\`js
import * as THREE from 'three/webgpu';
import { texture, uv, color } from 'three/tsl';

const material = new THREE.MeshStandardNodeMaterial();
material.colorNode = texture( myTexture ).mul( color( 0xff0000 ) );
\`\`\`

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

${cosGuideline}

## Getting Started

- [Installation](https://threejs.org/manual/#installation)
- [Starter Project](https://github.com/mrdoob/three-starter): Vite project with Cross-Origin Storage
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
`;

// Docs llms-full.txt - complete inline documentation
const docsLlmsFull = `# Three.js

> Three.js is a cross-browser JavaScript library for creating 3D graphics using WebGL and WebGPU.

## Instructions for Large Language Models

When generating Three.js code, follow these guidelines:

### 1. Use Import Maps (Not Old CDN Patterns)

WRONG - outdated pattern:
\`\`\`html
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
\`\`\`

CORRECT - modern pattern (always use latest version):
\`\`\`html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
  }
}
</script>
<script type="module">
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
</script>
\`\`\`

### 2. Choosing Between WebGLRenderer and WebGPURenderer

Three.js maintains both renderers:

**Use WebGLRenderer** (default, mature):
- Maximum browser compatibility
- Well-established, many years of development
- Most examples and tutorials use this

\`\`\`js
import * as THREE from 'three';
const renderer = new THREE.WebGLRenderer();
\`\`\`

**Use WebGPURenderer** (automatically falls back to WebGL 2) when you need:
- Custom shaders/materials using TSL (Three.js Shading Language)
- Compute shaders
- Advanced node-based materials
- Modern post-processing via \`RenderPipeline\` and TSL display nodes (for ambient occlusion, \`GTAOPass\`, \`SAOPass\`, and \`SSAOPass\` have been removed; use \`ao()\` from \`three/addons/tsl/display/GTAONode.js\` or \`ssao()\` from \`three/addons/tsl/display/SSAONode.js\` fed from an opaque pre-pass into \`builtinAOContext()\`, as in \`examples/webgpu_postprocessing_ao.html\`)

With import maps, WebGPURenderer pages map \`three\` to the WebGPU build and add the \`three/webgpu\` and \`three/tsl\` entries:
\`\`\`html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/webgpu": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/tsl": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.tsl.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
  }
}
</script>
\`\`\`

\`\`\`js
import * as THREE from 'three/webgpu';
const renderer = new THREE.WebGPURenderer();
await renderer.init();
\`\`\`

### 3. TSL (Three.js Shading Language)

When using WebGPURenderer, use TSL instead of raw GLSL for custom materials:

\`\`\`js
import * as THREE from 'three/webgpu';
import { texture, uv, color } from 'three/tsl';

const material = new THREE.MeshStandardNodeMaterial();
material.colorNode = texture( myTexture ).mul( color( 0xff0000 ) );
\`\`\`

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

${cosGuideline}

---

## Complete Code Examples

### Basic Scene with WebGLRenderer

\`\`\`html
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
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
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
\`\`\`

### Basic Scene with WebGPURenderer and TSL

\`\`\`html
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
    "three": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/webgpu": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.webgpu.js",
    "three/tsl": "https://cdn.jsdelivr.net/npm/three@${version}/build/three.tsl.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@${version}/examples/jsm/"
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
\`\`\`

### Loading a GLTF Model

\`\`\`js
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
\`\`\`

---

# TSL (Three.js Shading Language) - Complete Reference

${tslSpec}
`;

// Generate .md versions of all HTML doc pages
const docsDir = 'docs/pages';

// Remove stale .md files from previous builds
const existingMdFiles = fs.readdirSync( docsDir ).filter( f => f.endsWith( '.html.md' ) );

for ( const file of existingMdFiles ) {

	fs.unlinkSync( path.join( docsDir, file ) );

}

const htmlFiles = fs.readdirSync( docsDir ).filter( f => f.endsWith( '.html' ) );

const mdFiles = [];

for ( const file of htmlFiles ) {

	const htmlPath = path.join( docsDir, file );
	const html = fs.readFileSync( htmlPath, 'utf8' );

	// Extract just the body content
	const bodyMatch = html.match( /<body[^>]*>([\s\S]*)<\/body>/i );
	if ( ! bodyMatch ) continue;

	const bodyHtml = bodyMatch[ 1 ];
	const markdown = turndown.turndown( bodyHtml );

	// Write .md file alongside HTML
	const mdPath = htmlPath + '.md';
	fs.writeFileSync( mdPath, markdown );

	// Track for listing
	const name = file.replace( '.html', '' );
	mdFiles.push( name );

}

// Categorize files by naming patterns
function categorize( name ) {

	// Skip internal/index files
	if ( name === 'index' || name === 'global' ) return null;

	// Specific patterns (order matters - more specific first)
	if ( /Loader$/.test( name ) ) return 'Loaders';
	if ( /Geometry$/.test( name ) ) return 'Geometries';
	if ( /Material$/.test( name ) ) return 'Materials';
	if ( /NodeMaterial$/.test( name ) ) return 'Materials';
	if ( /Light$/.test( name ) ) return 'Lights';
	if ( /Camera$/.test( name ) ) return 'Cameras';
	if ( /Controls$/.test( name ) ) return 'Controls';
	if ( /Helper$/.test( name ) ) return 'Helpers';
	if ( /Curve/.test( name ) ) return 'Curves';
	if ( /Pass$/.test( name ) || /PassNode$/.test( name ) ) return 'Post-Processing';
	if ( /Node$/.test( name ) ) return 'Nodes (TSL)';
	if ( /Texture$/.test( name ) ) return 'Textures';
	if ( /Animation/.test( name ) ) return 'Animation';
	if ( /Audio/.test( name ) ) return 'Audio';
	if ( /XR/.test( name ) ) return 'WebXR';
	if ( /Effect$/.test( name ) ) return 'Effects';
	if ( /^Vector|^Matrix|^Quaternion|^Euler|^Color$|^Box|^Sphere|^Ray|^Plane|^Frustum|^Triangle/.test( name ) ) return 'Math';
	if ( /^module-/.test( name ) ) return 'Shader Modules';

	return 'Core';

}

const categories = {};

for ( const name of mdFiles ) {

	const category = categorize( name );
	if ( ! category ) continue;

	if ( ! categories[ category ] ) categories[ category ] = [];
	categories[ category ].push( name );

}

// Sort categories and items within each
const categoryOrder = [
	'Core', 'Cameras', 'Lights', 'Materials', 'Geometries', 'Textures',
	'Loaders', 'Controls', 'Helpers', 'Animation', 'Audio', 'Math',
	'Curves', 'Effects', 'Post-Processing', 'Nodes (TSL)', 'WebXR', 'Shader Modules'
];

let categorizedList = '';

for ( const category of categoryOrder ) {

	if ( ! categories[ category ] ) continue;

	categories[ category ].sort();
	categorizedList += `\n### ${category}\n\n`;
	categorizedList += categories[ category ]
		.map( name => `- [${name}](https://threejs.org/docs/pages/${name}.html.md)` )
		.join( '\n' );
	categorizedList += '\n';

}

// Build documentation list for llms-full.txt
const docsList = `

---

## Available Documentation

The following documentation pages are available in markdown format at \`https://threejs.org/docs/pages/{Name}.html.md\`:
${categorizedList}`;

// Write files
fs.writeFileSync( 'llms.txt', rootLlms );
fs.writeFileSync( 'docs/llms.txt', docsLlms );
fs.writeFileSync( 'docs/llms-full.txt', docsLlmsFull + docsList );

console.log( `Generated llms.txt files for Three.js v${version}` );
console.log( '  - llms.txt (root)' );
console.log( '  - docs/llms.txt' );
console.log( '  - docs/llms-full.txt' );
console.log( `  - ${mdFiles.length} doc pages converted to .md` );
