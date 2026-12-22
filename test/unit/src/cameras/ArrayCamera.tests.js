import { ArrayCamera } from '../../../../src/cameras/ArrayCamera.js';

import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { NodeMaterial, QuadMesh, RenderTarget, Vector4 } from 'three/webgpu';
import { positionLocal, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../nodes/tsl/gpu-test-utils.js';

export default QUnit.module( 'Cameras', () => {

	QUnit.module( 'ArrayCamera', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new ArrayCamera();
			assert.strictEqual(
				object instanceof PerspectiveCamera, true,
				'ArrayCamera extends from PerspectiveCamera'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new ArrayCamera();
			assert.ok( object, 'Can instantiate an ArrayCamera.' );

		} );

		// PUBLIC
		QUnit.test( 'isArrayCamera', ( assert ) => {

			const object = new ArrayCamera();
			assert.ok(
				object.isArrayCamera,
				'ArrayCamera.isArrayCamera should be true'
			);

		} );

		for ( const backend of [ 'webgpu', 'webgl' ] ) {

			QUnit.test( `renders each viewport without a camera index binding (${ backend })`, async ( assert ) => {

				const renderer = await getSharedRenderer( backend );

				if ( renderer === null || ( backend === 'webgpu' && ! renderer.backend.isWebGPUBackend ) ) {

					assert.ok( true, `SKIPPED: ${ backend } is not available.` );
					return;

				}

				const left = new PerspectiveCamera();
				const right = new PerspectiveCamera();
				left.viewport = new Vector4( 0, 0, 1, 1 );
				right.viewport = new Vector4( 2, 0, 1, 1 );

				const material = new NodeMaterial();
				material.vertexNode = vec4( positionLocal.xy, 0.5, 1 );
				material.fragmentNode = vec4( 0, 1, 0, 1 );

				const quad = new QuadMesh( material );
				quad.frustumCulled = false;
				const target = new RenderTarget( 3, 1 );
				const previousTarget = renderer.getRenderTarget();

				try {

					renderer.setRenderTarget( target );
					renderer.render( quad, new ArrayCamera( [ left, right ] ) );

					const pixels = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 3, 1 );
					assert.deepEqual( [ pixels[ 1 ], pixels[ 5 ], pixels[ 9 ] ], [ 255, 0, 255 ], 'Only the two viewports are green.' );

				} finally {

					renderer.setRenderTarget( previousTarget );
					target.dispose();
					material.dispose();

				}

			} );

		}

	} );

} );
