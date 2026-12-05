import {
	BoxGeometry, Color, DirectionalLight, Mesh, MeshBasicNodeMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry,
	RenderTarget, Scene, UnsignedByteType, VSMShadowMap, WebGPURenderer
} from 'three/webgpu';
import { reflector } from 'three/tsl';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

// renders in the same animation frame share the frame ID of the renderer, it advances with the next animation frame

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => resolve() ) );

// the number of bytes in which two pictures differ

const differing = ( a, b ) => {

	let count = 0;

	for ( let i = 0; i < a.length; i ++ ) if ( a[ i ] !== b[ i ] ) count ++;

	return count;

};

class Fixture {

	constructor( renderer, size = 64 ) {

		this.renderer = renderer;

		this.scene = new Scene();
		this.scene.background = new Color( 0x335577 );

		this.light = new DirectionalLight( 0xffffff, 3 );
		this.light.position.set( 3, 5, 2 );
		this.light.castShadow = true;
		this.light.shadow.mapSize.set( 128, 128 );
		this.scene.add( this.light );

		this.ground = new Mesh( new PlaneGeometry( 8, 8 ), new MeshStandardMaterial( { color: 0x88aacc } ) );
		this.ground.rotation.x = - Math.PI / 2;
		this.ground.position.y = - 1;
		this.ground.receiveShadow = true;
		this.scene.add( this.ground );

		this.caster = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
		this.caster.castShadow = true;
		this.scene.add( this.caster );

		this.camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
		this.camera.position.set( 0, 3, 7 );
		this.camera.lookAt( 0, 0, 0 );

		this.size = size;
		this.targets = [];

		this.previous = { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type };

		renderer.shadowMap.enabled = true;

		// the shadow maps are rendered with an override material, the scene itself is drawn without

		this.shadowRenders = 0;
		this.sceneRenders = 0;

		this.countRender = ( _renderer, scene ) => {

			if ( scene.overrideMaterial !== null ) this.shadowRenders ++; else this.sceneRenders ++;

		};

		this.scene.onBeforeRender = this.countRender;

	}

	// draws the scene into a new render target

	draw() {

		const { renderer } = this;

		const target = new RenderTarget( this.size, this.size, { type: UnsignedByteType } );

		this.targets.push( target );

		renderer.setRenderTarget( target );
		renderer.render( this.scene, this.camera );
		renderer.setRenderTarget( null );

		return target;

	}

	async read( target ) {

		const pixels = await this.renderer.readRenderTargetPixelsAsync( target, 0, 0, this.size, this.size );

		return new Uint8Array( pixels.buffer, pixels.byteOffset, pixels.byteLength );

	}

	// the picture of the current state of the scene, rendered in an animation frame of its own

	async reference() {

		await nextFrame();

		return this.read( this.draw() );

	}

