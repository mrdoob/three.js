import { CubeRenderTarget } from 'three/webgpu';
import { pmremTexture } from 'three/tsl';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'PMREM', () => {

		QUnit.module( 'PMREMNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `the PMREM of a render target texture is disposed with the render target (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					// the application uses a render target as an environment map, the documentation of RenderTarget.dispose()
					// says that disposing it frees everything that belongs to it, its textures included

					const renderTarget = new CubeRenderTarget( 16 );
					const node = pmremTexture( renderTarget.texture );

					node.updateBefore( { renderer } );

					const pmremTarget = node._pmrem.renderTarget;

					let disposed = 0;
					pmremTarget.addEventListener( 'dispose', () => disposed ++ );

					renderTarget.dispose();

					assert.strictEqual( disposed, 1, 'The render target of the PMREM is disposed with the render target of the source.' );

					// the PMREM is created again when the render target is used again

					node.updateBefore( { renderer } );

					assert.notStrictEqual( node._pmrem.renderTarget, pmremTarget, 'A new PMREM is created for the source when it is used again.' );

					renderTarget.dispose();
					node.dispose();

				} );

			}

		} );

	} );

} );
