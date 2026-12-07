import { WebGLRenderer } from '../../../../../src/renderers/WebGLRenderer.js';
import { OrthographicCamera } from '../../../../../src/cameras/OrthographicCamera.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { PlaneGeometry } from '../../../../../src/geometries/PlaneGeometry.js';
import { MeshStandardMaterial } from '../../../../../src/materials/MeshStandardMaterial.js';
import { AmbientLight } from '../../../../../src/lights/AmbientLight.js';
import { DirectionalLight } from '../../../../../src/lights/DirectionalLight.js';
import { PointLight } from '../../../../../src/lights/PointLight.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { Plane } from '../../../../../src/math/Plane.js';
import { Vector3 } from '../../../../../src/math/Vector3.js';

// Creates a lit ground below a shadow caster that does not draw itself. The shadow pass renders the caster
// with the depth or distance materials of the renderer, the fixture collects them. Returns null if WebGL2
// is not available.

function createFixture( light, casterMaterial ) {

	const canvas = document.createElement( 'canvas' );
	const context = canvas.getContext( 'webgl2' );

	if ( context === null ) return null;

	const renderer = new WebGLRenderer( { canvas, context } );
	renderer.setPixelRatio( 1 );
	renderer.setSize( 8, 8, false );
	renderer.shadowMap.enabled = true;

	const scene = new Scene();

	const ground = new Mesh( new PlaneGeometry( 4, 4 ), new MeshStandardMaterial( { roughness: 1 } ) );
	ground.rotation.x = - Math.PI / 2;
	ground.receiveShadow = true;
	scene.add( ground );

	const caster = new Mesh( new BoxGeometry( 1, 0.2, 1 ), casterMaterial );
	caster.position.y = 2;
	caster.castShadow = true;
	scene.add( caster );

	light.position.set( 1, 6, 0.5 );
	light.castShadow = true;
	light.shadow.mapSize.set( 16, 16 );
	scene.add( light );
	scene.add( new AmbientLight( 0xffffff, 0.1 ) );

	const camera = new OrthographicCamera( - 2, 2, 2, - 2, 0.1, 20 );
	camera.position.y = 10;
	camera.up.set( 0, 0, - 1 );
	camera.lookAt( 0, 0, 0 );

	const shadowMaterials = new Set();
	caster.onBeforeShadow = ( renderer, object, camera, shadowCamera, geometry, depthMaterial ) => shadowMaterials.add( depthMaterial );

	const pixels = new Uint8Array( 8 * 8 * 4 );

	function render() {

		renderer.render( scene, camera );
		context.readPixels( 0, 0, 8, 8, context.RGBA, context.UNSIGNED_BYTE, pixels );

		return Array.from( pixels );

	}

	return { renderer, caster, light, shadowMaterials, render };

}

function difference( a, b ) {

	return a.reduce( ( sum, value, i ) => sum + Math.abs( value - b[ i ] ), 0 );

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLShadowMap', () => {

			// The depth and distance materials of the shadow pass are set up for every caster and stay
			// with the renderer. They must not keep the light, and with it the scene, or the textures of the last
			// caster alive until the next shadow pass.

			const casters = [

				{
					name: 'a caster with textures and clipping planes',
					material: ( map ) => new MeshStandardMaterial( {
						map, alphaMap: map, displacementMap: map, displacementScale: 0,
						clippingPlanes: [ new Plane( new Vector3( 0, 1, 0 ), 100 ) ],
						colorWrite: false, depthWrite: false
					} )
				},
				{
					name: 'an alpha tested caster, which gets its own depth material',
					material: ( map ) => new MeshStandardMaterial( { map, alphaTest: 0.5, colorWrite: false, depthWrite: false } )
				}

			];

			const lights = [

				{ name: 'DirectionalLight', create: () => new DirectionalLight( 0xffffff, 3 ) },
				{ name: 'PointLight', create: () => new PointLight( 0xffffff, 200 ) }

			];

			function createMap() {

				const map = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
				map.needsUpdate = true;

				return map;

			}

			for ( const lightCase of lights ) {

				for ( const casterCase of casters ) {

					QUnit.test( `the shadow materials do not keep the light or the textures of ${ casterCase.name } (${ lightCase.name })`, ( assert ) => {

						const fixture = createFixture( lightCase.create(), casterCase.material( createMap() ) );

						if ( fixture === null ) {

							assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
							return;

						}

						const { renderer, light, shadowMaterials, render } = fixture;

						render();

						assert.ok( shadowMaterials.size > 0, 'The caster has been rendered into the shadow map.' );

						for ( const material of shadowMaterials ) {

							const uniforms = renderer.properties.get( material ).uniforms;

							assert.notOk( material.map, `${ material.type }.map is released.` );
							assert.notOk( material.alphaMap, `${ material.type }.alphaMap is released.` );
							assert.notOk( material.displacementMap, `${ material.type }.displacementMap is released.` );
							assert.notOk( material.clippingPlanes, `${ material.type }.clippingPlanes is released.` );

							assert.notOk( uniforms.map.value, `The map uniform of ${ material.type } is released.` );
							assert.notOk( uniforms.alphaMap.value, `The alphaMap uniform of ${ material.type } is released.` );
							assert.notOk( uniforms.displacementMap.value, `The displacementMap uniform of ${ material.type } is released.` );

							assert.notStrictEqual( renderer.properties.get( material ).light, light, `${ material.type } does not keep the light.` );

						}

						renderer.dispose();
						renderer.forceContextLoss();

					} );

				}

			}

			QUnit.test( 'the shadow is the same in every frame', ( assert ) => {

				for ( const lightCase of lights ) {

					for ( const casterCase of casters ) {

						const fixture = createFixture( lightCase.create(), casterCase.material( createMap() ) );

						if ( fixture === null ) {

							assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
							return;

						}

						const { renderer, caster, render } = fixture;

						const first = render();
						const second = render();
						const third = render();

						caster.castShadow = false;

						const unshadowed = render();

						const name = `${ lightCase.name }, ${ casterCase.name }`;

						assert.strictEqual( difference( first, second ), 0, `${ name }: the second frame is the first one.` );
						assert.strictEqual( difference( first, third ), 0, `${ name }: the third frame is the first one.` );
						assert.ok( difference( first, unshadowed ) > 0, `${ name }: the caster casts a shadow.` );

						renderer.dispose();
						renderer.forceContextLoss();

					}

				}

			} );

		} );

	} );

} );
