*Inheritance: EventDispatcher → Node →*

# ContextNode

This node can be used as a context management component for another node. [NodeBuilder](NodeBuilder.html) performs its node building process in a specific context and this node allows the modify the context. A typical use case is to overwrite `getUV()` e.g.:

## Code Example

```js
node.context( { getUV: () => customCoord } );
\// or
material.contextNode = context( { getUV: () => customCoord } );
\// or
renderer.contextNode = context( { getUV: () => customCoord } );
\// or
scenePass.contextNode = context( { getUV: () => customCoord } );
```

## Constructor

### new ContextNode( node : Node, value : Object )

Constructs a new context node.

**node**

The node whose context should be modified.

Default is `null`.

**value**

The modified context data.

Default is `{}`.

## Properties

### .isContextNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .node : Node

The node whose context should be modified.

### .value : Object

The modified context data.

Default is `{}`.

## Methods

### .generateNodeType( builder : NodeBuilder ) : string

This method is overwritten to ensure it returns the type of [ContextNode#node](ContextNode.html#node).

**builder**

The current node builder.

**Overrides:** [Node#generateNodeType](Node.html#generateNodeType)

**Returns:** The node type.

### .getFlowContextData() : Object

Gathers the context data from this node and the context nodes it wraps.

**Returns:** The gathered context data.

### .getMemberType( builder : NodeBuilder, name : string ) : string

This method is overwritten to ensure it returns the member type of [ContextNode#node](ContextNode.html#node).

**builder**

The current node builder.

**name**

The member name.

**Overrides:** [Node#getMemberType](Node.html#getMemberType)

**Returns:** The member type.

### .isDeadCode( builder : NodeBuilder ) : boolean

This method is overwritten to ensure it returns whether [ContextNode#node](ContextNode.html#node) is dead code.

**builder**

The current node builder.

**Overrides:** [Node#isDeadCode](Node.html#isDeadCode)

**Returns:** Whether the node is dead code.

## Source

[src/nodes/core/ContextNode.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/core/ContextNode.js)