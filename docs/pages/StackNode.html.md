*Inheritance: EventDispatcher → Node →*

# StackNode

Stack is a helper for Nodes that need to produce stack-based code instead of continuous flow. They are usually needed in cases like `If`, `Else`.

## Constructor

### new StackNode( parent : StackNode )

Constructs a new stack node.

**parent**

The parent stack node.

Default is `null`.

## Properties

### .isStackNode : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .nodes : Array.<Node>

List of nodes.

### .outputNode : Node

The output node.

Default is `null`.

### .parent : StackNode

The parent stack node.

Default is `null`.

### .unusedCalls : Set.<Node>

The function calls of the code of this stack whose values are not used yet, e.g. `fn()`. A call is used when it is converted by `nodeObject()`, e.g. as parameter of another node. The call of a function that is not pure is a statement, otherwise it is dead code.

Default is `null`.

## Methods

### .Case( …params : any ) : StackNode

Represents a `case` statement in TSL. The TSL version accepts an arbitrary numbers of values. The last parameter must be the callback method that should be executed in the `true` case.

**params**

The values of the `Case()` statement as well as the callback method.

**Returns:** A reference to this stack node.

### .Default( method : function ) : StackNode

Represents the default code block of a Switch/Case statement.

**method**

TSL code which is executed in the `else` case.

**Returns:** A reference to this stack node.

### .Else( method : function ) : StackNode

Represent an `else` statement in TSL.

**method**

TSL code which is executed in the `else` case.

**Returns:** A reference to this stack node.

### .ElseIf( boolNode : Node, method : function ) : StackNode

Represent an `elseif` statement in TSL.

**boolNode**

Represents the condition.

**method**

TSL code which is executed if the condition evaluates to `true`.

**Returns:** A reference to this stack node.

### .If( boolNode : Node, method : function ) : StackNode

Represent an `if` statement in TSL.

**boolNode**

Represents the condition.

**method**

TSL code which is executed if the condition evaluates to `true`.

**Returns:** A reference to this stack node.

### .Switch( expression : any ) : StackNode

Represents a `switch` statement in TSL.

**expression**

Represents the expression.

**Returns:** A reference to this stack node.

### .addToStack( node : Node, index : number ) : StackNode

Adds a node to this stack.

**node**

The node to add.

**index**

The index of the node. If not specified, the node will be added to the end of the stack.

Default is `-1`.

**Returns:** A reference to this stack node.

### .addToStackBefore( node : Node, beforeNode : Node ) : StackNode

Adds a node to the stack before the given node, by default the current node.

**node**

The node to add.

**beforeNode**

The node of the stack that the node is added before.

Default is `this._currentNode`.

**Returns:** A reference to this stack node.

### .isPure( builder : NodeBuilder ) : boolean

Whether the nodes of this stack only declare variables and compute values, e.g. the body of a function which does not assign a value or call a function that is not pure. The output can be the call itself, e.g. of a function with layout.

**builder**

The current node builder.

**Returns:** Whether the stack is pure.

## Source

[src/nodes/core/StackNode.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/core/StackNode.js)