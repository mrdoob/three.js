// constants

vec4<f32>( vec3<f32>( 1.0, 0.5, 0.0 ), 1.0 )

// arithmetic

( ( ( ( 2.0 + 3.0 ) * 4.0 ) / 2.0 ) - 1.0 )

// swizzle

( vec3<f32>( 1.0, 2.0, 3.0 ).zyx * vec3<f32>( 0.5 ) )

// auto convert int to float

( 0.5 * 1.0 )

// auto convert float to int

( 2 + 1 )

// auto promote int to float

( 1.0 * 0.5 )

// auto convert uint to float

( 0.5 * 1.0 )

// auto promote uint to float

( 1.0 * 0.5 )

// auto promote uint to int

( 1 + -1 )

// auto promote int and uint

( -1 + 1 )

// equal float int

( 1.5 == 1.0 )

// equal int float

( 1.0 == 1.5 )

// equal bool uint

( u32( true ) == 1u )

// equal uint bool

( 1u == u32( true ) )

// equal bool float

( f32( true ) == 1.5 )

// equal float bool

( 1.5 == f32( true ) )

// equal float int vector

( vec3<f32>( 1.5, 1.5, 1.5 ) == vec3<f32>( vec3<i32>( 1, 1, 1 ) ) )

// equal int float vector

( vec3<f32>( vec3<i32>( 1, 1, 1 ) ) == vec3<f32>( 1.5, 1.5, 1.5 ) )

// truncated uint to float

( 1.0 * 0.0 )

// truncated uint constants

1u

// truncated int constants

-1

// truncated uint fraction

0u

// truncated int fraction

0

// clamped negative uint

0u

// auto convert scalar to vector

( vec3<f32>( 1.0, 2.0, 3.0 ) + vec3<f32>( 0.5 ) )

// auto convert vector to float

( vec3<f32>( 0.5, 0.5, 0.5 ) + vec3<f32>( vec3<i32>( 1, 2, 3 ) ) )

// auto convert vector to int

( vec3<i32>( 1, 2, 3 ) + vec3<i32>( i32( 1.0 ) ) )

// auto promote int vector to float

( vec3<f32>( vec3<i32>( 1, 2, 3 ) ) + vec3<f32>( 0.5, 0.5, 0.5 ) )

// weak uint index math

( 70u / 64u )

// weak float default

( 1.0 * 2.0 )

// weak uint fraction

( 1u * 0u )

// weak int fraction

( 3 * 1 )

// weak promote negative

( 1 + -1 )

// weak promote out of range

( 1.0 + 4294967296.0 )

// weak shared constant

( f32( ( 1u + 1u ) ) + ( 1.0 + 1.0 ) )

// weak math functions

clamp( 1u, 0u, 2u )

// weak math functions reordered

clamp( 0u, 1u, 2u )

// float only math functions

pow( 2.0, 2.0 )

// integer math functions

max( 1u, 2u )

// square matrix functions

fn tsl_inverse_mat2( m : mat2x2<f32> ) -> mat2x2<f32> {

	let det = m[ 0 ][ 0 ] * m[ 1 ][ 1 ] - m[ 0 ][ 1 ] * m[ 1 ][ 0 ];

	return mat2x2<f32>(
		m[ 1 ][ 1 ], - m[ 0 ][ 1 ],
		- m[ 1 ][ 0 ], m[ 0 ][ 0 ]
	) * ( 1.0 / det );

}

determinant( transpose( tsl_inverse_mat2( mat2x2<f32>( 1.0, 3.0, 2.0, 4.0 ) ) ) )

// vector composition

vec4<f32>( vec2<f32>( 1.0, 2.0 ), f32( 3 ), f32( 4u ) )

// vector resize

vec4<f32>( vec3<f32>( 1.0, 2.0, 3.0 ).xy, 0.0, 1.0 )

// conversion cache

let nodeConst0 = vec3<f32>( ( render.nodeUniform0 * 0.5 ) );

vec4<f32>( ( nodeConst0 + nodeConst0 ), 1.0 )

// boolean conversion

vec2<f32>( f32( true ), f32( false ) )

// local mutable cache

let nodeConst0 = vec3<f32>( ( render.nodeUniform0 * 0.5 ) );
var nodeVar0 : vec3<f32> = ( nodeConst0 + nodeConst0 );
nodeVar0 = ( nodeVar0 * vec3<f32>( 0.001 ) );

vec4<f32>( nodeVar0, 1.0 )

// indexed mutable cache

var nodeVar1 : vec2<f32>;

var nodeVar0 : mat4x4<f32> = ( mat4x4<f32>( 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 ) * mat4x4<f32>( 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 ) );
nodeVar0[ 0u ][ 0u ] = 3.0;
nodeVar1 = vec2<f32>( 4.0, 5.0 );
nodeVar0[ 1u ].x = nodeVar1[ 0 ];
nodeVar0[ 1u ].y = nodeVar1[ 1 ];

( nodeVar0 * vec4<f32>( ( nodeVar0[ 0u ][ 0u ] + nodeVar0[ 1u ][ 1u ] ) ) )

// loop local cache

var nodeVar0 : f32 = 0.0;

if ( true ) {

	for ( var i : i32 = 0; i < 2; i ++ ) {

		let nodeConst0 = ( 2.0 + 3.0 );
		let nodeConst1 = mat4x4<f32>( vec4<f32>( nodeConst0, 0.0, 0.0, 0.0 ), vec4<f32>( 0.0, nodeConst0, 0.0, 0.0 ), vec4<f32>( 0.0, 0.0, 1.0, 0.0 ), vec4<f32>( 0.0, 0.0, 0.0, 1.0 ) );
		nodeVar0 = ( nodeVar0 + ( nodeConst1[ 0u ][ 0u ] + nodeConst1[ 1u ][ 1u ] ) );

	}

	let nodeConst0 = ( 2.0 + 3.0 );
	let nodeConst1 = mat4x4<f32>( vec4<f32>( nodeConst0, 0.0, 0.0, 0.0 ), vec4<f32>( 0.0, nodeConst0, 0.0, 0.0 ), vec4<f32>( 0.0, 0.0, 1.0, 0.0 ), vec4<f32>( 0.0, 0.0, 0.0, 1.0 ) );
	nodeVar0 = ( nodeVar0 + ( nodeConst1[ 0u ][ 0u ] + nodeConst1[ 1u ][ 1u ] ) );

}

nodeVar0

// shared local across blocks

var nodeVar0 : f32 = 0.0;
var nodeVar1 : f32 = ( 2.0 + 3.0 );

if ( true ) {

	nodeVar0 = ( nodeVar0 + nodeVar1 );

}

if ( true ) {

	nodeVar1 = ( nodeVar1 + 1.0 );
	nodeVar0 = ( nodeVar0 + ( nodeVar1 + nodeVar1 ) );

	if ( true ) {

		nodeVar0 = ( nodeVar0 + nodeVar1 );

	}

}

nodeVar0

// external variable in loop

var externalValue : f32;

