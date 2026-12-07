import { WebGLBindingStates } from '../../../../../src/renderers/webgl/WebGLBindingStates.js';
import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';

// A WebGL2 context that only records the calls the binding states make for vertex array objects.

function createContext() {

	const calls = [];
	let count = 0;

	const gl = {

		MAX_VERTEX_ATTRIBS: 0,

		getParameter: () => 4,

		createVertexArray: () => ( { vao: ++ count } ),
		bindVertexArray: ( vao ) => calls.push( [ 'bind', vao ] ),
		deleteVertexArray: ( vao ) => calls.push( [ 'delete', vao ] ),

		enableVertexAttribArray: () => {},
		disableVertexAttribArray: () => {},
		vertexAttribDivisor: () => {}

	};

	return { gl, calls };

}

const attributes = { update: () => {}, get: () => ( {} ) };

// The states are keyed by geometry, object and program. The program uses no attributes. Only an InstancedMesh
// has states of its own, the states of all other objects are shared.

let nextId = 1;

function createUse() {

	return {
		geometry: new BufferGeometry(),
		object: { isInstancedMesh: true, id: nextId ++ },
		program: { id: nextId ++, getAttributes: () => ( {} ) }
	};

}

const material = { wireframe: false };

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLBindingStates', () => {

			const releases = [

				{ name: 'releaseStatesOfGeometry', release: ( bindingStates, { geometry } ) => bindingStates.releaseStatesOfGeometry( geometry ) },
				{ name: 'releaseStatesOfObject', release: ( bindingStates, { object } ) => bindingStates.releaseStatesOfObject( object ) },
				{ name: 'releaseStatesOfProgram', release: ( bindingStates, { program } ) => bindingStates.releaseStatesOfProgram( program ) }

			];

			// The current state keeps the attributes and the index of the last drawn geometry. When that state is
			// released, the default vertex array object has to take its place, or the geometry stays alive.

			for ( const { name, release } of releases ) {

				QUnit.test( `${ name } makes the default vertex array object current when the current state is released`, ( assert ) => {

					const { gl, calls } = createContext();
					const bindingStates = new WebGLBindingStates( gl, attributes );

					const used = createUse();

					bindingStates.setup( used.object, material, used.program, used.geometry, null );

					const vao = calls.find( ( [ method ] ) => method === 'bind' )[ 1 ];
					calls.length = 0;

					release( bindingStates, used );

					assert.deepEqual( calls, [[ 'bind', null ], [ 'delete', vao ]], 'The default vertex array object is bound before the vertex array object of the state is deleted.' );

				} );

				QUnit.test( `${ name } leaves the current state alone when another state is released`, ( assert ) => {

					const { gl, calls } = createContext();
					const bindingStates = new WebGLBindingStates( gl, attributes );

					const released = createUse();
					const current = createUse();

					bindingStates.setup( released.object, material, released.program, released.geometry, null );
					const releasedVao = calls.find( ( [ method ] ) => method === 'bind' )[ 1 ];

					bindingStates.setup( current.object, material, current.program, current.geometry, null );
					calls.length = 0;

					release( bindingStates, released );

					assert.deepEqual( calls, [[ 'delete', releasedVao ]], 'Only the vertex array object of the released state is deleted.' );

				} );

			}

			QUnit.test( 'the next draw after the current state was released binds its own vertex array object', ( assert ) => {

				const { gl, calls } = createContext();
				const bindingStates = new WebGLBindingStates( gl, attributes );

				const first = createUse();
				const second = createUse();

				bindingStates.setup( first.object, material, first.program, first.geometry, null );
				bindingStates.releaseStatesOfGeometry( first.geometry );

				calls.length = 0;

				bindingStates.setup( second.object, material, second.program, second.geometry, null );

				assert.strictEqual( calls.filter( ( [ method ] ) => method === 'bind' ).length, 1, 'The vertex array object of the new state is bound.' );
				assert.notStrictEqual( calls[ 0 ][ 1 ], null, 'It is not the default vertex array object.' );

			} );

			QUnit.test( 'drawing continues with the right attributes after the last drawn geometry was disposed', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setPixelRatio( 1 );
				renderer.setSize( 4, 4, false );

				const camera = new PerspectiveCamera();
				camera.position.z = 3;

				const pixel = new Uint8Array( 4 );

				function draw( color ) {

					const scene = new Scene();
					const mesh = new Mesh( new PlaneGeometry( 8, 8 ), new MeshBasicMaterial( { color } ) );
					scene.add( mesh );

					renderer.render( scene, camera );
					context.readPixels( 2, 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

					mesh.geometry.dispose();
					mesh.material.dispose();

					return Array.from( pixel );

				}

				assert.deepEqual( draw( 0xff0000 ), [ 255, 0, 0, 255 ], 'The first geometry is drawn.' );
				assert.deepEqual( draw( 0x00ff00 ), [ 0, 255, 0, 255 ], 'The geometry that follows the disposed one is drawn.' );
				assert.deepEqual( draw( 0x0000ff ), [ 0, 0, 255, 255 ], 'And the one after that.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
