import { CubeCamera } from '../../../../src/cameras/CubeCamera.js';

import { WebGLCoordinateSystem } from '../../../../src/constants.js';
import { Object3D } from '../../../../src/core/Object3D.js';
import { Vector3 } from '../../../../src/math/Vector3.js';
import { WebGLCubeRenderTarget } from '../../../../src/renderers/WebGLCubeRenderTarget.js';

export default QUnit.module( 'Cameras', () => {

	QUnit.module( 'CubeCamera', () => {

		// INHERITANCE
		QUnit.test( 'Extending', ( assert ) => {

			const object = new CubeCamera();
			assert.strictEqual(
				object instanceof Object3D, true,
				'CubeCamera extends from Object3D'
			);

		} );

		// INSTANCING
		QUnit.test( 'Instancing', ( assert ) => {

			const object = new CubeCamera();
			assert.ok( object, 'Can instantiate a CubeCamera.' );

		} );

		// PROPERTIES
		QUnit.test( 'type', ( assert ) => {

			const object = new CubeCamera();
			assert.ok(
				object.type === 'CubeCamera',
				'CubeCamera.type should be CubeCamera'
			);

		} );

		QUnit.test( 'updateCoordinateSystem with matrixAutoUpdate disabled', ( assert ) => {

			const cube = new CubeCamera( 0.1, 10, new WebGLCubeRenderTarget( 1 ) );
			cube.coordinateSystem = WebGLCoordinateSystem;

			for ( const camera of cube.children ) {

				camera.matrixAutoUpdate = false;

			}

			cube.updateCoordinateSystem();

			const directions = [
				new Vector3( 1, 0, 0 ), new Vector3( - 1, 0, 0 ),
				new Vector3( 0, 1, 0 ), new Vector3( 0, - 1, 0 ),
				new Vector3( 0, 0, 1 ), new Vector3( 0, 0, - 1 )
			];

			for ( let i = 0; i < directions.length; i ++ ) {

				const forward = new Vector3( 0, 0, - 1 ).transformDirection( cube.children[ i ].matrixWorld );
				assert.ok( forward.distanceToSquared( directions[ i ] ) < 1e-12, `Face ${i} points in the expected direction.` );

			}

		} );

	} );

} );
