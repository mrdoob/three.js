import {
	resetRendererState, restoreRendererState,
	resetSceneState, restoreSceneState,
	resetRendererAndSceneState, restoreRendererAndSceneState
} from '../../../../../src/renderers/common/RendererUtils.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
import { MeshStandardMaterial } from '../../../../../src/materials/MeshStandardMaterial.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';
import { DirectionalLight } from '../../../../../src/lights/DirectionalLight.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';
import { Color } from '../../../../../src/math/Color.js';
import { ACESFilmicToneMapping, SRGBColorSpace } from '../../../../../src/constants.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const RED = [ 255, 0, 0, 255 ];

// no GPU, the renderer is reduced to what the helpers read and write

class MockRenderer {

	constructor() {

		this.toneMapping = ACESFilmicToneMapping;
		this.toneMappingExposure = 1.5;
		this.outputColorSpace = SRGBColorSpace;
		this.dithering = true;
		this.autoClear = false;
		this.autoClearColor = false;
		this.autoClearDepth = false;
		this.autoClearStencil = false;
		this.opaque = false;
		this.transparent = false;

		this.renderTarget = null;
		this.activeCubeFace = 2;
		this.activeMipmapLevel = 1;
		this.renderObjectFunction = null;
		this.pixelRatio = 2;
		this.mrt = null;
		this.clearColor = new Color( 0x123456 );
		this.clearAlpha = 0.5;
		this.scissorTest = true;

	}

	getRenderTarget() {

		return this.renderTarget;

	}

	getActiveCubeFace() {

		return this.activeCubeFace;

	}

	getActiveMipmapLevel() {

		return this.activeMipmapLevel;

	}

	getRenderObjectFunction() {

		return this.renderObjectFunction;

	}

	getPixelRatio() {

		return this.pixelRatio;

	}

	getMRT() {

		return this.mrt;

	}

	getClearColor( target ) {

		return target.copy( this.clearColor );

	}

	getClearAlpha() {

		return this.clearAlpha;

	}

	getScissorTest() {

		return this.scissorTest;

	}

	setRenderTarget( target, face = 0, level = 0 ) {

		this.renderTarget = target;
		this.activeCubeFace = face;
		this.activeMipmapLevel = level;

	}

	setRenderObjectFunction( renderObjectFunction ) {

		this.renderObjectFunction = renderObjectFunction;

	}

	setPixelRatio( pixelRatio ) {

		this.pixelRatio = pixelRatio;

	}

	setMRT( mrt ) {

		this.mrt = mrt;

	}

	setClearColor( color, alpha = 1 ) {

		this.clearColor.set( color );
		this.clearAlpha = alpha;

	}

	setScissorTest( scissorTest ) {

		this.scissorTest = scissorTest;

	}

}

function createMap( color ) {

	const map = new DataTexture( new Uint8Array( color ), 1, 1 );
	map.needsUpdate = true;

	return map;

}

