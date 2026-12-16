import { Fn, positionLocal, struct, uniform, vec3, vec4 } from '../../../../../src/Three.TSL.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import MeshBasicNodeMaterial from '../../../../../src/materials/nodes/MeshBasicNodeMaterial.js';
import LightsNode from '../../../../../src/nodes/lighting/LightsNode.js';
import WGSLNodeBuilder from '../../../../../src/renderers/webgpu/nodes/WGSLNodeBuilder.js';
import StandardNodeLibrary from '../../../../../src/renderers/webgpu/nodes/StandardNodeLibrary.js';
import ContextNode from '../../../../../src/nodes/core/ContextNode.js';
import Node from '../../../../../src/nodes/core/Node.js';
import { setConsoleFunction } from '../../../../../src/utils.js';

function getRenderer() {

	return {
		isWebGPURenderer: true,
		backend: { isWebGPUBackend: true, capabilities: { getUniformBufferLimit: () => 65536 } },
		contextNode: new ContextNode( new Node(), {} ),
		library: new StandardNodeLibrary(),
		getRenderTarget: () => null,
		getOutputRenderTarget: () => null,
		getMRT: () => null,
		depth: true,
		stencil: false,
		logarithmicDepthBuffer: false,
		alphaToCoverage: false,
		currentColorSpace: 'srgb-linear',
		toneMapping: 0,
		lighting: { enabled: true },
		shadowMap: { enabled: false, type: 1 },
		highPrecision: false,
		debug: { diagnostics: { keywords: false } }
	};

}

function buildFragmentNode( material ) {

	const mesh = new Mesh( new BoxGeometry(), material );
	const builder = new WGSLNodeBuilder( mesh, getRenderer() );
	builder.scene = new Scene();
	builder.material = material;
	builder.camera = new PerspectiveCamera();
	builder.context.material = material;
	builder.lightsNode = new LightsNode();
	builder.environmentNode = null;
	builder.fogNode = null;
	builder.clippingContext = null;

	builder.build();

	return builder.fragmentShader;

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'Struct members across shader stages', () => {

			QUnit.test( 'A struct used in the vertex stage resolves its member types in the fragment stage', ( assert ) => {

				const errors = [];
				setConsoleFunction( ( type, message ) => {

					if ( type === 'error' ) errors.push( message );

				} );

				let fragmentShader;

				try {

					const Params = struct( { tint: 'vec3', scale: 'float' }, 'Params' );
					const params = Params( uniform( vec3( 1, 0.5, 0.25 ) ), uniform( 1 ) );

					const tinted = Fn( ( [ p ] ) => p.get( 'tint' ).mul( p.get( 'scale' ) ) ).setLayout( {
						name: 'tinted',
						type: 'vec3',
						inputs: [ { name: 'p', type: 'Params' } ]
					} );

					const material = new MeshBasicNodeMaterial();
					material.fragmentNode = vec4( tinted( params ), 1 );
					material.positionNode = positionLocal.add( params.get( 'tint' ).mul( 0 ) );

					fragmentShader = buildFragmentNode( material );

				} finally {

					setConsoleFunction( null );

				}

				assert.deepEqual( errors, [], 'No misleading "Member not found in struct" errors are logged' );
				assert.ok(
					/p\.tint\s*\*\s*vec3<f32>\(\s*p\.scale\s*\)/.test( fragmentShader ),
					'The member types of the layout parameter are resolved as vec3 and float.'
				);

			} );

		} );

	} );

} );
