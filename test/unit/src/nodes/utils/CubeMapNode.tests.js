import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { EquirectangularReflectionMapping } from '../../../../../src/constants.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { WebGPURenderer } from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// a second renderer of a backend, it is kept for the whole test page like the shared renderers

const otherRenderers = {};

async function getOtherRenderer( backend ) {

	if ( otherRenderers[ backend ] === undefined ) {

		const renderer = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

		try {

			await renderer.init();
			otherRenderers[ backend ] = renderer;

		} catch ( error ) {

			otherRenderers[ backend ] = null;

		}

	}

	return otherRenderers[ backend ];

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Utils', () => {

		QUnit.module( 'CubeMapNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `Every renderer converts the equirectangular background itself (${ backend })`, async ( assert ) => {

					const renderers = [ await getSharedRenderer( backend ), await getOtherRenderer( backend ) ];

					if ( renderers.includes( null ) ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const data = new Uint8Array( 32 * 16 * 4 );

					for ( let i = 0; i < data.length; i += 4 ) {

						data[ i ] = 255;
						data[ i + 3 ] = 255;

					}

					const background = new DataTexture( data, 32, 16 );
					background.mapping = EquirectangularReflectionMapping;
					background.needsUpdate = true;

					const scene = new Scene();
					scene.background = background;

					const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );

					// every renderer draws into a render target of its own

					const targets = renderers.map( () => new RenderTarget( 8, 8 ) );

					async function renderBackground( j, content = scene ) {

						const renderer = renderers[ j ];
						const previousTarget = renderer.getRenderTarget();

						renderer.setRenderTarget( targets[ j ] );
						renderer.render( content, camera );
						renderer.setRenderTarget( previousTarget );

						return renderer.readRenderTargetPixelsAsync( targets[ j ], 4, 4, 1, 1 );

					}

					try {

						// the textures of the render target and of the shared resources of the renderer are not counted

						for ( let j = 0; j < renderers.length; j ++ ) await renderBackground( j, new Scene() );

						const textures = renderers.map( ( renderer ) => renderer.info.memory.textures );

						// the renderers draw the background one after the other and again

						for ( let i = 0; i < 2; i ++ ) {

							for ( let j = 0; j < renderers.length; j ++ ) {

								const pixel = await renderBackground( j );

								assert.true( pixel[ 0 ] > 200 && pixel[ 1 ] < 5 && pixel[ 2 ] < 5, `Renderer ${ j } draws the red background: ${ Array.from( pixel ) }` );

							}

						}

						background.dispose();

						for ( let j = 0; j < renderers.length; j ++ ) {

							assert.strictEqual( renderers[ j ].info.memory.textures, textures[ j ], `Renderer ${ j } released the textures of the background when the background was disposed.` );

						}

					} finally {

						for ( const target of targets ) target.dispose();

						background.dispose();

					}

				} );

			}

		} );

	} );

} );
