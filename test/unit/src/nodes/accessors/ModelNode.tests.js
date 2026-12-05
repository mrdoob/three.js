import ModelNode, { modelDirection, modelPosition, modelRadius, modelScale, modelViewPosition, modelWorldMatrix } from '../../../../../src/nodes/accessors/ModelNode.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';
import { Sphere } from '../../../../../src/math/Sphere.js';
import MeshBasicNodeMaterial from '../../../../../src/materials/nodes/MeshBasicNodeMaterial.js';
import { vec3 } from '../../../../../src/nodes/tsl/TSLCore.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

const SCOPES = [ ModelNode.DIRECTION, ModelNode.WORLD_MATRIX, ModelNode.POSITION, ModelNode.SCALE, ModelNode.VIEW_POSITION, ModelNode.RADIUS ];

const SHARED = {
	[ ModelNode.DIRECTION ]: modelDirection,
	[ ModelNode.WORLD_MATRIX ]: modelWorldMatrix,
	[ ModelNode.POSITION ]: modelPosition,
	[ ModelNode.SCALE ]: modelScale,
	[ ModelNode.VIEW_POSITION ]: modelViewPosition,
	[ ModelNode.RADIUS ]: modelRadius
};

function createFrame() {

	const mesh = new Mesh( new BoxGeometry( 2, 2, 2 ) );
	mesh.position.set( 1, 2, 3 );
	mesh.scale.set( 2, 3, 4 );
	mesh.rotation.y = 0.5;
	mesh.updateMatrixWorld();

	const camera = new PerspectiveCamera();
	camera.position.set( 0, 0, 10 );
	camera.updateMatrixWorld();

	return { object: mesh, camera };

}

// the value the node gives to its uniform for the object of the frame

function expected( scope, { object, camera } ) {

	switch ( scope ) {

		case ModelNode.WORLD_MATRIX: return object.matrixWorld;
		case ModelNode.POSITION: return new Vector3().setFromMatrixPosition( object.matrixWorld );
		case ModelNode.SCALE: return new Vector3().setFromMatrixScale( object.matrixWorld );
		case ModelNode.DIRECTION: return object.getWorldDirection( new Vector3() );
		case ModelNode.VIEW_POSITION: return new Vector3().setFromMatrixPosition( object.matrixWorld ).applyMatrix4( camera.matrixWorldInverse );
		case ModelNode.RADIUS: return new Sphere().copy( object.geometry.boundingSphere ).applyMatrix4( object.matrixWorld ).radius;

	}

}

function matches( actual, wanted ) {

	if ( typeof wanted === 'number' ) return Math.abs( actual - wanted ) < 1e-6;
	if ( wanted.isMatrix4 ) return actual === wanted;

	return actual.distanceTo( wanted ) < 1e-6;

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'ModelNode', () => {

			QUnit.test( 'the node does not hold the object of its last update', ( assert ) => {

				for ( const scope of SCOPES ) {

					const frame = createFrame();
					const node = new ModelNode( scope );

					node.update( frame );

					assert.ok( matches( node.uniformNode.value, expected( scope, frame ) ), `${ scope }: the uniform has the value of the object` );
					assert.notOk( Object.values( node ).includes( frame.object ), `${ scope }: the node does not hold the object after the update` );

				}

			} );

			QUnit.test( 'the shared nodes do not hold the object of their last update', ( assert ) => {

				for ( const scope of SCOPES ) {

					const frame = createFrame();
					const node = SHARED[ scope ];

					node.update( frame );

					assert.ok( matches( node.uniformNode.value, expected( scope, frame ) ), `${ scope }: the uniform has the value of the object` );
					assert.notOk( Object.values( node ).includes( frame.object ), `${ scope }: the shared node does not hold the object after the update` );

				}

			} );

			QUnit.test( 'the node follows the object of every update', ( assert ) => {

				const node = new ModelNode( ModelNode.POSITION );
				const first = createFrame();
				const second = createFrame();

				second.object.position.set( - 4, 5, - 6 );
				second.object.updateMatrixWorld();

				node.update( first );
				assert.ok( matches( node.uniformNode.value, expected( ModelNode.POSITION, first ) ), 'The first object is followed' );

				node.update( second );
				assert.ok( matches( node.uniformNode.value, expected( ModelNode.POSITION, second ) ), 'The second object is followed' );

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `objects are drawn with their own transform one after the other (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					// two planes, the red channel is the x position of the object: 0.25 on the left, 0.75 on the right

					const material = new MeshBasicNodeMaterial();
					material.colorNode = vec3( modelPosition.x.mul( 0.5 ).add( 0.5 ), 0, 0 );

					const geometry = new PlaneGeometry( 1, 2 );
					const left = new Mesh( geometry, material );
					const right = new Mesh( geometry, material );
					const scene = new Scene();
					const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
					const target = new RenderTarget( 4, 4 );

					left.position.x = - 0.5;
					right.position.x = 0.5;
					scene.add( left, right );
					camera.position.z = 2;

					try {

						renderer.setRenderTarget( target );

						for ( let frame = 0; frame < 2; frame ++ ) {

							await renderer.renderAsync( scene, camera );

							const l = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
							const r = await renderer.readRenderTargetPixelsAsync( target, 3, 0, 1, 1 );

							assert.ok( Math.abs( l[ 0 ] - 64 ) <= 1 && l[ 1 ] === 0, `Frame ${ frame }: the left object is drawn with its own position (red ${ l[ 0 ] })` );
							assert.ok( Math.abs( r[ 0 ] - 191 ) <= 1 && r[ 1 ] === 0, `Frame ${ frame }: the right object is drawn with its own position (red ${ r[ 0 ] })` );

						}

					} finally {

						renderer.setRenderTarget( null );

						target.dispose();
						geometry.dispose();
						material.dispose();

					}

				} );

			}

		} );

	} );

} );
