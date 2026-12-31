// constants

vec4( vec3( 1.0, 0.5, 0.0 ), 1.0 )

// arithmetic

( ( ( ( 2.0 + 3.0 ) * 4.0 ) / 2.0 ) - 1.0 )

// swizzle

( vec3( 1.0, 2.0, 3.0 ).zyx * vec3( 0.5 ) )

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

( uint( true ) == 1u )

// equal uint bool

( 1u == uint( true ) )

// equal bool float

( float( true ) == 1.5 )

// equal float bool

( 1.5 == float( true ) )

// equal float int vector

equal( vec3( 1.5, 1.5, 1.5 ), vec3( ivec3( 1, 1, 1 ) ) )

// equal int float vector

equal( vec3( ivec3( 1, 1, 1 ) ), vec3( 1.5, 1.5, 1.5 ) )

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

( vec3( 1.0, 2.0, 3.0 ) + vec3( 0.5 ) )

// auto convert vector to float

( vec3( 0.5, 0.5, 0.5 ) + vec3( ivec3( 1, 2, 3 ) ) )

// auto convert vector to int

( ivec3( 1, 2, 3 ) + ivec3( int( 1.0 ) ) )

// auto promote int vector to float

( vec3( ivec3( 1, 2, 3 ) ) + vec3( 0.5, 0.5, 0.5 ) )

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

( float( ( 1u + 1u ) ) + ( 1.0 + 1.0 ) )

// weak math functions

clamp( 1u, 0u, 2u )

// weak math functions reordered

clamp( 0u, 1u, 2u )

// float only math functions

pow( 2.0, 2.0 )

// integer math functions

max( 1u, 2u )

// square matrix functions

determinant( transpose( inverse( mat2( 1.0, 3.0, 2.0, 4.0 ) ) ) )

// vector composition

vec4( vec2( 1.0, 2.0 ), float( 3 ), float( 4u ) )

// vector resize

vec4( vec3( 1.0, 2.0, 3.0 ).xy, 0.0, 1.0 )

// conversion cache

vec3 nodeConst0 = vec3( ( nodeUniform0 * 0.5 ) );

vec4( ( nodeConst0 + nodeConst0 ), 1.0 )

// boolean conversion

vec2( float( true ), float( false ) )

// local mutable cache

vec3 nodeConst0 = vec3( ( nodeUniform0 * 0.5 ) );
vec3 nodeVar0 = ( nodeConst0 + nodeConst0 );
nodeVar0 = ( nodeVar0 * vec3( 0.001 ) );

vec4( nodeVar0, 1.0 )

// indexed mutable cache

mat4 nodeVar0 = ( mat4( 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 ) * mat4( 2.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0 ) );
nodeVar0[ 0u ][ 0u ] = 3.0;
nodeVar0[ 1u ].xy = vec2( 4.0, 5.0 );

( nodeVar0 * vec4( ( nodeVar0[ 0u ][ 0u ] + nodeVar0[ 1u ][ 1u ] ) ) )

// loop local cache

float nodeVar0 = 0.0;

if ( true ) {

	for ( int i = 0; i < 2; i ++ ) {

		float nodeConst0 = ( 2.0 + 3.0 );
		mat4 nodeConst1 = mat4( vec4( nodeConst0, 0.0, 0.0, 0.0 ), vec4( 0.0, nodeConst0, 0.0, 0.0 ), vec4( 0.0, 0.0, 1.0, 0.0 ), vec4( 0.0, 0.0, 0.0, 1.0 ) );
		nodeVar0 = ( nodeVar0 + ( nodeConst1[ 0u ][ 0u ] + nodeConst1[ 1u ][ 1u ] ) );

	}

	float nodeConst0 = ( 2.0 + 3.0 );
	mat4 nodeConst1 = mat4( vec4( nodeConst0, 0.0, 0.0, 0.0 ), vec4( 0.0, nodeConst0, 0.0, 0.0 ), vec4( 0.0, 0.0, 1.0, 0.0 ), vec4( 0.0, 0.0, 0.0, 1.0 ) );
	nodeVar0 = ( nodeVar0 + ( nodeConst1[ 0u ][ 0u ] + nodeConst1[ 1u ][ 1u ] ) );

}

nodeVar0

// shared local across blocks

float nodeVar0 = 0.0;
float nodeVar1 = ( 2.0 + 3.0 );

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

float externalValue;
float nodeVar0 = 0.0;
externalValue = ( 2.0 + 3.0 );

for ( int i = 0; i < 0; i ++ ) {

	nodeVar0 = ( nodeVar0 + externalValue );

}

for ( int i = 0; i < 2; i ++ ) {

	nodeVar0 = ( nodeVar0 + externalValue );

}

( nodeVar0 + externalValue )

// external variable in branch

float result;
float nodeVar0;
float nodeVar1;
float externalValue;
result = 0.0;

if ( ( nodeUniform0 > 0.5 ) ) {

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

float first;
float nodeVar0;
float nodeVar1;
float externalValue;
float second;
float nodeVar2;
first = 0.0;
bool nodeConst0 = ( nodeUniform0 > 0.5 );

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

float result;
float nodeVar0;
float externalValue;
result = 0.0;

if ( ( nodeUniform0 > 0.5 ) ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar0 = 2.0;

	} else {

		nodeVar0 = 3.0;

	}

	externalValue = nodeVar0;
	result = externalValue;

	if ( ( nodeUniform1 > 0.5 ) ) {

		result = ( result + externalValue );

	}

}

result

// external variable in branches of the same condition

vec3 diffuse;
vec3 nodeVar0;
vec4 nodeVar1;
float nodeVar2;
float nodeVar3;
vec4 room;
vec3 emissive;
vec3 nodeVar4;
diffuse = vec3( 1.0, 1.0, 1.0 );
bool nodeConst0 = ( nodeUniform0 > 0.5 );

