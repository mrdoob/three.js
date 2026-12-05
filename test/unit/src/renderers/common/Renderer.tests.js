import {
	BoxGeometry, Color, DirectionalLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
	RenderTarget, Scene, UnsignedByteType, WebGPURenderer
} from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => resolve() ) );

// the number of bytes in which two pictures differ

const differing = ( a, b ) => {

	let count = 0;

	for ( let i = 0; i < a.length; i ++ ) if ( a[ i ] !== b[ i ] ) count ++;

	return count;

};

const thrower = () => {

	throw new Error( 'thrown by a callback' );

};

// a scene with a box and a light, drawn to an output render target: the renderer converts the output of the render calls
// in a render pass of its own, like it does for the canvas

class Fixture {

	constructor( renderer, size = 32 ) {

		this.renderer = renderer;
		this.size = size;

		this.output = new RenderTarget( size, size, { type: UnsignedByteType } );
		renderer.setOutputRenderTarget( this.output );

		this.scene = new Scene();
		this.scene.background = new Color( 0x335577 );

		this.light = new DirectionalLight( 0xffffff, 3 );
		this.light.position.set( 3, 5, 2 );
		this.scene.add( this.light );

		this.box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshStandardMaterial( { color: 0xcc6633 } ) );
		this.scene.add( this.box );

		this.camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
		this.camera.position.set( 0, 0, 6 );
		this.camera.lookAt( 0, 0, 0 );

	}

	// a render call in an animation frame of its own

	async render() {

		await nextFrame();

		this.renderer.render( this.scene, this.camera );

	}

	async read() {

		const pixels = await this.renderer.readRenderTargetPixelsAsync( this.output, 0, 0, this.size, this.size );

		return new Uint8Array( pixels.buffer, pixels.byteOffset, pixels.byteLength );

	}

	// the pictures of three positions of the box

	async pictures() {

		const pictures = [];

		for ( const x of [ - 1.5, 0, 1.5 ] ) {

			this.box.position.x = x;

			await this.render();

			pictures.push( await this.read() );

		}

		return pictures;

	}

	// what a render call changes while it runs, and has to restore when it is left

	state() {

		const { renderer } = this;

		return {
			callDepth: renderer._callDepth,
			renderTarget: renderer.getRenderTarget(),
			renderContext: renderer._currentRenderContext,
			renderId: renderer._nodes.nodeFrame.renderId,
			renderCalls: renderer.info.currentCall,
			lightingStack: renderer.lighting._cache.length,
			contexts: Object.keys( renderer._renderContexts._renderContexts ).length
		};

	}

	dispose() {

		this.renderer.setOutputRenderTarget( null );
		this.renderer.setRenderTarget( null );

		this.output.dispose();

		this.light.dispose();
		this.box.geometry.dispose();
		this.box.material.dispose();

	}

}

// where the render call is left by an exception: before the pass, while the objects are drawn, after the output was converted