var nodeVar0 : f32 = 0.0;
externalValue = ( 2.0 + 3.0 );

for ( var i : i32 = 0; i < 0; i ++ ) {

	nodeVar0 = ( nodeVar0 + externalValue );

}

for ( var i : i32 = 0; i < 2; i ++ ) {

	nodeVar0 = ( nodeVar0 + externalValue );

}

( nodeVar0 + externalValue )

// external variable in branch

var result : f32;
var nodeVar0 : f32;
var nodeVar1 : f32;
var externalValue : f32;

result = 0.0;

if ( ( object.nodeUniform0 > 0.5 ) ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar1 = 2.0;

	} else {

		nodeVar1 = 3.0;

	}

	externalValue = nodeVar1;
	nodeVar0 = externalValue;

} else {

	nodeVar0 = 0.0;

}

result = nodeVar0;

result

// external variable in branches

var first : f32;
var nodeVar0 : f32;
var nodeVar1 : f32;
var externalValue : f32;
var second : f32;
var nodeVar2 : f32;

first = 0.0;
let nodeConst0 = ( object.nodeUniform0 > 0.5 );

if ( nodeConst0 ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar1 = 2.0;

	} else {

		nodeVar1 = 3.0;

	}

	externalValue = nodeVar1;
	nodeVar0 = externalValue;

} else {

	nodeVar0 = 0.0;

}

first = nodeVar0;
second = 0.0;

if ( nodeConst0 ) {

	nodeVar2 = ( externalValue * 2.0 );

} else {

	nodeVar2 = 0.0;

}

second = nodeVar2;

( first + second )

// external variable in nested branches

var result : f32;
var nodeVar0 : f32;
var externalValue : f32;

result = 0.0;

if ( ( object.nodeUniform0 > 0.5 ) ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar0 = 2.0;

	} else {

		nodeVar0 = 3.0;

	}

	externalValue = nodeVar0;
	result = externalValue;

	if ( ( object.nodeUniform1 > 0.5 ) ) {

		result = ( result + externalValue );

	}

}

result

// external variable in branches of the same condition

var diffuse : vec3<f32>;
var nodeVar0 : vec3<f32>;
var nodeVar1 : vec4<f32>;
var nodeVar2 : f32;
var nodeVar3 : f32;
var room : vec4<f32>;
var emissive : vec3<f32>;
var nodeVar4 : vec3<f32>;

diffuse = vec3<f32>( 1.0, 1.0, 1.0 );
let nodeConst0 = ( object.nodeUniform0 > 0.5 );

if ( nodeConst0 ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar2 = 0.0;

		for ( var i : i32 = 0; i < 4; i ++ ) {

			nodeVar2 = ( nodeVar2 + ( 1.0 * f32( i ) ) );

		}

		nodeVar1 = vec4<f32>( nodeVar2 );

	} else {

		nodeVar3 = 0.0;

		for ( var i : i32 = 0; i < 4; i ++ ) {

			nodeVar3 = ( nodeVar3 + ( 2.0 * f32( i ) ) );

		}

		nodeVar1 = vec4<f32>( nodeVar3 );

	}

	room = nodeVar1;
	nodeVar0 = room.xyz;

} else {

	nodeVar0 = vec3<f32>( 0.0, 0.0, 0.0 );

}

diffuse = nodeVar0;
emissive = vec3<f32>( 0.0, 0.0, 0.0 );

if ( nodeConst0 ) {

	nodeVar4 = ( room.xyz * vec3<f32>( room.w ) );

} else {

	nodeVar4 = vec3<f32>( 0.0, 0.0, 0.0 );

}

emissive = nodeVar4;

( diffuse + emissive )

// assignable scope

var explicitGlobal : f32;

explicitGlobal = 1.0;
var nodeVar0 : f32 = 2.0;
nodeVar0 = ( nodeVar0 + explicitGlobal );
explicitGlobal = ( explicitGlobal + nodeVar0 );

( explicitGlobal + nodeVar0 )

// assignable shared constants

var nodeVar0 : f32 = 1.0;
nodeVar0 = 2.0;

vec3<f32>( nodeVar0, 1.0, 1.0 )

// assignable existing assignment

var nodeVar0 : f32 = 1.0;
nodeVar0 = 2.0;

nodeVar0

// comparison and logic

( ( ( 3 > 1 ) && ( 0.5 <= 1.0 ) ) || ( ! false ) )

// vector comparison

all( ( vec3<f32>( 1.0, 2.0, 3.0 ) > vec3<f32>( 1.0 ) ) )

// select auto conversion

var nodeVar0 : vec3<f32>;

if ( true ) {

	nodeVar0 = vec3<f32>( 1.0, 2.0, 3.0 );

} else {

	nodeVar0 = vec3<f32>( f32( 0 ) );

}

nodeVar0

// bitwise

( ( ( ( ( 5u & 3u ) | 8u ) ^ 1u ) << 2u ) >> 1u )

// math functions

mix( clamp( abs( vec3<f32>( -0.5, 0.25, 2.0 ) ), vec3<f32>( 0.0 ), vec3<f32>( 1.0 ) ), vec3<f32>( 1.0, 1.0, 1.0 ), 0.25 )

// vector math

dot( normalize( vec3<f32>( 1.0, 2.0, 3.0 ) ), cross( vec3<f32>( 0.0, 1.0, 0.0 ), vec3<f32>( 1.0, 0.0, 0.0 ) ) )

// matrix vector

( mat3x3<f32>( 1.0, 4.0, 7.0, 2.0, 5.0, 8.0, 3.0, 6.0, 9.0 ) * vec3<f32>( 1.0, 2.0, 3.0 ) )

// matrix matrix

( mat3x3<f32>( 1.0, 4.0, 7.0, 2.0, 5.0, 8.0, 3.0, 6.0, 9.0 ) * mat3x3<f32>( 2.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 2.0 ) )

// auto convert assignment

var nodeVar0 : f32 = 0.0;
nodeVar0 = 3.0;
nodeVar0 = ( nodeVar0 + 2.0 );

nodeVar0

// auto convert vector assignment

var nodeVar0 : vec3<f32> = vec3<f32>( 0.0, 0.0, 0.0 );
nodeVar0 = vec3<f32>( f32( 2 ) );
nodeVar0 = ( nodeVar0 + vec3<f32>( vec3<i32>( 1, 2, 3 ) ) );

nodeVar0

// swizzle assignment

var nodeVar1 : vec2<f32>;

var nodeVar0 : vec3<f32> = vec3<f32>( 1.0, 2.0, 3.0 );
nodeVar1 = nodeVar0.yx;
nodeVar0.x = nodeVar1[ 0 ];
nodeVar0.y = nodeVar1[ 1 ];
nodeVar0.z = 4.0;

nodeVar0

// array index

array< f32, 3 >( 1.0, 2.0, 3.0 )[ 1 ]

// array loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + array< f32, 3 >( 1.0, 2.0, 3.0 )[ i ] );

}

nodeVar0

// else if

var nodeVar0 : f32 = 0.5;

