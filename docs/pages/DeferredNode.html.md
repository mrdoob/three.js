*Inheritance: EventDispatcher → Node →*

# DeferredNode

Calls a method of the node that the given node resolves to during the build. This makes it possible to call methods of a node that is only known in the build, e.g. `getMap().sample( uv() )` for a TSL function that returns a texture node.

## Constructor

### new DeferredNode( node : Node, name : string, params : Array.<any> )

Constructs a new deferred node.

**node**

The node whose resolved node receives the call.

**name**

The method name.

**params**

The method parameters.

## Properties

### .isDeferredNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .name : string

The method name.

**Overrides:** [Node#name](Node.html#name)

### .node : Node

The node whose resolved node receives the call.

### .params : Array.<any>

The method parameters.

## Methods

### .getOutputNode( builder : NodeBuilder ) : Node

Returns the result of the call. It can be requested before the setup of this node, e.g. by a varying that needs the type.

**builder**

The current node builder.

**Returns:** The result of the call.

## Source

[src/nodes/core/DeferredNode.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/core/DeferredNode.js)