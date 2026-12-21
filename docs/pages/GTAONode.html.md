*Inheritance: EventDispatcher → Node →*

# GTAONode

Post processing node for applying Ground Truth Ambient Occlusion (GTAO) to a scene.

Reference: [Practical Real-Time Strategies for Accurate Indirect Occlusion](https://www.activision.com/cdn/research/Practical_Real_Time_Strategies_for_Accurate_Indirect_Occlusion_NEW%20VERSION_COLOR.pdf).

## Code Example

```js
const renderPipeline = new THREE.RenderPipeline( renderer );
// pre-pass for normals and depth
const prePass = pass( scene, camera );
prePass.transparent = false;
prePass.setMRT( mrt( {
	output: normalView
} ) );
const prePassNormal = prePass.getTextureNode();
const prePassDepth = prePass.getTextureNode( 'depth' );
// scene pass
const scenePass = pass( scene, camera );
// ao
const aoPass = ao( prePassDepth, prePassNormal, camera );
const aoPassOutput = aoPass.getTextureNode();
// apply the ambient occlusion to the scene
scenePass.contextNode = builtinAOContext( aoPassOutput.sample( screenUV ).r );
renderPipeline.outputNode = scenePass;
```

## Import

GTAONode is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { ao } from 'three/addons/tsl/display/GTAONode.js';
```

## Constructor

### new GTAONode( depthNode : Node.<float>, normalNode : Node.<vec3>, camera : Camera )

Constructs a new GTAO node.

**depthNode**

A node that represents the scene's depth.

**normalNode**

A node that represents the scene's normals.

**camera**

The camera the scene is rendered with.

## Properties

### .depthNode : Node.<float>

A node that represents the scene's depth.

### .distanceExponent : UniformNode.<float>

**Deprecated:** since r186. The new distance model "Quadratic Ray Stepping" does not need it anymore.

### .distanceFallOff : UniformNode.<float>

**Deprecated:** since r186. The new distance model "Quadratic Ray Stepping" does not need it anymore.

### .normalNode : Node.<vec3>

A node that represents the scene's normals. If no normals are passed to the constructor (because MRT is not available), normals can be automatically reconstructed from depth values in the shader.

### .radius : UniformNode.<float>

The radius of the ambient occlusion.

### .resolutionScale : number

The resolution scale. By default the effect is rendered in full resolution for best quality but a value of `0.5` should be sufficient for most scenes.

Default is `1`.

### .samples : UniformNode.<float>

How many samples are used to compute the AO. A higher value results in better quality but also in a more expensive runtime behavior.

Note: Changing this member triggers a shader recompilation.

### .scale : UniformNode.<float>

The scale of the ambient occlusion.

### .thickness : UniformNode.<float>

The maximum view-space depth difference between the shaded point and a sample for the sample to count as an occluder. Lower values keep thin foreground objects from darkening the background behind them. Samples farther away than `radius` are always ignored, so this only has an effect when it is smaller than `radius`.

### .updateBeforeType : string

The `updateBeforeType` is set to `NodeUpdateType.FRAME` since the node renders its effect once per frame in `updateBefore()`.

Default is `'frame'`.

**Overrides:** [Node#updateBeforeType](Node.html#updateBeforeType)

### .useTemporalFiltering : boolean

Whether to use temporal filtering or not. Setting this property to `true` requires the usage of `TRAANode`. This will help to reduce noise although it introduces typical TAA artifacts like ghosting and temporal instabilities.

If setting this property to `false`, a manual denoise via `DenoiseNode` might be required.

Default is `false`.

## Methods

### .dispose()

Frees internal resources. This method should be called when the effect is no longer required.

**Overrides:** [Node#dispose](Node.html#dispose)

### .getTextureNode() : PassTextureNode

Returns the result of the effect as a texture node.

**Returns:** A texture node that represents the result of the effect.

### .setSize( width : number, height : number )

Sets the size of the effect.

**width**

The width of the effect.

**height**

The height of the effect.

### .setup( builder : NodeBuilder ) : PassTextureNode

This method is used to setup the effect's TSL code.

**builder**

The current node builder.

**Overrides:** [Node#setup](Node.html#setup)

### .updateBefore( frame : NodeFrame )

This method is used to render the effect once per frame.

**frame**

The current node frame.

**Overrides:** [Node#updateBefore](Node.html#updateBefore)

## Source

[examples/jsm/tsl/display/GTAONode.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/tsl/display/GTAONode.js)