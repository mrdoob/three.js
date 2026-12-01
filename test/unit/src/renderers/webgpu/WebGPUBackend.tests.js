import { mrt, vec4 } from 'three/tsl';
import { BundleGroup, Group, HalfFloatType, Mesh, MeshBasicMaterial, NodeMaterial, OrthographicCamera, PlaneGeometry, QuadMesh, RenderTarget, Scene, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

function nextFrame() {

	return new Promise( resolve => requestAnimationFrame( resolve ) );

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'opaque parts of bundles render before transparent draws on recording and replay', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const target = new RenderTarget( 1, 1 );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 3;

				const geometry = new PlaneGeometry( 2, 2 );
				const black = new MeshBasicMaterial( { color: 0x000000 } );
				const blue = new MeshBasicMaterial( { color: 0x0000ff } );
				const red = new MeshBasicMaterial( { color: 0xff0000, transparent: true, opacity: 0.5, depthWrite: false } );
				const green = new MeshBasicMaterial( { color: 0x00ff00, transparent: true, opacity: 0.5, depthWrite: false } );

				// back to front: ordinary opaque black, grouped opaque blue, ordinary transparent red, grouped transparent green

				const layouts = {
					separate: ( Container, back, front ) => [ new Container().add( front ), new Container().add( back ) ],
					mixed: ( Container, back, front ) => [ new Container().add( back, front ) ]
				};

				renderer.setRenderTarget( target );

				try {

					for ( const [ layout, createContainers ] of Object.entries( layouts ) ) {

						let expected;

						for ( const Container of [ Group, BundleGroup ] ) {

							const scene = new Scene();
							const background = new Mesh( geometry, black );
							background.position.z = - 1;
							const middle = new Mesh( geometry, red );
							middle.position.z = 1;
							const back = new Mesh( geometry, blue );
							const front = new Mesh( geometry, green );
							front.position.z = 2;
							scene.add( background, middle, ...createContainers( Container, back, front ) );

							await renderer.compileAsync( scene, camera );

							for ( let frame = 0; frame < 2; frame ++ ) {

								renderer.render( scene, camera );
								const pixel = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );

								if ( expected === undefined ) {

									expected = Array.from( pixel );
									assert.ok( pixel[ 0 ] > 0 && pixel[ 2 ] > 0 && pixel[ 1 ] > pixel[ 0 ], `${ layout }: all three layers contribute, with green in front.` );

								} else {

									assert.deepEqual( Array.from( pixel ), expected, `${ layout }: ${ Container.name }, frame ${ frame }` );

								}

							}

						}

					}

				} finally {

					renderer.setRenderTarget( null );
					target.dispose();
					geometry.dispose();
					black.dispose();
					blue.dispose();
					red.dispose();
					green.dispose();

				}

			} );

			QUnit.test( 'bundles honor the opaque and transparent flags of the renderer on replay', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const target = new RenderTarget( 1, 1 );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 3;

				const geometry = new PlaneGeometry( 2, 2 );
				const blue = new MeshBasicMaterial( { color: 0x0000ff } );
				const green = new MeshBasicMaterial( { color: 0x00ff00, transparent: true, opacity: 0.5, depthWrite: false } );

				// the flags are toggled without updating the bundle, so the first frame records it and the others replay it

				const states = [ false, true, false ];

				renderer.setRenderTarget( target );

				try {

					for ( const flag of [ 'opaque', 'transparent' ] ) {

						let expected;

						for ( const Container of [ Group, BundleGroup ] ) {

							const back = new Mesh( geometry, blue );
							const front = new Mesh( geometry, green );
							front.position.z = 1;

							const scene = new Scene();
							scene.add( new Container().add( back, front ) );

							await renderer.compileAsync( scene, camera );

							const pixels = [];

							for ( const state of states ) {

								renderer[ flag ] = state;
								renderer.render( scene, camera );
								pixels.push( Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) ) );

							}

							renderer[ flag ] = true;

							if ( expected === undefined ) {

								expected = pixels;
								assert.notDeepEqual( pixels[ 0 ], pixels[ 1 ], `${ flag }: toggling the flag changes the result.` );

							} else {

								assert.deepEqual( pixels, expected, `${ flag }: BundleGroup matches Group.` );

							}

						}

					}

				} finally {

					renderer.opaque = true;
					renderer.transparent = true;
					renderer.setRenderTarget( null );
					target.dispose();
					geometry.dispose();
					blue.dispose();
					green.dispose();

				}

			} );

			QUnit.test( 'bundles do not split occlusion queries', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const target = new RenderTarget( 2, 2 );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 3;

				const blue = new MeshBasicMaterial( { color: 0x0000ff } );
				const red = new MeshBasicMaterial( { color: 0xff0000, transparent: true, opacity: 0.5, depthWrite: false } );
				const green = new MeshBasicMaterial( { color: 0x00ff00, transparent: true, opacity: 0.5, depthWrite: false } );
				const gray = new MeshBasicMaterial( { color: 0x808080 } );

				// the subject's draws are split between the opaque and transparent phases. no ordinary object is drawn
				// in between, so the render list allocates a single occlusion query for them. the opaque part of a
				// bundle is executed between the phases and must not end that query

				const subjectGeometry = new PlaneGeometry( 2, 2 );
				subjectGeometry.addGroup( 0, 3, 0 );
				subjectGeometry.addGroup( 3, 3, 1 );

				const subject = new Mesh( subjectGeometry, [ blue, red ] );
				subject.occlusionTest = true;

				const geometry = new PlaneGeometry( 2, 2 );

				const device = renderer.backend.device;
				let occluded;

				renderer.setRenderTarget( target );

				try {

					for ( const [ content, material ] of [[ 'transparent-only', green ], [ 'opaque', gray ]] ) {

						const bundled = new Mesh( geometry, material );
						bundled.position.z = - 1;

						const scene = new Scene();
						scene.add( subject, new BundleGroup().add( bundled ) );

						// isOccluded() is only valid during a render() call, compileAsync() runs onBeforeRender() as well

						subject.onBeforeRender = () => {};

						occluded = undefined;

						await renderer.compileAsync( scene, camera );

						subject.onBeforeRender = () => {

							occluded = renderer.isOccluded( subject );

						};

						device.pushErrorScope( 'validation' );

						// query results are read back asynchronously and become visible a few frames later

						for ( let frame = 0; frame < 6; frame ++ ) {

							renderer.render( scene, camera );
							await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
							await nextFrame();

						}

						const error = await device.popErrorScope();

						assert.strictEqual( error, null, error ? `${ content } bundle: ${ error.message }` : `${ content } bundle: no validation errors.` );
						assert.strictEqual( occluded, false, `${ content } bundle: the visible subject is not occluded.` );

					}

				} finally {

					renderer.setRenderTarget( null );
					target.dispose();
					subjectGeometry.dispose();
					geometry.dispose();
					blue.dispose();
					red.dispose();
					green.dispose();
					gray.dispose();

				}

			} );

			QUnit.test( 'render pipelines honor the formats of all color attachments', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				// both targets share the format of the first attachment

				const targetA = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				const targetB = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				targetB.textures[ 1 ].type = HalfFloatType;

				const material = new NodeMaterial();
				material.fragmentNode = mrt( { output: vec4( 1 ), data: vec4( 0 ) } );

				const quad = new QuadMesh( material );
				const device = renderer.backend.device;

				device.pushErrorScope( 'validation' );

				for ( const target of [ targetA, targetB ] ) {

					target.textures[ 0 ].name = 'output';
					target.textures[ 1 ].name = 'data';

					renderer.setRenderTarget( target );
					quad.render( renderer );

				}

				const error = await device.popErrorScope();

				assert.strictEqual( error, null, 'No validation error.' );

				renderer.setRenderTarget( null );
				targetA.dispose();
				targetB.dispose();
				material.dispose();

			} );

		} );

	} );

} );
