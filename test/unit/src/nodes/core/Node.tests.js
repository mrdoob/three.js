import { assert, describe, test } from 'vitest';

import Node from '../../../../../src/nodes/core/Node.js';
import NodeBuilder from '../../../../../src/nodes/core/NodeBuilder.js';

class PipelineNode extends Node {

	constructor() {

		super( 'float' );

		this.calls = [];

	}

	setup() {

		this.calls.push( 'setup' );

		return null;

	}

	setupPipeline() {

		this.calls.push( 'setupPipeline' );

	}

}

// builds the node like a new material does, returns the methods called

function build( node, renderPipelineState ) {

	const builder = new NodeBuilder( null, { backend: {} }, null );
	builder.setBuildStage( 'setup' );

	if ( renderPipelineState !== undefined ) builder.context.renderPipelineState = renderPipelineState;

	node.calls.length = 0;
	node.build( builder );

	return node.calls.slice();

}

describe( 'Nodes', () => {

	describe( 'Core', () => {

		describe( 'Node', () => {

			test( 'setupPipeline - once per update of the render pipeline', () => {

				const node = new PipelineNode();
				const state = {};

				assert.deepEqual( build( node, state ), [ 'setup', 'setupPipeline' ], 'Called after setup().' );
				assert.deepEqual( build( node, state ), [ 'setup' ], 'Not called again for the same pipeline state.' );
				assert.deepEqual( build( node ), [ 'setup' ], 'Not called for the materials of a scene.' );
				assert.deepEqual( build( node, state ), [ 'setup' ], 'The materials of a scene do not reset the pipeline state.' );
				assert.deepEqual( build( node, {} ), [ 'setup', 'setupPipeline' ], 'Called again when the pipeline is updated.' );

			} );

			test( 'setupPipeline - needsUpdate', () => {

				const node = new PipelineNode();
				const state = {};

				build( node, state );

				node.needsUpdate = true;

				assert.deepEqual( build( node, state ), [ 'setup', 'setupPipeline' ], 'Called again after needsUpdate.' );
				assert.deepEqual( build( node, state ), [ 'setup' ], 'Called only once after needsUpdate.' );

				node.needsUpdate = false;

				assert.deepEqual( build( node, state ), [ 'setup' ], 'Ignores false.' );

			} );

			test( 'setupPipeline - without a render pipeline', () => {

				const node = new PipelineNode();

				assert.deepEqual( build( node ), [ 'setup', 'setupPipeline' ], 'Called for the first material.' );
				assert.deepEqual( build( node ), [ 'setup', 'setupPipeline' ], 'Called for each material.' );

			} );

			test( 'setupPipeline - optional', () => {

				const node = new PipelineNode();
				node.setupPipeline = Node.prototype.setupPipeline;

				assert.deepEqual( build( node, {} ), [ 'setup' ], 'Skipped if not implemented.' );
				assert.strictEqual( node._pipelineState, null, 'The pipeline state is not tracked.' );

			} );

		} );

	} );

} );
