import { PerspectiveCamera, RenderTarget, Scene } from 'three';

import { GaussianSplat } from '../../../../examples/jsm/objects/GaussianSplat.js';
import { createGaussianSplatGeometry } from '../../../../examples/jsm/utils/GaussianSplatUtils.js';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';
import { packSphericalHarmonicsBand } from '../utils/GaussianSplatTestUtils.js';

// One opaque splat at the origin, large enough to cover the render target.
// Its base color lies outside [ 0, 1 ] in red and blue, and `color` holds the
// clamped bytes a loader would write. Seen from +Z, the band-1 coefficients
// lower red by about 0.48 and raise blue by about 0.49. The splat is
// elliptical because a round one seen head-on is not drawn.
function createGeometry() {

	return createGaussianSplatGeometry(
		new Float32Array( [ 0, 0, 0 ] ),
		new Float32Array( [ 100, 0, 0, 64, 0, 100 ] ),
		new Uint8Array( [ 255, 128, 0, 255 ] ),
		{
			sh1: packSphericalHarmonicsBand( new Uint8Array( [ 128, 128, 128, 255, 128, 0, 128, 128, 128 ] ), 1, 1 ),
			baseColors: new Float32Array( [ 1.3, 0.5, - 0.3 ] )
		}
	);

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Objects', () => {

		QUnit.module( 'GaussianSplat', () => {

			QUnit.test( 'uploads the unclamped base color next to the center and covariance', ( assert ) => {

				const splat = new GaussianSplat( createGeometry() );
				const buffers = splat._buffers;

				assert.deepEqual( Array.from( buffers.centerAttribute.array ), [ 0, 0, 0, Math.fround( 1.3 ) ], 'center.w holds red' );
				assert.deepEqual( Array.from( buffers.covarianceBAttribute.array ), [ 0, 100, 0.5, Math.fround( - 0.3 ) ], 'covarianceB.zw holds green and blue' );
				assert.strictEqual( buffers.colorAttribute.array[ 0 ], 0xff0080ff, 'the color bytes are unchanged' );

				splat.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `adds the spherical harmonics to the unclamped base color [${ backend }]`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const splat = new GaussianSplat( createGeometry(), { autoSort: false } );
					const scene = new Scene();
					scene.add( splat );

					const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
					camera.position.z = 5;
					camera.updateMatrixWorld();

					const renderTarget = new RenderTarget( 16, 16 );

					splat.updateSort( renderer, camera );
					renderer.setRenderTarget( renderTarget );
					renderer.render( scene, camera );
					renderer.setRenderTarget( null );

					const pixel = await renderer.readRenderTargetPixelsAsync( renderTarget, 8, 8, 1, 1 );

					// Adding the bands to the clamped bytes would give about ( 131, 128, 125 ).
					assert.closeTo( pixel[ 0 ], 208, 4, 'red: 1.3 - 0.48' );
					assert.closeTo( pixel[ 1 ], 128, 4, 'green: 0.5' );
					assert.closeTo( pixel[ 2 ], 48, 4, 'blue: -0.3 + 0.49' );

					splat.dispose();
					renderTarget.dispose();

				} );

			}

		} );

	} );

} );