if ( ( nodeVar0 < 0.0 ) ) {

	nodeVar0 = -1.0;

} else {

	if ( ( nodeVar0 > 1.0 ) ) {

		nodeVar0 = 1.0;

	} else {

		nodeVar0 = ( nodeVar0 * 2.0 );

	}

}

nodeVar0

// else if atomic condition

var nodeVar0 : f32;

nodeVar0 = 0.0;

if ( ( nodeVarying0.x < 0.5 ) ) {

	nodeVar0 = 1.0;

} else {

	let nodeConst0 = atomicAdd( &nodeUniform0.value[ 0u ], 1u );

	if ( ( nodeConst0 == 0u ) ) {

		nodeVar0 = 2.0;

	}

}

nodeVar0

// atomic compare exchange

var nodeVar0 : u32 = 0u;
let nodeConst0 = atomicCompareExchangeWeak( &nodeUniform0.value[ 0u ], 0u, 7u );

if ( nodeConst0.exchanged ) {

	nodeVar0 = 1u;

} else {

	let nodeConst1 = atomicCompareExchangeWeak( &nodeUniform0.value[ 1u ], 0u, nodeConst0.old_value );

	if ( nodeConst1.exchanged ) {

		nodeVar0 = 2u;

	}

}

( nodeVar0 + nodeConst0.old_value )

// switch case

var nodeVar0 : f32 = 0.0;

if ( ( 2 == 0 ) ) {

	nodeVar0 = 1.0;

} else {

	if ( ( ( 2 == 1 ) || ( 2 == 2 ) ) ) {

		nodeVar0 = 2.0;

	} else {

		nodeVar0 = -1.0;

	}

}

nodeVar0

// loop break continue

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 8; i ++ ) {

	if ( ( i == 2 ) ) {

		continue;

	}

	if ( ( i > 5 ) ) {

		break;

	}

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

nodeVar0

// loop descending

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 6; i > 0; i -= 2 ) {

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

nodeVar0

// loop nested

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	for ( var j : i32 = 0; j < 2; j ++ ) {

		nodeVar0 = ( nodeVar0 + f32( ( i * j ) ) );

	}

}

nodeVar0

// loop while

var nodeVar0 : i32 = 0;

while ( ( nodeVar0 < 3 ) ) {

	nodeVar0 = ( nodeVar0 + 1 );

}

nodeVar0

// dead code removes unused variable

var result : f32;

result = 2.0;

result

// dead code removes chain of unused variables

0.0

// dead code removes unused branch

var result : f32;

result = 0.0;

result

// dead code removes assignment in a branch

var result : f32;

result = 0.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	result = 1.0;

}

result

// dead code removes assignment in the if branch

var result : f32;

result = 0.0;

if ( !( ( nodeVarying0.x > 0.5 ) ) ) {

	result = 2.0;

}

result

// dead code removes unused loop

var result : f32;

result = 0.0;

result

// dead code removes assignment in a loop

var sum : f32;

sum = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	sum = ( sum + f32( i ) );

}

sum

// dead code removes call of pure function

1.0

// dead code keeps loop bound

var count : i32;
var sum : i32;

count = 1;
sum = 0;
count = 3;

for ( var i : i32 = 0; i < count; i ++ ) {

	sum = ( sum + 1 );

}

sum

// dead code keeps loop condition

var done : bool;
var sum : i32;

done = false;
sum = 0;

while ( ( ! done ) ) {

	sum = ( sum + 1 );

	if ( ( sum > 2 ) ) {

		done = true;

	}

}

sum

// dead code keeps loop carried value in a branch

var sum : i32;
var carried : i32;
var next : i32;

sum = 0;
carried = 7;
next = 0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	sum = ( sum + carried );
	next = 2;

	if ( ( i < 2 ) ) {

		carried = next;
		sum = ( sum + 1 );

	}

}

sum

// dead code keeps texture gradient

var grad : vec2<f32>;
var nodeVar0 : vec4<f32>;

grad = vec2<f32>( 1.0, 1.0 );

if ( ( nodeVarying0.y > 0.5 ) ) {

	grad = vec2<f32>( 0.0 );

}

nodeVar0 = textureSampleGrad( nodeUniform0, nodeUniform0_sampler, nodeVarying0, grad, grad );

nodeVar0

// dead code keeps assignment with side effects

var result : i32;
var unused : i32;

result = 0;
unused = 0;
result = ( result + 2 );
unused = 1;

result

// dead code keeps condition with side effects

var result : i32;

result = 0;
result = ( result + 4 );

result

// inline call assigns caller variable

var res : vec4<f32>;

res = vec4<f32>( 1.0, 0.0, 0.0, 1.0 );
res.y = ( res.y + 1.0 );

res

// inline call without return value

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call declared without return value

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call with unread return value

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call with assigned return value

var res : f32;
var value : f32;

res = nodeVarying0.x;
value = 0.0;
res = ( res + 1.0 );
value = ( res * 2.0 );

( value + res )

// inline call of pure function assigned

var res : f32;
var value : f32;

res = nodeVarying0.x;
value = 0.0;
value = ( res * 2.0 );

value

// inline call twice

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );
res = ( res + 1.0 );

res

// inline call in loop

var res : f32;

res = nodeVarying0.x;

for ( var i : i32 = 0; i < 3; i ++ ) {

	res = ( res + 1.0 );

}

res

// inline call in conditional

var res : f32;

res = nodeVarying0.x;

if ( ( res > 0.5 ) ) {

	res = ( res + 1.0 );

}

res

// inline call inside inline call

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call without return value

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call with return value

var res : f32;

res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call writes storage

nodeUniform0.value[ 0u ] = 1.0;

1.0

// inline call used by compute

1.0

// dead code removes inline call of pure function

var res : f32;

res = nodeVarying0.x;

res

// dead code removes inline call that assigns unread variable

var res : f32;

res = nodeVarying0.x;

res

// dead code removes inline call with branch assigned to unread variable

1.0

// dead code removes inline call with loop assigned to unread variable

1.0

// dead code removes chain of inline calls assigned to unread variable

1.0

// dead code keeps inline call with discard declared as unread variable

var unread : f32;

if ( ( nodeVarying0.x > 0.5 ) ) {

	discard;

}

unread = nodeVarying0.x;

1.0

// dead code keeps inline call in the parameter of a pure function

var count : f32;
var unread : f32;

count = 0.0;
unread = 0.0;
count = ( count + 1.0 );
unread = ( 3.0 * 2.0 );

count

// layout call without return value

fn fn0 ( value : f32 )  {

	nodeUniform0.value[ 0u ] = value;

}

fn0( nodeVarying0.x );

1.0

// layout call without return value in loop

fn fn0 ( value : f32 )  {

	nodeUniform0.value[ 0u ] = ( nodeUniform0.value[ 0u ] + value );

}

for ( var i : i32 = 0; i < 2; i ++ ) {

	fn0( f32( i ) );

}

1.0

// layout call with unread return value

fn fn0 (  ) -> f32 {

	nodeUniform0.value[ 0u ] = 1.0;

	return 0.0;

}

