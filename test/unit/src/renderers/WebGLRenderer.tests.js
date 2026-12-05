import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { WebGLCubeRenderTarget } from '../../../../src/renderers/WebGLCubeRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { ArrayCamera } from '../../../../src/cameras/ArrayCamera.js';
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

// Counts the framebuffers that the renderer creates and deletes.

function countFramebuffers( renderer ) {

	const context = renderer.getContext();
	const counter = { alive: 0, created: 0 };

	const createFramebuffer = context.createFramebuffer;
	const deleteFramebuffer = context.deleteFramebuffer;

	context.createFramebuffer = function () {

		counter.alive ++;
		counter.created ++;

		return createFramebuffer.call( this );

	};

	context.deleteFramebuffer = function ( framebuffer ) {

		if ( framebuffer ) counter.alive --;

		deleteFramebuffer.call( this, framebuffer );

	};

	return counter;

}

// Creates a camera that looks at the origin from the side that x selects.

function createCamera( x = 0 ) {

	const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
	camera.position.set( x, 0, 4 );
	camera.lookAt( 0, 0, 0 );

	return camera;

}

// Creates a scene with a glass cube in front of a backdrop and a bar, so that each camera sees something else through the glass.

function createTransmissiveScene( color ) {

	const scene = new Scene();

	const backdrop = new Mesh( new BoxGeometry( 8, 8, 0.1 ), new MeshBasicMaterial( { color } ) );
	backdrop.position.z = - 2;
	scene.add( backdrop );

	const bar = new Mesh( new BoxGeometry( 0.5, 8, 0.1 ), new MeshBasicMaterial( { color: 0xffffff } ) );
	bar.position.set( 1, 0, - 1 );
	scene.add( bar );

	const glass = new Mesh( new BoxGeometry( 2, 2, 2 ), new MeshPhysicalMaterial( { transmission: 1, thickness: 1, roughness: 0 } ) );
	scene.add( glass );

	scene.userData.glass = glass;

	return scene;

}

// Renders the scene into the target and returns the pixels of the target.

function renderPixels( renderer, target, scene, camera ) {

	renderer.setRenderTarget( target );
	renderer.render( scene, camera );
	renderer.setRenderTarget( null );

	const pixels = new Uint8Array( target.width * target.height * 4 );
	renderer.readRenderTargetPixels( target, 0, 0, target.width, target.height, pixels );

	return pixels;

}

