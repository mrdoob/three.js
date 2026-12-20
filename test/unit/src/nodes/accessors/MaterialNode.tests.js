import { LinearSRGBColorSpace, Mesh, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from '../../../../../src/Three.Core.js';
import { MeshPhongNodeMaterial } from 'three/webgpu';
import { materialSpecular } from 'three/tsl';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'MaterialNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `Keeps all color channels in expressions (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const geometry = new PlaneGeometry( 2, 2 );
					const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
					camera.position.z = 5;

					const target = new RenderTarget( 4, 4 );
					target.texture.colorSpace = LinearSRGBColorSpace;
					const previousTarget = renderer.getRenderTarget();

					const expressions = {
						'materialSpecular.mul( 2 )': materialSpecular.mul( 2 ),
						'materialSpecular.toVar().mul( 2 )': materialSpecular.toVar().mul( 2 )
					};

					try {

						renderer.setRenderTarget( target );

						for ( const name in expressions ) {

							// no lights, so the output is just the emissive color

							const material = new MeshPhongNodeMaterial( { color: 0x000000 } );
							material.specular.setRGB( 0.1, 0.2, 0.4 );
							material.emissiveNode = expressions[ name ];

							const scene = new Scene();
							scene.add( new Mesh( geometry, material ) );

							renderer.render( scene, camera );

							const pixel = await renderer.readRenderTargetPixelsAsync( target, 2, 2, 1, 1 );
							const isEqual = [ 51, 102, 204 ].every( ( value, i ) => Math.abs( pixel[ i ] - value ) <= 1 );

							assert.true( isEqual, `${ name } renders 51,102,204: ${ Array.from( pixel ) }` );

							material.dispose();

						}

					} finally {

						renderer.setRenderTarget( previousTarget );
						geometry.dispose();
						target.dispose();

					}

				} );

			}

		} );

	} );

} );
