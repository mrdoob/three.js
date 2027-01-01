import { assert, describe, test } from 'vitest';

import { BufferAttribute } from '../../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { InterleavedBuffer } from '../../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../../src/core/InterleavedBufferAttribute.js';
import { Color } from '../../../../../src/math/Color.js';
import { InstancedMesh } from '../../../../../src/objects/InstancedMesh.js';
import { instancedMesh } from '../../../../../src/nodes/accessors/Instance.js';
import NodeBuilder from '../../../../../src/nodes/core/NodeBuilder.js';
import RenderObject from '../../../../../src/renderers/common/RenderObject.js';

describe( 'instancedMesh', () => {

	function build( fields, packed, velocity = false, color = false ) {

		const geometry = new BufferGeometry();
		const data = new InterleavedBuffer( new Float32Array( fields * 3 ), fields );

		for ( let i = 0; i < fields; i ++ ) {

			geometry.setAttribute( 'field' + i, i < packed ? new InterleavedBufferAttribute( data, 1, i ) : new BufferAttribute( new Float32Array( 3 ), 1 ) );

		}

		const object = new InstancedMesh( geometry, undefined, 64 );
		if ( color ) object.setColorAt( 0, new Color() );

		const backend = { capabilities: { getUniformBufferLimit: () => 65536 } };
		const builder = new NodeBuilder( object, { backend, isRenderer: true, getMRT: () => velocity ? new Set( [ 'velocity' ] ) : null }, null );
		builder.setBuildStage( 'setup' );
		builder.addStack();
		instancedMesh( object ).build( builder );
		builder.removeStack();

		const key = RenderObject.prototype.getGeometryCacheKey.call( { object, geometry } );
		return { key, shared: ! builder.objectSpecific };

	}

	test( 'shares builds when interleaving leaves room for the instance matrix', () => {

		const packed = build( 8, 2 );
		const separate = build( 8, 0 );

		assert.isTrue( packed.shared );
		assert.isFalse( separate.shared );
		assert.notEqual( packed.key, separate.key );
		assert.equal( packed.key, build( 8, 2 ).key );

	} );

	test( 'accounts for instance colors and the four matrix columns', () => {

		assert.isFalse( build( 8, 2, false, true ).shared );
		assert.isTrue( build( 8, 3, false, true ).shared );
		assert.isTrue( build( 12, 8 ).shared );
		assert.isFalse( build( 13, 9 ).shared );

	} );

	test( 'reserves vertex buffers and attribute locations for both matrices with velocity', () => {

		assert.isFalse( build( 8, 2, true ).shared );
		assert.isTrue( build( 8, 3, true ).shared );
		assert.isFalse( build( 9, 4, true ).shared );

	} );

} );