	dispose() {

		const { renderer } = this;

		renderer.setRenderTarget( null );

		renderer.shadowMap.enabled = this.previous.enabled;
		renderer.shadowMap.type = this.previous.type;

		for ( const target of this.targets ) target.dispose();

		this.light.dispose();
		this.ground.geometry.dispose();
		this.ground.material.dispose();
		this.caster.geometry.dispose();
		this.caster.material.dispose();

	}

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'ShadowBaseNode', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `The shadow of a moved object is drawn by a second render in the same animation frame (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					try {

						fixture.caster.position.x = 0;
						const before = await fixture.reference();

						fixture.caster.position.x = 2;
						const after = await fixture.reference();

						assert.true( differing( before, after ) > 0, 'The shadow of the box is part of the picture' );

						// no animation frame passes between the two renders

						fixture.caster.position.x = 0;
						await nextFrame();

						const frame = renderer.info.frame;

						const first = fixture.draw();
						fixture.caster.position.x = 2;
						const second = fixture.draw();

						assert.strictEqual( renderer.info.frame, frame, 'Both renders are in the same animation frame' );

						assert.strictEqual( differing( await fixture.read( first ), before ), 0, 'The first render shows the shadow of the box before it was moved' );
						assert.strictEqual( differing( await fixture.read( second ), after ), 0, 'The second render shows the shadow of the box after it was moved' );

					} finally {

						fixture.dispose();

					}

				} );

				QUnit.test( `shadow.needsUpdate renders the shadow map again in the animation frame of an earlier render (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					try {

						fixture.light.shadow.autoUpdate = false;

						fixture.caster.position.x = 0;
						const before = await fixture.reference();

						fixture.caster.position.x = 2;
						fixture.light.shadow.needsUpdate = true;
						const after = await fixture.reference();

						assert.true( differing( before, after ) > 0, 'The shadow of the box is part of the picture' );

						// the shadow map is only rendered when it is asked for, the render that follows in the same animation frame is asked to

						fixture.caster.position.x = 0;
						fixture.light.shadow.needsUpdate = true;
						await nextFrame();

						const frame = renderer.info.frame;
						const renders = fixture.shadowRenders;

						const first = fixture.draw();
						fixture.caster.position.x = 2;
						fixture.light.shadow.needsUpdate = true;
						const second = fixture.draw();

						assert.strictEqual( renderer.info.frame, frame, 'Both renders are in the same animation frame' );
						assert.strictEqual( fixture.shadowRenders - renders, 2, 'The shadow map was rendered by both renders, shadow.needsUpdate asked for it' );

						assert.strictEqual( differing( await fixture.read( first ), before ), 0, 'The first render shows the shadow of the box before it was moved' );
						assert.strictEqual( differing( await fixture.read( second ), after ), 0, 'The second render shows the shadow of the box after it was moved' );

						// without the request the shadow map is left as it is

						const requested = fixture.shadowRenders;

						fixture.draw();

						assert.strictEqual( fixture.shadowRenders, requested, 'The shadow map was not rendered by a render that did not ask for it' );

					} finally {

						fixture.dispose();

					}

				} );

				QUnit.test( `The blur of a VSM shadow follows radius and blurSamples in the animation frame of an earlier render (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					const { shadow } = fixture.light;

					const sharp = () => {

						shadow.radius = 1;
						shadow.blurSamples = 8;

					};

					const soft = () => {

						shadow.radius = 8;
						shadow.blurSamples = 25;

					};

					try {

						renderer.shadowMap.type = VSMShadowMap;

						sharp();
						const sharpPicture = await fixture.reference();

						soft();
						const softPicture = await fixture.reference();

						assert.true( differing( sharpPicture, softPicture ) > 0, 'The blur of the shadow is part of the picture' );

						sharp();
						await nextFrame();

						const frame = renderer.info.frame;

						const first = fixture.draw();
						soft();
						const second = fixture.draw();

						assert.strictEqual( renderer.info.frame, frame, 'Both renders are in the same animation frame' );

						assert.strictEqual( differing( await fixture.read( first ), sharpPicture ), 0, 'The first render shows the sharp shadow' );
						assert.strictEqual( differing( await fixture.read( second ), softPicture ), 0, 'The second render shows the blurred shadow' );

					} finally {

						fixture.dispose();

					}

				} );

				QUnit.test( `The render of a reflector shares the shadow map, a second render in the same animation frame renders it again (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const fixture = new Fixture( renderer );

					// the reflector draws the scene a second time, nested in the render of the camera

					const mirror = reflector();
					mirror.target.rotateX( - Math.PI / 2 );
					mirror.target.position.y = - 1;
					fixture.scene.add( mirror.target );

					const floor = new Mesh( new PlaneGeometry( 8, 8 ), new MeshBasicNodeMaterial() );
					floor.material.colorNode = mirror;
					floor.rotation.x = - Math.PI / 2;
					floor.position.y = - 1.01;
					fixture.scene.add( floor );

					try {

						// the shadow map and the reflector are built by the first render

						fixture.draw();

						await nextFrame();

						let frame = renderer.info.frame;
						let shadowRenders = fixture.shadowRenders;
						let sceneRenders = fixture.sceneRenders;

						fixture.draw();

						assert.strictEqual( renderer.info.frame, frame, 'The render is in an animation frame of its own' );
						assert.strictEqual( fixture.sceneRenders - sceneRenders, 2, 'The scene was drawn by the render and by the reflector nested in it' );
						assert.strictEqual( fixture.shadowRenders - shadowRenders, 1, 'The shadow map was rendered once for the render and the reflector nested in it' );

						await nextFrame();

						frame = renderer.info.frame;
						shadowRenders = fixture.shadowRenders;
						sceneRenders = fixture.sceneRenders;

						fixture.draw();
						fixture.draw();

						assert.strictEqual( renderer.info.frame, frame, 'Both renders are in the same animation frame' );
						assert.strictEqual( fixture.sceneRenders - sceneRenders, 4, 'The scene was drawn by both renders and by the reflector nested in each of them' );
						assert.strictEqual( fixture.shadowRenders - shadowRenders, 2, 'The shadow map was rendered once for every render' );

					} finally {

						mirror.dispose();
						floor.geometry.dispose();
						floor.material.dispose();

						fixture.dispose();

					}

				} );

				QUnit.test( `The shadow map is rendered by every render after a render call that has thrown (${ backend })`, async ( assert ) => {

					if ( await getSharedRenderer( backend ) === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					// a render call that has thrown leaves the renderer in a state that the other tests must not inherit

					const renderer = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

					await renderer.init();

					const fixture = new Fixture( renderer );

					try {

						fixture.draw();

						fixture.scene.onBeforeRender = () => {

							throw new Error( 'thrown by onBeforeRender' );

						};

						await nextFrame();

						assert.throws( () => fixture.draw(), /thrown by onBeforeRender/, 'The render call throws' );

						fixture.scene.onBeforeRender = fixture.countRender;

						for ( let i = 0; i < 3; i ++ ) {

							await nextFrame();

							const renders = fixture.shadowRenders;

							fixture.caster.position.x = i;
							fixture.draw();

							assert.strictEqual( fixture.shadowRenders - renders, 1, `The shadow map is rendered by the render of the animation frame ${ i + 1 } after it` );

						}

					} finally {

						fixture.dispose();
						renderer.dispose();

					}

				} );

			}

		} );

	} );

} );