fn0(  );

1.0

// dead code removes layout call of pure function

1.0

// dead code removes layout call of pure function assigned to unread variable

1.0

// dead code keeps layout call with discard assigned to unread variable

fn fn0 ( value : f32 ) -> f32 {

	if ( ( value > 0.5 ) ) {

		discard;

	}

	return value;

}

var unread : f32;

unread = 0.0;
unread = fn0( nodeVarying0.x );

1.0

// native call without return value

fn increment ( value : ptr<function, f32> )  { *value = *value + 1.0; }

var res : f32;

res = nodeVarying0.x;

increment( &res );

res

// native call without return value in loop

fn increment ( value : ptr<function, f32> )  { *value = *value + 1.0; }

var res : f32;

res = nodeVarying0.x;

for ( var i : i32 = 0; i < 2; i ++ ) {

	increment( &res );

}

res

// native call with unread return value

fn twice ( value : f32 ) -> f32 { return value * 2.0; }

var res : f32;

res = nodeVarying0.x;

twice( res );

res

// native call assigned

fn twice ( value : f32 ) -> f32 { return value * 2.0; }

var res : f32;
var value : f32;

res = nodeVarying0.x;
value = 0.0;
value = twice( res );

value

// native call assigned to unread variable

fn twice ( value : f32 ) -> f32 { return value * 2.0; }

var res : f32;
var unused : f32;

res = nodeVarying0.x;
unused = 0.0;
unused = twice( res );

res

// native call in layout function return

fn twice ( value : f32 ) -> f32 { return value * 2.0; }

fn fn0 ( value : f32 ) -> f32 {

	return ( twice( value ) + 1.0 );

}

fn0( nodeVarying0.x );

1.0

// native call in inline function wrapper

fn twice ( value : f32 ) -> f32 { return value * 2.0; }

var unused : f32;

unused = 0.0;
unused = ( twice( nodeVarying0.x ) + 1.0 );

1.0

// native call in variable used as varying

vRes

// function inline reuse

let nodeConst0 = ( 3.0 * 3.0 );

( nodeConst0 + nodeConst0 )

// function inside loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + f32( ( i * i ) ) );

}

nodeVar0

// function result conversion

( 0.5 + 3.0 )

// complex matrix conditional

fn tsl_inverse_mat4( m : mat4x4<f32> ) -> mat4x4<f32> {

	let a00 = m[ 0 ][ 0 ]; let a01 = m[ 0 ][ 1 ]; let a02 = m[ 0 ][ 2 ]; let a03 = m[ 0 ][ 3 ];
	let a10 = m[ 1 ][ 0 ]; let a11 = m[ 1 ][ 1 ]; let a12 = m[ 1 ][ 2 ]; let a13 = m[ 1 ][ 3 ];
	let a20 = m[ 2 ][ 0 ]; let a21 = m[ 2 ][ 1 ]; let a22 = m[ 2 ][ 2 ]; let a23 = m[ 2 ][ 3 ];
	let a30 = m[ 3 ][ 0 ]; let a31 = m[ 3 ][ 1 ]; let a32 = m[ 3 ][ 2 ]; let a33 = m[ 3 ][ 3 ];

	let b00 = a00 * a11 - a01 * a10;
	let b01 = a00 * a12 - a02 * a10;
	let b02 = a00 * a13 - a03 * a10;
	let b03 = a01 * a12 - a02 * a11;
	let b04 = a01 * a13 - a03 * a11;
	let b05 = a02 * a13 - a03 * a12;
	let b06 = a20 * a31 - a21 * a30;
	let b07 = a20 * a32 - a22 * a30;
	let b08 = a20 * a33 - a23 * a30;
	let b09 = a21 * a32 - a22 * a31;
	let b10 = a21 * a33 - a23 * a31;
	let b11 = a22 * a33 - a23 * a32;

	let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;

	return mat4x4<f32>(
		a11 * b11 - a12 * b10 + a13 * b09,
		a02 * b10 - a01 * b11 - a03 * b09,
		a31 * b05 - a32 * b04 + a33 * b03,
		a22 * b04 - a21 * b05 - a23 * b03,
		a12 * b08 - a10 * b11 - a13 * b07,
		a00 * b11 - a02 * b08 + a03 * b07,
		a32 * b02 - a30 * b05 - a33 * b01,
		a20 * b05 - a22 * b02 + a23 * b01,
		a10 * b10 - a11 * b08 + a13 * b06,
		a01 * b08 - a00 * b10 - a03 * b06,
		a30 * b04 - a31 * b02 + a33 * b00,
		a21 * b02 - a20 * b04 - a23 * b00,
		a11 * b07 - a10 * b09 - a12 * b06,
		a00 * b09 - a01 * b07 + a02 * b06,
		a31 * b01 - a30 * b03 - a32 * b00,
		a20 * b03 - a21 * b01 + a22 * b00
	) * ( 1.0 / det );

}

var nodeVar0 : vec4<f32> = vec4<f32>( 0.0, 0.0, 0.0, 1.0 );

