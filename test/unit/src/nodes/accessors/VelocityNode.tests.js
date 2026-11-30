import VelocityNode from '../../../../../src/nodes/accessors/VelocityNode.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';

function moveTo( object, x ) {

	object.position.x = x;
	object.updateMatrixWorld();

}

function draw( node, frameId, camera, object ) {

	node.update( { frameId, camera, object } );
	return node.previousModelWorldMatrix.value.elements[ 12 ];

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'VelocityNode', () => {

			QUnit.test( 'tracks previous object matrices per camera', ( assert ) => {

				const node = new VelocityNode();
				const object = new Mesh();
				const cameraA = new PerspectiveCamera();
				const cameraB = new PerspectiveCamera();

				cameraA.position.x = 1;
				cameraA.updateMatrixWorld();
				cameraB.position.x = 2;
				cameraB.updateMatrixWorld();

				moveTo( object, 0 );
				assert.strictEqual( draw( node, 1, cameraA, object ), 0, 'frame 1 cameraA initializes previous to current' );
				assert.strictEqual( draw( node, 1, cameraB, object ), 0, 'frame 1 cameraB initializes previous to current' );

				moveTo( object, 1 );
				assert.strictEqual( draw( node, 2, cameraA, object ), 0, 'frame 2 cameraA sees previous x = 0' );
				assert.strictEqual( draw( node, 2, cameraB, object ), 0, 'frame 2 cameraB sees previous x = 0' );
				assert.strictEqual( draw( node, 2, cameraA, object ), 0, 'same-frame redraw keeps previous x = 0' );
				assert.strictEqual(
					node.previousCameraViewMatrix.value.elements[ 12 ],
					cameraA.matrixWorldInverse.elements[ 12 ],
					'same-frame redraw restores cameraA view matrix after cameraB drew'
				);

				// cameraB skips frames 3 and 4 while cameraA keeps rendering
				moveTo( object, 2 );
				assert.strictEqual( draw( node, 3, cameraA, object ), 1, 'frame 3 cameraA sees x = 1' );

				moveTo( object, 3 );
				assert.strictEqual( draw( node, 4, cameraA, object ), 2, 'frame 4 cameraA sees x = 2' );

				moveTo( object, 4 );
				assert.strictEqual( draw( node, 5, cameraB, object ), 1, 'frame 5 cameraB sees x = 1 from its own last draw' );
				assert.strictEqual( draw( node, 5, cameraA, object ), 3, 'frame 5 cameraA sees x = 3 from its own last draw' );

			} );

		} );

	} );

} );
