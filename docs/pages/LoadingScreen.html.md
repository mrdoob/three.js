# LoadingScreen

A loading screen for the startup of an app. When shown, it follows the files loaded by the default loading manager and the GPU resources created by the renderer until its first frame. Then it fades out and removes itself.

## Code Example

```js
const renderer = new THREE.WebGPURenderer();
const loadingScreen = new LoadingScreen( renderer );
loadingScreen.show();
```

## Import

LoadingScreen is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { LoadingScreen } from 'three/addons/misc/LoadingScreen.js';
```

## Constructor

### new LoadingScreen( renderer : Renderer )

Constructs a new loading screen.

**renderer**

The renderer whose first frame ends the loading.

## Properties

### .domElement : HTMLDivElement

The DOM element of the loading screen.

### .renderer : Renderer

The renderer whose first frame ends the loading.

### .visible : boolean (readonly)

Whether the loading screen is shown, until it starts to fade out.

Default is `false`.

## Methods

### .dispose()

Removes the loading screen. It is called automatically when the loading screen has faded out.

### .show() : LoadingScreen

Shows the loading screen until the files are loaded and the renderer has drawn its first frame. It is meant to be called once, when the app starts.

**Returns:** A reference to this loading screen.

## Source

[examples/jsm/misc/LoadingScreen.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/misc/LoadingScreen.js)