import {
	QuadMesh, Scene, PerspectiveCamera, Mesh, BoxGeometry, PlaneGeometry, MeshStandardMaterial,
	DirectionalLight, RenderTarget, Color, VSMShadowMap, UnsignedByteType
} from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// the quads that render() was called on while the function ran

async function renderedQuads( fn ) {

	const quads = new Set();
	const render = QuadMesh.prototype.render;

	QuadMesh.prototype.render = function ( renderer ) {

		quads.add( this );

		return render.call( this, renderer );

	};

	try {

		await fn();

	} finally {

		QuadMesh.prototype.render = render;

	}

	return quads;

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'ShadowNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `The quad of the VSM blur passes does not keep the material of the last pass (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
					const light = new DirectionalLight( 0xffffff, 3 );
					const ground = new Mesh( new PlaneGeometry( 6, 6 ), new MeshStandardMaterial( { color: 0x88aacc } ) );
					const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
					const target = new RenderTarget( 16, 16, { type: UnsignedByteType } );
					const shadowMapEnabled = renderer.shadowMap.enabled;
					const shadowMapType = renderer.shadowMap.type;

					light.position.set( 2, 4, 2 );
					light.castShadow = true;
					light.shadow.mapSize.set( 64, 64 );
					ground.rotation.x = - Math.PI / 2;
					ground.position.y = - 1;
					ground.receiveShadow = true;
					box.castShadow = true;
					box.receiveShadow = true;
					camera.position.set( 0, 3, 5 );
					camera.lookAt( 0, 0, 0 );
					scene.background = new Color( 0x335577 );
					scene.add( light, ground, box );

					const draw = async () => {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );
						renderer.setRenderTarget( null );

						return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height ) );

					};

					try {

						renderer.shadowMap.enabled = true;
						renderer.shadowMap.type = VSMShadowMap;

						let frames;

						const quads = await renderedQuads( async () => {

							frames = [ await draw(), await draw() ];

						} );

						assert.ok( quads.size > 0, 'The VSM blur passes render a quad' );

						for ( const quad of quads ) {

							// not strictEqual: a failure would make QUnit dump the whole material

							assert.ok( quad.material === null, 'The quad holds no material after the shadow pass' );

						}

						// the passes still work: the box casts a shadow that is blurred and drawn

						light.castShadow = false;

						const withoutShadow = await draw();

						assert.notDeepEqual( frames[ 1 ], withoutShadow, 'The VSM shadow of the box is drawn' );
						assert.deepEqual( frames[ 1 ], frames[ 0 ], 'The second frame draws the same picture as the first' );

					} finally {

						renderer.setRenderTarget( null );
						renderer.shadowMap.enabled = shadowMapEnabled;
						renderer.shadowMap.type = shadowMapType;

						scene.background = null;
						target.dispose();
						ground.geometry.dispose();
						ground.material.dispose();
						box.geometry.dispose();
						box.material.dispose();
						light.shadow.dispose();

					}

				} );

			}

		} );

	} );

} );
