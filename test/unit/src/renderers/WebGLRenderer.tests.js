import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { WebGLCubeRenderTarget } from '../../../../src/renderers/WebGLCubeRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';
import { MeshPhysicalMaterial } from '../../../../src/materials/MeshPhysicalMaterial.js';
import { DirectionalLight } from '../../../../src/lights/DirectionalLight.js';
import { ShaderMaterial } from '../../../../src/materials/ShaderMaterial.js';
import { Uniform } from '../../../../src/core/Uniform.js';
import { UniformsGroup } from '../../../../src/core/UniformsGroup.js';
import { Vector4 } from '../../../../src/math/Vector4.js';
import { DataTexture } from '../../../../src/textures/DataTexture.js';
import { DepthTexture } from '../../../../src/textures/DepthTexture.js';
import { RGBAFormat, RedFormat, UnsignedShortType, EquirectangularReflectionMapping } from '../../../../src/constants.js';

// Creates a renderer, or returns null if WebGL2 is not available.

function createRenderer() {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setSize( 4, 4, false );

	return renderer;

}

// Returns the number of listeners that wait for the disposal of the object.

function countDisposeListeners( object ) {

	const listeners = object._listeners;

	return ( listeners !== undefined && listeners.dispose !== undefined ) ? listeners.dispose.length : 0;

}

// Loses the context, calls the function while the context is lost and restores the context afterwards.

async function loseAndRestoreContext( renderer, extension, whileLost ) {

	const context = renderer.getContext();
	const canvas = renderer.domElement;

	const once = ( type ) => new Promise( ( resolve ) => canvas.addEventListener( type, resolve, { once: true } ) );

	const lost = once( 'webglcontextlost' );

	extension.loseContext();
	await lost;

	// the browser accepts restoreContext() once the event is handled
	await new Promise( ( resolve ) => setTimeout( resolve ) );

	context.getError(); // CONTEXT_LOST_WEBGL

	whileLost();

	const restored = once( 'webglcontextrestored' );

	extension.restoreContext();
	await restored;

}

// Loses and restores the context three times. The renderer must not accumulate listeners at the
// objects of the application, no matter whether the objects are set up while the context is lost.

