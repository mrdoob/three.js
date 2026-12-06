import {
	BoxGeometry, Color, DirectionalLight, InspectorBase, Mesh, MeshStandardMaterial, PerspectiveCamera,
	RenderTarget, Scene, StorageBufferAttribute, UnsignedByteType, WebGPURenderer
} from 'three/webgpu';
import { Fn, instanceIndex, storage, uniform } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const nextFrame = () => new Promise( ( resolve ) => requestAnimationFrame( () => resolve() ) );

// the number of bytes in which two pictures differ

const differing = ( a, b ) => {

	let count = 0;

	for ( let i = 0; i < a.length; i ++ ) if ( a[ i ] !== b[ i ] ) count ++;

	return count;

};

const thrower = () => {

	throw new Error( 'thrown by onInit' );

};

// the number of dispose listeners on a node ( the listeners of an EventDispatcher are in _listeners )

const disposeListeners = ( node ) => ( node._listeners !== undefined && node._listeners.dispose !== undefined ) ? node._listeners.dispose.length : 0;

// counts the compute calls it is told about

class CountingInspector extends InspectorBase {

	constructor() {

		super();

		this.begun = 0;
		this.finished = 0;

	}

	beginCompute() {

		this.begun ++;

	}

	finishCompute() {

		this.finished ++;

	}

}

// a kernel that writes a value into every element of a storage buffer: the first element shows whether the kernel has run

const createKernel = ( value ) => {

	const attribute = new StorageBufferAttribute( new Float32Array( 4 ), 1 );
	const buffer = storage( attribute, 'float', 4 );

	const node = Fn( () => {

		buffer.element( instanceIndex ).assign( value );

	} )().compute( 4 );

	return { attribute, node };

};

// a kernel whose onInit callback throws: the exception is thrown by the first dispatch, the pipeline is never created

const createFailingKernel = () => {

	const { node } = createKernel( uniform( 0 ) );

	node.onInit( thrower );

	return node;

};

