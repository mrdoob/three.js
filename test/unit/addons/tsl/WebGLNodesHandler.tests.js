import {
	AmbientLight,
	Mesh,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	Scene,
	WebGLRenderer,
	WebGLRenderTarget,
} from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import {
	Fn,
	OnAfterObjectUpdate,
	OnBeforeMaterialUpdate,
	OnBeforeObjectUpdate,
	OnMaterialUpdate,
	OnObjectUpdate,
	rtt,
	vec3,
	vec4,
} from 'three/tsl';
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

			QUnit.test( 'node updates', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const calls = [];
				const material = new MeshBasicNodeMaterial();
				material.colorNode = Fn( () => {

					OnBeforeMaterialUpdate( () => calls.push( 'before material' ) );
					OnMaterialUpdate( () => calls.push( 'material' ) );
					OnBeforeObjectUpdate( ( { object } ) => calls.push( 'before ' + object.name ) );
					OnObjectUpdate( ( { object } ) => calls.push( 'update ' + object.name ) );
					OnAfterObjectUpdate( ( { object } ) => calls.push( 'after ' + object.name ) );
					return vec3( 1 );

				} )();

				const scene = new Scene();
				const camera = new PerspectiveCamera();
				camera.position.z = 5;

				for ( const name of [ 'a', 'b' ] ) {

					const mesh = new Mesh( new PlaneGeometry(), material );
					mesh.name = name;
					scene.add( mesh );

				}

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setNodesHandler( new WebGLNodesHandler() );

				// the first render builds the material
				renderer.render( scene, camera );
				calls.length = 0;
				renderer.render( scene, camera );

				assert.deepEqual( calls, [
					'before material', 'before a', 'material', 'update a', 'after a',
					'before b', 'update b', 'after b',
				], 'updates nodes before and after each draw' );

				renderer.dispose();

			} );

			QUnit.test( 'nodes that render', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const material = new MeshBasicNodeMaterial();
				material.colorNode = rtt( vec4( 0, 1, 0, 1 ), 16, 16 );

				const scene = new Scene();
				scene.add( new Mesh( new PlaneGeometry(), material ) );

				const camera = new PerspectiveCamera();
				camera.position.z = 1;

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setNodesHandler( new WebGLNodesHandler() );

				const renderTarget = new WebGLRenderTarget( 1, 1 );
				renderer.setRenderTarget( renderTarget );
				renderer.render( scene, camera );

				const pixel = new Uint8Array( 4 );
				renderer.readRenderTargetPixels( renderTarget, 0, 0, 1, 1, pixel );
				assert.deepEqual( Array.from( pixel ), [ 0, 255, 0, 255 ], 'renders to the texture before it is drawn' );

				renderTarget.dispose();
				renderer.dispose();

			} );

		} );

	} );

} );
