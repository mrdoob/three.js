*Inheritance: EventDispatcher → Node → SampleNode →*

# ReprojectedBeautyNode

Reprojects the beauty of the previous frame into the current one, so screen-space effects like SSR or SSGI can trace it before the beauty of the current frame is rendered. RGB holds the color, alpha the history support (zero if missing).

The effect runs between a pre-pass and the beauty pass. The pre-pass provides the depth and a `velocity` output with `vec3( velocity, velocityViewZ )`. The beauty pass still holds the previous frame at that time, so it must not swap its output via `getPreviousTextureNode()`. Use `rtt()` to cache the result when sampling it many times per pixel.

Note: This node can only be used with `WebGPURenderer`.

## Code Example

```js
const prePass = pass( scene, camera );
prePass.setMRT( mrt( { normal: packNormalToOctahedral( normalView ), velocity: vec3( velocity, velocityViewZ ) } ) );
const beautyPass = pass( scene, camera );
const beauty = reprojectedBeauty( beautyPass, prePass );
const reflection = ssr( beauty, prePassDepth, prePassNormal, { camera } );
```

## Import

ReprojectedBeautyNode is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';
```

## Constructor

### new ReprojectedBeautyNode( beautyPass : PassNode, prePass : PassNode )

Constructs a new reprojected beauty node.

**beautyPass**

The beauty pass. It is rendered after the effect.

**prePass**

The pre-pass providing the depth and velocity.

## Properties

### .beautyPass : PassNode

The beauty pass.

### .isReprojectedBeautyNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .prePass : PassNode

The pre-pass providing the depth and velocity.

## Source

[examples/jsm/tsl/display/ReprojectedBeautyNode.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/tsl/display/ReprojectedBeautyNode.js)