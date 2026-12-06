import {
	Color, FloatType, Mesh, MeshStandardMaterial, NoBlending, OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PointLight,
	RenderTarget, Scene, ShadowMaterial, SphereGeometry, VSMShadowMap
} from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// VSMShadowMap is not supported for point lights, the shadow node filters the cube shadow map like PCFShadowMap ( ShadowNode: no VSM for point shadows ).
// The picture of a point light must then be the picture of PCFShadowMap, whichever of the two types the renderer is set to.

const SIZE = 64;

class Fixture {

	constructor( renderer ) {

		this.renderer = renderer;
		this.previous = { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type };
		this.disposables = [];
		this.target = new RenderTarget( SIZE, SIZE, { type: FloatType } );

		renderer.shadowMap.enabled = true;

	}

	light() {

		const light = new PointLight( 0xffffff, 100, 0, 2 );
		light.position.set( 2, 4.5, 1.5 );
		light.castShadow = true;
		light.shadow.camera.near = 1;
		light.shadow.camera.far = 20;

		this.disposables.push( light );

		return light;

	}

	mesh( geometry, material ) {

		this.disposables.push( geometry, material );

		return new Mesh( geometry, material );

	}

	// a picture of the scene with the given type of shadow map

	async draw( scene, camera, type ) {

		const { renderer, target } = this;

		renderer.shadowMap.type = type;

		renderer.setRenderTarget( target );
		renderer.setClearColor( new Color( 0x000000 ), 0 );
		renderer.clear();
		renderer.render( scene, camera );
		renderer.setRenderTarget( null );

		return await renderer.readRenderTargetPixelsAsync( target, 0, 0, SIZE, SIZE );

	}

	dispose() {

		const { renderer } = this;

		renderer.setRenderTarget( null );
		renderer.shadowMap.enabled = this.previous.enabled;
		renderer.shadowMap.type = this.previous.type;

		this.target.dispose();

		for ( const object of this.disposables ) object.dispose();

	}

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'PointShadowNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `An object that only receives shadows does not cast one when VSMShadowMap is set (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					try {

						// seen from above: the alpha of a ShadowMaterial ground is the shadow of the sphere above it

						const scene = new Scene();

						const ground = fixture.mesh( new PlaneGeometry( 14, 14 ), new ShadowMaterial( { color: 0x000000, opacity: 1 } ) );
						ground.material.blending = NoBlending;
						ground.material.depthTest = false;
						ground.material.depthWrite = false;
						ground.rotation.x = - Math.PI / 2;
						ground.receiveShadow = true;
						scene.add( ground );

						const sphere = fixture.mesh( new SphereGeometry( 0.6, 32, 24 ), new MeshStandardMaterial() );
						sphere.position.set( 0, 2, 0 );
						sphere.castShadow = true;
						scene.add( sphere );

						// a closed mesh that only receives shadows: it must not cast one

						const receiver = fixture.mesh( new SphereGeometry( 0.6, 32, 24 ), new MeshStandardMaterial() );
						receiver.position.set( - 2, 1.5, - 1.5 );
						receiver.receiveShadow = true;
						scene.add( receiver );

						scene.add( fixture.light() );

						const camera = new OrthographicCamera( - 4, 4, 4, - 4, 0.1, 30 );
						camera.position.set( 0, 12, 0 );
						camera.up.set( 0, 0, - 1 );
						camera.lookAt( 0, 0, 0 );

						const area = ( pixels ) => {

							let count = 0;

							for ( let i = 3; i < pixels.length; i += 4 ) if ( pixels[ i ] > 0.5 ) count ++;

							return count;

						};

						const pcf = area( await fixture.draw( scene, camera, PCFShadowMap ) );
						const vsm = area( await fixture.draw( scene, camera, VSMShadowMap ) );

						assert.ok( pcf > 0.01 * SIZE * SIZE && pcf < 0.1 * SIZE * SIZE, `the shadow of the sphere that casts covers a small part of the picture with PCFShadowMap (${ pcf } of ${ SIZE * SIZE } pixels)` );
						assert.ok( Math.abs( vsm - pcf ) <= 0.05 * pcf, `the picture has the same shadow with VSMShadowMap (${ vsm } pixels, ${ pcf } with PCFShadowMap)` );

					} finally {

						fixture.dispose();

					}

				} );

				QUnit.test( `The shadow pass of a point light renders the back faces when VSMShadowMap is set (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					try {

						// a sphere and a ground that both cast and receive: the front faces in the cube map shadow the lit side of the sphere itself

						const scene = new Scene();
						scene.background = new Color( 0x101010 );

						const sphere = fixture.mesh( new SphereGeometry( 1, 48, 32 ), new MeshStandardMaterial( { color: 0xcc8844 } ) );
						sphere.castShadow = true;
						sphere.receiveShadow = true;
						scene.add( sphere );

						const ground = fixture.mesh( new PlaneGeometry( 8, 8 ), new MeshStandardMaterial( { color: 0x889988 } ) );
						ground.rotation.x = - Math.PI / 2;
						ground.position.y = - 1.05;
						ground.receiveShadow = true;
						scene.add( ground );

						scene.add( fixture.light() );

						const camera = new PerspectiveCamera( 45, 1, 0.1, 50 );
						camera.position.set( 0, 1.8, 3.6 );
						camera.lookAt( 0, - 0.3, 0 );

						const pcf = await fixture.draw( scene, camera, PCFShadowMap );
						const vsm = await fixture.draw( scene, camera, VSMShadowMap );

						let differing = 0;

						for ( let i = 0; i < pcf.length; i += 4 ) {

							const difference = Math.max( Math.abs( pcf[ i ] - vsm[ i ] ), Math.abs( pcf[ i + 1 ] - vsm[ i + 1 ] ), Math.abs( pcf[ i + 2 ] - vsm[ i + 2 ] ) );

							if ( difference > 0.02 ) differing ++;

						}

						assert.ok( differing <= 0.03 * SIZE * SIZE, `at most 3 % of the pixels differ from the picture of PCFShadowMap (${ differing } of ${ SIZE * SIZE })` );

					} finally {

						fixture.dispose();

					}

				} );

			}

		} );

	} );

} );