if ( ( nodeVarying0.x < 0.33 ) ) {

	let nodeConst0 = ( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * tsl_inverse_mat4( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
	nodeVar0 = vec4<f32>( nodeConst0[ 0u ].xyz, 1.0 );

} else {

	if ( ( nodeVarying0.x < 0.66 ) ) {

		let nodeConst0 = ( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * tsl_inverse_mat4( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
		nodeVar0 = vec4<f32>( nodeConst0[ 1u ].xyz, 1.0 );

	} else {

		let nodeConst0 = ( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * tsl_inverse_mat4( mat4x4<f32>( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
		nodeVar0 = vec4<f32>( nodeConst0[ 2u ].xyz, 1.0 );

		if ( ( nodeVarying0.x < 0.33 ) ) {

			nodeVar0 = vec4<f32>( nodeConst0[ 0u ].xyz, 1.0 );

		} else {

			if ( ( nodeVarying0.x < 0.66 ) ) {

				nodeVar0 = vec4<f32>( nodeConst0[ 1u ].xyz, 1.0 );

			} else {

				nodeVar0 = vec4<f32>( nodeConst0[ 2u ].xyz, 1.0 );

			}

		}

	}

}

nodeVar0

// conditional

var nodeVar0 : f32 = 0.5;

if ( ( nodeVar0 > 0.0 ) ) {

	nodeVar0 = ( nodeVar0 * 2.0 );

} else {

	nodeVar0 = 0.0;

}

nodeVar0

// loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

nodeVar0

// cached flip after loop

var nodeVar0 : vec2<f32>;

nodeVar0 = nodeVarying0;
let nodeConst0 = vec2<f32>( 1.0 - nodeVar0.x, nodeVar0.y );
var nodeVar1 : vec2<f32> = vec2<f32>( 0.0, 0.0 );

for ( var i : i32 = 0; i < 2; i ++ ) {

	nodeVar1 = ( nodeVar1 + nodeConst0 );

}

vec4<f32>( nodeConst0, nodeVar1 )

// cached expression after loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 2; i ++ ) {

	let nodeConst0 = ( nodeVarying0.x + 1.0 );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

let nodeConst0 = ( nodeVarying0.x + 1.0 );

vec2<f32>( nodeConst0, nodeVar0 )

// cached expression before loop

let nodeConst0 = ( nodeVarying0.x + 1.0 );
var nodeVar0 : f32 = ( nodeConst0 * nodeConst0 );

for ( var i : i32 = 0; i < 2; i ++ ) {

	nodeVar0 = ( nodeVar0 + nodeConst0 );

}

nodeVar0

// cached expression in sibling loops

var nodeVar0 : f32 = 0.0;
var nodeVar1 : f32 = 0.0;

for ( var i : i32 = 0; i < 2; i ++ ) {

	let nodeConst0 = ( nodeVarying0.x + 1.0 );
	let nodeConst1 = ( nodeConst0 * nodeConst0 );
	nodeVar0 = ( nodeVar0 + nodeConst1 );

}

for ( var i : i32 = 0; i < 3; i ++ ) {

	let nodeConst0 = ( nodeVarying0.x + 1.0 );
	let nodeConst1 = ( nodeConst0 * nodeConst0 );
	nodeVar1 = ( nodeVar1 + nodeConst1 );

}

vec2<f32>( nodeVar0, nodeVar1 )

// cached boolean uniform after loop

var nodeVar1 : bool;

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 0; i ++ ) {

	nodeVar1 = bool( object.nodeUniform0 );
	nodeVar0 = ( nodeVar0 + f32( nodeVar1 ) );

}

nodeVar1 = bool( object.nodeUniform0 );

vec2<f32>( f32( nodeVar1 ), nodeVar0 )

// cached conditional after loop

var nodeVar1 : f32;
var nodeVar2 : f32;

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 0; i ++ ) {

	if ( ( nodeVarying0.x < 0.5 ) ) {

		nodeVar1 = 1.0;

	} else {

		nodeVar1 = 2.0;

	}

	nodeVar0 = ( nodeVar0 + nodeVar1 );

}

if ( ( nodeVarying0.x < 0.5 ) ) {

	nodeVar2 = 1.0;

} else {

	nodeVar2 = 2.0;

}

vec2<f32>( nodeVar2, nodeVar0 )

// function outside loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

var nodeVar1 : f32 = nodeVar0;
var nodeVar2 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function outside sequential loops

var nodeVar0 : vec3<f32> = vec3<f32>( 0.0, 0.0, 0.0 );

for ( var i : i32 = 0; i < 10000; i ++ ) {

	nodeVar0 = ( nodeVar0 + vec3<f32>( 0.0001 ) );

}

var nodeVar1 : vec3<f32> = nodeVar0;
var nodeVar2 : vec3<f32> = vec3<f32>( 0.0, 0.0, 0.0 );

for ( var i : i32 = 0; i < 10; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

for ( var i : i32 = 0; i < 10; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function with loop inside loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	var nodeVar1 : f32 = 0.0;

	for ( var j : i32 = 0; j < 3; j ++ ) {

		nodeVar1 = ( nodeVar1 + f32( i ) );

	}

	nodeVar0 = ( nodeVar0 + nodeVar1 );

}

nodeVar0

// function outside conditional

var nodeVar0 : f32 = 0.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	var nodeVar1 : f32 = 0.0;

	for ( var i : i32 = 0; i < 3; i ++ ) {

		nodeVar1 = ( nodeVar1 + f32( i ) );

	}

	nodeVar0 = nodeVar1;

}

nodeVar0

// function without stack single conditional use

var nodeVar0 : f32 = 0.0;

if ( bool( nodeVar0 ) ) {

	var nodeVar1 : f32 = 2.0;

	for ( var i : i32 = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	nodeVar0 = ( nodeVar1 + 2.0 );

} else {

	nodeVar0 = 1.0;

}

vec3<f32>( nodeVar0 )

// function without stack shared conditional use

var nodeVar0 : f32 = 0.0;

if ( bool( nodeVar0 ) ) {

	var nodeVar1 : f32 = 2.0;

	for ( var i : i32 = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	let nodeConst0 = ( nodeVar1 + 2.0 );
	nodeVar0 = nodeConst0;

} else {

	var nodeVar1 : f32 = 2.0;

	for ( var i : i32 = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	let nodeConst0 = ( nodeVar1 + 2.0 );
	nodeVar0 = nodeConst0;

}

vec3<f32>( nodeVar0 )

// function with loop without stack

var nodeVar0 : f32 = 0.0;
var nodeVar1 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar1 = ( nodeVar1 + f32( i ) );

}

var nodeVar2 : f32 = nodeVar1;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + nodeVar2 );

}

nodeVar0

// wrapped function outside loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

var nodeVar1 : f32 = nodeVar0;
var nodeVar2 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function loop default parameter

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + f32( i ) );

}

var nodeVar1 : f32 = nodeVar0;
var nodeVar2 : f32 = 0.0;

for ( var i : i32 = 0; i < 5; i ++ ) {

	nodeVar2 = ( nodeVar2 + f32( i ) );

}

var nodeVar3 : f32 = nodeVar2;
var nodeVar4 : f32 = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	nodeVar4 = ( nodeVar4 + ( nodeVar1 + nodeVar3 ) );

}

nodeVar4

// cached value after function loop

var nodeVar1 : vec2<f32>;

var nodeVar0 : vec2<f32> = vec2<f32>( 0.0, 0.0 );

for ( var i : i32 = 0; i < 2; i ++ ) {

	nodeVar1 = nodeVarying0;
	let nodeConst0 = vec2<f32>( 1.0 - nodeVar1.x, nodeVar1.y );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

var nodeVar2 : vec2<f32> = nodeVar0;
var nodeVar3 : vec2<f32> = vec2<f32>( 0.0, 0.0 );

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar3 = ( nodeVar3 + nodeVar2 );

}

nodeVar1 = nodeVarying0;
let nodeConst0 = vec2<f32>( 1.0 - nodeVar1.x, nodeVar1.y );

vec4<f32>( nodeConst0, nodeVar3 )

// cached value after function conditional

var nodeVar0 : f32 = 0.0;

if ( ( nodeVarying0.y > 0.5 ) ) {

	let nodeConst0 = ( nodeVarying0.x + 1.0 );
	nodeVar0 = ( nodeConst0 * nodeConst0 );

}

var nodeVar1 : f32 = nodeVar0;
var nodeVar2 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

let nodeConst0 = ( nodeVarying0.x + 1.0 );

vec2<f32>( ( nodeConst0 * nodeConst0 ), nodeVar2 )

// function assign outside loop

var counter : f32;
var total : f32;

counter = 0.0;
counter = ( counter + 1.0 );
var nodeVar0 : f32 = ( counter * 2.0 );
total = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	total = ( total + nodeVar0 );

}

vec2<f32>( counter, total )

// function conditional outside loop

var counter : f32;
var result : f32;
var total : f32;

counter = 0.0;
result = 1.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	counter = ( counter + 1.0 );
	result = 2.0;

}

