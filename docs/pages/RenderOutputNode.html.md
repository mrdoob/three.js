*Inheritance: EventDispatcher → Node →*

# RenderOutputNode

Normally, tone mapping and color conversion happens automatically just before outputting a pixel to the default (screen) framebuffer. In certain post processing setups this is too late because some effects such as FXAA require e.g. sRGB input. For such scenarios, `RenderOutputNode` can be used to apply tone mapping and color space conversion at an arbitrary point in the effect chain.

When applying tone mapping and color space conversion manually with this node, you have to set [RenderPipeline#outputColorTransform](RenderPipeline.html#outputColorTransform) to `false`.

## Code Example

```js
const postProcessing = new RenderPipeline( renderer );
postProcessing.outputColorTransform = false;
const scenePass = pass( scene, camera );
const outputPass = renderOutput( scenePass );
postProcessing.outputNode = outputPass;
```

## Constructor

### new RenderOutputNode( colorNode : Node, toneMapping : number, outputColorSpace : string, dithering : boolean )

Constructs a new render output node.

**colorNode**

The color node to process.

**toneMapping**

The tone mapping type.

**outputColorSpace**

The output color space.

**dithering**

Whether to apply dithering or not.

Default is `null`.

## Properties

### .colorNode : Node

The color node to process.

### .dithering : boolean

Whether to apply dithering or not.

Default is `null`.

### .isRenderOutputNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .outputColorSpace : string

The output color space.

### .premultipliedAlpha : boolean

Whether the color node uses premultiplied alpha. The output uses the same alpha mode.

Default is `true`.

## Methods

### .getToneMapping() : number

Gets the tone mapping type.

**Returns:** The tone mapping type.

### .setToneMapping( value : number ) : RenderOutputNode

Sets the tone mapping type.

**value**

The tone mapping type.

**Returns:** A reference to this node.

## Source

[src/nodes/display/RenderOutputNode.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/display/RenderOutputNode.js)