if ( nodeConst0 ) {

	if ( ( nodeVarying0.x > 0.5 ) ) {

		nodeVar2 = 0.0;

		for ( int i = 0; i < 4; i ++ ) {

			nodeVar2 = ( nodeVar2 + ( 1.0 * float( i ) ) );

		}

		nodeVar1 = vec4( nodeVar2 );

	} else {

		nodeVar3 = 0.0;

		for ( int i = 0; i < 4; i ++ ) {

			nodeVar3 = ( nodeVar3 + ( 2.0 * float( i ) ) );

		}

		nodeVar1 = vec4( nodeVar3 );

	}

	room = nodeVar1;
	nodeVar0 = room.xyz;

} else {

	nodeVar0 = vec3( 0.0, 0.0, 0.0 );

}

diffuse = nodeVar0;
emissive = vec3( 0.0, 0.0, 0.0 );

if ( nodeConst0 ) {

	nodeVar4 = ( room.xyz * vec3( room.w ) );

} else {

	nodeVar4 = vec3( 0.0, 0.0, 0.0 );

}

emissive = nodeVar4;

( diffuse + emissive )

// assignable scope

float explicitGlobal;
explicitGlobal = 1.0;
float nodeVar0 = 2.0;
nodeVar0 = ( nodeVar0 + explicitGlobal );
explicitGlobal = ( explicitGlobal + nodeVar0 );

( explicitGlobal + nodeVar0 )

// assignable shared constants

float nodeVar0 = 1.0;
nodeVar0 = 2.0;

vec3( nodeVar0, 1.0, 1.0 )

// assignable existing assignment

float nodeVar0 = 1.0;
nodeVar0 = 2.0;

nodeVar0

// comparison and logic

( ( ( 3 > 1 ) && ( 0.5 <= 1.0 ) ) || ( ! false ) )

// vector comparison

all( greaterThan( vec3( 1.0, 2.0, 3.0 ), vec3( 1.0 ) ) )

// select auto conversion

vec3 nodeVar0;

if ( true ) {

	nodeVar0 = vec3( 1.0, 2.0, 3.0 );

} else {

	nodeVar0 = vec3( float( 0 ) );

}

nodeVar0

// bitwise

( ( ( ( ( 5u & 3u ) | 8u ) ^ 1u ) << 2u ) >> 1u )

// math functions

mix( clamp( abs( vec3( -0.5, 0.25, 2.0 ) ), vec3( 0.0 ), vec3( 1.0 ) ), vec3( 1.0, 1.0, 1.0 ), 0.25 )

// vector math

dot( normalize( vec3( 1.0, 2.0, 3.0 ) ), cross( vec3( 0.0, 1.0, 0.0 ), vec3( 1.0, 0.0, 0.0 ) ) )

// matrix vector

( mat3( 1.0, 4.0, 7.0, 2.0, 5.0, 8.0, 3.0, 6.0, 9.0 ) * vec3( 1.0, 2.0, 3.0 ) )

// matrix matrix

( mat3( 1.0, 4.0, 7.0, 2.0, 5.0, 8.0, 3.0, 6.0, 9.0 ) * mat3( 2.0, 0.0, 0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 2.0 ) )

// auto convert assignment

float nodeVar0 = 0.0;
nodeVar0 = 3.0;
nodeVar0 = ( nodeVar0 + 2.0 );

nodeVar0

// auto convert vector assignment

vec3 nodeVar0 = vec3( 0.0, 0.0, 0.0 );
nodeVar0 = vec3( float( 2 ) );
nodeVar0 = ( nodeVar0 + vec3( ivec3( 1, 2, 3 ) ) );

nodeVar0

// swizzle assignment

vec3 nodeVar0 = vec3( 1.0, 2.0, 3.0 );
nodeVar0.xy = nodeVar0.yx;
nodeVar0.z = 4.0;

nodeVar0

// array index

float[ 3 ]( 1.0, 2.0, 3.0 )[ 1 ]

// array loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + float[ 3 ]( 1.0, 2.0, 3.0 )[ i ] );

}

nodeVar0

// else if

float nodeVar0 = 0.5;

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

float nodeVar0;
nodeVar0 = 0.0;

if ( ( nodeVarying0.x < 0.5 ) ) {

	nodeVar0 = 1.0;

} else {

	uint nodeConst0 = atomicAdd( &nodeVarying1, 1u );

	if ( ( nodeConst0 == 0u ) ) {

		nodeVar0 = 2.0;

	}

}

nodeVar0

// atomic compare exchange

uint nodeVar0 = 0u;
uint nodeConst0 = atomicCompareExchangeWeak( &nodeVarying0, 0u, 7u );

if ( nodeConst0.exchanged ) {

	nodeVar0 = 1u;

} else {

	uint nodeConst1 = atomicCompareExchangeWeak( &nodeVarying0, 0u, nodeConst0.old_value );

	if ( nodeConst1.exchanged ) {

		nodeVar0 = 2u;

	}

}

( nodeVar0 + nodeConst0.old_value )

// switch case

float nodeVar0 = 0.0;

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

float nodeVar0 = 0.0;

for ( int i = 0; i < 8; i ++ ) {

	if ( ( i == 2 ) ) {

		continue;

	}

	if ( ( i > 5 ) ) {

		break;

	}

	nodeVar0 = ( nodeVar0 + float( i ) );

}

nodeVar0

// loop descending

float nodeVar0 = 0.0;

for ( int i = 6; i > 0; i -= 2 ) {

	nodeVar0 = ( nodeVar0 + float( i ) );

}

nodeVar0

// loop nested

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	for ( int j = 0; j < 2; j ++ ) {

		nodeVar0 = ( nodeVar0 + float( ( i * j ) ) );

	}

}

nodeVar0

// loop while

int nodeVar0 = 0;

while ( ( nodeVar0 < 3 ) ) {

	nodeVar0 = ( nodeVar0 + 1 );

}

nodeVar0

// dead code removes unused variable

float result;
result = 2.0;

result

// dead code removes chain of unused variables

0.0

// dead code removes unused branch

float result;
result = 0.0;

result

// dead code removes assignment in a branch

float result;
result = 0.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	result = 1.0;

}