async function checkContextLoss( assert, setUpWhileLost ) {

	assert.timeout( 10000 );

	const renderer = createRenderer();
	const extension = renderer !== null ? renderer.getContext().getExtension( 'WEBGL_lose_context' ) : null;

	if ( extension === null ) {

		assert.ok( true, 'SKIPPED: WEBGL_lose_context is not available in this environment.' );
		return;

	}

	const context = renderer.getContext();

	const texture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
	texture.needsUpdate = true;

	const geometry = new BoxGeometry();
	const material = new MeshBasicMaterial( { map: texture } );
	const target = new WebGLRenderTarget( 4, 4, { depthTexture: new DepthTexture( 4, 4 ) } );
	const cubeTarget = new WebGLCubeRenderTarget( 4 );

	const objects = [ texture, geometry, material, target, target.depthTexture, cubeTarget ];

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ) );

	const camera = new PerspectiveCamera();

	const render = () => {

		renderer.setRenderTarget( target );
		renderer.render( scene, camera );
		renderer.setRenderTarget( cubeTarget );
		renderer.render( scene, camera );
		renderer.setRenderTarget( null );
		renderer.render( scene, camera );

	};

	render();

	const initial = objects.map( countDisposeListeners );
	const errors = [];

	for ( let i = 0; i < 3; i ++ ) {

		await loseAndRestoreContext( renderer, extension, setUpWhileLost ? render : () => {} );

		// the objects that were set up while the context was lost are released with invalid handles

		if ( setUpWhileLost ) context.getError();

		render();

		errors.push( context.getError() );

	}

	assert.deepEqual( objects.map( countDisposeListeners ), initial, 'The listeners of the renderer do not accumulate.' );

	if ( ! setUpWhileLost ) {

		assert.deepEqual( errors, [ context.NO_ERROR, context.NO_ERROR, context.NO_ERROR ], 'Restoring the context does not delete the objects of the lost context.' );

	}

	texture.dispose();
	geometry.dispose();
	material.dispose();
	target.dispose();
	cubeTarget.dispose();

	assert.strictEqual( context.getError(), context.NO_ERROR, 'Disposing the objects does not delete the objects of the lost context.' );

	renderer.dispose();
	renderer.forceContextLoss();

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGLRenderer', ( hooks ) => {

		const FinalizationRegistry = globalThis.FinalizationRegistry;

		hooks.afterEach( () => {

			globalThis.FinalizationRegistry = FinalizationRegistry;

		} );

		QUnit.test( 'readRenderTargetPixelsAsync() restores the read framebuffer when it rejects', async ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 4, 4, false );
			renderer.render( new Scene(), new PerspectiveCamera() );

			const target = new WebGLRenderTarget( 4, 4, { depthBuffer: false } );
			renderer.setRenderTarget( target );
			renderer.clear();
			renderer.setRenderTarget( null );

			const readFramebuffer = () => context.getParameter( context.READ_FRAMEBUFFER_BINDING );
			const expected = readFramebuffer();
			const rejection = async () => {

				try {

					await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1, new Uint8Array( 4 ) );

				} catch ( error ) {

					return error.message;

				}

				return null;

			};

			// declare a format the framebuffer can not be read with
			target.texture.format = RedFormat;
			assert.ok( /format/.test( await rejection() ), 'Rejects for an unreadable format.' );
			assert.strictEqual( readFramebuffer(), expected, 'The read framebuffer is restored after an unreadable format.' );

			// declare a type the framebuffer can not be read with
			target.texture.format = RGBAFormat;
			target.texture.type = UnsignedShortType;
			assert.ok( /type/.test( await rejection() ), 'Rejects for an unreadable type.' );
			assert.strictEqual( readFramebuffer(), expected, 'The read framebuffer is restored after an unreadable type.' );

			target.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the materials', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const material = new MeshBasicMaterial();
			const scene = new Scene();
			scene.add( new Mesh( new BoxGeometry(), material ) );

			renderer.render( scene, new PerspectiveCamera() );

			assert.strictEqual( countDisposeListeners( material ), 1, 'The renderer listens to the disposal of the material.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( material ), 0, 'The renderer does not listen to the disposal of the material anymore.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listeners from the environment and background textures', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const createEquirectangularTexture = () => {

				const texture = new DataTexture( new Uint8Array( 4 * 2 * 4 ).fill( 255 ), 4, 2 );
				texture.mapping = EquirectangularReflectionMapping;
				texture.needsUpdate = true;

				return texture;

			};

			const environment = createEquirectangularTexture();
			const background = createEquirectangularTexture();

			const scene = new Scene();
			scene.environment = environment;
			scene.background = background;
			scene.add( new Mesh( new BoxGeometry(), new MeshStandardMaterial() ) );

			renderer.render( scene, new PerspectiveCamera() );

			assert.ok( countDisposeListeners( environment ) > 0, 'The renderer listens to the disposal of the environment.' );
			assert.ok( countDisposeListeners( background ) > 0, 'The renderer listens to the disposal of the background.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( environment ), 0, 'The renderer does not listen to the disposal of the environment anymore.' );
			assert.strictEqual( countDisposeListeners( background ), 0, 'The renderer does not listen to the disposal of the background anymore.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the materials of the shadow casters', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			renderer.shadowMap.enabled = true;

			// a material with alpha to coverage needs a depth material of its own

			const material = new MeshBasicMaterial( { alphaToCoverage: true } );

			const light = new DirectionalLight();
			light.castShadow = true;
			light.shadow.mapSize.set( 4, 4 );

			const mesh = new Mesh( new BoxGeometry(), material );
			mesh.castShadow = true;

			const scene = new Scene();
			scene.add( light, mesh );

			renderer.render( scene, new PerspectiveCamera() );

			assert.ok( countDisposeListeners( material ) > 1, 'The renderer and the shadow map listen to the disposal of the material.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( material ), 0, 'Nothing listens to the disposal of the material anymore.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the instanced meshes and deletes their buffers', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			// count the buffers that are alive

			let buffers = 0;

			const createBuffer = context.createBuffer;
			const deleteBuffer = context.deleteBuffer;

			context.createBuffer = function () {

				buffers ++;
				return createBuffer.call( this );

			};

			context.deleteBuffer = function ( buffer ) {

				if ( buffer ) buffers --;
				deleteBuffer.call( this, buffer );

			};

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 4, 4, false );

			const mesh = new InstancedMesh( new BoxGeometry(), new MeshBasicMaterial(), 2 );
			const scene = new Scene();
			scene.add( mesh );

			renderer.render( scene, new PerspectiveCamera() );

			assert.ok( countDisposeListeners( mesh ) > 0, 'The renderer listens to the disposal of the instanced mesh.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( mesh ), 0, 'The renderer does not listen to the disposal of the instanced mesh anymore.' );
			assert.strictEqual( buffers, 0, 'No buffer is left, including the one of the instance matrices.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the uniforms groups', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const group = new UniformsGroup();
			group.setName( 'Shared' );
			group.add( new Uniform( new Vector4( 1, 0, 0, 1 ) ) );

			const material = new ShaderMaterial( {
				uniformsGroups: [ group ],
				vertexShader: 'void main() { gl_Position = vec4( position, 1.0 ); }',
				fragmentShader: 'layout( std140 ) uniform Shared { vec4 color; }; void main() { gl_FragColor = color; }'
			} );

			const scene = new Scene();
			scene.add( new Mesh( new BoxGeometry(), material ) );

			renderer.render( scene, new PerspectiveCamera() );

			assert.ok( countDisposeListeners( group ) > 0, 'The renderer listens to the disposal of the uniforms group.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( group ), 0, 'The renderer does not listen to the disposal of the uniforms group anymore.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the geometries with morph targets', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const geometry = new BoxGeometry();
			geometry.morphAttributes.position = [ new BufferAttribute( new Float32Array( geometry.attributes.position.array.length ), 3 ) ];

			const mesh = new Mesh( geometry, new MeshBasicMaterial() );
			mesh.updateMorphTargets();

			const scene = new Scene();
			scene.add( mesh );

			renderer.render( scene, new PerspectiveCamera() );

			const listeners = countDisposeListeners( geometry );

			assert.ok( listeners > 1, 'The renderer listens to the disposal of the geometry for its buffers and for its morph targets.' );

			renderer.dispose();

			assert.strictEqual( countDisposeListeners( geometry ), 0, 'The renderer does not listen to the disposal of the geometry anymore.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'releases the transmission render targets of a camera and a scene that are collected', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			// count the framebuffers that are alive

			let framebuffers = 0;

			const createFramebuffer = context.createFramebuffer;
			const deleteFramebuffer = context.deleteFramebuffer;

			context.createFramebuffer = function () {

				framebuffers ++;
				return createFramebuffer.call( this );

			};

			context.deleteFramebuffer = function ( framebuffer ) {

				if ( framebuffer ) framebuffers --;
				deleteFramebuffer.call( this, framebuffer );

			};

			// let the test decide when the garbage collector finds an object

			const registrations = [];

			globalThis.FinalizationRegistry = class {

				constructor( callback ) {

					this.callback = callback;

				}

				register( target, heldValue, unregisterToken ) {

					registrations.push( { registry: this, target, heldValue, unregisterToken } );

				}

				unregister( unregisterToken ) {

					for ( let i = registrations.length - 1; i >= 0; i -- ) {

						if ( registrations[ i ].unregisterToken === unregisterToken ) registrations.splice( i, 1 );

					}

				}

			};

			const collect = ( object ) => {

				for ( const { registry, heldValue } of registrations.filter( ( registration ) => registration.target === object ) ) {

					registry.callback( heldValue );

				}

			};

			const renderer = new WebGLRenderer( { canvas, context } );
			renderer.setSize( 4, 4, false );

			const initial = framebuffers;

			const scene = new Scene();
			scene.add( new Mesh( new BoxGeometry(), new MeshPhysicalMaterial( { transmission: 1 } ) ) );

			const camera1 = new PerspectiveCamera();
			const camera2 = new PerspectiveCamera();
			const camera3 = new PerspectiveCamera();

			renderer.render( scene, camera1 );

			const withOneCamera = framebuffers;

			renderer.render( scene, camera2 );

			assert.ok( withOneCamera > initial, 'The camera has a transmission render target.' );
			assert.ok( framebuffers > withOneCamera, 'Another camera has a transmission render target of its own.' );

			collect( camera2 );

			assert.strictEqual( framebuffers, withOneCamera, 'The transmission render target of the collected camera is released.' );

			renderer.render( scene, camera1 );

			assert.strictEqual( framebuffers, withOneCamera, 'The transmission render target of the other camera is kept.' );

			renderer.render( scene, camera3 );

			assert.ok( framebuffers > withOneCamera, 'A new camera has a transmission render target of its own.' );

			collect( scene );

			assert.strictEqual( framebuffers, initial, 'The transmission render targets of the collected scene are released.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'does not accumulate listeners when the context is lost and restored', async ( assert ) => {

			await checkContextLoss( assert, false );

		} );

		QUnit.test( 'does not accumulate listeners of the objects that are set up while the context is lost', async ( assert ) => {

			await checkContextLoss( assert, true );

		} );

	} );

} );