var nodeVar0 : f32 = result;
total = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	total = ( total + nodeVar0 );

}

vec2<f32>( counter, total )

// function read before assign

var x : f32;
var doubled : f32;

x = 1.0;
x = 100.0;
doubled = ( x * 2.0 );

doubled

// function expression in conditional

var result : f32;

result = 0.0;

if ( ( nodeVarying0.y > 0.5 ) ) {

	result = ( nodeVarying0.x * 2.0 );

}

result

// function returns variable

var result : f32;

result = nodeVarying0.x;

if ( ( result > 0.5 ) ) {

	result = 0.5;

}

( result + result )

// function

fn fn0 ( value : f32 ) -> f32 {

	return ( value * value );

}

fn0( 3.0 )

// shared constant assigned

var nodeVar0 : f32 = 0.0;
nodeVar0 = 1.0;

( nodeVar0 + 0.0 )

// converted node assigned

let nodeConst0 = ( nodeVarying0.x + 1.0 );
var nodeVar0 : f32 = nodeConst0;
nodeVar0 = 5.0;

( nodeVar0 + nodeConst0 )

// converted uniform assigned

var nodeVar0 : f32 = object.nodeUniform0;
nodeVar0 = ( nodeVar0 + 1.0 );

( nodeVar0 + object.nodeUniform0 )

// node outside function assigned

var nodeVar0 : f32 = 2.0;
nodeVar0 = 3.0;

( nodeVar0 * 2.0 )

// operation swizzle assigned

var nodeVar1 : vec2<f32>;

var nodeVar0 : vec3<f32> = ( vec3<f32>( nodeVarying0, 1.0 ) * vec3<f32>( 2.0 ) );
nodeVar0.y = 0.0;
nodeVar1 = ( nodeVar0.xz + vec2<f32>( 1.0 ) );
nodeVar0.x = nodeVar1[ 0 ];
nodeVar0.z = nodeVar1[ 1 ];

vec4<f32>( nodeVar0, 1.0 )

// operation assigned inside and outside conditional

var nodeVar0 : f32 = ( 0.25 * nodeVarying0.y );

if ( ( nodeVarying0.x > 0.5 ) ) {

	nodeVar0 = ( nodeVar0 * 2.0 );

}

nodeVar0 = ( nodeVar0 + 1.0 );

nodeVar0

// join component assigned

var nodeVar0 : vec3<f32> = vec3<f32>( nodeVarying0.x, 0.0, 1.0 );
nodeVar0.z = 2.0;

nodeVar0

// cached expression inside loop

var nodeVar0 : f32 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	let nodeConst0 = ( f32( i ) * 0.5 );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

nodeVar0

// overridden function call

( nodeVarying0.y * 2.0 )

// nested overrides

( 1.0 + 2.0 )

// context attributes

vec4<f32>( ( vec2<f32>( 1.0, 2.0 ) + nodeVarying0 ), vec2<f32>( 3.0, 4.0 ) )

// layout local variables

fn fn0 ( value : f32 ) -> f32 {

	var nodeVar0 : f32;

	nodeVar0 = value;
	nodeVar0 = ( ( nodeVar0 * nodeVar0 ) * ( 3.0 - ( nodeVar0 * 2.0 ) ) );

	return nodeVar0;

}

fn0( nodeVarying0.x )

// layout conditional

fn fn0 ( value : f32 ) -> f32 {

	var nodeVar0 : f32;

	nodeVar0 = value;

	if ( ( nodeVar0 > 0.5 ) ) {

		nodeVar0 = 0.5;

	} else {

		nodeVar0 = ( nodeVar0 * 2.0 );

	}

	return nodeVar0;

}

fn0( nodeVarying0.x )

// layout loop

fn fn0 ( count : i32 ) -> f32 {

	var nodeVar0 : f32;

	nodeVar0 = 0.0;

	for ( var i : i32 = 0; i < count; i ++ ) {

		nodeVar0 = ( nodeVar0 + f32( i ) );

	}

	return nodeVar0;

}

fn0( 4 )

// layout inside loop

fn fn0 ( value : f32 ) -> f32 {

	return ( value * value );

}

var nodeVar0 : f32;

nodeVar0 = 0.0;

for ( var i : i32 = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + fn0( f32( i ) ) );

}

nodeVar0

// layout nested calls

fn fn0 ( value : f32 ) -> f32 {

	return ( value * value );

}

fn fn1 ( a : f32, b : f32 ) -> f32 {

	return ( fn0( a ) + fn0( b ) );

}

fn fn2 ( v : vec2<f32> ) -> f32 {

	return fn1( v.x, v.y );

}

( ( fn2( nodeVarying0 ) + fn1( 1.0, 2.0 ) ) + fn0( 3.0 ) )

// layout shared include

fn fn0 ( value : f32 ) -> f32 {

	return ( value * 0.5 );

}

fn fn1 ( value : f32 ) -> f32 {

	return ( fn0( value ) + fn0( ( value + 1.0 ) ) );

}

fn fn2 ( value : f32 ) -> f32 {

	return ( fn0( value ) - 1.0 );

}

( fn1( nodeVarying0.x ) + fn2( nodeVarying0.y ) )

// layout called twice

fn fn0 ( value : vec2<f32>, factor : f32 ) -> vec2<f32> {

	return ( value * vec2<f32>( factor ) );

}

( fn0( nodeVarying0, 2.0 ) + fn0( nodeVarying0.yx, 0.5 ) )

// layout input conversion

fn fn0 ( v : vec3<f32> ) -> f32 {

	return length( v );

}

( ( fn0( vec3<f32>( 2.0 ) ) + fn0( vec4<f32>( 1.0, 2.0, 3.0, 4.0 ).xyz ) ) + fn0( vec3<f32>( f32( 1 ) ) ) )

// layout default parameter

fn fn0 ( value : f32, factor : f32 ) -> f32 {

	return ( value * factor );

}

( fn0( nodeVarying0.x, 2.0 ) + fn0( nodeVarying0.y, 3.0 ) )

// layout default object parameter

fn fn0 ( value : f32, factor : f32 ) -> f32 {

	return ( value * factor );

}

( fn0( nodeVarying0.x, 2.0 ) + fn0( nodeVarying0.y, 3.0 ) )

// layout default builtin value

fn fn0 ( coord : vec2<f32>, offset : vec2<f32> ) -> vec2<f32> {

	return ( coord + offset );

}

( fn0( nodeVarying0, vec2<f32>( 0.5, 0.5 ) ) + fn0( vec2<f32>( 1.0, 1.0 ), vec2<f32>( 0.5, 0.5 ) ) )

// layout default shared variable

fn fn0 ( value : vec3<f32>, weights : vec3<f32> ) -> f32 {

	return dot( value, weights );

}

var sharedWeights : vec3<f32>;

sharedWeights = vec3<f32>( 0.2, 0.7, 0.1 );

