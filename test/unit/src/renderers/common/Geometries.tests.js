import { assert, describe, test } from 'vitest';

import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { BufferAttribute } from '../../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { EventDispatcher } from '../../../../../src/core/EventDispatcher.js';
import { InterleavedBuffer } from '../../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../../src/core/InterleavedBufferAttribute.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import BufferAttributeNode from '../../../../../src/nodes/accessors/BufferAttributeNode.js';
import NodeAttribute from '../../../../../src/nodes/core/NodeAttribute.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import Attributes from '../../../../../src/renderers/common/Attributes.js';
import Backend from '../../../../../src/renderers/common/Backend.js';
import Geometries from '../../../../../src/renderers/common/Geometries.js';
import Info from '../../../../../src/renderers/common/Info.js';
import RenderObject from '../../../../../src/renderers/common/RenderObject.js';
import { Scene } from '../../../../../src/scenes/Scene.js';

class MockBackend extends Backend {

	constructor() {

		super();

		this.isWebGPUBackend = true;
		this.destroyed = [];

	}

	destroyAttribute( attribute ) {

		this.destroyed.push( attribute );

	}

	deleteVertexState() {}

}

function createGeometries() {

	const backend = new MockBackend();
	const info = new Info();
	const attributes = new Attributes( backend, info );
	return new Geometries( backend, attributes, info );

}

function createRenderObject( geometry, nodeAttributes, geometries, onGetForRender = null ) {

	const nodes = {
		getCustomProgramCacheKey() {

			return '';

		},
		getCacheKey() {

			return 0;

		},
		getForRender() {

			if ( onGetForRender !== null ) onGetForRender();

			return { nodeAttributes };

		}
	};

	const renderer = {
		_currentSourceMaterial: null,
		backend: geometries.backend,
		currentSamples: 0,
		contextNode: { id: 0, version: 0 }
	};

	const material = new MeshBasicMaterial();
	const mesh = new Mesh( geometry, material );
	const scene = new Scene();
	const camera = new PerspectiveCamera();
	const lightsNode = new EventDispatcher();
	const renderContext = { buildKey: '' };

	return new RenderObject(
		nodes, geometries, renderer, mesh, material, scene, camera, lightsNode, renderContext, null
	);

}

function checkSharedBuffer( position, nodeAttribute ) {

	const geometries = createGeometries();
	const { backend, attributes, info } = geometries;
	const buffer = backend.getBufferAttribute( position );
	const a = new BufferGeometry().setAttribute( 'position', position );
	const b = new BufferGeometry().setAttribute( 'position', position );
	const objectA = createRenderObject( a, [
		new NodeAttribute( 'position', 'vec3' ),
		new NodeAttribute( 'custom', 'vec3', new BufferAttributeNode( nodeAttribute ) )
	], geometries );
	const objectB = createRenderObject( b, [ new NodeAttribute( 'position', 'vec3' ) ], geometries );

	geometries.updateForRender( objectA );
	geometries.updateForRender( objectB );
	const data = attributes.get( buffer );

	a.deleteAttribute( 'position' );
	a.dispose();

	assert.strictEqual( backend.destroyed.length, 0, 'detaching a shared buffer keeps it alive' );

	info.render.calls ++;
	geometries.updateForRender( objectB );
	assert.strictEqual( attributes.get( buffer ), data, 'the second geometry reuses the upload' );

	b.dispose();
	assert.deepEqual( backend.destroyed, [ buffer ], 'the last owner frees the buffer once' );

}