function holds( state, ...objects ) {

	return Object.values( state ).some( ( value ) => objects.includes( value ) );

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'RendererUtils', () => {

			QUnit.test( 'the renderer state is given back and not kept', ( assert ) => {

				const renderer = new MockRenderer();
				const target = new RenderTarget( 4, 4 );
				const mrt = {};
				const renderObjectFunction = () => {};

				renderer.renderTarget = target;
				renderer.mrt = mrt;
				renderer.renderObjectFunction = renderObjectFunction;

				const state = resetRendererState( renderer );

				assert.strictEqual( renderer.getMRT(), null, 'The reset removes the MRT' );
				assert.strictEqual( renderer.getRenderObjectFunction(), null, 'The reset removes the render object function' );
				assert.ok( holds( state, target, mrt, renderObjectFunction ), 'The state holds what it saved while the renderer is reset' );

				restoreRendererState( renderer, state );

				assert.strictEqual( renderer.getRenderTarget(), target, 'The render target is restored' );
				assert.strictEqual( renderer.getActiveCubeFace(), 2, 'The cube face is restored' );
				assert.strictEqual( renderer.getActiveMipmapLevel(), 1, 'The mipmap level is restored' );
				assert.strictEqual( renderer.getMRT(), mrt, 'The MRT is restored' );
				assert.strictEqual( renderer.getRenderObjectFunction(), renderObjectFunction, 'The render object function is restored' );
				assert.strictEqual( renderer.toneMapping, ACESFilmicToneMapping, 'The tone mapping is restored' );
				assert.strictEqual( renderer.toneMappingExposure, 1.5, 'The exposure is restored' );
				assert.strictEqual( renderer.getPixelRatio(), 2, 'The pixel ratio is restored' );
				assert.strictEqual( renderer.getClearColor( new Color() ).getHex(), 0x123456, 'The clear color is restored' );
				assert.strictEqual( renderer.getClearAlpha(), 0.5, 'The clear alpha is restored' );
				assert.strictEqual( renderer.autoClear, false, 'autoClear is restored' );
				assert.strictEqual( renderer.opaque, false, 'opaque is restored' );
				assert.strictEqual( renderer.getScissorTest(), true, 'The scissor test is restored' );

				assert.notOk( holds( state, target, mrt, renderObjectFunction ), 'The state keeps neither the render target, the MRT nor the render object function' );

			} );

			QUnit.test( 'the scene state is given back and not kept', ( assert ) => {

				const scene = new Scene();
				const background = createMap( RED );
				const backgroundNode = {};
				const overrideMaterial = new MeshBasicMaterial();

				scene.background = background;
				scene.backgroundNode = backgroundNode;
				scene.overrideMaterial = overrideMaterial;

				const state = resetSceneState( scene );

				assert.ok( scene.background === null && scene.backgroundNode === null && scene.overrideMaterial === null, 'The reset removes the background, the background node and the override material' );
				assert.ok( holds( state, background, backgroundNode, overrideMaterial ), 'The state holds what it saved while the scene is reset' );

				restoreSceneState( scene, state );

				assert.strictEqual( scene.background, background, 'The background is restored' );
				assert.strictEqual( scene.backgroundNode, backgroundNode, 'The background node is restored' );
				assert.strictEqual( scene.overrideMaterial, overrideMaterial, 'The override material is restored' );

				assert.notOk( holds( state, background, backgroundNode, overrideMaterial ), 'The state keeps neither the background, the background node nor the override material' );

			} );

			QUnit.test( 'one state object serves one render after the other and keeps nothing in between', ( assert ) => {

				const renderer = new MockRenderer();
				const scene = new Scene();
				const first = { background: createMap( RED ), target: new RenderTarget( 4, 4 ) };
				const second = { background: new Color( 0x00ff00 ), target: new RenderTarget( 8, 8 ) };

				let state;

				for ( const { background, target } of [ first, second, first ] ) {

					scene.background = background;
					renderer.setRenderTarget( target );

					state = resetRendererAndSceneState( renderer, scene, state );

					assert.ok( scene.background === null, 'The scene is reset' );

					restoreRendererAndSceneState( renderer, scene, state );

					assert.strictEqual( scene.background, background, 'The background of this round is restored' );
					assert.strictEqual( renderer.getRenderTarget(), target, 'The render target of this round is restored' );
					assert.notOk( holds( state, first.background, second.background, first.target, second.target ), 'The state keeps nothing of this round' );

				}

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `a shadow pass gives the renderer and the scene back (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 20 );
					const target = new RenderTarget( 4, 4 );
					const background = createMap( RED );
					const light = new DirectionalLight( 0xffffff, 2 );
					const ground = new Mesh( new PlaneGeometry( 1, 1 ), new MeshStandardMaterial() );
					const box = new Mesh( new BoxGeometry( 0.3, 0.3, 0.3 ), new MeshStandardMaterial() );
					const shadowMapEnabled = renderer.shadowMap.enabled;

					light.position.set( 2, 4, 2 );
					light.castShadow = true;
					ground.rotation.x = - Math.PI / 2;
					ground.position.y = - 0.3;
					ground.receiveShadow = true;
					box.castShadow = true;
					camera.position.set( 0, 0.5, 4 );
					camera.lookAt( 0, 0, 0 );
					scene.background = background;
					scene.add( light, ground, box );

					try {

						renderer.shadowMap.enabled = true;
						renderer.setRenderTarget( target );

						for ( let frame = 0; frame < 2; frame ++ ) {

							await renderer.renderAsync( scene, camera );

							// the objects stay in the middle of the view, the corner shows the background
							const pixel = Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) );

							assert.deepEqual( pixel, RED, `Frame ${ frame }: the background is drawn around the objects` );
							assert.strictEqual( scene.background, background, `Frame ${ frame }: the background of the scene is restored` );
							assert.strictEqual( scene.overrideMaterial, null, `Frame ${ frame }: the override material of the scene is restored` );
							assert.strictEqual( renderer.getRenderTarget(), target, `Frame ${ frame }: the render target of the renderer is restored` );
							assert.strictEqual( renderer.getMRT(), null, `Frame ${ frame }: the MRT of the renderer is restored` );

						}

					} finally {

						renderer.shadowMap.enabled = shadowMapEnabled;
						renderer.setRenderTarget( null );

						scene.background = null;
						target.dispose();
						background.dispose();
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
