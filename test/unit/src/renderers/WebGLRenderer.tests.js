import { WebGLRenderer } from '../../../../src/renderers/WebGLRenderer.js';
import { WebGLRenderTarget } from '../../../../src/renderers/WebGLRenderTarget.js';
import { PerspectiveCamera } from '../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../src/geometries/BoxGeometry.js';
import { MeshStandardMaterial } from '../../../../src/materials/MeshStandardMaterial.js';
import { MeshPhysicalMaterial } from '../../../../src/materials/MeshPhysicalMaterial.js';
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

	} );

} );
