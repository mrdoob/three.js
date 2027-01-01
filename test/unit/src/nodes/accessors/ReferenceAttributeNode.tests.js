import { assert, describe, test } from 'vitest';

import { InstancedBufferAttribute } from '../../../../../src/core/InstancedBufferAttribute.js';
import { referenceAttribute } from '../../../../../src/nodes/accessors/ReferenceAttributeNode.js';
import NodeBuilder from '../../../../../src/nodes/core/NodeBuilder.js';

describe( 'ReferenceAttributeNode', () => {

	test( 'reuses the matrix columns for repeated reads with explicit or inferred types', () => {

		const object = { instanceMatrix: new InstancedBufferAttribute( new Float32Array( 16 ), 16 ) };
		const builder = new NodeBuilder( object, { backend: {} }, null );
		builder.setBuildStage( 'setup' );

		referenceAttribute( 'instanceMatrix', 'mat4' ).build( builder );
		referenceAttribute( 'instanceMatrix', 'mat4' ).build( builder );
		referenceAttribute( 'instanceMatrix' ).build( builder );

		const columns = Array.from( builder.nodes ).filter( node => node.isReferenceBufferAttributeNode );
		assert.deepEqual( columns.map( node => node.bufferOffset ), [ 0, 4, 8, 12 ] );

	} );

	test( 'keeps different properties, types and explicit targets separate', () => {

		const builder = new NodeBuilder( null, { backend: {} }, null );
		const color = referenceAttribute( 'instanceColor', 'vec3' );
		builder.addNode( color );

		assert.strictEqual( referenceAttribute( 'instanceColor', 'vec3' ).getShared( builder ), color );
		assert.notStrictEqual( referenceAttribute( 'other', 'vec3' ).getShared( builder ), color );
		assert.notStrictEqual( referenceAttribute( 'instanceColor', 'vec4' ).getShared( builder ), color );
		assert.notStrictEqual( referenceAttribute( 'instanceColor', 'vec3', {} ).getShared( builder ), color );

	} );

} );