result

// dead code removes assignment in the if branch

float result;
result = 0.0;

if ( !( ( nodeVarying0.x > 0.5 ) ) ) {

	result = 2.0;

}

result

// dead code removes unused loop

float result;
result = 0.0;

result

// dead code removes assignment in a loop

float sum;
sum = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	sum = ( sum + float( i ) );

}

sum

// dead code removes call of pure function

1.0

// dead code keeps loop bound

int count;
int sum;
count = 1;
sum = 0;
count = 3;

for ( int i = 0; i < count; i ++ ) {

	sum = ( sum + 1 );

}

sum

// dead code keeps loop condition

bool done;
int sum;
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

int sum;
int carried;
int next;
sum = 0;
carried = 7;
next = 0;

for ( int i = 0; i < 3; i ++ ) {

	sum = ( sum + carried );
	next = 2;

	if ( ( i < 2 ) ) {

		carried = next;
		sum = ( sum + 1 );

	}

}

sum

// dead code keeps texture gradient

vec2 grad;
vec2 nodeVar0;
vec2 nodeVar1;
bool nodeVar2;
vec2 nodeVar3;
vec4 nodeVar4;
grad = vec2( 1.0, 1.0 );

if ( ( nodeVarying0.y > 0.5 ) ) {

	grad = vec2( 0.0 );

}

nodeVar0 = nodeVarying0;
nodeVar2 = bool( nodeUniform1 );

if ( nodeVar2 ) {

	nodeVar3 = nodeVar0;
	nodeVar1 = vec2( nodeVar3.x, 1.0 - nodeVar3.y );

} else {

	nodeVar1 = nodeVar0;

}

nodeVar4 = textureGrad( nodeUniform0, nodeVar1, grad, grad );

nodeVar4

// dead code keeps assignment with side effects

int result;
int unused;
result = 0;
unused = 0;
result = ( result + 2 );
unused = 1;

result

// dead code keeps condition with side effects

int result;
result = 0;
result = ( result + 4 );

result

// inline call assigns caller variable

vec4 res;
res = vec4( 1.0, 0.0, 0.0, 1.0 );
res.y = ( res.y + 1.0 );

res

// inline call without return value

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call declared without return value

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call with unread return value

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call with assigned return value

float res;
float value;
res = nodeVarying0.x;
value = 0.0;
res = ( res + 1.0 );
value = ( res * 2.0 );

( value + res )

// inline call of pure function assigned

float res;
float value;
res = nodeVarying0.x;
value = 0.0;
value = ( res * 2.0 );

value

// inline call twice

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );
res = ( res + 1.0 );

res

// inline call in loop

float res;
res = nodeVarying0.x;

for ( int i = 0; i < 3; i ++ ) {

	res = ( res + 1.0 );

}

res

// inline call in conditional

float res;
res = nodeVarying0.x;

if ( ( res > 0.5 ) ) {

	res = ( res + 1.0 );

}

res

// inline call inside inline call

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call without return value

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call returns inline call with return value

float res;
res = nodeVarying0.x;
res = ( res + 1.0 );

res

// inline call writes storage

nodeVarying0 = 1.0;

1.0

// inline call used by compute

1.0

// dead code removes inline call of pure function

float res;
res = nodeVarying0.x;

res

// dead code removes inline call that assigns unread variable

float res;
res = nodeVarying0.x;

res

// dead code removes inline call with branch assigned to unread variable

1.0

// dead code removes inline call with loop assigned to unread variable

1.0

// dead code removes chain of inline calls assigned to unread variable

1.0

// dead code keeps inline call with discard declared as unread variable

float unread;

if ( ( nodeVarying0.x > 0.5 ) ) {

	discard;

}

unread = nodeVarying0.x;

1.0

// dead code keeps inline call in the parameter of a pure function

float count;
float unread;
count = 0.0;
unread = 0.0;
count = ( count + 1.0 );
unread = ( 3.0 * 2.0 );

count

// layout call without return value

void fn0 ( float value ) {

	nodeVarying0 = value;

	return ;

}

fn0( nodeVarying1.x );

1.0

// layout call without return value in loop

void fn0 ( float value ) {

	nodeVarying0 = ( nodeVarying0 + value );

	return ;

}

for ( int i = 0; i < 2; i ++ ) {

	fn0( float( i ) );

}

1.0

// layout call with unread return value

float fn0 (  ) {

	nodeVarying0 = 1.0;

	return 0.0;

}

fn0(  );

1.0

// dead code removes layout call of pure function

1.0

// dead code removes layout call of pure function assigned to unread variable

1.0

// dead code keeps layout call with discard assigned to unread variable

float fn0 ( float value ) {

	if ( ( value > 0.5 ) ) {

		discard;

	}

	return value;

}

float unread;
unread = 0.0;
unread = fn0( nodeVarying0.x );

1.0

// native call without return value

void increment ( inout float value ) { value = value + 1.0; }

float res;
res = nodeVarying0.x;

increment( res );

res

// native call without return value in loop

void increment ( inout float value ) { value = value + 1.0; }

float res;
res = nodeVarying0.x;

for ( int i = 0; i < 2; i ++ ) {

	increment( res );

}

res

// native call with unread return value

float twice ( float value ) { return value * 2.0; }

float res;
res = nodeVarying0.x;

twice( res );

res

// native call assigned

float twice ( float value ) { return value * 2.0; }

float res;
float value;
res = nodeVarying0.x;
value = 0.0;
value = twice( res );

value

// native call assigned to unread variable

float twice ( float value ) { return value * 2.0; }

float res;
float unused;
res = nodeVarying0.x;
unused = 0.0;
unused = twice( res );

res

// native call in layout function return

float twice ( float value ) { return value * 2.0; }

float fn0 ( float value ) {

	return ( twice( value ) + 1.0 );

}

fn0( nodeVarying0.x );

1.0

// native call in inline function wrapper

float twice ( float value ) { return value * 2.0; }

float unused;
unused = 0.0;
unused = ( twice( nodeVarying0.x ) + 1.0 );

