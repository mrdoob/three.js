import NodeMaterialObserver from '../../../../src/materials/nodes/manager/NodeMaterialObserver.js';
import { RenderObjectRefreshType } from '../../../../src/constants.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Euler } from '../../../../src/math/Euler.js';
import { Texture } from '../../../../src/textures/Texture.js';

const { NONE, SHARED, FULL } = RenderObjectRefreshType;

// The parts of the renderer, render object and node frame that the observer reads.

function createScene() {

	const geometry = new BoxGeometry();
	const attributes = new WeakMap();
	attributes.disposeVersion = 0;

	const outputTarget = {};
	const renderer = {
		getMRT: () => null,
		getRenderTarget: () => outputTarget,
		getOutputRenderTarget: () => null,
		getCanvasTarget: () => null
	};

	const scene = { environment: null, environmentIntensity: 1, environmentRotation: new Euler() };
	const lightsNode = { getBuiltinLights: () => [] };
	const context = { width: 64, height: 64 };
	const nodeFrame = { renderer, renderId: 0 };

	let observer = null;
	const renderObjects = [];

	return {

		add( material ) {

			const object = new Mesh( geometry, material );
			observer = observer || new NodeMaterialObserver( { material, object, context: {} } );

			renderObjects.push( {
				object, material, geometry, renderer, context, scene, lightsNode,
				bundle: null,
				_geometries: { attributes },
				getVertexBuffers: () => [],
				getIndex: () => null
			} );

		},

		// Renders all render objects once and returns their refresh types.
		render() {

			nodeFrame.renderId ++;

			return renderObjects.map( ( renderObject ) => observer.needsRefresh( renderObject, nodeFrame ) );

		}

	};

}

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'NodeMaterialObserver', () => {

		QUnit.test( 'unchanged render objects only refresh shared uniforms', ( assert ) => {

			const scene = createScene();
			scene.add( new MeshStandardMaterial() );
			scene.add( new MeshStandardMaterial() );

			assert.deepEqual( scene.render(), [ FULL, FULL ], 'first render' );
			assert.deepEqual( scene.render(), [ SHARED, NONE ], 'second render' );
			assert.deepEqual( scene.render(), [ SHARED, NONE ], 'third render' );

		} );

		QUnit.test( 'primitive properties', ( assert ) => {

			const material = new MeshStandardMaterial( { roughness: 0.5 } );
			const scene = createScene();
			scene.add( material );
			scene.render();
			scene.render();

			material.roughness = 0.25;
			assert.deepEqual( scene.render(), [ FULL ], 'changed number' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

			material.wireframe = true;
			assert.deepEqual( scene.render(), [ FULL ], 'changed boolean' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

		} );

		QUnit.test( 'object properties', ( assert ) => {

			const material = new MeshStandardMaterial();
			const scene = createScene();
			scene.add( material );
			scene.render();
			scene.render();

			material.color.setRGB( 1, 0, 0 );
			assert.deepEqual( scene.render(), [ FULL ], 'changed color' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

			material.normalScale.set( 2, 2 );
			assert.deepEqual( scene.render(), [ FULL ], 'changed vector' );

			material.envMapRotation.set( 0, 1, 0 );
			assert.deepEqual( scene.render(), [ FULL ], 'changed euler' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

		} );

		QUnit.test( 'texture properties', ( assert ) => {

			const material = new MeshStandardMaterial();
			const texture = new Texture();
			const scene = createScene();
			scene.add( material );
			scene.render();
			scene.render();

			material.map = texture;
			assert.deepEqual( scene.render(), [ FULL ], 'assigned texture' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

			texture.needsUpdate = true;
			assert.deepEqual( scene.render(), [ FULL ], 'updated texture' );

			texture.offset.set( 0.5, 0 );
			assert.deepEqual( scene.render(), [ FULL ], 'changed texture transform' );

			material.map = new Texture();
			assert.deepEqual( scene.render(), [ FULL ], 'replaced texture' );

			material.map.dispose();
			assert.deepEqual( scene.render(), [ FULL ], 'disposed texture' );

			material.map = null;
			assert.deepEqual( scene.render(), [ FULL ], 'removed texture' );
			assert.deepEqual( scene.render(), [ SHARED ], 'unchanged after the refresh' );

		} );

		QUnit.test( 'a material change refreshes every render object using the material', ( assert ) => {

			const changed = new MeshStandardMaterial();
			const scene = createScene();
			scene.add( new MeshStandardMaterial() );
			scene.add( changed );
			scene.add( changed );
			scene.render();
			scene.render();

			changed.opacity = 0.5;
			assert.deepEqual( scene.render(), [ SHARED, FULL, FULL ] );
			assert.deepEqual( scene.render(), [ SHARED, NONE, NONE ], 'unchanged after the refresh' );

		} );

	} );

} );