// a scene with a box and a light, drawn to an output render target that can be read back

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

	// the pictures of three positions of the box, each rendered in an animation frame of its own

	async pictures() {

		const pictures = [];

		for ( const x of [ - 1.5, 0, 1.5 ] ) {

			this.box.position.x = x;

			await nextFrame();

			this.renderer.render( this.scene, this.camera );

			const pixels = await this.renderer.readRenderTargetPixelsAsync( this.output, 0, 0, this.size, this.size );

			pictures.push( new Uint8Array( pixels.buffer, pixels.byteOffset, pixels.byteLength ) );

		}

		return pictures;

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

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				// a compute call that has thrown leaves the renderer in the state the tests that follow must not inherit:
				// every test computes with a renderer of its own

				const test = ( name, callback ) => {

					QUnit.test( `${ name } (${ backend })`, async ( assert ) => {

						if ( await getSharedRenderer( backend ) === null ) {

							assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
							return;

						}

						const renderer = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

						await renderer.init();

						try {

							await callback( assert, renderer );

						} finally {

							renderer.dispose();

						}

					} );

				};

				// what a compute call changes while it runs, and has to restore when it is left

				const state = ( renderer ) => {

					const gl = backend === 'webgl' ? renderer.backend.gl : null;

					return {
						renderId: renderer._nodes.nodeFrame.renderId,
						currentCall: renderer.info.currentCall,
						rasterizerDiscard: gl !== null ? gl.isEnabled( gl.RASTERIZER_DISCARD ) : false
					};

				};

				test( 'A compute call that is left by an exception after the first kernel was dispatched restores the state of the renderer', ( assert, renderer ) => {

					const kernel = createKernel( uniform( 1 ) );

					renderer.compute( kernel.node );

					const before = state( renderer );

					assert.true( before.currentCall === null, 'A compute call leaves no call in progress behind' );
					assert.false( before.rasterizerDiscard, 'A compute call leaves the rasterizer as it was' );

					assert.throws( () => renderer.compute( [ kernel.node, createFailingKernel() ] ), /thrown by onInit/, 'The compute call throws' );

					const after = state( renderer );

					assert.strictEqual( after.renderId, before.renderId, 'The render ID of the node frame is the one before the compute call' );
					assert.true( after.currentCall === null, 'No call is in progress, info.currentCall is null' );
					assert.false( after.rasterizerDiscard, 'The rasterizer does not discard the draw calls that follow' );

				} );

				test( 'A compute call that is left by an exception before the first kernel was dispatched restores the state of the renderer', ( assert, renderer ) => {

					const before = state( renderer );

					assert.throws( () => renderer.compute( createFailingKernel() ), /thrown by onInit/, 'The compute call throws' );

					const after = state( renderer );

					assert.strictEqual( after.renderId, before.renderId, 'The render ID of the node frame is the one before the compute call' );
					assert.true( after.currentCall === null, 'No call is in progress, info.currentCall is null' );
					assert.false( after.rasterizerDiscard, 'The rasterizer is as it was' );

				} );

				test( 'Compute calls that have thrown do not leave calls of their own behind', ( assert, renderer ) => {

					const kernel = createKernel( uniform( 1 ) );

					for ( let i = 0; i < 5; i ++ ) {

						assert.throws( () => renderer.compute( [ kernel.node, createFailingKernel() ] ), /thrown by onInit/, `The compute call ${ i + 1 } of 5 throws` );

					}

					assert.true( renderer.info.currentCall === null, 'No call is left on the stack of info' );

					renderer.compute( kernel.node );

					assert.true( renderer.info.currentCall === null, 'The compute call that follows leaves none either' );

				} );

				test( 'The inspector is told that a compute call that has thrown is finished', ( assert, renderer ) => {

					const inspector = new CountingInspector();

					renderer.inspector = inspector;

					assert.throws( () => renderer.compute( [ createKernel( uniform( 1 ) ).node, createFailingKernel() ] ), /thrown by onInit/, 'The compute call throws' );

					assert.strictEqual( inspector.begun, 1, 'The inspector is told that the compute call begins' );
					assert.strictEqual( inspector.finished, 1, 'The inspector is told that the compute call is finished' );

				} );

				test( 'The kernels that have run before the exception have been executed', async ( assert, renderer ) => {

					const value = uniform( 0 );
					const kernel = createKernel( value );

					renderer.compute( kernel.node );

					value.value = 7;

					assert.throws( () => renderer.compute( [ kernel.node, createFailingKernel() ] ), /thrown by onInit/, 'The compute call throws' );

					const array = new Float32Array( await renderer.getArrayBufferAsync( kernel.attribute ) );

					assert.strictEqual( array[ 0 ], 7, 'The kernel that ran before the exception has written its value' );

					// the compute call that follows is not affected

					value.value = 9;

					renderer.compute( kernel.node );

					const next = new Float32Array( await renderer.getArrayBufferAsync( kernel.attribute ) );

					assert.strictEqual( next[ 0 ], 9, 'The compute call that follows runs' );

				} );

				test( 'A compute node whose calls keep throwing has one dispose listener, not one for every call', ( assert, renderer ) => {

					const node = createFailingKernel();

					for ( let i = 0; i < 5; i ++ ) {

						assert.throws( () => renderer.compute( node ), /thrown by onInit/, `The compute call ${ i + 1 } of 5 throws` );

					}

					assert.strictEqual( disposeListeners( node ), 1, 'The node has one dispose listener of the renderer' );

				} );

				test( 'A compute node whose compilations keep failing has one dispose listener, not one for every call', async ( assert, renderer ) => {

					const node = createFailingKernel();

					for ( let i = 0; i < 5; i ++ ) {

						let error = null;

						try {

							await renderer.compileComputeAsync( node );

						} catch ( e ) {

							error = e;

						}

						assert.true( error !== null && /thrown by onInit/.test( error.message ), `The compilation ${ i + 1 } of 5 fails` );

					}

					assert.strictEqual( disposeListeners( node ), 1, 'The node has one dispose listener of the renderer' );

				} );

				test( 'Disposing a compute node releases what the renderer holds for it and the node can be computed again', async ( assert, renderer ) => {

					const value = uniform( 3 );
					const kernel = createKernel( value );

					renderer.compute( kernel.node );

					assert.true( renderer._pipelines.has( kernel.node ), 'The renderer has a pipeline for the node' );
					assert.strictEqual( disposeListeners( kernel.node ), 1, 'The node has one dispose listener of the renderer' );

					kernel.node.dispose();

					assert.false( renderer._pipelines.has( kernel.node ), 'The pipeline of the node is released' );
					assert.strictEqual( disposeListeners( kernel.node ), 0, 'The listener of the renderer is removed' );

					value.value = 5;

					renderer.compute( kernel.node );

					assert.true( renderer._pipelines.has( kernel.node ), 'The renderer creates the pipeline again' );
					assert.strictEqual( disposeListeners( kernel.node ), 1, 'The node has one dispose listener again' );

					const array = new Float32Array( await renderer.getArrayBufferAsync( kernel.attribute ) );

					assert.strictEqual( array[ 0 ], 5, 'The kernel runs' );

				} );

				test( 'Disposing a compute node that two renderers compute releases the pipeline of both', async ( assert, renderer ) => {

					const other = new WebGPURenderer( { antialias: false, forceWebGL: backend === 'webgl' } );

					await other.init();

					try {

						const kernel = createKernel( uniform( 1 ) );

						renderer.compute( kernel.node );
						other.compute( kernel.node );

						assert.strictEqual( disposeListeners( kernel.node ), 2, 'The node has one dispose listener for each renderer' );

						kernel.node.dispose();

						assert.false( renderer._pipelines.has( kernel.node ), 'The first renderer has released the pipeline' );
						assert.false( other._pipelines.has( kernel.node ), 'The second renderer has released the pipeline' );
						assert.strictEqual( disposeListeners( kernel.node ), 0, 'Both listeners are removed' );

					} finally {

						other.dispose();

					}

				} );

				test( 'The output follows the scene after a compute call that has thrown', async ( assert, renderer ) => {

					const fixture = new Fixture( renderer );

					try {

						const kernel = createKernel( uniform( 1 ) );

						renderer.compute( kernel.node );

						const pictures = await fixture.pictures();

						assert.true( differing( pictures[ 0 ], pictures[ 1 ] ) > 0 && differing( pictures[ 1 ], pictures[ 2 ] ) > 0, 'The position of the box is part of the picture' );

						assert.throws( () => renderer.compute( [ kernel.node, createFailingKernel() ] ), /thrown by onInit/, 'The compute call throws' );

						const after = await fixture.pictures();

						for ( let i = 0; i < pictures.length; i ++ ) {

							assert.strictEqual( differing( after[ i ], pictures[ i ] ), 0, `The picture of the box at position ${ i + 1 } of 3 is the same as before the compute call that has thrown` );

						}

					} finally {

						fixture.dispose();

					}

				} );

			}

			QUnit.test( 'A disposed renderer is not kept alive by the compute node of the application (webgl)', async ( assert ) => {

				if ( typeof globalThis.gc !== 'function' ) {

					assert.ok( true, 'SKIPPED: gc() is not exposed, start the browser with --js-flags=--expose-gc.' );
					return;

				}

				// a compute node that the application owns and hands to the renderers it creates

				const { node } = createKernel( uniform( 1 ) );

				// the renderer only exists inside of this function, the test keeps a weak reference to it

				async function computeAndDispose() {

					const renderer = new WebGPURenderer( { antialias: false, forceWebGL: true } );

					try {

						await renderer.init();

					} catch ( error ) {

						return null;

					}

					renderer.compute( node );

					assert.true( disposeListeners( node ) > 0, 'The renderer listens to the disposal of the compute node' );

					const reference = new WeakRef( renderer );

					await renderer.dispose();

					return reference;

				}

				try {

					const reference = await computeAndDispose();

					if ( reference === null ) {

						assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
						return;

					}

					// a weak reference keeps its target alive until the end of the current task

					await nextFrame();
					globalThis.gc();
					await nextFrame();
					globalThis.gc();

					assert.true( reference.deref() === undefined, 'The renderer is garbage collected while the application still holds the compute node.' );

				} finally {

					node.dispose();

				}

			} );

		} );

	} );

} );
