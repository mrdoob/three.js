# PrefixSum

A reusable GPU Prefix Sum which runs the most optimal prefix sum algorithm for the target device. By default, this class will run an inclusive prefix sum on the GPU. Currently, prefix sums are limited to one-dimensional data buffers ('float', 'int', 'uint') and will run either a serial or a reduce/scan prefix sum depending on the capabilities of the client device.

## Constructor

### new PrefixSum( inputAttribute : StorageBufferAttribute, options : Object )

**inputAttribute**

The data buffer to sum.

**options**

Options that modify the behavior of the prefix sum.

Default is `{}`.

**outputAttribute**

The attribute the prefix sum is written into. Defaults to a new attribute matching the size and type of the input.

**isInclusive**

A flag determining whether to execute an exclusive prefix sum instead of the default inclusive prefix sum.

Default is `true`.

**workPerInvocation**

The number of vec4 elements read per invocation.

Default is `4`.

**workgroupSize**

The workgroup size of the compute shaders.

Default is `64`.

## Classes

[PrefixSum](PrefixSum.html)

## Properties

### .compute : function

A function that takes a renderer and either runs a prefix sum or uses the renderer information to determine which prefix sum to run.

### .count : number

The size of the data.

### .dispatchSize : number

The number of invocations dispatched in each step of the prefix sum.

### .isInclusive : number

A flag designating whether the module will execute an exclusive or inclusive prefix sum.

### .numWorkgroups : number

The number of workgroups needed to properly execute the reduction and downsweepsteps. Calculated as the number of partitions within the count of elements.

### .partitionSize : number

The maximum number of elements that will be read by an individual workgroup in the reduction step. Calculated as the number of invocations in the workgroup by the work per invocation by VEC4\_SIZE

### .type : string

The type of each individual data element.

### .unvectorizedWorkPerInvocation : number

The number of unvectorized values to be read from the reduction buffer in each invocation of the spine/scan step. Derived from workPerInvocation and thus defaults to 16.

### .vecCount : number

The number of 4-dimensional vectors needed to fully represent the data in the data buffer.

### .vecType : string

The corresponding vector type for the prefix sum's scalar type.

### .workPerInvocation : number

The number of 4-dimensional vectors that will be read from global storage in each invocation of the reduction/downsweep step. Defaults to 4.

### .workgroupSize : number

The workgroup size of the compute shaders executed during the prefix sum. If no workgroupSize is defined, the workgroupSize defaults to the minimumn between the number of elements in the data buffer and 64.

## Methods

### .dispose()

Frees the GPU-related resources allocated by this instance.

## Source

[examples/jsm/gpgpu/PrefixSum.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/gpgpu/PrefixSum.js)