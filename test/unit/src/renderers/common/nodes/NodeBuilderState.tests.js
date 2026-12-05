import NodeBuilderState from '../../../../../../src/renderers/common/nodes/NodeBuilderState.js';
import NodeSampler from '../../../../../../src/renderers/common/nodes/NodeSampler.js';
import { NodeSampledTexture, NodeSampledCubeTexture, NodeSampledTexture3D } from '../../../../../../src/renderers/common/nodes/NodeSampledTexture.js';
import BindGroup from '../../../../../../src/renderers/common/BindGroup.js';
import { DataTexture } from '../../../../../../src/textures/DataTexture.js';

function createTexture() {

	return new DataTexture( new Uint8Array( 4 ), 1, 1 );

}

// A state with one bind group that holds one binding of the given class, built for the texture of the node.

function createState( BindingClass, textureNode, shared ) {

	const binding = new BindingClass( 'map', textureNode, { shared } );
	const group = new BindGroup( 'object', [ binding ] );
	const state = new NodeBuilderState( '', '', '', [], [ group ], [], [], [], null, false );

	return { state, group, binding };

}

// Render objects get their bind groups from the state, a shared group is looked up in the renderer.

const _bindings = { getSharedBindGroup( bindGroup ) {

	return bindGroup;

} };

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'NodeBuilderState', () => {

			// Render objects with the same cache key share the state, and the cache keeps it as long as one of them
			// exists. Its bind groups are templates for the ones of the render objects, so they must not keep the
			// texture that the first build used. A compute node has no render objects, it uses the bind groups of
			// its state as they are.

			QUnit.test( 'createBindings() does not leave the textures of the state in its bind groups', ( assert ) => {

				for ( const BindingClass of [ NodeSampledTexture, NodeSampledCubeTexture, NodeSampledTexture3D, NodeSampler ] ) {

					const texture = createTexture();
					const { state, binding } = createState( BindingClass, { value: texture }, false );

					assert.strictEqual( binding.texture, texture, BindingClass.name + ' is bound to the texture before the bind groups of a render object are created.' );

					const [ group ] = state.createBindings( _bindings, null );

					assert.strictEqual( group.bindings[ 0 ].texture, texture, 'The ' + BindingClass.name + ' of the render object is bound to the texture.' );
					assert.strictEqual( binding.texture, null, 'The ' + BindingClass.name + ' of the state does not keep the texture.' );

				}

			} );

			QUnit.test( 'bindings that are not samplers are not released', ( assert ) => {

				let released = false;

				const other = {

					groupNode: { shared: false },
					clone() {

						return {};

					},
					release() {

						released = true;

					}

				};

				new NodeBuilderState( '', '', '', [], [ new BindGroup( 'object', [ other ] ) ], [], [], [], null, false ).createBindings( _bindings, null );

				assert.notOk( released, 'The binding is not released.' );

			} );

			QUnit.test( 'render objects get clones that use the current texture of the node', ( assert ) => {

				const first = createTexture();
				const second = createTexture();
				const textureNode = { value: first };

				const { state, group, binding } = createState( NodeSampledTexture, textureNode, false );

				textureNode.value = second;

				const [ clone ] = state.createBindings( _bindings, null );

				assert.notStrictEqual( clone, group, 'The group is a clone.' );
				assert.notStrictEqual( clone.bindings[ 0 ], binding, 'The binding is a clone.' );
				assert.strictEqual( clone.bindings[ 0 ].texture, second, 'The clone uses the current texture of the node.' );

				textureNode.value = first;

				const [ other ] = state.createBindings( _bindings, null );

				assert.strictEqual( other.bindings[ 0 ].texture, first, 'The next clone uses the texture that is current then.' );
				assert.strictEqual( clone.bindings[ 0 ].texture, second, 'The first clone keeps its own texture.' );
				assert.strictEqual( other.bindings[ 0 ].generation, null, 'A clone has to be updated before it is used.' );
				assert.strictEqual( other.bindings[ 0 ].version, - 1, 'A clone has no version of the texture yet.' );

			} );

			QUnit.test( 'a shared group is used as it is and keeps its texture', ( assert ) => {

				const texture = createTexture();
				const { state, group } = createState( NodeSampledTexture, { value: texture }, true );

				const [ shared ] = state.createBindings( _bindings, null );

				assert.strictEqual( shared, group, 'The shared group is the group of the state.' );
				assert.strictEqual( shared.bindings[ 0 ].texture, texture, 'It is bound to the texture.' );

			} );

		} );

	} );

} );
