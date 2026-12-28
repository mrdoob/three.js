import { assert, describe, test } from 'vitest';

import {
	getAlignmentFromType,
	getLengthFromType,
	getMemoryLengthFromType,
	getTypedArrayFromType
} from '../../../../../src/nodes/core/NodeUtils.js';
import StructTypeNode from '../../../../../src/nodes/core/StructTypeNode.js';
import { getConsoleFunction, setConsoleFunction } from '../../../../../src/utils.js';

describe( 'Nodes', () => {

	describe( 'Core', () => {

		describe( 'NodeUtils', () => {

			test( 'getTypedArrayFromType', () => {

				const cases = [
					[ 'float', Float32Array ],
					[ 'f32', Float32Array ],
					[ 'int', Int32Array ],
					[ 'i32', Int32Array ],
					[ 'uint', Uint32Array ],
					[ 'u32', Uint32Array ],
					[ 'vec2', Float32Array ],
					[ 'vec3', Float32Array ],
					[ 'vec4', Float32Array ],
					[ 'ivec2', Int32Array ],
					[ 'ivec3', Int32Array ],
					[ 'ivec4', Int32Array ],
					[ 'uvec2', Uint32Array ],
					[ 'uvec3', Uint32Array ],
					[ 'uvec4', Uint32Array ],
					[ 'bvec2', Float32Array ],
					[ 'bvec3', Float32Array ],
					[ 'bvec4', Float32Array ],
					[ 'vec2f', Float32Array ],
					[ 'vec3f', Float32Array ],
					[ 'vec4f', Float32Array ],
					[ 'vec2i', Int32Array ],
					[ 'vec3i', Int32Array ],
					[ 'vec4i', Int32Array ],
					[ 'vec2u', Uint32Array ],
					[ 'vec3u', Uint32Array ],
					[ 'vec4u', Uint32Array ],
					[ 'vec2b', Float32Array ],
					[ 'vec3b', Float32Array ],
					[ 'vec4b', Float32Array ],
					[ 'vec2<f32>', Float32Array ],
					[ 'vec3<f32>', Float32Array ],
					[ 'vec4<f32>', Float32Array ],
					[ 'vec2<i32>', Int32Array ],
					[ 'vec3<i32>', Int32Array ],
					[ 'vec4<i32>', Int32Array ],
					[ 'vec2<u32>', Uint32Array ],
					[ 'vec3<u32>', Uint32Array ],
					[ 'vec4<u32>', Uint32Array ],
					[ 'vec2<bool>', Float32Array ],
					[ 'vec3<bool>', Float32Array ],
					[ 'vec4<bool>', Float32Array ],
					[ 'mat2', Float32Array ],
					[ 'mat3', Float32Array ],
					[ 'mat4', Float32Array ],
					[ 'mat2x2', Float32Array ],
					[ 'mat2x3', Float32Array ],
					[ 'mat2x4', Float32Array ],
					[ 'mat3x2', Float32Array ],
					[ 'mat3x3', Float32Array ],
					[ 'mat3x4', Float32Array ],
					[ 'mat4x2', Float32Array ],
					[ 'mat4x3', Float32Array ],
					[ 'mat4x4', Float32Array ],
					[ 'mat2x3f', Float32Array ],
					[ 'mat3x2<f32>', Float32Array ],
					[ 'mat4x3f', Float32Array ],
					[ 'mat4x4<f32>', Float32Array ]
				];

				for ( const [ type, expected ] of cases ) {

					assert.strictEqual( getTypedArrayFromType( type ), expected, `${ type } typed array` );

				}

				for ( const type of [ 'bool', 'f16', 'vec2<f16>', 'mat2x3<f16>', 'mat2x3<i32>', 'ivec2u', 'uvec3<f32>', 'my_int_var' ] ) {

					assert.throws( () => getTypedArrayFromType( type ), `Unsupported type: ${ type }`, `${ type } throws` );

				}

			} );

			test( 'type lengths and alignments', () => {

				const cases = [
					[ 'float', 1, 1, 1 ],
					[ 'f32', 1, 1, 1 ],
					[ 'int', 1, 1, 1 ],
					[ 'i32', 1, 1, 1 ],
					[ 'uint', 1, 1, 1 ],
					[ 'u32', 1, 1, 1 ],
					[ 'bool', 1, 1, 1 ],
					[ 'vec2', 2, 2, 2 ],
					[ 'vec2f', 2, 2, 2 ],
					[ 'vec2i', 2, 2, 2 ],
					[ 'vec2u', 2, 2, 2 ],
					[ 'vec2b', 2, 2, 2 ],
					[ 'vec2<f32>', 2, 2, 2 ],
					[ 'vec2<i32>', 2, 2, 2 ],
					[ 'vec2<u32>', 2, 2, 2 ],
					[ 'vec2<bool>', 2, 2, 2 ],
					[ 'ivec2', 2, 2, 2 ],
					[ 'uvec2', 2, 2, 2 ],
					[ 'bvec2', 2, 2, 2 ],
					[ 'vec3', 3, 3, 4 ],
					[ 'vec3f', 3, 3, 4 ],
					[ 'vec3i', 3, 3, 4 ],
					[ 'vec3u', 3, 3, 4 ],
					[ 'vec3<u32>', 3, 3, 4 ],
					[ 'vec4', 4, 4, 4 ],
					[ 'vec4f', 4, 4, 4 ],
					[ 'vec4i', 4, 4, 4 ],
					[ 'vec4<i32>', 4, 4, 4 ],
					[ 'mat2', 4, 4, 2 ],
					[ 'mat2x2', 4, 4, 2 ],
					[ 'mat2x2f', 4, 4, 2 ],
					[ 'mat2x2<f32>', 4, 4, 2 ],
					[ 'mat2x3', 6, 8, 4 ],
					[ 'mat2x3f', 6, 8, 4 ],
					[ 'mat2x3<f32>', 6, 8, 4 ],
					[ 'mat2x4', 8, 8, 4 ],
					[ 'mat2x4f', 8, 8, 4 ],
					[ 'mat2x4<f32>', 8, 8, 4 ],
					[ 'mat3x2', 6, 6, 2 ],
					[ 'mat3x2f', 6, 6, 2 ],
					[ 'mat3x2<f32>', 6, 6, 2 ],
					[ 'mat3', 9, 12, 4 ],
					[ 'mat3x3', 9, 12, 4 ],
					[ 'mat3x3f', 9, 12, 4 ],
					[ 'mat3x3<f32>', 9, 12, 4 ],
					[ 'mat3x4', 12, 12, 4 ],
					[ 'mat3x4f', 12, 12, 4 ],
					[ 'mat3x4<f32>', 12, 12, 4 ],
					[ 'mat4x2', 8, 8, 2 ],
					[ 'mat4x2f', 8, 8, 2 ],
					[ 'mat4x2<f32>', 8, 8, 2 ],
					[ 'mat4x3', 12, 16, 4 ],
					[ 'mat4x3f', 12, 16, 4 ],
					[ 'mat4x3<f32>', 12, 16, 4 ],
					[ 'mat4', 16, 16, 4 ],
					[ 'mat4x4', 16, 16, 4 ],
					[ 'mat4x4f', 16, 16, 4 ],
					[ 'mat4x4<f32>', 16, 16, 4 ]
				];

				for ( const [ type, length, memoryLength, alignment ] of cases ) {

					assert.strictEqual( getLengthFromType( type ), length, `${ type } length` );
					assert.strictEqual( getMemoryLengthFromType( type ), memoryLength, `${ type } memory length` );
					assert.strictEqual( getAlignmentFromType( type ), alignment, `${ type } alignment` );

				}

				const prevConsole = getConsoleFunction();
				const errors = [];
				setConsoleFunction( ( level, message ) => {

					if ( level === 'error' ) errors.push( message );

				} );

				try {

					for ( const type of [ 'f16', 'vec2<f16>', 'mat2x2<f16>', 'mat2x3<i32>', 'ivec2u', 'uvec3<f32>', 'my_int_var' ] ) {

						errors.length = 0;

						assert.strictEqual( getLengthFromType( type ), undefined, `${ type } unsupported length` );
						assert.strictEqual( getMemoryLengthFromType( type ), undefined, `${ type } unsupported memory length` );
						assert.strictEqual( getAlignmentFromType( type ), undefined, `${ type } unsupported alignment` );
						assert.strictEqual( errors.length, 3, `${ type } reports errors` );

					}

				} finally {

					setConsoleFunction( prevConsole );

				}

			} );

			test( 'StructTypeNode.getLength with WGSL types', () => {

				assert.strictEqual( new StructTypeNode( { a: 'i32', b: 'vec3<f32>', c: 'mat2x3f' } ).getLength(), 16 );
				assert.strictEqual( new StructTypeNode( { a: 'u32', b: 'vec2i', c: 'f32' } ).getLength(), 6 );
				assert.strictEqual( new StructTypeNode( { m: 'mat3x2f', s: 'f32' } ).getLength(), 8 );
				assert.strictEqual( new StructTypeNode( { m: 'mat2x4<f32>' } ).getLength(), 8 );
				assert.strictEqual( new StructTypeNode( { m: 'mat4x3f' } ).getLength(), 16 );
				assert.strictEqual( new StructTypeNode( { a: 'f32', b: 'mat2x3<f32>' } ).getLength(), 12 );

			} );

		} );

	} );

} );
