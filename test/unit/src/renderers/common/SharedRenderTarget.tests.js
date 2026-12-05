import { WebGPURenderer, Scene, PerspectiveCamera, Mesh, BoxGeometry, PlaneGeometry, MeshStandardMaterial, DirectionalLight, RenderTarget, Color, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// two renderers that draw the same scene use the same shadow map: it is an object of the light, every renderer keeps its own GPU textures for it

async function readPixels( renderer, target ) {

	return Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, target.width, target.height ) );

}

// the textures that the renderer destroyed while the function ran

async function destroyedTextures( renderer, fn ) {

	const destroyed = [];
	const destroyTexture = renderer.backend.destroyTexture;

	renderer.backend.destroyTexture = function ( texture, ...rest ) {

		destroyed.push( texture );

		return destroyTexture.call( this, texture, ...rest );

	};

	try {

		await fn();

	} finally {

		renderer.backend.destroyTexture = destroyTexture;

	}

	return destroyed;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Textures', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `a second renderer that draws a shadow map does not make the first renderer recreate its textures (${ backend })`, async ( assert ) => {

					const first = await getSharedRenderer( backend );

					if ( first === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const second = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

					try {

						await second.init();

					} catch ( error ) {

						assert.ok( true, `SKIPPED: a second "${ backend }" renderer is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
					const light = new DirectionalLight( 0xffffff, 3 );
					const ground = new Mesh( new PlaneGeometry( 6, 6 ), new MeshStandardMaterial( { color: 0x88aacc } ) );
					const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
					const targetFirst = new RenderTarget( 16, 16, { type: UnsignedByteType } );
					const targetSecond = new RenderTarget( 16, 16, { type: UnsignedByteType } );
					const shadowMapEnabled = first.shadowMap.enabled;

					light.position.set( 2, 4, 2 );
					light.castShadow = true;
					light.shadow.mapSize.set( 128, 128 );
					ground.rotation.x = - Math.PI / 2;
					ground.position.y = - 1;
					ground.receiveShadow = true;
					box.castShadow = true;
					box.receiveShadow = true;
					camera.position.set( 0, 3, 5 );
					camera.lookAt( 0, 0, 0 );
					scene.background = new Color( 0x335577 );
					scene.add( light, ground, box );

					const draw = async ( renderer, target ) => {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );
						renderer.setRenderTarget( null );

						return readPixels( renderer, target );

					};

					try {

						first.shadowMap.enabled = true;
						second.shadowMap.enabled = true;

						// the frame without the shadow of the box

						light.castShadow = false;
						const withoutShadow = await draw( first, targetFirst );
						light.castShadow = true;

						const before = await draw( first, targetFirst );
						await draw( first, targetFirst );

						assert.notDeepEqual( before, withoutShadow, 'The first renderer draws the shadow of the box' );

						const shadowTextures = [ light.shadow.map.texture, light.shadow.map.depthTexture ];

						// the second renderer draws the same scene, then the first renderer draws it again

						let secondFrame;
						const after = [];

						const destroyed = await destroyedTextures( first, async () => {

							secondFrame = await draw( second, targetSecond );

							for ( let i = 0; i < 3; i ++ ) after.push( await draw( first, targetFirst ) );

						} );

						assert.strictEqual( destroyed.filter( ( texture ) => shadowTextures.includes( texture ) ).length, 0, 'The first renderer does not destroy the textures of the shadow map' );
						assert.deepEqual( secondFrame, before, 'The second renderer draws the same frame as the first one' );

						for ( let i = 0; i < after.length; i ++ ) {

							assert.deepEqual( after[ i ], before, `Frame ${ i } of the first renderer after the second one drew has the shadow` );

						}

					} finally {

						first.setRenderTarget( null );
						first.shadowMap.enabled = shadowMapEnabled;

						await second.dispose();

						scene.background = null;
						targetFirst.dispose();
						targetSecond.dispose();
						ground.geometry.dispose();
						ground.material.dispose();
						box.geometry.dispose();
						box.material.dispose();
						light.shadow.dispose();

					}

				} );

				QUnit.test( `a render target whose sample count changes is recreated (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
					const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
					const target = new RenderTarget( 16, 16, { type: UnsignedByteType, samples: 0 } );

					camera.position.set( 0, 0, 3 );
					scene.add( box );

					try {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );

						const texture = target.texture;

						// the textures of a render target that the renderer already knows follow a change of its sample count

						const destroyedAgain = await destroyedTextures( renderer, async () => {

							renderer.render( scene, camera );

						} );

						const destroyed = await destroyedTextures( renderer, async () => {

							target.samples = 4;
							renderer.render( scene, camera );

						} );

						assert.notOk( destroyedAgain.includes( texture ), 'The texture is kept while nothing changes' );
						assert.ok( destroyed.includes( texture ), 'The texture is recreated with the new sample count' );

					} finally {

						renderer.setRenderTarget( null );

						target.dispose();
						box.geometry.dispose();
						box.material.dispose();

					}

				} );

			}

		} );

	} );

} );
