*Inheritance: TimestampQueryPool →*

# WebGLTimestampQueryPool

Manages the WebGL timer queries of GPU timers. While timers are active, a `TIME_ELAPSED` query measures the render and compute calls. The query restarts when a timer begins or ends, so each query adds its elapsed time to the timers that were active during it.

## Constructor

### new WebGLTimestampQueryPool( gl : WebGL2RenderingContext, ext : EXTDisjointTimerQueryWebGL2 )

Creates a new WebGL timestamp query pool.

**gl**

The WebGL context.

**ext**

The `EXT_disjoint_timer_query_webgl2` extension.

## Properties

### .activeQuery : Object

The active query, `null` if there is none.

Default is `null`.

### .queries : Array.<Object>

The ended queries waiting for their results.

## Methods

### .beginTimer() : Object

Starts a GPU timer.

**Overrides:** [TimestampQueryPool#beginTimer](TimestampQueryPool.html#beginTimer)

**Returns:** The timer.

### .dispose()

Dispose of the query pool.

**Overrides:** [TimestampQueryPool#dispose](TimestampQueryPool.html#dispose)

### .endTimer( timer : Object ) : Promise.<Object>

Ends the given GPU timer.

**timer**

The timer returned by [WebGLTimestampQueryPool#beginTimer](WebGLTimestampQueryPool.html#beginTimer).

**Overrides:** [TimestampQueryPool#endTimer](TimestampQueryPool.html#endTimer)

**Returns:** A Promise that resolves with the timer once all its queries are read back.

### .getDuration( timer : Object ) : number

Returns the GPU time of the given timer, the sum of its elapsed times.

**timer**

The timer, ended and resolved.

**Overrides:** [TimestampQueryPool#getDuration](TimestampQueryPool.html#getDuration)

**Returns:** The GPU time in milliseconds, or `null` if a query was disjoint.

### .resolveQueries()

Reads back the ended queries whose results are available.

**Overrides:** [TimestampQueryPool#resolveQueries](TimestampQueryPool.html#resolveQueries)

## Source

[src/renderers/webgl-fallback/utils/WebGLTimestampQueryPool.js](https://github.com/mrdoob/three.js/blob/master/src/renderers/webgl-fallback/utils/WebGLTimestampQueryPool.js)