1.0

// native call in variable used as varying

vRes

// function inline reuse

float nodeConst0 = ( 3.0 * 3.0 );

( nodeConst0 + nodeConst0 )

// function inside loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + float( ( i * i ) ) );

}

nodeVar0

// function result conversion

( 0.5 + 3.0 )

// complex matrix conditional

vec4 nodeVar0 = vec4( 0.0, 0.0, 0.0, 1.0 );

if ( ( nodeVarying0.x < 0.33 ) ) {

	mat4 nodeConst0 = ( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * inverse( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
	nodeVar0 = vec4( nodeConst0[ 0u ].xyz, 1.0 );

} else {

	if ( ( nodeVarying0.x < 0.66 ) ) {

		mat4 nodeConst0 = ( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * inverse( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
		nodeVar0 = vec4( nodeConst0[ 1u ].xyz, 1.0 );

	} else {

		mat4 nodeConst0 = ( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) * inverse( mat4( 1.0, 0.5, 0.0, 3.0, 0.0, 1.0, 0.25, -2.0, 0.0, 0.0, 1.0, 1.0, 0.0, 0.0, 0.0, 1.0 ) ) );
		nodeVar0 = vec4( nodeConst0[ 2u ].xyz, 1.0 );

		if ( ( nodeVarying0.x < 0.33 ) ) {

			nodeVar0 = vec4( nodeConst0[ 0u ].xyz, 1.0 );

		} else {

			if ( ( nodeVarying0.x < 0.66 ) ) {

				nodeVar0 = vec4( nodeConst0[ 1u ].xyz, 1.0 );

			} else {

				nodeVar0 = vec4( nodeConst0[ 2u ].xyz, 1.0 );

			}

		}

	}

}

nodeVar0

// conditional

float nodeVar0 = 0.5;

if ( ( nodeVar0 > 0.0 ) ) {

	nodeVar0 = ( nodeVar0 * 2.0 );

} else {

	nodeVar0 = 0.0;

}

nodeVar0

// loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + float( i ) );

}

nodeVar0

// cached flip after loop

vec2 nodeVar0;
nodeVar0 = nodeVarying0;
vec2 nodeConst0 = vec2( 1.0 - nodeVar0.x, nodeVar0.y );
vec2 nodeVar1 = vec2( 0.0, 0.0 );

for ( int i = 0; i < 2; i ++ ) {

	nodeVar1 = ( nodeVar1 + nodeConst0 );

}

vec4( nodeConst0, nodeVar1 )

// cached expression after loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 2; i ++ ) {

	float nodeConst0 = ( nodeVarying0.x + 1.0 );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

float nodeConst0 = ( nodeVarying0.x + 1.0 );

vec2( nodeConst0, nodeVar0 )

// cached expression before loop

float nodeConst0 = ( nodeVarying0.x + 1.0 );
float nodeVar0 = ( nodeConst0 * nodeConst0 );

for ( int i = 0; i < 2; i ++ ) {

	nodeVar0 = ( nodeVar0 + nodeConst0 );

}

nodeVar0

// cached expression in sibling loops

float nodeVar0 = 0.0;
float nodeVar1 = 0.0;

for ( int i = 0; i < 2; i ++ ) {

	float nodeConst0 = ( nodeVarying0.x + 1.0 );
	float nodeConst1 = ( nodeConst0 * nodeConst0 );
	nodeVar0 = ( nodeVar0 + nodeConst1 );

}

for ( int i = 0; i < 3; i ++ ) {

	float nodeConst0 = ( nodeVarying0.x + 1.0 );
	float nodeConst1 = ( nodeConst0 * nodeConst0 );
	nodeVar1 = ( nodeVar1 + nodeConst1 );

}

vec2( nodeVar0, nodeVar1 )

// cached boolean uniform after loop

bool nodeVar1;
float nodeVar0 = 0.0;

for ( int i = 0; i < 0; i ++ ) {

	nodeVar1 = bool( nodeUniform0 );
	nodeVar0 = ( nodeVar0 + float( nodeVar1 ) );

}

nodeVar1 = bool( nodeUniform0 );

vec2( float( nodeVar1 ), nodeVar0 )

// cached conditional after loop

float nodeVar1;
float nodeVar2;
float nodeVar0 = 0.0;

for ( int i = 0; i < 0; i ++ ) {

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

vec2( nodeVar2, nodeVar0 )

// function outside loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + float( i ) );

}

float nodeVar1 = nodeVar0;
float nodeVar2 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function outside sequential loops

vec3 nodeVar0 = vec3( 0.0, 0.0, 0.0 );

for ( int i = 0; i < 10000; i ++ ) {

	nodeVar0 = ( nodeVar0 + vec3( 0.0001 ) );

}

vec3 nodeVar1 = nodeVar0;
vec3 nodeVar2 = vec3( 0.0, 0.0, 0.0 );

for ( int i = 0; i < 10; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

for ( int i = 0; i < 10; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function with loop inside loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	float nodeVar1 = 0.0;

	for ( int j = 0; j < 3; j ++ ) {

		nodeVar1 = ( nodeVar1 + float( i ) );

	}

	nodeVar0 = ( nodeVar0 + nodeVar1 );

}

nodeVar0

// function outside conditional

float nodeVar0 = 0.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	float nodeVar1 = 0.0;

	for ( int i = 0; i < 3; i ++ ) {

		nodeVar1 = ( nodeVar1 + float( i ) );

	}

	nodeVar0 = nodeVar1;

}

nodeVar0

// function without stack single conditional use

float nodeVar0 = 0.0;

if ( bool( nodeVar0 ) ) {

	float nodeVar1 = 2.0;

	for ( int i = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	nodeVar0 = ( nodeVar1 + 2.0 );

} else {

	nodeVar0 = 1.0;

}

vec3( nodeVar0 )

// function without stack shared conditional use

float nodeVar0 = 0.0;

if ( bool( nodeVar0 ) ) {

	float nodeVar1 = 2.0;

	for ( int i = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	float nodeConst0 = ( nodeVar1 + 2.0 );
	nodeVar0 = nodeConst0;

} else {

	float nodeVar1 = 2.0;

	for ( int i = 0; i < 1; i ++ ) {

		nodeVar1 = ( nodeVar1 + 1.0 );

	}

	float nodeConst0 = ( nodeVar1 + 2.0 );
	nodeVar0 = nodeConst0;

}

vec3( nodeVar0 )

// function with loop without stack

float nodeVar0 = 0.0;
float nodeVar1 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar1 = ( nodeVar1 + float( i ) );

}

float nodeVar2 = nodeVar1;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar0 = ( nodeVar0 + nodeVar2 );

}

nodeVar0

// wrapped function outside loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + float( i ) );

}

float nodeVar1 = nodeVar0;
float nodeVar2 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

nodeVar2

// function loop default parameter

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + float( i ) );

}

