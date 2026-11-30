import NodeMaterialObserver from '../../../../src/materials/nodes/manager/NodeMaterialObserver.js';
import { materialReference } from '../../../../src/nodes/accessors/MaterialReferenceNode.js';
import { reference } from '../../../../src/nodes/accessors/ReferenceNode.js';
import { uniform } from '../../../../src/nodes/core/UniformNode.js';
import { uniformArray } from '../../../../src/nodes/accessors/UniformArrayNode.js';
import { texture } from '../../../../src/nodes/accessors/TextureNode.js';
import { modelWorldMatrix, modelNormalMatrix } from '../../../../src/nodes/accessors/ModelNode.js';
import { Color } from '../../../../src/math/Color.js';
import { Matrix4 } from '../../../../src/math/Matrix4.js';
import { Texture } from '../../../../src/textures/Texture.js';

function createObserver() {

	const observer = Object.create( NodeMaterialObserver.prototype );
	observer.renderObjects = new WeakMap();
	observer.hasNode = true;
	observer.hasContextNode = false;
	observer.nodeInputs = undefined;

	return observer;

}

function createRenderObject( material, updateNodes, uniforms = [], textureNodes = [], arrayNodes = [], updateBeforeNodes = [] ) {

	const groupNode = { shared: false };
	const bindings = [
		{ isNodeUniformsGroup: true, groupNode, uniforms: uniforms.map( node => ( { nodeUniform: { node } } ) ) },
		...textureNodes.map( textureNode => ( { isSampledTexture: true, groupNode, textureNode } ) ),
		...arrayNodes.map( node => ( { isNodeUniformBuffer: true, groupNode, nodeUniform: node } ) )
	];
	const state = { updateNodes, updateBeforeNodes, updateAfterNodes: [] };
	const object = { matrixWorld: new Matrix4() };

	return { material, object, getNodeBuilderState: () => state, getBindings: () => [ { bindings } ] };

}

function createFrame( renderObject ) {

	const frame = {
		object: renderObject.object,
		material: renderObject.material,
		renderId: 0,
		updateNode: node => {

			node.updateReference( frame );
			node.update( frame );

		}
	};

	return frame;

}

function check( observer, renderObject, frame ) {

	if ( observer.renderObjects.has( renderObject ) === false ) observer.renderObjects.set( renderObject, {} );

	return observer.equalsNodeInputs( renderObject, frame );

}

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'NodeMaterialObserver', () => {

		QUnit.test( 'node inputs: unchanged values skip the refresh', ( assert ) => {

			const material = { tint: new Color( 1, 0, 0 ), phase: 0.5 };
			const tint = materialReference( 'tint', 'color' );
			const phase = materialReference( 'phase', 'float' );
			const renderObject = createRenderObject( material, [ tint, phase, modelWorldMatrix, modelNormalMatrix ] );
			const frame = createFrame( renderObject );

			frame.updateNode( tint );
			frame.updateNode( phase );

			renderObject.getBindings()[ 0 ].bindings[ 0 ].uniforms.push( { nodeUniform: { node: tint.node } }, { nodeUniform: { node: phase.node } } );

			const observer = createObserver();

			assert.strictEqual( observer.getNodeInputs( renderObject, frame ).length, 2, 'Reference nodes are monitored, object nodes follow the world matrix' );
			assert.notOk( check( observer, renderObject, frame ), 'First check takes the snapshot and refreshes' );
			assert.ok( check( observer, renderObject, frame ), 'Nothing changed' );

			material.tint.setRGB( 0, 1, 0 );
			assert.notOk( check( observer, renderObject, frame ), 'Mutated object value' );
			assert.ok( check( observer, renderObject, frame ) );

			material.tint = new Color( 0, 1, 0 );
			assert.ok( check( observer, renderObject, frame ), 'Same value in a new object' );

			material.phase = 0.75;
			assert.notOk( check( observer, renderObject, frame ), 'Assigned primitive value' );
			assert.ok( check( observer, renderObject, frame ) );

		} );

		QUnit.test( 'node inputs: uniforms, textures and arrays', ( assert ) => {

			const value = uniform( 1 );
			const holder = { value: 2 };
			const shared = reference( 'value', 'float', holder );
			const map = new Texture();
			const mapNode = texture( map );
			const array = uniformArray( [ 1, 2, 3 ], 'float' );
			array.value = new Float32Array( 12 ); // allocated by setup() when the material is built
			const renderObject = createRenderObject( {}, [ shared, array ], [ value ], [ mapNode ], [ array ] );
			const frame = createFrame( renderObject );

			frame.updateNode( shared );
			renderObject.getBindings()[ 0 ].bindings[ 0 ].uniforms.push( { nodeUniform: { node: shared.node } } );

			const observer = createObserver();

			assert.notOk( check( observer, renderObject, frame ), 'First check takes the snapshot and refreshes' );
			assert.ok( check( observer, renderObject, frame ) );

			value.value = 2;
			assert.notOk( check( observer, renderObject, frame ), 'Uniform value' );
			assert.ok( check( observer, renderObject, frame ) );

			holder.value = 3;
			assert.notOk( check( observer, renderObject, frame ), 'Referenced value' );
			assert.ok( check( observer, renderObject, frame ) );

			map.needsUpdate = true;
			assert.notOk( check( observer, renderObject, frame ), 'Texture version' );
			assert.ok( check( observer, renderObject, frame ) );

			mapNode.value = new Texture();
			assert.notOk( check( observer, renderObject, frame ), 'Texture assignment' );
			assert.ok( check( observer, renderObject, frame ) );

			array.array[ 1 ] = 5;
			frame.renderId ++;
			assert.notOk( check( observer, renderObject, frame ), 'Uniform array element' );
			assert.ok( check( observer, renderObject, frame ) );

		} );

		QUnit.test( 'node inputs: custom object updates are evaluated', ( assert ) => {

			let side = 1;
			const custom = uniform( 0 ).onObjectUpdate( () => side );
			const renderObject = createRenderObject( {}, [ custom ], [ custom ] );
			const frame = createFrame( renderObject );
			const observer = createObserver();

			assert.notOk( check( observer, renderObject, frame ), 'First check takes the snapshot and refreshes' );
			assert.ok( check( observer, renderObject, frame ) );

			side = 2;
			assert.notOk( check( observer, renderObject, frame ), 'Value returned by the update' );
			assert.ok( check( observer, renderObject, frame ) );

		} );

		QUnit.test( 'node inputs: unknown updates always refresh', ( assert ) => {

			const node = { getUpdateType: () => 'object', update() {} };
			const renderObject = createRenderObject( {}, [ node ] );
			const frame = createFrame( renderObject );
			const observer = createObserver();

			assert.strictEqual( observer.getNodeInputs( renderObject, frame ), null );
			assert.notOk( check( observer, renderObject, frame ) );
			assert.notOk( check( observer, renderObject, frame ) );

		} );

		QUnit.test( 'node inputs: context nodes always refresh', ( assert ) => {

			const renderObject = createRenderObject( {}, [] );
			const observer = createObserver();
			observer.hasContextNode = true;

			assert.strictEqual( observer.getNodeInputs( renderObject, createFrame( renderObject ) ), null );

		} );

	} );

} );