( fn0( vec3<f32>( nodeVarying0, 1.0 ), sharedWeights ) + fn0( vec3<f32>( 1.0, 1.0, 1.0 ), sharedWeights ) )

// layout default depends on parameter

fn fn0 ( a : f32, b : f32 ) -> f32 {

	return ( ( a + b ) * 0.5 );

}

( ( ( nodeVarying0.x + ( nodeVarying0.x * 2.0 ) ) * 0.5 ) + fn0( nodeVarying0.x, 1.0 ) )

// layout default missing middle

fn fn0 ( a : f32, weight : f32, b : f32 ) -> f32 {

	return ( ( a + b ) * weight );

}

fn0( nodeVarying0.x, 0.5, nodeVarying0.y )

// layout default null

fn fn0 ( value : f32, factor : f32 ) -> f32 {

	return ( value * factor );

}

( nodeVarying0.x + fn0( nodeVarying0.x, 3.0 ) )

// layout once default parameter

( nodeVarying0.x * 2.0 )

// layout color adjustment defaults

fn fn0 ( color : vec3<f32>, adjustment : f32, luminanceCoefficients : vec3<f32> ) -> vec3<f32> {

	return max( mix( vec3<f32>( dot( color, luminanceCoefficients ) ), color, adjustment ), vec3<f32>( 0.0 ) );

}

fn fn1 ( color : vec3<f32>, adjustment : f32 ) -> vec3<f32> {

	let nodeConst0 = cos( adjustment );

	return max( ( ( color * vec3<f32>( nodeConst0 ) ) + ( ( cross( vec3<f32>( 0.57735, 0.57735, 0.57735 ), color ) * vec3<f32>( sin( adjustment ) ) ) + ( vec3<f32>( 0.57735, 0.57735, 0.57735 ) * vec3<f32>( ( dot( vec3<f32>( 0.57735, 0.57735, 0.57735 ), color ) * ( 1.0 - nodeConst0 ) ) ) ) ) ), vec3<f32>( 0.0 ) );

}

fn fn2 ( color : vec3<f32>, luminanceCoefficients : vec3<f32> ) -> f32 {

	return dot( color, luminanceCoefficients );

}

var workingLuminanceCoefficients : vec3<f32>;

workingLuminanceCoefficients = vec3<f32>( 0.2126, 0.7152, 0.0722 );

( ( fn0( vec3<f32>( 1.0, 0.5, 0.0 ), 1.0, workingLuminanceCoefficients ) + fn1( vec3<f32>( 1.0, 0.5, 0.0 ), 1.0 ) ) + vec3<f32>( fn2( vec3<f32>( 1.0, 0.5, 0.0 ), workingLuminanceCoefficients ) ) )

// layout color adjustment explicit

fn fn0 ( color : vec3<f32>, adjustment : f32, luminanceCoefficients : vec3<f32> ) -> vec3<f32> {

	return max( mix( vec3<f32>( dot( color, luminanceCoefficients ) ), color, adjustment ), vec3<f32>( 0.0 ) );

}

fn fn1 ( color : vec3<f32>, adjustment : f32 ) -> vec3<f32> {

	let nodeConst0 = cos( adjustment );

	return max( ( ( color * vec3<f32>( nodeConst0 ) ) + ( ( cross( vec3<f32>( 0.57735, 0.57735, 0.57735 ), color ) * vec3<f32>( sin( adjustment ) ) ) + ( vec3<f32>( 0.57735, 0.57735, 0.57735 ) * vec3<f32>( ( dot( vec3<f32>( 0.57735, 0.57735, 0.57735 ), color ) * ( 1.0 - nodeConst0 ) ) ) ) ) ), vec3<f32>( 0.0 ) );

}

fn fn2 ( color : vec3<f32>, adjustment : f32 ) -> vec3<f32> {

	let nodeConst0 = max( color.x, max( color.y, color.z ) );

	return max( mix( color, vec3<f32>( nodeConst0 ), ( ( ( nodeConst0 - ( ( ( color.x + color.y ) + color.z ) / 3.0 ) ) * adjustment ) * -3.0 ) ), vec3<f32>( 0.0 ) );

}

var workingLuminanceCoefficients : vec3<f32>;

workingLuminanceCoefficients = vec3<f32>( 0.2126, 0.7152, 0.0722 );

( ( fn0( vec3<f32>( 1.0, 0.5, 0.0 ), 2.0, workingLuminanceCoefficients ) + fn1( vec3<f32>( 1.0, 0.5, 0.0 ), 0.5 ) ) + fn2( vec3<f32>( 1.0, 0.5, 0.0 ), 0.5 ) )

// layout overloading color

fn fn0 ( value : vec3<f32> ) -> f32 {

	return ( ( ( value.x + value.y ) + value.z ) / 3.0 );

}

fn0( vec3<f32>( 1.0, 0.24620132669705552, 0.0 ) )

// layout texture input

fn fn0 ( map : texture_2d<f32>, map_sampler : sampler, coord : vec2<f32> ) -> vec3<f32> {

	var nodeVar0 : vec4<f32>;

	nodeVar0 = textureSample( map, map_sampler, coord );

	return nodeVar0.xyz;

}

( fn0( nodeUniform0, nodeUniform0_sampler, nodeVarying0 ) + fn0( nodeUniform1, nodeUniform1_sampler, nodeVarying0.yx ) )

// layout nested texture input

fn fn0 ( map : texture_2d<f32>, map_sampler : sampler, coord : vec2<f32> ) -> vec3<f32> {

	var nodeVar0 : vec4<f32>;

	nodeVar0 = textureSample( map, map_sampler, coord );

	return nodeVar0.xyz;

}

fn fn1 ( map : texture_2d<f32>, map_sampler : sampler, coord : vec2<f32> ) -> vec3<f32> {

	return ( ( fn0( map, map_sampler, coord ) + fn0( map, map_sampler, ( coord + vec2<f32>( 0.01 ) ) ) ) * vec3<f32>( 0.5 ) );

}

fn1( nodeUniform0, nodeUniform0_sampler, nodeVarying0 )

// layout cube and volume texture inputs

fn fn0 ( map : texture_cube<f32>, map_sampler : sampler, direction : vec3<f32> ) -> vec3<f32> {

	var nodeVar0 : vec4<f32>;

	nodeVar0 = textureSample( map, map_sampler, vec3<f32>( ( - direction.x ), direction.yz ) );

	return nodeVar0.xyz;

}

fn fn1 ( map : texture_3d<f32>, map_sampler : sampler, coord : vec3<f32> ) -> vec3<f32> {

	var nodeVar0 : vec4<f32>;

	nodeVar0 = textureSample( map, map_sampler, coord );

	return nodeVar0.xyz;

}

( fn0( nodeUniform0, nodeUniform0_sampler, vec3<f32>( nodeVarying0, 1.0 ) ) + fn1( nodeUniform1, nodeUniform1_sampler, vec3<f32>( nodeVarying0, 0.5 ) ) )

// layout nearest texture input