float nodeVar1 = nodeVar0;
float nodeVar2 = 0.0;

for ( int i = 0; i < 5; i ++ ) {

	nodeVar2 = ( nodeVar2 + float( i ) );

}

float nodeVar3 = nodeVar2;
float nodeVar4 = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	nodeVar4 = ( nodeVar4 + ( nodeVar1 + nodeVar3 ) );

}

nodeVar4

// cached value after function loop

vec2 nodeVar1;
vec2 nodeVar0 = vec2( 0.0, 0.0 );

for ( int i = 0; i < 2; i ++ ) {

	nodeVar1 = nodeVarying0;
	vec2 nodeConst0 = vec2( 1.0 - nodeVar1.x, nodeVar1.y );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

vec2 nodeVar2 = nodeVar0;
vec2 nodeVar3 = vec2( 0.0, 0.0 );

for ( int i = 0; i < 3; i ++ ) {

	nodeVar3 = ( nodeVar3 + nodeVar2 );

}

nodeVar1 = nodeVarying0;
vec2 nodeConst0 = vec2( 1.0 - nodeVar1.x, nodeVar1.y );

vec4( nodeConst0, nodeVar3 )

// cached value after function conditional

float nodeVar0 = 0.0;

if ( ( nodeVarying0.y > 0.5 ) ) {

	float nodeConst0 = ( nodeVarying0.x + 1.0 );
	nodeVar0 = ( nodeConst0 * nodeConst0 );

}

float nodeVar1 = nodeVar0;
float nodeVar2 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar2 = ( nodeVar2 + nodeVar1 );

}

float nodeConst0 = ( nodeVarying0.x + 1.0 );

vec2( ( nodeConst0 * nodeConst0 ), nodeVar2 )

// function assign outside loop

float counter;
float total;
counter = 0.0;
counter = ( counter + 1.0 );
float nodeVar0 = ( counter * 2.0 );
total = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	total = ( total + nodeVar0 );

}

vec2( counter, total )

// function conditional outside loop

float counter;
float result;
float total;
counter = 0.0;
result = 1.0;

if ( ( nodeVarying0.x > 0.5 ) ) {

	counter = ( counter + 1.0 );
	result = 2.0;

}

float nodeVar0 = result;
total = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	total = ( total + nodeVar0 );

}

vec2( counter, total )

// function read before assign

float x;
float doubled;
x = 1.0;
x = 100.0;
doubled = ( x * 2.0 );

doubled

// function expression in conditional

float result;
result = 0.0;

if ( ( nodeVarying0.y > 0.5 ) ) {

	result = ( nodeVarying0.x * 2.0 );

}

result

// function returns variable

float result;
result = nodeVarying0.x;

if ( ( result > 0.5 ) ) {

	result = 0.5;

}

( result + result )

// function

float fn0 ( float value ) {

	return ( value * value );

}

fn0( 3.0 )

// shared constant assigned

float nodeVar0 = 0.0;
nodeVar0 = 1.0;

( nodeVar0 + 0.0 )

// converted node assigned

float nodeConst0 = ( nodeVarying0.x + 1.0 );
float nodeVar0 = nodeConst0;
nodeVar0 = 5.0;

( nodeVar0 + nodeConst0 )

// converted uniform assigned

float nodeVar0 = nodeUniform0;
nodeVar0 = ( nodeVar0 + 1.0 );

( nodeVar0 + nodeUniform0 )

// node outside function assigned

float nodeVar0 = 2.0;
nodeVar0 = 3.0;

( nodeVar0 * 2.0 )

// operation swizzle assigned

vec3 nodeVar0 = ( vec3( nodeVarying0, 1.0 ) * vec3( 2.0 ) );
nodeVar0.y = 0.0;
nodeVar0.xz = ( nodeVar0.xz + vec2( 1.0 ) );

vec4( nodeVar0, 1.0 )

// operation assigned inside and outside conditional

float nodeVar0 = ( 0.25 * nodeVarying0.y );

if ( ( nodeVarying0.x > 0.5 ) ) {

	nodeVar0 = ( nodeVar0 * 2.0 );

}

nodeVar0 = ( nodeVar0 + 1.0 );

nodeVar0

// join component assigned

vec3 nodeVar0 = vec3( nodeVarying0.x, 0.0, 1.0 );
nodeVar0.z = 2.0;

nodeVar0

// cached expression inside loop

float nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	float nodeConst0 = ( float( i ) * 0.5 );
	nodeVar0 = ( nodeVar0 + ( nodeConst0 * nodeConst0 ) );

}

nodeVar0

// overridden function call

( nodeVarying0.y * 2.0 )

// nested overrides

( 1.0 + 2.0 )

// context attributes

vec4( ( vec2( 1.0, 2.0 ) + nodeVarying0 ), vec2( 3.0, 4.0 ) )

// layout local variables

float fn0 ( float value ) {

	float nodeVar0;

	nodeVar0 = value;
	nodeVar0 = ( ( nodeVar0 * nodeVar0 ) * ( 3.0 - ( nodeVar0 * 2.0 ) ) );

	return nodeVar0;

}

fn0( nodeVarying0.x )

