import { Scene, Color, CubeCamera, CubeRenderTarget, LinearMipmapLinearFilter, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../../nodes/tsl/gpu-test-utils.js';

// the framebuffers that were created while the tracking is on and are not deleted yet

function trackFramebuffers( gl ) {

	const alive = new Set();
	const create = gl.createFramebuffer;
	const remove = gl.deleteFramebuffer;

	gl.createFramebuffer = function ( ...args ) {

		const framebuffer = create.apply( this, args );

		alive.add( framebuffer );

		return framebuffer;

	};

	gl.deleteFramebuffer = function ( framebuffer, ...rest ) {

		alive.delete( framebuffer );

		return remove.call( this, framebuffer, ...rest );

	};

	return {

		alive,
		restore: () => {

			gl.createFramebuffer = create;
			gl.deleteFramebuffer = remove;

		}

	};

}

// every face of a cube render target has a framebuffer of its own, and so has every mip level that is drawn into

const variants = {

	'with a depth buffer': { options: { depthBuffer: true }, levels: [ 0 ] },
	'without a depth buffer': { options: { depthBuffer: false }, levels: [ 0 ] },
	'with two mip levels drawn into': { options: { depthBuffer: true, generateMipmaps: true, minFilter: LinearMipmapLinearFilter }, levels: [ 0, 1 ] }

};

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL Fallback', () => {

		QUnit.module( 'WebGLTextureUtils', () => {

			for ( const [ name, { options, levels } ] of Object.entries( variants ) ) {

				QUnit.test( `Disposing a cube render target ${ name } deletes its framebuffers (webgl)`, async ( assert ) => {

					const renderer = await getSharedRenderer( 'webgl' );

					if ( renderer === null ) {

						assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
						return;

					}

					const scene = new Scene();
					const target = new CubeRenderTarget( 16, { type: UnsignedByteType, ...options } );
					const camera = new CubeCamera( 0.1, 50, target );
					const tracking = trackFramebuffers( renderer.backend.gl );

					scene.background = new Color( 0x884422 );

					const draw = () => {

						for ( const level of levels ) {

							camera.activeMipmapLevel = level;
							camera.update( renderer, scene );

						}

					};

					try {

						draw();

						assert.strictEqual( tracking.alive.size, 6 * levels.length, 'Drawing into the cube render target created a framebuffer for every face and mip level' );

						target.dispose();

						// not strictEqual( size, 0 ): a failure would not tell how many of them stay

						assert.ok( tracking.alive.size === 0, `dispose() deleted the framebuffers of the cube render target (${ tracking.alive.size } left)` );

						// the render target is allocated again when it is drawn into again

						draw();

						assert.strictEqual( tracking.alive.size, 6 * levels.length, 'Drawing into the disposed cube render target creates the framebuffers again' );

					} finally {

						tracking.restore();
						target.dispose();

					}

				} );

			}

			QUnit.test( 'Resizing a cube render target deletes the framebuffers of the old size (webgl)', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgl' );

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const target = new CubeRenderTarget( 16, { type: UnsignedByteType } );
				const camera = new CubeCamera( 0.1, 50, target );
				const tracking = trackFramebuffers( renderer.backend.gl );

				scene.background = new Color( 0x884422 );

				try {

					camera.update( renderer, scene );

					assert.strictEqual( tracking.alive.size, 6, 'Drawing into the cube render target created a framebuffer for every face' );

					for ( const size of [ 32, 64, 16 ] ) {

						target.setSize( size, size );
						camera.update( renderer, scene );

						assert.ok( tracking.alive.size === 6, `after the change to ${ size } x ${ size } the cube render target owns ${ tracking.alive.size } framebuffers, not more than one for every face` );

					}

				} finally {

					tracking.restore();
					target.dispose();

				}

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `A cube render target is drawn again after dispose() and setSize() (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const target = new CubeRenderTarget( 16, { type: UnsignedByteType } );
					const camera = new CubeCamera( 0.1, 50, target );

					scene.background = new Color( 0x884422 );

					// the first and the last face of the cube map

					const draw = async () => {

						camera.update( renderer, scene );

						const pixels = [];

						for ( const face of [ 0, 5 ] ) pixels.push( Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1, 0, face ) ) );

						return pixels;

					};

					try {

						const reference = await draw();

						assert.deepEqual( reference[ 0 ], reference[ 1 ], 'All faces show the background' );
						assert.notDeepEqual( reference[ 0 ], [ 0, 0, 0, 0 ], 'The background is drawn' );

						target.dispose();

						assert.deepEqual( await draw(), reference, 'The picture after dispose() is the same' );

						target.setSize( 32, 32 );

						assert.deepEqual( await draw(), reference, 'The picture after setSize() is the same' );

					} finally {

						target.dispose();

					}

				} );

			}

		} );

	} );

} );
