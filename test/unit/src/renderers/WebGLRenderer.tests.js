import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { WebGLCubeRenderTarget } from '../../../../src/renderers/WebGLCubeRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { ArrayCamera } from '../../../../src/cameras/ArrayCamera.js';
import { OrthographicCamera } from '../../../../src/cameras/OrthographicCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { InstancedMesh } from '../../../../src/objects/InstancedMesh.js';
import { BufferAttribute, Float32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { GLBufferAttribute } from '../../../../src/core/GLBufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { Points } from '../../../../src/objects/Points.js';
import { PointsMaterial } from '../../../../src/materials/PointsMaterial.js';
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
import { RGBAFormat, RedFormat, UnsignedShortType, EquirectangularReflectionMapping, FrontSide, BackSide, DoubleSide, ReinhardToneMapping, LinearSRGBColorSpace } from '../../../../src/constants.js';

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

	const objects = [ texture, geometry, geometry.attributes.position, geometry.index, material, target, target.depthTexture, cubeTarget ];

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

		QUnit.test( 'does not look up the programs of a transparent double sided material for each pass', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			// the program of an object is looked up with customProgramCacheKey()

			let lookups = 0;

			const material = new MeshStandardMaterial( { transparent: true, side: DoubleSide } );
			material.customProgramCacheKey = () => {

				lookups ++;
				return 'test';

			};

			const scene = new Scene();
			scene.add( new DirectionalLight() );

			for ( let i = 0; i < 3; i ++ ) scene.add( new Mesh( new BoxGeometry(), material ) );

			const camera = new PerspectiveCamera();
			camera.position.z = 5;

			renderer.render( scene, camera );
			renderer.render( scene, camera );

			const version = material.version;

			lookups = 0;
			renderer.render( scene, camera );

			assert.strictEqual( lookups, 0, 'The programs are not looked up again in the next frame.' );
			assert.strictEqual( material.version, version, 'Rendering does not update the material.' );

			// the programs of both sides depend on the lights

			scene.add( new DirectionalLight() );

			lookups = 0;
			renderer.render( scene, camera );

			assert.ok( lookups > 0, 'The programs are looked up when the lights change.' );

			lookups = 0;
			renderer.render( scene, camera );

			assert.strictEqual( lookups, 0, 'The programs are not looked up again afterwards.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'renders a transparent double sided material like a back side and a front side material', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const size = 16;

			renderer.setSize( size, size, false );

			const context = renderer.getContext();
			const target = new WebGLRenderTarget( size, size );
			const pixels = new Uint8Array( size * size * 4 );

			const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
			camera.position.set( 1, 1, 4 );
			camera.lookAt( 0, 0, 0 );

			const geometry = new BoxGeometry();

			const createScene = ( ...sides ) => {

				const scene = new Scene();

				const light = new DirectionalLight( 0xffffff, 3 );
				light.position.set( 2, 3, 1 );
				scene.add( light );

				for ( const side of sides ) {

					scene.add( new Mesh( geometry, new MeshStandardMaterial( { color: 0x3366ff, transparent: true, opacity: 0.5, side } ) ) );

				}

				return scene;

			};

			// a mesh with a back side material followed by one with a front side material is drawn like the two passes

			const scenes = [ createScene( DoubleSide ), createScene( BackSide, FrontSide ) ];

			const readCanvas = ( scene ) => {

				renderer.render( scene, camera );
				context.readPixels( 0, 0, size, size, context.RGBA, context.UNSIGNED_BYTE, pixels );

				return Array.from( pixels );

			};

			const readTarget = ( scene ) => {

				renderer.setRenderTarget( target );
				renderer.render( scene, camera );
				renderer.readRenderTargetPixels( target, 0, 0, size, size, pixels );
				renderer.setRenderTarget( null );

				return Array.from( pixels );

			};

			const check = ( state ) => {

				// alternating the render targets switches the output color space of the materials

				for ( const read of [ readCanvas, readTarget, readCanvas, readTarget ] ) {

					const expected = read( scenes[ 1 ] );

					assert.ok( expected.some( ( value ) => value !== 0 ), state + ': The scene is rendered.' );
					assert.deepEqual( read( scenes[ 0 ] ), expected, state + ': Both sides are drawn with their own program.' );

				}

			};

			check( 'Initially' );

			renderer.toneMapping = ReinhardToneMapping;
			check( 'With tone mapping' );

			renderer.outputColorSpace = LinearSRGBColorSpace;
			check( 'With the linear output color space' );

			for ( const scene of scenes ) scene.add( new DirectionalLight( 0xff0000, 1 ) );
			check( 'With another light' );

			target.dispose();
			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'does not look up the programs of a double sided transmissive material for each pass', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			if ( renderer.extensions.has( 'WEBGL_multisampled_render_to_texture' ) ) {

				assert.ok( true, 'SKIPPED: The back sides of transmissive objects are not drawn in a separate pass with WEBGL_multisampled_render_to_texture.' );
				return;

			}

			let lookups = 0;

			const material = new MeshPhysicalMaterial( { transmission: 1, side: DoubleSide } );
			material.customProgramCacheKey = () => {

				lookups ++;
				return 'test';

			};

			const scene = new Scene();
			scene.add( new DirectionalLight() );

			for ( let i = 0; i < 3; i ++ ) scene.add( new Mesh( new BoxGeometry(), material ) );

			const camera = new PerspectiveCamera();
			camera.position.z = 5;

			renderer.render( scene, camera );
			renderer.render( scene, camera );

			const version = material.version;

			lookups = 0;
			renderer.render( scene, camera );

			assert.strictEqual( lookups, 0, 'The programs are not looked up again in the next frame.' );
			assert.strictEqual( material.version, version, 'Rendering does not update the material.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );


		QUnit.test( 'dispose() of a buffer attribute releases the storage of its buffer', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const context = renderer.getContext();

			// the buffers that are created

			const buffers = [];
			const createBuffer = context.createBuffer;

			context.createBuffer = function () {

				const buffer = createBuffer.call( this );
				buffers.push( buffer );
				return buffer;

			};

			// the size of the storage of a buffer, a deleted buffer has none

			const getSizes = () => buffers.map( ( buffer ) => {

				if ( context.isBuffer( buffer ) === false ) return 0;

				context.bindBuffer( context.COPY_READ_BUFFER, buffer );

				const size = context.getBufferParameter( context.COPY_READ_BUFFER, context.BUFFER_SIZE );

				context.bindBuffer( context.COPY_READ_BUFFER, null );

				return size;

			} ).sort( ( a, b ) => a - b );

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( new Float32Array( 9 ), 3 ) );
			geometry.setIndex( [ 0, 1, 2 ] );

			const scene = new Scene();
			scene.add( new Points( geometry, new PointsMaterial() ) );

			const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );

			renderer.render( scene, camera );

			// the application replaces the attributes and disposes of the previous ones

			const position = geometry.attributes.position;
			const index = geometry.index;

			geometry.setAttribute( 'position', new Float32BufferAttribute( new Float32Array( 9 ), 3 ) );
			geometry.setIndex( [ 0, 1, 2 ] );

			renderer.render( scene, camera );

			assert.deepEqual( getSizes(), [ 6, 6, 36, 36 ], 'Every attribute is uploaded to a buffer of its own.' );

			position.dispose();
			index.dispose();

			assert.deepEqual( getSizes(), [ 0, 0, 6, 36 ], 'The storage of the buffers of the replaced attributes is released.' );

			renderer.render( scene, camera );

			assert.deepEqual( getSizes(), [ 0, 0, 6, 36 ], 'The attributes that are used are not uploaded again.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'renders a buffer attribute that is used after it was disposed of', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const size = 16;

			renderer.setSize( size, size, false );
			renderer.setClearColor( 0x000000, 1 );

			const context = renderer.getContext();

			const read = ( x ) => {

				const pixel = new Uint8Array( 4 );
				context.readPixels( x, size / 2, 1, 1, context.RGBA, context.UNSIGNED_BYTE, pixel );

				return pixel[ 0 ];

			};

			// a red point at the left

			const geometry = new BufferGeometry();
			geometry.setAttribute( 'position', new Float32BufferAttribute( new Float32Array( [ - 0.5, 0, 0 ] ), 3 ) );
			geometry.setIndex( [ 0 ] );

			const scene = new Scene();
			scene.add( new Points( geometry, new PointsMaterial( { color: 0xff0000, size: 8, sizeAttenuation: false } ) ) );

			const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );

			renderer.render( scene, camera );

			assert.strictEqual( read( 4 ), 255, 'The point is drawn at the left.' );

			geometry.attributes.position.dispose();
			geometry.index.dispose();

			renderer.render( scene, camera );

			assert.strictEqual( read( 4 ), 255, 'The point is still drawn at the left.' );

			geometry.attributes.position.setXYZ( 0, 0.5, 0, 0 );
			geometry.attributes.position.needsUpdate = true;

			renderer.render( scene, camera );

			assert.strictEqual( read( 4 ), 0, 'The point is not drawn at the left anymore.' );
			assert.strictEqual( read( 12 ), 255, 'The point is drawn at the right.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() removes the listener from the buffer attributes and deletes their buffers', ( assert ) => {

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

			const geometry = new BoxGeometry();
			const scene = new Scene();
			scene.add( new Mesh( geometry, new MeshBasicMaterial() ) );

			const camera = new PerspectiveCamera();

			renderer.render( scene, camera );

			// the application replaces an attribute and keeps it

			const replaced = geometry.attributes.uv;
			geometry.setAttribute( 'uv', new BufferAttribute( replaced.array.slice(), 2 ) );

			renderer.render( scene, camera );

			const attributes = [ replaced, ...Object.values( geometry.attributes ), geometry.index ];

			assert.ok( attributes.every( ( attribute ) => countDisposeListeners( attribute ) > 0 ), 'The renderer listens to the disposal of the attributes.' );

			renderer.dispose();

			assert.ok( attributes.every( ( attribute ) => countDisposeListeners( attribute ) === 0 ), 'The renderer does not listen to the disposal of the attributes anymore.' );
			assert.strictEqual( buffers, 0, 'No buffer is left, including the one of the replaced attribute.' );

			renderer.forceContextLoss();

		} );

		QUnit.test( 'dispose() of a geometry and of the renderer works with interleaved attributes and GLBufferAttributes', ( assert ) => {

			const renderer = createRenderer();

			if ( renderer === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const context = renderer.getContext();

			const buffer = context.createBuffer();
			context.bindBuffer( context.ARRAY_BUFFER, buffer );
			context.bufferData( context.ARRAY_BUFFER, new Float32Array( 9 ), context.STATIC_DRAW );

			const interleaved = new BufferGeometry();
			interleaved.setAttribute( 'position', new InterleavedBufferAttribute( new InterleavedBuffer( new Float32Array( 12 ), 4 ), 3, 0 ) );

			const external = new BufferGeometry();
			external.setAttribute( 'position', new GLBufferAttribute( buffer, context.FLOAT, 3, 4, 3 ) );

			const scene = new Scene();
			scene.add( new Points( interleaved, new PointsMaterial() ), new Points( external, new PointsMaterial() ) );

			const camera = new OrthographicCamera( - 1, 1, 1, - 1, - 1, 1 );

			renderer.render( scene, camera );

			assert.strictEqual( context.getError(), context.NO_ERROR, 'The geometries are rendered.' );

			interleaved.dispose();
			external.dispose();

			assert.strictEqual( context.getError(), context.NO_ERROR, 'The geometries are disposed of.' );

			renderer.dispose();
			renderer.forceContextLoss();

		} );

	} );

} );