// layout conditional

float fn0 ( float value ) {

	float nodeVar0;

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

float fn0 ( int count ) {

	float nodeVar0;

	nodeVar0 = 0.0;

	for ( int i = 0; i < count; i ++ ) {

		nodeVar0 = ( nodeVar0 + float( i ) );

	}

	return nodeVar0;

}

fn0( 4 )

// layout inside loop

float fn0 ( float value ) {

	return ( value * value );

}

float nodeVar0;
nodeVar0 = 0.0;

for ( int i = 0; i < 3; i ++ ) {

	nodeVar0 = ( nodeVar0 + fn0( float( i ) ) );

}

nodeVar0

// layout nested calls

float fn0 ( float value ) {

	return ( value * value );

}

float fn1 ( float a, float b ) {

	return ( fn0( a ) + fn0( b ) );

}

float fn2 ( vec2 v ) {

	return fn1( v.x, v.y );

}

( ( fn2( nodeVarying0 ) + fn1( 1.0, 2.0 ) ) + fn0( 3.0 ) )

// layout shared include

float fn0 ( float value ) {

	return ( value * 0.5 );

}

float fn1 ( float value ) {

	return ( fn0( value ) + fn0( ( value + 1.0 ) ) );

}

float fn2 ( float value ) {

	return ( fn0( value ) - 1.0 );

}

( fn1( nodeVarying0.x ) + fn2( nodeVarying0.y ) )

// layout called twice

vec2 fn0 ( vec2 value, float factor ) {

	return ( value * vec2( factor ) );

}

( fn0( nodeVarying0, 2.0 ) + fn0( nodeVarying0.yx, 0.5 ) )

// layout input conversion

float fn0 ( vec3 v ) {

	return length( v );

}

( ( fn0( vec3( 2.0 ) ) + fn0( vec4( 1.0, 2.0, 3.0, 4.0 ).xyz ) ) + fn0( vec3( float( 1 ) ) ) )

// layout default parameter

float fn0 ( float value, float factor ) {

	return ( value * factor );

}

( fn0( nodeVarying0.x, 2.0 ) + fn0( nodeVarying0.y, 3.0 ) )

// layout default object parameter

float fn0 ( float value, float factor ) {

	return ( value * factor );

}

( fn0( nodeVarying0.x, 2.0 ) + fn0( nodeVarying0.y, 3.0 ) )

// layout default builtin value

vec2 fn0 ( vec2 coord, vec2 offset ) {

	return ( coord + offset );

}

( fn0( nodeVarying0, vec2( 0.5, 0.5 ) ) + fn0( vec2( 1.0, 1.0 ), vec2( 0.5, 0.5 ) ) )

// layout default shared variable

float fn0 ( vec3 value, vec3 weights ) {

	return dot( value, weights );

}

vec3 sharedWeights;
sharedWeights = vec3( 0.2, 0.7, 0.1 );

( fn0( vec3( nodeVarying0, 1.0 ), sharedWeights ) + fn0( vec3( 1.0, 1.0, 1.0 ), sharedWeights ) )

// layout default depends on parameter

float fn0 ( float a, float b ) {

	return ( ( a + b ) * 0.5 );

}

( ( ( nodeVarying0.x + ( nodeVarying0.x * 2.0 ) ) * 0.5 ) + fn0( nodeVarying0.x, 1.0 ) )

// layout default missing middle

float fn0 ( float a, float weight, float b ) {

	return ( ( a + b ) * weight );

}

fn0( nodeVarying0.x, 0.5, nodeVarying0.y )

// layout default null

float fn0 ( float value, float factor ) {

	return ( value * factor );

}

( nodeVarying0.x + fn0( nodeVarying0.x, 3.0 ) )

// layout once default parameter

( nodeVarying0.x * 2.0 )

// layout color adjustment defaults

vec3 fn0 ( vec3 color, float adjustment, vec3 luminanceCoefficients ) {

	return max( mix( vec3( dot( color, luminanceCoefficients ) ), color, adjustment ), 0.0 );

}

vec3 fn1 ( vec3 color, float adjustment ) {

	float nodeConst0 = cos( adjustment );

	return max( ( ( color * vec3( nodeConst0 ) ) + ( ( cross( vec3( 0.57735, 0.57735, 0.57735 ), color ) * vec3( sin( adjustment ) ) ) + ( vec3( 0.57735, 0.57735, 0.57735 ) * vec3( ( dot( vec3( 0.57735, 0.57735, 0.57735 ), color ) * ( 1.0 - nodeConst0 ) ) ) ) ) ), 0.0 );

}

float fn2 ( vec3 color, vec3 luminanceCoefficients ) {

	return dot( color, luminanceCoefficients );

}

vec3 workingLuminanceCoefficients;
workingLuminanceCoefficients = vec3( 0.2126, 0.7152, 0.0722 );

( ( fn0( vec3( 1.0, 0.5, 0.0 ), 1.0, workingLuminanceCoefficients ) + fn1( vec3( 1.0, 0.5, 0.0 ), 1.0 ) ) + vec3( fn2( vec3( 1.0, 0.5, 0.0 ), workingLuminanceCoefficients ) ) )

// layout color adjustment explicit

vec3 fn0 ( vec3 color, float adjustment, vec3 luminanceCoefficients ) {

	return max( mix( vec3( dot( color, luminanceCoefficients ) ), color, adjustment ), 0.0 );

}

vec3 fn1 ( vec3 color, float adjustment ) {

	float nodeConst0 = cos( adjustment );

	return max( ( ( color * vec3( nodeConst0 ) ) + ( ( cross( vec3( 0.57735, 0.57735, 0.57735 ), color ) * vec3( sin( adjustment ) ) ) + ( vec3( 0.57735, 0.57735, 0.57735 ) * vec3( ( dot( vec3( 0.57735, 0.57735, 0.57735 ), color ) * ( 1.0 - nodeConst0 ) ) ) ) ) ), 0.0 );

}

vec3 fn2 ( vec3 color, float adjustment ) {

	float nodeConst0 = max( color.x, max( color.y, color.z ) );

	return max( mix( color, vec3( nodeConst0 ), ( ( ( nodeConst0 - ( ( ( color.x + color.y ) + color.z ) / 3.0 ) ) * adjustment ) * -3.0 ) ), 0.0 );

}

vec3 workingLuminanceCoefficients;
workingLuminanceCoefficients = vec3( 0.2126, 0.7152, 0.0722 );

( ( fn0( vec3( 1.0, 0.5, 0.0 ), 2.0, workingLuminanceCoefficients ) + fn1( vec3( 1.0, 0.5, 0.0 ), 0.5 ) ) + fn2( vec3( 1.0, 0.5, 0.0 ), 0.5 ) )

// layout overloading color

float fn0 ( vec3 value ) {

	return ( ( ( value.x + value.y ) + value.z ) / 3.0 );

}

fn0( vec3( 1.0, 0.24620132669705552, 0.0 ) )

// layout texture input

vec3 fn0 ( sampler2D map, bool map_flipY, vec2 coord ) {

	vec2 nodeVar0;
	vec2 nodeVar1;
	vec2 nodeVar2;
	vec4 nodeVar3;

	nodeVar0 = coord;

	if ( map_flipY ) {

		nodeVar2 = nodeVar0;
		nodeVar1 = vec2( nodeVar2.x, 1.0 - nodeVar2.y );

	} else {

		nodeVar1 = nodeVar0;

	}

	nodeVar3 = texture( map, nodeVar1 );

	return nodeVar3.xyz;

}

bool nodeVar0;
bool nodeVar1;
nodeVar0 = bool( nodeUniform1 );
nodeVar1 = bool( nodeUniform3 );

( fn0( nodeUniform0, nodeVar0, nodeVarying0 ) + fn0( nodeUniform2, nodeVar1, nodeVarying0.yx ) )

// layout nested texture input

vec3 fn0 ( sampler2D map, bool map_flipY, vec2 coord ) {

	vec2 nodeVar0;
	vec2 nodeVar1;
	vec2 nodeVar2;
	vec4 nodeVar3;

	nodeVar0 = coord;

	if ( map_flipY ) {

		nodeVar2 = nodeVar0;
		nodeVar1 = vec2( nodeVar2.x, 1.0 - nodeVar2.y );

	} else {

		nodeVar1 = nodeVar0;

	}

	nodeVar3 = texture( map, nodeVar1 );

	return nodeVar3.xyz;

}

vec3 fn1 ( sampler2D map, bool map_flipY, vec2 coord ) {

	return ( ( fn0( map, map_flipY, coord ) + fn0( map, map_flipY, ( coord + vec2( 0.01 ) ) ) ) * vec3( 0.5 ) );

}

bool nodeVar0;
nodeVar0 = bool( nodeUniform1 );

fn1( nodeUniform0, nodeVar0, nodeVarying0 )

// layout cube and volume texture inputs

vec3 fn0 ( samplerCube map, vec3 direction ) {

	vec4 nodeVar0;

	nodeVar0 = texture( map, vec3( ( - direction.x ), direction.yz ) );

	return nodeVar0.xyz;

}

vec3 fn1 ( sampler3D map, bool map_flipY, vec3 coord ) {

	vec3 nodeVar0;
	vec3 nodeVar1;
	vec3 nodeVar2;
	vec4 nodeVar3;

	nodeVar0 = coord;

	if ( map_flipY ) {

		nodeVar2 = nodeVar0;
		nodeVar1 = vec3( nodeVar2.x, 1.0 - nodeVar2.y, nodeVar2.z );

	} else {

		nodeVar1 = nodeVar0;

	}

	nodeVar3 = texture( map, nodeVar1 );

	return nodeVar3.xyz;

}

bool nodeVar0;
nodeVar0 = bool( nodeUniform2 );

( fn0( nodeUniform0, vec3( nodeVarying0, 1.0 ) ) + fn1( nodeUniform1, nodeVar0, vec3( nodeVarying0, 0.5 ) ) )

// layout nearest texture input

vec3 fn0 ( sampler2D map, bool map_flipY, vec2 coord ) {

	vec2 nodeVar0;
	vec2 nodeVar1;
	vec2 nodeVar2;
	vec4 nodeVar3;

	nodeVar0 = coord;

	if ( map_flipY ) {

		nodeVar2 = nodeVar0;
		nodeVar1 = vec2( nodeVar2.x, 1.0 - nodeVar2.y );

	} else {

		nodeVar1 = nodeVar0;

	}

	nodeVar3 = texture( map, nodeVar1 );

	return nodeVar3.xyz;

}

bool nodeVar0;
nodeVar0 = bool( nodeUniform1 );

fn0( nodeUniform0, nodeVar0, nodeVarying0 )

// global variable assigned in layout

float value;

float fn0 (  ) {

	value = 4.0;

	return 0.0;

}

value = 0.0;

( fn0(  ) + value )

// global variable created outside of function

float value;

float fn0 ( float amount ) {

	value = ( value + amount );

	return value;

}

float result;
value = 3.0;
result = fn0( 5.0 );

( result + value )

// global variable without stack

float value;

float fn0 (  ) {

	value = ( value + 1.0 );

	return value;

}

value = 3.0;

( fn0(  ) + value )

// global variable keeps state between calls

uint counter;

uint fn0 (  ) {

	counter = ( counter + 1u );

	return counter;

}

counter = 0u;

float( ( ( fn0(  ) + fn0(  ) ) + fn0(  ) ) )

// global variable read before call

float value;

float fn0 (  ) {

	value = ( value + 10.0 );

	return value;

}

float double;
float result;
value = 1.0;
double = ( value * 2.0 );
result = fn0(  );

( ( double + result ) + value )

// global variable in nested layouts

uint counter;

uint fn0 (  ) {

	counter = ( counter + 1u );

	return counter;

}

uint fn1 (  ) {

	return ( fn0(  ) + fn0(  ) );

}

counter = 0u;

float( ( fn1(  ) + fn1(  ) ) )

// global variable in loop of layout

float step;

float fn0 (  ) {

	float total;

	total = 0.0;

	for ( int i = 0; i < 3; i ++ ) {

		total = ( total + step );

	}

	return total;

}

step = nodeVarying0.x;

fn0(  )

// global variable declared in layout

float value;

float fn0 (  ) {

	value = ( value + 1.0 );

	return value;

}

float fn1 (  ) {

	value = 5.0;

	return fn0(  );

}

( fn1(  ) + fn1(  ) )

// global variable unnamed

float privateVar0;

float fn0 (  ) {

	float nodeVar0;

	nodeVar0 = 2.0;

	return ( privateVar0 + nodeVar0 );

}

privateVar0 = 7.0;

fn0(  )

// global variable in isolate

float value;

float fn0 (  ) {

	return ( value * 2.0 );

}

value = nodeVarying0.x;

( fn0(  ) + value )

// private variable

float state;

state = 1.0;
state = ( state + nodeVarying0.x );

state

// private variable declared in layout

float value;

float fn0 (  ) {

	return value;

}

float fn1 (  ) {

	value = 5.0;

	return fn0(  );

}

( fn1(  ) + fn1(  ) )

// private variable in loop

float sum;

sum = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	sum = ( sum + float( i ) );

}

