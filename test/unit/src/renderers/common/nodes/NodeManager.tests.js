import { DataTexture } from '../../../../../../src/textures/DataTexture.js';
import { Mesh } from '../../../../../../src/objects/Mesh.js';
import { Scene } from '../../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../../src/cameras/PerspectiveCamera.js';
import { RenderTarget } from '../../../../../../src/core/RenderTarget.js';
import { BoxGeometry } from '../../../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../../../src/materials/MeshBasicMaterial.js';
import { RedFormat } from '../../../../../../src/constants.js';
import MaterialNode from '../../../../../../src/nodes/accessors/MaterialNode.js';
import NodeManager from '../../../../../../src/renderers/common/nodes/NodeManager.js';
import { getSharedRenderer } from '../../../nodes/tsl/gpu-test-utils.js';

function createTexture( format ) {

	const texture = new DataTexture( new Uint8Array( 4 ), 1, 1, format );
	texture.needsUpdate = true;

	return texture;

}

// the shared node of the "map" property of all materials, what an update of a render object does to it

const mapNode = new MaterialNode( MaterialNode.COLOR ).getTexture( 'map' );

function update( material ) {

	mapNode.updateReference( { material } );
	mapNode.update();

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'NodeManager', () => {

			QUnit.test( 'delete() makes the shared material nodes forget the material of the render object', ( assert ) => {

				const nodes = new NodeManager( null, null );
				const map = createTexture();
				const material = new MeshBasicMaterial( { map } );

				update( material );

				assert.strictEqual( mapNode.reference, material, 'The node refers to the material it was updated with' );
				assert.strictEqual( mapNode.node.value, map, 'The node holds the texture of the material' );

				nodes.delete( { isRenderObject: true, material } );

				assert.strictEqual( mapNode.reference, null, 'The node does not refer to the material any more' );
				assert.strictEqual( mapNode.node.value, null, 'The node does not hold the texture any more' );

			} );

			QUnit.test( 'delete() keeps what another material updated last', ( assert ) => {

				const nodes = new NodeManager( null, null );
				const first = new MeshBasicMaterial( { map: createTexture() } );
				const second = new MeshBasicMaterial( { map: createTexture() } );

				update( first );
				update( second );

				nodes.delete( { isRenderObject: true, material: first } );

				assert.strictEqual( mapNode.reference, second, 'The node still refers to the material that updated it last' );
				assert.strictEqual( mapNode.node.value, second.map, 'The node still holds the texture of that material' );

				nodes.delete( { isRenderObject: true, material: second } );

				assert.strictEqual( mapNode.reference, null, 'The node is released with that material' );

			} );

			QUnit.test( 'the node refers to the material again after the next update', ( assert ) => {

				const nodes = new NodeManager( null, null );
				const material = new MeshBasicMaterial( { map: createTexture() } );

				update( material );
				nodes.delete( { isRenderObject: true, material } );
				update( material );

				assert.strictEqual( mapNode.reference, material, 'The node refers to the material' );
				assert.strictEqual( mapNode.node.value, material.map, 'The node holds the texture of the material' );

				nodes.delete( { isRenderObject: true, material } );

			} );

			QUnit.test( 'the type of a released node comes from the material that is built next', ( assert ) => {

				const nodes = new NodeManager( null, null );
				const color = new MeshBasicMaterial( { map: createTexture() } );
				const red = new MeshBasicMaterial( { map: createTexture( RedFormat ) } );

				update( color );
				nodes.delete( { isRenderObject: true, material: color } );

				const builder = { material: red, getDataFromNode: () => ( {} ) };

				assert.strictEqual( mapNode.getNodeType( builder ), 'float', 'The type is the one of the texture of the material that is built' );
				assert.strictEqual( mapNode.reference, red, 'The node refers to the material that is built' );

				nodes.delete( { isRenderObject: true, material: red } );

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `the material of a disposed mesh is not kept by the shared material nodes (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const map = createTexture();
					const geometry = new BoxGeometry( 1, 1, 1 );
					const material = new MeshBasicMaterial( { map } );
					const scene = new Scene();
					scene.add( new Mesh( geometry, material ) );
					const camera = new PerspectiveCamera( 50, 1, 0.1, 10 );
					camera.position.z = 3;

					const target = new RenderTarget( 8, 8 );
					const previousTarget = renderer.getRenderTarget();

					try {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );
						await renderer.readRenderTargetPixelsAsync( target, 4, 4, 1, 1 );

						assert.strictEqual( mapNode.reference, material, 'The shared node refers to the rendered material' );
						assert.strictEqual( mapNode.node.value, map, 'The shared node holds the texture of the rendered material' );

						material.dispose();

						assert.notStrictEqual( mapNode.reference, material, 'The shared node does not refer to the disposed material' );
						assert.notStrictEqual( mapNode.node.value, map, 'The shared node does not hold the texture of the disposed material' );

						// the node is updated again by the next material that is rendered

						const next = new MeshBasicMaterial( { map: createTexture() } );
						scene.children[ 0 ].material = next;

						renderer.render( scene, camera );
						await renderer.readRenderTargetPixelsAsync( target, 4, 4, 1, 1 );

						assert.strictEqual( mapNode.reference, next, 'The shared node refers to the next rendered material' );

						next.map.dispose();
						next.dispose();

					} finally {

						renderer.setRenderTarget( previousTarget );
						geometry.dispose();
						material.dispose();
						map.dispose();
						target.dispose();

					}

				} );

			}

		} );

	} );

} );