const exitPoints = {

	'scene.onBeforeRender': { owner: ( fixture ) => fixture.scene, callback: 'onBeforeRender' },
	'object.onBeforeRender': { owner: ( fixture ) => fixture.box, callback: 'onBeforeRender' },
	'scene.onAfterRender': { owner: ( fixture ) => fixture.scene, callback: 'onAfterRender' }

};

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// a render call that has thrown leaves the renderer in the state the tests that follow must not inherit:
				// every test renders with a renderer of its own

				const test = ( name, callback ) => {

					QUnit.test( `${ name } (${ backend })`, async ( assert ) => {

						if ( await getSharedRenderer( backend ) === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const renderer = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

						await renderer.init();

						const fixture = new Fixture( renderer );

						try {

							await callback( assert, fixture, renderer );

						} finally {

							fixture.dispose();
							renderer.dispose();

						}

					} );

				};

				for ( const name of Object.keys( exitPoints ) ) {

					const { owner, callback } = exitPoints[ name ];

					test( `A render call that is left by an exception in ${ name } restores the state of the renderer`, async ( assert, fixture, renderer ) => {

						await fixture.render();

						const before = fixture.state();

						assert.strictEqual( before.callDepth, - 1, 'A render call leaves no call depth behind' );
						assert.true( before.renderCalls === null, 'A render call leaves no render call in progress behind' );

						owner( fixture )[ callback ] = thrower;

						await nextFrame();

						assert.throws( () => renderer.render( fixture.scene, fixture.camera ), /thrown by a callback/, 'The render call throws' );

						owner( fixture )[ callback ] = () => {};

						const after = fixture.state();

						assert.strictEqual( after.callDepth, before.callDepth, 'The call depth is the one before the render call' );
						assert.true( after.renderTarget === before.renderTarget, 'The render target is the one before the render call, not the internal one of the output conversion' );
						assert.true( after.renderContext === before.renderContext, 'The current render context is the one before the render call' );
						assert.strictEqual( after.renderId, before.renderId, 'The render ID of the node frame is the one before the render call' );
						assert.true( after.renderCalls === null, 'No render call is in progress, info.currentCall is null' );
						assert.strictEqual( after.lightingStack, before.lightingStack, 'The lights saved by the render call are restored' );
						assert.strictEqual( after.contexts, before.contexts, 'The render call did not need a render context of another call depth' );

					} );

				}

				test( 'The render call is in progress until the callbacks of the scene have run', async ( assert, fixture, renderer ) => {

					let current = null;

					fixture.scene.onAfterRender = () => {

						current = renderer.info.currentCall;

					};

					await fixture.render();

					assert.true( current !== null, 'info.currentCall is set in scene.onAfterRender' );
					assert.true( renderer.info.currentCall === null, 'No render call is in progress after the render call' );

				} );

				test( 'The output follows the scene after a render call that has thrown', async ( assert, fixture, renderer ) => {

					const pictures = await fixture.pictures();

					assert.true( differing( pictures[ 0 ], pictures[ 1 ] ) > 0 && differing( pictures[ 1 ], pictures[ 2 ] ) > 0, 'The position of the box is part of the picture' );

					fixture.scene.onBeforeRender = thrower;

					await nextFrame();

					assert.throws( () => renderer.render( fixture.scene, fixture.camera ), /thrown by a callback/, 'The render call throws' );

					fixture.scene.onBeforeRender = () => {};

					const after = await fixture.pictures();

					for ( let i = 0; i < pictures.length; i ++ ) {

						assert.strictEqual( differing( after[ i ], pictures[ i ] ), 0, `The picture of the box at position ${ i + 1 } of 3 is the same as before the render call that has thrown` );

					}

				} );

				test( 'Render calls that have thrown do not leave a call depth and render contexts of their own behind', async ( assert, fixture, renderer ) => {

					const pictures = await fixture.pictures();

					const before = fixture.state();

					// the exception is thrown by the box, after the pass was begun and the box was added to it

					fixture.box.onBeforeRender = thrower;

					for ( let i = 0; i < 5; i ++ ) {

						await nextFrame();

						assert.throws( () => renderer.render( fixture.scene, fixture.camera ), /thrown by a callback/, `The render call ${ i + 1 } of 5 throws` );

					}

					fixture.box.onBeforeRender = () => {};

					const after = fixture.state();

					assert.strictEqual( after.callDepth, before.callDepth, 'The call depth is the one before the render calls' );
					assert.strictEqual( after.contexts, before.contexts, 'The number of render contexts is the one before the render calls' );
					assert.strictEqual( after.lightingStack, before.lightingStack, 'No lights are left on the stack of the render calls' );
					assert.true( after.renderCalls === null, 'No render call is in progress, info.currentCall is null' );

					const pictureAfter = await fixture.pictures();

					assert.strictEqual( fixture.state().contexts, before.contexts, 'The render calls that follow do not need render contexts either' );

					for ( let i = 0; i < pictures.length; i ++ ) {

						assert.strictEqual( differing( pictureAfter[ i ], pictures[ i ] ), 0, `The picture at position ${ i + 1 } of 3 is the same as before the render calls that have thrown` );

					}

				} );

				test( 'An exception of a render call inside of another render call leaves the outer render call as it is', async ( assert, fixture, renderer ) => {

					const pictures = await fixture.pictures();

					// the box renders another scene while it is drawn, the render call of the other scene throws and the box catches the exception

					const inner = new Scene();
					inner.onBeforeRender = thrower;

					let caught = 0;

					fixture.box.onBeforeRender = () => {

						try {

							renderer.render( inner, fixture.camera );

						} catch ( error ) {

							caught ++;

						}

					};

					await nextFrame();

					const before = fixture.state();

					fixture.box.position.x = - 1.5;

					renderer.render( fixture.scene, fixture.camera );

					const picture = await fixture.read();

					const after = fixture.state();

					assert.strictEqual( caught, 1, 'The render call of the other scene threw inside the render call of the scene' );
					assert.strictEqual( after.callDepth, before.callDepth, 'The call depth is the one before the render calls' );
					assert.true( after.renderCalls === null, 'No render call is in progress, info.currentCall is null' );
					assert.strictEqual( after.lightingStack, before.lightingStack, 'The lights saved by the render calls are restored' );
					assert.strictEqual( differing( picture, pictures[ 0 ] ), 0, 'The picture of the scene is the same as without the other scene' );

				} );

			}

		} );

	} );

} );
