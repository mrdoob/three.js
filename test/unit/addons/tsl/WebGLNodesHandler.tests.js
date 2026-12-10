import {
	ACESFilmicToneMapping,
	AmbientLight,
	Mesh,
	MeshBasicMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	Scene,
	WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { WebGLNodesHandler } from '../../../../examples/jsm/tsl/WebGLNodesHandler.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'TSL', () => {

		QUnit.module( 'WebGLNodesHandler', () => {

			QUnit.test( 'nested render lifecycle', ( assert ) => {

				const handler = new WebGLNodesHandler();
				handler.setRenderer( {
					extensions: {},
					getContext: () => ( {} ),
				} );
				assert.strictEqual( handler.nodeFrame.renderer, handler.renderer, 'initializes the renderer proxy' );

				const scene = new Scene();
				const outerCamera = new PerspectiveCamera();
				const nestedCamera = new PerspectiveCamera();
				const outerLight = new AmbientLight();
				const nestedLight = new PointLight();

				handler.renderStart( scene, outerCamera );
				handler.updateLights( [ outerLight ] );
				handler.renderStart( scene, nestedCamera );
				handler.updateLights( [ nestedLight ] );
				handler.renderEnd();

				const sceneContext = handler.renderStack[ 0 ].sceneContext;
				assert.deepEqual( sceneContext.lightsNode.getLights(), [ outerLight ], 'restores lights for the outer render' );
				assert.strictEqual( handler.nodeFrame.camera, outerCamera, 'restores the outer camera' );

				handler.renderEnd();
				assert.strictEqual( handler.renderStack.length, 0, 'balances the render stack' );

			} );

			QUnit.test( 'render target output', ( assert ) => {

				const renderer = new WebGLRenderer();
				renderer.toneMapping = ACESFilmicToneMapping;
				renderer.setNodesHandler( new WebGLNodesHandler() );

				const camera = new PerspectiveCamera();
				camera.position.z = 1;

				const renderTarget = new WebGLRenderTarget( 1, 1 );
				renderer.setRenderTarget( renderTarget );

				const pixels = [ MeshBasicMaterial, MeshBasicNodeMaterial ].map( MaterialClass => {

					const scene = new Scene();
					scene.add( new Mesh( new PlaneGeometry(), new MaterialClass( { color: 0x808080 } ) ) );
					renderer.render( scene, camera );

					const pixel = new Uint8Array( 4 );
					renderer.readRenderTargetPixels( renderTarget, 0, 0, 1, 1, pixel );
					return Array.from( pixel );

				} );

				assert.deepEqual( pixels[ 1 ], pixels[ 0 ], 'matches built in materials' );

				renderTarget.dispose();
				renderer.dispose();

			} );

		} );

	} );

} );