sum

// private variable shared by layouts

float value;

void fn0 (  ) {

	value = 2.0;

	return ;

}

float fn1 (  ) {

	return ( value * 3.0 );

}

value = 0.0;

fn0(  );

fn1(  )

// private variable unnamed

float privateVar0;

float fn0 (  ) {

	return privateVar0;

}

privateVar0 = 1.0;

( fn0(  ) + privateVar0 )

// layout without return value

float value;

float fn0 (  ) {

	return value;

}

void fn1 ( float newValue ) {

	value = newValue;

	return ;

}

float before;
value = 1.0;
before = fn0(  );

fn1( 7.0 );

( before + fn0(  ) )

// layout without return value in loop

float total;

void fn0 ( float value ) {

	total = ( total + value );

	return ;

}

total = 0.0;

for ( int i = 0; i < 4; i ++ ) {

	fn0( ( float( i ) + 1.0 ) );

}

total

// layout random state

uint randomState;

float fn0 (  ) {

	randomState = ( ( randomState * 1664525u ) + 1013904223u );

	return ( float( ( randomState >> 24u ) ) / 255.0 );

}

float a;
float b;
randomState = 12345u;
a = fn0(  );
b = fn0(  );

vec2( a, b )

// deferred texture sample

vec2 nodeVar0;
vec2 nodeVar1;
bool nodeVar2;
vec2 nodeVar3;
vec4 nodeVar4;
nodeVar0 = ( nodeVarying0 * vec2( 2.0 ) );
nodeVar2 = bool( nodeUniform1 );

