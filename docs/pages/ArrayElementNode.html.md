*Inheritance: EventDispatcher → Node →*

# ArrayElementNode

Represents the element access on array-like nodes, e.g. vectors, matrices, arrays, uniform arrays, storage buffers and workgroup arrays.

## Constructor

### new ArrayElementNode( node : Node, indexNode : Node )

Constructs an array element node.

**node**

The array-like node.

**indexNode**

The index node that defines the element access.

## Properties

### .indexNode : Node

The index node that defines the element access.

### .isArrayElementNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .node : Node

The array-like node.

## Methods

### .generateAccess( builder : NodeBuilder ) : string

Generates the element access with an index, e.g. `array[ index ]`.

**builder**

The current node builder.

**Returns:** The generated code snippet.

### .generateNodeType( builder : NodeBuilder ) : string

This method is overwritten since the node type is inferred from the array-like node.

**builder**

The current node builder.

**Overrides:** [Node#generateNodeType](Node.html#generateNodeType)

**Returns:** The node type.

### .generateStorageAccess( builder : NodeBuilder ) : string

Generates the element access of a storage buffer without storage buffer support (WebGL). The element is read from a PBO, otherwise the attribute of the buffer is used.

**builder**

The current node builder.

**Returns:** The generated code snippet.

### .generateUniformArrayAccess( builder : NodeBuilder ) : string

Generates the element access of a uniform array, whose elements are stored with a padded type.

**builder**

The current node builder.

**Returns:** The generated code snippet.

### .getMemberType( builder : NodeBuilder, name : string ) : string

This method is overwritten since the member type is inferred from the array-like node.

**builder**

The current node builder.

**name**

The member name.

**Overrides:** [Node#getMemberType](Node.html#getMemberType)

**Returns:** The member type.

### .getOutputNode( builder : NodeBuilder ) : Node

A buffer-like array can be known only in the build, e.g. a storage buffer returned by a function or the buffer of a reference node. The access is then redirected to an element of that array.

**builder**

The current node builder.

**Returns:** The redirected element, or `null` if the access is not redirected.

## Source

[src/nodes/utils/ArrayElementNode.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/utils/ArrayElementNode.js)