function equalPixels( a, b ) {

	return a.length === b.length && a.every( ( value, i ) => value === b[ i ] );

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

	QUnit.module( 'WebGLRenderer', () => {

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

		QUnit.test( 'shares a transmission render target between the cameras and scenes that are rendered one after another', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );

			const scene = createTransmissiveScene( 0xff0000 );

			renderer.render( scene, createCamera() );

			const withOneCamera = framebuffers.alive;

			assert.ok( withOneCamera > 0, 'The camera has a transmission render target.' );

			for ( let i = 1; i <= 5; i ++ ) renderer.render( scene, createCamera( i ) );

			assert.strictEqual( framebuffers.alive, withOneCamera, 'The other cameras use the transmission render target of the first one.' );

			for ( let i = 0; i < 5; i ++ ) renderer.render( createTransmissiveScene( 0x00ff00 ), createCamera() );

			assert.strictEqual( framebuffers.alive, withOneCamera, 'The other scenes use it as well.' );

			renderer.dispose();

			assert.strictEqual( framebuffers.alive, 0, 'The renderer frees it.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'renders with a shared transmission render target like with one of its own', ( assert ) => {

			const renderer = createRenderer();
			const other = createRenderer();

			if ( renderer === null || other === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const sceneA = createTransmissiveScene( 0xff0000 );
			const sceneB = createTransmissiveScene( 0x0000ff );

			// the render target of the second render call has a different height

			const first = renderPixels( renderer, new WebGLRenderTarget( 16, 16 ), sceneA, createCamera() );
			const second = renderPixels( renderer, new WebGLRenderTarget( 16, 8 ), sceneA, createCamera( 3 ) );
			const third = renderPixels( renderer, new WebGLRenderTarget( 16, 8 ), sceneB, createCamera( 3 ) );

			// the render calls that are the first of a renderer

			const alone = renderPixels( other, new WebGLRenderTarget( 16, 8 ), sceneA, createCamera( 3 ) );
			const aloneB = renderPixels( other, new WebGLRenderTarget( 16, 8 ), sceneB, createCamera( 3 ) );

			assert.notOk( equalPixels( second, third ), 'The scenes look different.' );
			assert.notOk( equalPixels( first, renderPixels( other, new WebGLRenderTarget( 16, 16 ), sceneA, createCamera( 3 ) ) ), 'The cameras look different.' );

			assert.ok( equalPixels( second, alone ), 'The glass shows what the camera sees behind it, not what another camera saw.' );
			assert.ok( equalPixels( third, aloneB ), 'The glass shows what the scene has behind it, not what another scene had.' );

			renderer.dispose();
			renderer.forceContextLoss();
			other.dispose();
			other.forceContextLoss();

		} );

		QUnit.test( 'does not share a transmission render target with the render calls that are nested in a render call', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const sceneA = createTransmissiveScene( 0xff0000 );
			const sceneB = createTransmissiveScene( 0x0000ff );
			const camera = createCamera( 1 );

			const target = new WebGLRenderTarget( 16, 16 );
			const nested = new WebGLRenderTarget( 16, 16 );

			const alone = renderPixels( renderer, target, sceneA, camera );

			// the glass of the scene renders the other scene with the same camera and a render target of the same size

			sceneA.userData.glass.onBeforeRender = () => {

				const current = renderer.getRenderTarget();

				renderer.setRenderTarget( nested );
				renderer.render( sceneB, camera );
				renderer.render( sceneB, camera );
				renderer.setRenderTarget( current );

			};

			const withNested = renderPixels( renderer, target, sceneA, camera );

			assert.ok( equalPixels( alone, withNested ), 'The nested render calls do not change what the glass shows.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'does not free the transmission render target of a render call that is still running', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const scene = createTransmissiveScene( 0xff0000 );
			const plain = new Scene();
			plain.add( new Mesh( new BoxGeometry(), new MeshBasicMaterial() ) );

			const camera = createCamera( 1 );

			const target = new WebGLRenderTarget( 16, 16 );
			const nested = new WebGLRenderTarget( 4, 4 );

			const alone = renderPixels( renderer, target, scene, camera );

			// many render calls are made while the glass is rendered

			scene.userData.glass.onBeforeRender = () => {

				const current = renderer.getRenderTarget();

				renderer.setRenderTarget( nested );
				for ( let i = 0; i < 300; i ++ ) renderer.render( plain, camera );
				renderer.setRenderTarget( current );

			};

			const withMany = renderPixels( renderer, target, scene, camera );

			assert.ok( equalPixels( alone, withMany ), 'The glass still shows what is behind it.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'uses a transmission render target for each camera of an array camera', ( assert ) => {

			const renderer = createRenderer();
			const single = createRenderer();

			if ( renderer === null || single === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );
			const singleFramebuffers = countFramebuffers( single );

			const scene = createTransmissiveScene( 0xff0000 );

			single.render( scene, createCamera() );

			// the cameras have the same size

			const left = createCamera( - 0.5 );
			const right = createCamera( 0.5 );

			left.viewport = new Vector4( 0, 0, 2, 4 );
			right.viewport = new Vector4( 2, 0, 2, 4 );

			const camera = new ArrayCamera( [ left, right ] );
			camera.position.z = 4;

			renderer.render( scene, camera );

			const withArray = framebuffers.alive;

			assert.strictEqual( withArray, 2 * singleFramebuffers.alive, 'Each camera has a transmission render target.' );

			renderer.render( scene, camera );

			assert.strictEqual( framebuffers.alive, withArray, 'The next render call uses them again.' );

			renderer.dispose();
			renderer.forceContextLoss();
			single.dispose();
			single.forceContextLoss();

		} );

		QUnit.test( 'does not create transmission render targets again when the render calls alternate between sizes', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );

			const scene = createTransmissiveScene( 0xff0000 );

			const targets = [ new WebGLRenderTarget( 8, 8 ), new WebGLRenderTarget( 8, 4 ) ];
			const cameras = [ 0, 1, 2, 3, 4, 5 ].map( createCamera );

			// the cameras render one after another into render targets of two sizes

			const render = () => {

				for ( let i = 0; i < cameras.length; i ++ ) renderPixels( renderer, targets[ i % 2 ], scene, cameras[ i ] );

			};

			render();

			const created = framebuffers.created;

			render();
			render();

			assert.strictEqual( framebuffers.created, created, 'The render targets of both sizes are kept.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'follows the size of a camera with its transmission render target', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );

			const scene = createTransmissiveScene( 0xff0000 );
			const camera = createCamera();

			renderer.render( scene, camera );

			const alive = framebuffers.alive;

			for ( const size of [ 8, 6, 5, 7, 4 ] ) {

				renderer.setSize( size, size, false );
				renderer.render( scene, camera );

			}

			assert.strictEqual( framebuffers.alive, alive, 'The transmission render targets of the old sizes are freed.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'frees a transmission render target that no camera uses anymore', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );

			const scene = createTransmissiveScene( 0xff0000 );
			const cameraA = createCamera();
			const cameraB = createCamera( 1 );

			renderer.render( scene, cameraA );
			renderer.render( scene, cameraB );

			const alive = framebuffers.alive;

			// both cameras move to another size and leave the render target of the old size behind

			for ( const size of [ 8, 6 ] ) {

				renderer.setSize( size, size, false );
				renderer.render( scene, cameraA );
				renderer.render( scene, cameraB );

				assert.strictEqual( framebuffers.alive, alive, 'The render target of the old size is freed.' );

			}

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'frees the transmission render targets that no render call uses for a long time', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const framebuffers = countFramebuffers( renderer );

			const scene = createTransmissiveScene( 0xff0000 );
			const plain = new Scene();
			plain.add( new Mesh( new BoxGeometry(), new MeshBasicMaterial() ) );

			const camera = createCamera( 1 );
			const target = new WebGLRenderTarget( 16, 16 );

			const before = renderPixels( renderer, target, scene, camera );

			const withTarget = framebuffers.alive;

			// the render calls without transmissive objects keep the render target for a while

			for ( let i = 0; i < 20; i ++ ) renderer.render( plain, camera );

			assert.strictEqual( framebuffers.alive, withTarget, 'The transmission render target is kept.' );

			for ( let i = 0; i < 300; i ++ ) renderer.render( plain, camera );

			assert.strictEqual( framebuffers.alive, withTarget - 2, 'The transmission render target is freed.' );

			const after = renderPixels( renderer, target, scene, camera );

			assert.strictEqual( framebuffers.alive, withTarget, 'The next render call that has a transmissive object creates it again.' );
			assert.ok( equalPixels( before, after ), 'It looks the same as before.' );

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
