import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { OrthographicCamera } from '../../../../src/cameras/OrthographicCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { Points } from '../../../../src/objects/Points.js';
import { BufferAttribute, Float32BufferAttribute } from '../../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../../src/core/BufferGeometry.js';
import { GLBufferAttribute } from '../../../../src/core/GLBufferAttribute.js';
import { InterleavedBuffer } from '../../../../src/core/InterleavedBuffer.js';
import { InterleavedBufferAttribute } from '../../../../src/core/InterleavedBufferAttribute.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';
import { MeshPhysicalMaterial } from '../../../../src/materials/MeshPhysicalMaterial.js';
import { PointsMaterial } from '../../../../src/materials/PointsMaterial.js';
import { DirectionalLight } from '../../../../src/lights/DirectionalLight.js';
import { FrontSide, BackSide, DoubleSide, ReinhardToneMapping, LinearSRGBColorSpace } from '../../../../src/constants.js';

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

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGLRenderer', () => {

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