fn fn0 ( map : texture_2d<f32>, map_sampler : sampler, coord : vec2<f32> ) -> vec3<f32> {

	var nodeVar0 : vec4<f32>;

	nodeVar0 = textureSample( map, map_sampler, coord );

	return nodeVar0.xyz;

}

fn0( nodeUniform0, nodeUniform0_sampler, nodeVarying0 )

// global variable assigned in layout

var<private> value : f32;

fn fn0 (  ) -> f32 {

	value = 4.0;

	return 0.0;

}

value = 0.0;

( fn0(  ) + value )

// global variable created outside of function

var<private> value : f32;

fn fn0 ( amount : f32 ) -> f32 {

	value = ( value + amount );

	return value;

}

var result : f32;

value = 3.0;
result = fn0( 5.0 );

( result + value )

// global variable without stack

var<private> value : f32;

fn fn0 (  ) -> f32 {

	value = ( value + 1.0 );

	return value;

}

value = 3.0;

( fn0(  ) + value )

// global variable keeps state between calls

var<private> counter : u32;

fn fn0 (  ) -> u32 {

	counter = ( counter + 1u );

	return counter;

}

counter = 0u;

f32( ( ( fn0(  ) + fn0(  ) ) + fn0(  ) ) )

// global variable read before call

var<private> value : f32;

fn fn0 (  ) -> f32 {

	value = ( value + 10.0 );

	return value;

}

var double : f32;
var result : f32;

value = 1.0;
double = ( value * 2.0 );
result = fn0(  );

( ( double + result ) + value )

// global variable in nested layouts

var<private> counter : u32;

fn fn0 (  ) -> u32 {

	counter = ( counter + 1u );

	return counter;

}

fn fn1 (  ) -> u32 {

	return ( fn0(  ) + fn0(  ) );

}

counter = 0u;

f32( ( fn1(  ) + fn1(  ) ) )

// global variable in loop of layout

var<private> step : f32;

fn fn0 (  ) -> f32 {

	var total : f32;

	total = 0.0;

	for ( var i : i32 = 0; i < 3; i ++ ) {

		total = ( total + step );

	}

	return total;

}

step = nodeVarying0.x;

fn0(  )

// global variable declared in layout

var<private> value : f32;

fn fn0 (  ) -> f32 {

	value = ( value + 1.0 );

	return value;

}

fn fn1 (  ) -> f32 {

	value = 5.0;

	return fn0(  );

}

( fn1(  ) + fn1(  ) )

// global variable unnamed

var<private> privateVar0 : f32;

fn fn0 (  ) -> f32 {

	var nodeVar0 : f32;

	nodeVar0 = 2.0;

	return ( privateVar0 + nodeVar0 );

}

privateVar0 = 7.0;

fn0(  )

// global variable in isolate

var<private> value : f32;

fn fn0 (  ) -> f32 {

	return ( value * 2.0 );

}

value = nodeVarying0.x;

( fn0(  ) + value )

// private variable

var<private> state : f32;

state = 1.0;
state = ( state + nodeVarying0.x );

state

// private variable declared in layout

var<private> value : f32;

fn fn0 (  ) -> f32 {

	return value;

}

fn fn1 (  ) -> f32 {

	value = 5.0;

	return fn0(  );

}

( fn1(  ) + fn1(  ) )

// private variable in loop

var<private> sum : f32;

sum = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	sum = ( sum + f32( i ) );

}

sum

// private variable shared by layouts

var<private> value : f32;

fn fn0 (  )  {

	value = 2.0;

}

fn fn1 (  ) -> f32 {

	return ( value * 3.0 );

}

value = 0.0;

fn0(  );

fn1(  )

// private variable unnamed

var<private> privateVar0 : f32;

fn fn0 (  ) -> f32 {

	return privateVar0;

}

privateVar0 = 1.0;

( fn0(  ) + privateVar0 )

// layout without return value

var<private> value : f32;

fn fn0 (  ) -> f32 {

	return value;

}

fn fn1 ( newValue : f32 )  {

	value = newValue;

}

var before : f32;

value = 1.0;
before = fn0(  );

fn1( 7.0 );

( before + fn0(  ) )

// layout without return value in loop

var<private> total : f32;

fn fn0 ( value : f32 )  {

	total = ( total + value );

}

total = 0.0;

for ( var i : i32 = 0; i < 4; i ++ ) {

	fn0( ( f32( i ) + 1.0 ) );

}

total

// layout random state

var<private> randomState : u32;

fn fn0 (  ) -> f32 {

	randomState = ( ( randomState * 1664525u ) + 1013904223u );

	return ( f32( ( randomState >> 24u ) ) / 255.0 );

}

var a : f32;
var b : f32;

randomState = 12345u;
a = fn0(  );
b = fn0(  );

vec2<f32>( a, b )

// deferred texture sample

var nodeVar0 : vec4<f32>;

nodeVar0 = textureSampleLevel( nodeUniform0, nodeUniform0_sampler, ( nodeVarying0 * vec2<f32>( 2.0 ) ), 2.0 );

nodeVar0

// deferred texture with statements

var nodeVar0 : vec2<f32>;
var nodeVar1 : vec4<f32>;
var nodeVar2 : vec4<f32>;

nodeVar0 = nodeVarying0;
nodeVar0 = ( nodeVar0 + vec2<f32>( 0.25 ) );
nodeVar1 = textureSample( nodeUniform0, nodeUniform0_sampler, ( nodeVarying0 * vec2<f32>( 2.0 ) ) );
nodeVar2 = textureSampleLevel( nodeUniform0, nodeUniform0_sampler, nodeVar0, 1.0 );

( ( nodeVar1 + nodeVar2 ) + vec4<f32>( vec2<f32>( textureDimensions( nodeUniform0, 0 ) ), 0.0, 1.0 ) )

// deferred texture as parameter

var nodeVar0 : vec4<f32>;

nodeVar0 = textureSampleLevel( nodeUniform0, nodeUniform0_sampler, ( object.nodeUniform1 * vec3<f32>( nodeVarying0, 1.0 ) ).xy, 2.0 );

nodeVar0

// uniform array element

vec4<f32>( ( nodeUniform0.value[ 1 ].xyz * vec3<f32>( nodeUniform1.value[ 0u ].x ) ), 1.0 )

// uniform array element of function

f32( nodeUniform0.value[ i32( ( nodeVarying0.x * 3.0 ) ) ].x )

// reference array element

nodeUniform0.value[ 1 ].xyz

// storage element of function

( nodeUniform0.value[ u32( ( nodeVarying0.x * 2.0 ) ) ] + nodeUniform0.value[ 1u ] )

// array element assign

var nodeVar0 : array< vec3<f32>, 2 >;

nodeVar0 = array< vec3<f32>, 2 >( vec3<f32>( 0.0, 0.0, 0.0 ), vec3<f32>( 0.0, 0.0, 0.0 ) );
nodeVar0[ 1 ] = vec3<f32>( 1.0, 0.0, 0.0 );
nodeVar0[ 1 ].y = 0.5;

nodeVar0[ 1 ]
