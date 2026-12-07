import { ConstNode, NodeLoader, OperatorNode, UniformNode } from 'three/webgpu';
import { color, float, uniform, vec3 } from 'three/tsl';

// the loader creates the nodes of the types that it was given, a dictionary of the classes

function createLoader() {

	const loader = new NodeLoader();
	loader.setNodes( { ConstNode, OperatorNode, UniformNode } );

	return loader;

}

// what a loader reads from a file: the text, parsed again

const toJSON = ( node ) => JSON.parse( JSON.stringify( node.toJSON() ) );

export default QUnit.module( 'Loaders', () => {

	QUnit.module( 'NodeLoader', () => {

		QUnit.test( 'parse() restores the type, the uuid and the value of a node', ( assert ) => {

			const node = float( 2 );
			const json = toJSON( node );

			const parsed = createLoader().parse( json );

			assert.strictEqual( parsed.isConstNode, true, 'The node has the stored type.' );
			assert.strictEqual( parsed.uuid, node.uuid, 'The node has the stored uuid.' );
			assert.strictEqual( parsed.value, 2, 'The node has the stored value.' );
			assert.strictEqual( parsed.toJSON().uuid, node.uuid, 'The node is stored with the uuid that it was loaded with.' );

		} );

		QUnit.test( 'parse() restores the dependencies of a node', ( assert ) => {

			const node = vec3( 1, 2, 3 ).add( float( 2 ) );
			const json = toJSON( node );

			const parsed = createLoader().parse( json );

			assert.strictEqual( parsed.isOperatorNode, true, 'The node has the stored type.' );
			assert.strictEqual( parsed.op, '+', 'The node has the stored operator.' );
			assert.strictEqual( parsed.uuid, node.uuid, 'The node has the stored uuid.' );

			assert.strictEqual( parsed.aNode.isConstNode, true, 'The first input is created from the dependencies.' );
			assert.strictEqual( parsed.aNode.uuid, node.aNode.uuid, 'The first input has the stored uuid.' );
			assert.deepEqual( parsed.aNode.value.toArray(), [ 1, 2, 3 ], 'The first input has the stored value.' );

			assert.strictEqual( parsed.bNode.uuid, node.bNode.uuid, 'The second input has the stored uuid.' );
			assert.strictEqual( parsed.bNode.value, 2, 'The second input has the stored value.' );

		} );

		QUnit.test( 'parse() restores a uniform with a color', ( assert ) => {

			const node = uniform( color( 0xff0000 ) );
			const json = toJSON( node );

			const parsed = createLoader().parse( json );

			assert.strictEqual( parsed.isUniformNode, true, 'The node has the stored type.' );
			assert.strictEqual( parsed.uuid, node.uuid, 'The node has the stored uuid.' );
			assert.strictEqual( parsed.value.isColor, true, 'The value is a color.' );
			assert.deepEqual( parsed.value.toArray(), node.value.toArray(), 'The color is the stored one.' );

		} );

	} );

} );