describe( 'Renderers', () => {

	describe( 'Common', () => {

		describe( 'Geometries', () => {

			test( 'deleteNodeAttributes - preserves detached geometry attributes', () => {

				const sharedPosition = new BufferAttribute( new Float32Array( 9 ), 3 );
				const sharedInterleaved = new InterleavedBuffer( new Float32Array( 6 ), 2 );
				const sharedUv = new InterleavedBufferAttribute( sharedInterleaved, 2, 0 );
				const ownedNormal = new BufferAttribute( new Float32Array( 9 ), 3 );
				const nodeBuffer = new BufferAttribute( new Float32Array( 9 ), 3 );

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', sharedPosition );
				geometry.setAttribute( 'uv', sharedUv );
				geometry.setAttribute( 'normal', ownedNormal );

				const bufferAttributeNode = new BufferAttributeNode( nodeBuffer );
				const nodeAttributes = [
					new NodeAttribute( 'position', 'vec3' ),
					new NodeAttribute( 'uv', 'vec2' ),
					new NodeAttribute( 'normal', 'vec3' ),
					new NodeAttribute( 'customNode', 'vec3', bufferAttributeNode )
				];

				const geometries = createGeometries();
				const { backend, attributes } = geometries;
				const renderObject = createRenderObject( geometry, nodeAttributes, geometries );

				geometries.updateForRender( renderObject );

				assert.strictEqual( attributes.has( sharedPosition ), true, 'shared geometry attribute is uploaded' );
				assert.strictEqual( attributes.has( sharedInterleaved ), true, 'shared interleaved geometry buffer is uploaded' );
				assert.strictEqual( attributes.has( ownedNormal ), true, 'owned geometry attribute is uploaded' );
				assert.strictEqual( attributes.has( nodeBuffer ), true, 'node attribute is uploaded' );

				// Detach shared attributes before disposing the geometry so another live mesh can keep using their GPU buffers.

				geometry.deleteAttribute( 'position' );
				geometry.deleteAttribute( 'uv' );
				geometry.dispose();

				assert.strictEqual( attributes.has( sharedPosition ), true, 'detached shared geometry attribute is preserved' );
				assert.strictEqual( attributes.has( sharedInterleaved ), true, 'detached shared interleaved buffer is preserved' );
				assert.strictEqual( attributes.has( ownedNormal ), false, 'owned geometry attribute is deleted' );
				assert.strictEqual( attributes.has( nodeBuffer ), false, 'node attribute is deleted' );
				assert.strictEqual( backend.destroyed.includes( sharedPosition ), false, 'detached shared attribute buffer is not destroyed' );
				assert.strictEqual( backend.destroyed.includes( sharedInterleaved ), false, 'detached shared interleaved buffer is not destroyed' );
				assert.strictEqual( backend.destroyed.includes( ownedNormal ), true, 'owned attribute buffer is destroyed' );
				assert.strictEqual( backend.destroyed.includes( nodeBuffer ), true, 'node attribute buffer is destroyed' );

			} );

			test( 'deleteNodeAttributes - preserves a geometry attribute also used by a node', () => {

				const position = new BufferAttribute( new Float32Array( 9 ), 3 );
				checkSharedBuffer( position, position );

			} );

			test( 'deleteNodeAttributes - preserves a shared buffer used by different interleaved views', () => {

				const buffer = new InterleavedBuffer( new Float32Array( 18 ), 6 );
				checkSharedBuffer( new InterleavedBufferAttribute( buffer, 3, 0 ), new InterleavedBufferAttribute( buffer, 3, 3 ) );

			} );

			test( 'deleteNodeAttributes - releases the last node buffer if the new geometry is disposed before the next draw', () => {

				const geometries = createGeometries();
				const geometry = new BufferGeometry();
				const replacement = new BufferGeometry();
				const buffer = new BufferAttribute( new Float32Array( 9 ), 3 );
				const attribute = new NodeAttribute( 'customNode', 'vec3', new BufferAttributeNode( buffer ) );
				const renderObject = createRenderObject( geometry, [ attribute ], geometries );

				geometries.updateForRender( renderObject );
				renderObject.setGeometry( replacement );
				geometry.dispose();

				assert.strictEqual( geometries.attributes.has( buffer ), true, 'switching geometry keeps the node buffer' );

				replacement.dispose();
				assert.deepEqual( geometries.backend.destroyed, [ buffer ], 'the last upload is released once' );

			} );

			test( 'deleteNodeAttributes - ignores unbuilt render objects', () => {

				const position = new BufferAttribute( new Float32Array( 9 ), 3 );
				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', position );

				let getForRenderCalls = 0;

				createRenderObject( geometry, [ new NodeAttribute( 'position', 'vec3' ) ], createGeometries(), () => {

					getForRenderCalls ++;

				} );

				geometry.dispose();

				assert.strictEqual( getForRenderCalls, 0, 'disposing geometry before first render does not trigger node build' );

			} );

		} );

	} );

} );
