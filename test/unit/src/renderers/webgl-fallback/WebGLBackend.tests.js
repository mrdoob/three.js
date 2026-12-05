import { Scene, PerspectiveCamera, Mesh, BoxGeometry, MeshBasicMaterial, RenderTarget, Color, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// the pixels of a 16 x 16 render target that show the background and the box, none of them is on the edge of the box so that the sample count does not change them

function sample( pixels ) {

	return { background: Array.from( pixels.slice( 0, 4 ) ), box: Array.from( pixels.slice( ( 8 * 16 + 8 ) * 4, ( 8 * 16 + 8 ) * 4 + 4 ) ) };

}

// the framebuffers and renderbuffers that were created while the function ran and are not deleted yet

function trackObjects( gl ) {

	const alive = { framebuffers: new Set(), renderbuffers: new Set() };
	const originals = {};

	for ( const [ name, set ] of [[ 'Framebuffer', alive.framebuffers ], [ 'Renderbuffer', alive.renderbuffers ]] ) {

		const create = gl[ 'create' + name ];
		const remove = gl[ 'delete' + name ];

		originals[ name ] = { create, remove };

		gl[ 'create' + name ] = function ( ...args ) {

			const object = create.apply( this, args );

			set.add( object );

			return object;

		};

		gl[ 'delete' + name ] = function ( object, ...rest ) {

			set.delete( object );

			return remove.call( this, object, ...rest );

		};

	}

	alive.restore = () => {

		for ( const name in originals ) {

			gl[ 'create' + name ] = originals[ name ].create;
			gl[ 'delete' + name ] = originals[ name ].remove;

		}

	};

	return alive;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL Fallback', () => {

		QUnit.module( 'WebGLBackend', () => {

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `A render target whose sample count changes in place is still drawn into (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
					const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial( { color: 0xcc6633 } ) );
					const target = new RenderTarget( 16, 16, { type: UnsignedByteType, samples: 0 } );

					camera.position.set( 0, 0, 3 );
					scene.background = new Color( 0x335577 );
					scene.add( box );

					const draw = async () => {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );
						renderer.setRenderTarget( null );

						return sample( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 16, 16 ) );

					};

					try {

						const reference = await draw();

						assert.ok( reference.background[ 3 ] === 255 && reference.box[ 3 ] === 255, 'The first frame is drawn' );
						assert.notDeepEqual( reference.background, reference.box, 'The box is visible in the first frame' );

						for ( const samples of [ 4, 0, 4, 2 ] ) {

							target.samples = samples;

							assert.deepEqual( await draw(), reference, `The frame after the change to ${ samples } samples is the same picture` );
							assert.deepEqual( await draw(), reference, `The frame after that is the same picture (${ samples } samples)` );

						}

					} finally {

						renderer.setRenderTarget( null );
						target.dispose();
						box.geometry.dispose();
						box.material.dispose();

					}

				} );

			}

			QUnit.test( 'Disposing a render target deletes its framebuffers and renderbuffers (webgl)', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgl' );

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: "webgl" backend is not available in this environment.' );
					return;

				}

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 50 );
				const box = new Mesh( new BoxGeometry( 1, 1, 1 ), new MeshBasicMaterial( { color: 0xcc6633 } ) );
				const targets = [];
				const alive = trackObjects( renderer.backend.gl );

				camera.position.set( 0, 0, 3 );
				scene.add( box );

				try {

					// the first frame creates what the renderer keeps for itself, it is not part of what the render targets own

					renderer.render( scene, camera );

					const framebuffers = alive.framebuffers.size;
					const renderbuffers = alive.renderbuffers.size;

					for ( const samples of [ 0, 4 ] ) {

						const target = new RenderTarget( 16, 16, { type: UnsignedByteType, samples, depthBuffer: true } );

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );
						targets.push( target );

					}

					renderer.setRenderTarget( null );

					assert.ok( alive.framebuffers.size > framebuffers, 'Drawing into the render targets created framebuffers' );
					assert.ok( alive.renderbuffers.size > renderbuffers, 'Drawing into the render targets created renderbuffers' );

					for ( const target of targets ) target.dispose();

					// not strictEqual( size, size ): a failure would not tell which of them is the one that stays

					assert.ok( alive.framebuffers.size === framebuffers, `dispose() deleted the framebuffers of the render targets (${ alive.framebuffers.size - framebuffers } left)` );
					assert.ok( alive.renderbuffers.size === renderbuffers, `dispose() deleted the renderbuffers of the render targets (${ alive.renderbuffers.size - renderbuffers } left)` );

				} finally {

					alive.restore();
					renderer.setRenderTarget( null );
					for ( const target of targets ) target.dispose();
					box.geometry.dispose();
					box.material.dispose();

				}

			} );

		} );

	} );

} );
