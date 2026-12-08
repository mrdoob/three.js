import { CubeCamera } from '../../../../src/cameras/CubeCamera.js';

import { WebGLCoordinateSystem, WebGPUCoordinateSystem } from '../../../../src/constants.js';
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

		QUnit.test( 'updateCoordinateSystem with automatic matrix updates disabled', ( assert ) => {

			const previous = Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE;
			let cube;

			try {

				Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE = false;
				cube = new CubeCamera( 0.1, 10, new WebGLCubeRenderTarget( 1 ) );

			} finally {

				Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE = previous;

			}

			cube.coordinateSystem = WebGLCoordinateSystem;

			for ( const camera of cube.children ) {

				camera.matrixAutoUpdate = false;

			}

			cube.matrixWorld.makeTranslation( 1, 2, 3 );
			cube.updateMatrixWorld( true );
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

			// A cube camera with manual world updates can still move between captures.
			const position = new Vector3( 2, 3, 4 );
			cube.matrixWorld.makeTranslation( position );
			cube.updateMatrixWorld( true );

			for ( const camera of cube.children ) {

				const center = new Vector3().setFromMatrixPosition( camera.matrixWorld );
				assert.ok( center.equals( position ), 'The face camera follows the cube camera.' );

			}

		} );

		QUnit.test( 'updateCoordinateSystem preserves manually set face world matrices', ( assert ) => {

			const cube = new CubeCamera();
			cube.coordinateSystem = WebGLCoordinateSystem;
			cube.updateCoordinateSystem();

			const face = cube.children[ 0 ];
			const position = new Vector3( 5, 6, 7 );
			face.matrixWorldAutoUpdate = false;
			face.matrixWorld.makeTranslation( position );

			cube.coordinateSystem = WebGPUCoordinateSystem;
			cube.updateCoordinateSystem();

			const center = new Vector3().setFromMatrixPosition( face.matrixWorld );
			assert.ok( center.equals( position ), 'The manually set world position is preserved.' );

		} );

	} );

} );