if ( nodeVar2 ) {

	nodeVar3 = nodeVar0;
	nodeVar1 = vec2( nodeVar3.x, 1.0 - nodeVar3.y );

} else {

	nodeVar1 = nodeVar0;

}

nodeVar4 = textureLod( nodeUniform0, nodeVar1, 2.0 );

nodeVar4

// deferred texture with statements

vec2 nodeVar0;
vec2 nodeVar1;
vec2 nodeVar2;
bool nodeVar3;
vec2 nodeVar4;
vec4 nodeVar5;
vec2 nodeVar6;
vec2 nodeVar7;
vec2 nodeVar8;
vec4 nodeVar9;
nodeVar0 = nodeVarying0;
nodeVar0 = ( nodeVar0 + vec2( 0.25 ) );
nodeVar1 = ( nodeVarying0 * vec2( 2.0 ) );
nodeVar3 = bool( nodeUniform1 );

if ( nodeVar3 ) {

	nodeVar4 = nodeVar1;
	nodeVar2 = vec2( nodeVar4.x, 1.0 - nodeVar4.y );

} else {

	nodeVar2 = nodeVar1;

}

nodeVar5 = texture( nodeUniform0, nodeVar2 );
nodeVar6 = nodeVar0;

if ( nodeVar3 ) {

	nodeVar8 = nodeVar6;
	nodeVar7 = vec2( nodeVar8.x, 1.0 - nodeVar8.y );

} else {

	nodeVar7 = nodeVar6;

}

nodeVar9 = textureLod( nodeUniform0, nodeVar7, 1.0 );

( ( nodeVar5 + nodeVar9 ) + vec4( vec2( textureSize( nodeUniform0, 0 ) ), 0.0, 1.0 ) )

// deferred texture as parameter

vec2 nodeVar0;
vec2 nodeVar1;
bool nodeVar2;
vec2 nodeVar3;
vec4 nodeVar4;
nodeVar0 = ( nodeUniform1 * vec3( nodeVarying0, 1.0 ) ).xy;
nodeVar2 = bool( nodeUniform2 );

if ( nodeVar2 ) {

	nodeVar3 = nodeVar0;
	nodeVar1 = vec2( nodeVar3.x, 1.0 - nodeVar3.y );

} else {

	nodeVar1 = nodeVar0;

}

nodeVar4 = textureLod( nodeUniform0, nodeVar1, 2.0 );

nodeVar4

// uniform array element

vec4( ( nodeUniform0[ 1 ].xyz * vec3( nodeUniform1[ 0u ].x ) ), 1.0 )

// uniform array element of function

float( nodeUniform0[ int( ( nodeVarying0.x * 3.0 ) ) ].x )

// reference array element

nodeUniform0[ 1 ].xyz

// storage element of function

( nodeVarying0 + nodeVarying0 )

// array element assign

vec3[ 2 ] nodeVar0;
nodeVar0 = vec3[ 2 ]( vec3( 0.0, 0.0, 0.0 ), vec3( 0.0, 0.0, 0.0 ) );
nodeVar0[ 1 ] = vec3( 1.0, 0.0, 0.0 );
nodeVar0[ 1 ].y = 0.5;

nodeVar0[ 1 ]
