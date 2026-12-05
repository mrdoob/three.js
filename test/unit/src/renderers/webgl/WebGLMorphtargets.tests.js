import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BufferGeometry } from '../../../../../src/core/BufferGeometry.js';
import { Float32BufferAttribute } from '../../../../../src/core/BufferAttribute.js';
import { MeshBasicMaterial } from '../../../../../src/materials/MeshBasicMaterial.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLMorphtargets', () => {

			QUnit.test( 'changing the number of morph targets does not accumulate dispose listeners', ( assert ) => {

				const canvas = document.createElement( 'canvas' );
				const context = canvas.getContext( 'webgl2' );

				if ( context === null ) {

					assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
					return;

				}

				const renderer = new WebGLRenderer( { canvas, context } );
				renderer.setSize( 4, 4, false );

				const positions = [ 0, 0, 0, 1, 0, 0, 0, 1, 0 ];

				const geometry = new BufferGeometry();
				geometry.setAttribute( 'position', new Float32BufferAttribute( positions, 3 ) );

				const mesh = new Mesh( geometry, new MeshBasicMaterial() );
				const scene = new Scene();
				scene.add( mesh );

				const camera = new PerspectiveCamera();
				camera.position.z = 3;

				// track the dispose listeners that are currently registered at the geometry

				const listeners = new Set();

				const addEventListener = geometry.addEventListener;
				const removeEventListener = geometry.removeEventListener;

				geometry.addEventListener = function ( type, listener ) {

					if ( type === 'dispose' ) listeners.add( listener );
					addEventListener.apply( this, arguments );

				};

				geometry.removeEventListener = function ( type, listener ) {

					if ( type === 'dispose' ) listeners.delete( listener );
					removeEventListener.apply( this, arguments );

				};

				function render( morphTargetCount ) {

					const morphTargets = [];

					for ( let i = 0; i < morphTargetCount; i ++ ) {

						morphTargets.push( new Float32BufferAttribute( positions, 3 ) );

					}

					geometry.morphAttributes.position = morphTargets;
					mesh.updateMorphTargets();

					renderer.render( scene, camera );

				}

				render( 2 );

				const count = listeners.size;

				render( 3 );
				render( 2 );
				render( 4 );

				assert.strictEqual( listeners.size, count, 'The listeners of the replaced morph target textures are removed.' );

				renderer.dispose();
				renderer.forceContextLoss();

			} );

		} );

	} );

} );
