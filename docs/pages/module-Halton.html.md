# Halton

## Methods

### .halton( index : number, base : number ) : number (inner)

Returns an element of the Halton low-discrepancy sequence: the radical inverse of an index in a base.

**index**

The index, from 1.

**base**

The base, a prime.

**Returns:** The element, in \[0, 1).

### .haltonSequence( baseX : number, baseY : number, length : number ) : Array.<Array.<number>> (inner)

Returns the first elements of a two dimensional Halton sequence, e.g. Halton(2, 3) as sub-pixel jitter offsets.

**baseX**

The base of the first dimension, a prime.

**baseY**

The base of the second dimension, a prime.

**length**

The number of elements.

**Returns:** The elements, two values in \[0, 1) each.

## Source

[examples/jsm/math/Halton.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/math/Halton.js)