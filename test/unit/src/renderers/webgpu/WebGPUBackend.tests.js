import { mrt, vec4 } from 'three/tsl';
import { BundleGroup, Group, HalfFloatType, Mesh, MeshBasicMaterial, NodeMaterial, OrthographicCamera, PlaneGeometry, QuadMesh, RenderTarget, Scene, UnsignedByteType } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

async function getWebGPURenderer( assert ) {

	const renderer = await getSharedRenderer( 'webgpu' );

	if ( renderer !== null && renderer.backend.isWebGPUBackend === true ) return renderer;

	assert.ok( true, 'SKIPPED: WebGPU is not available.' );

	return null;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'bundles match ordinary groups on replay and with toggled opaque and transparent flags', async ( assert ) => {

				const renderer = await getWebGPURenderer( assert );

				if ( renderer === null ) return;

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

				// [ opaque, transparent ] flags per frame. the first frame records the bundles, the others replay them

				const frames = [[ true, false ], [ true, true ], [ false, true ], [ true, true ]];

				renderer.setRenderTarget( target );

				try {

					for ( const [ layout, createContainers ] of Object.entries( layouts ) ) {

						const results = [];

						for ( const Container of [ Group, BundleGroup ] ) {

							const background = new Mesh( geometry, black );
							background.position.z = - 1;
							const middle = new Mesh( geometry, red );
							middle.position.z = 1;
							const front = new Mesh( geometry, green );
							front.position.z = 2;

							const scene = new Scene();
							scene.add( background, middle, ...createContainers( Container, new Mesh( geometry, blue ), front ) );

							await renderer.compileAsync( scene, camera );

							const pixels = [];

							for ( const [ opaque, transparent ] of frames ) {

								renderer.opaque = opaque;
								renderer.transparent = transparent;
								renderer.render( scene, camera );
								pixels.push( Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 ) ) );

							}

							results.push( pixels );

						}

						const [ r, g, b ] = results[ 0 ][ 1 ];

						assert.ok( r > 0 && b > 0 && g > r, `${ layout }: all three layers contribute, with green in front.` );
						assert.deepEqual( results[ 1 ], results[ 0 ], `${ layout }: BundleGroup matches Group.` );

					}

				} finally {

					renderer.opaque = true;
					renderer.transparent = true;
					renderer.setRenderTarget( null );
					target.dispose();
					geometry.dispose();
					black.dispose();
					blue.dispose();
					red.dispose();
					green.dispose();

				}

			} );

			QUnit.test( 'bundles do not split occlusion queries', async ( assert ) => {

				const renderer = await getWebGPURenderer( assert );

				if ( renderer === null ) return;

				const target = new RenderTarget( 2, 2 );
				const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
				camera.position.z = 3;

				const geometry = new PlaneGeometry( 2, 2 );
				const subjectGeometry = new PlaneGeometry( 2, 2 );
				subjectGeometry.addGroup( 0, 3, 0 );
				subjectGeometry.addGroup( 3, 3, 1 );

				const blue = new MeshBasicMaterial( { color: 0x0000ff } );
				const red = new MeshBasicMaterial( { color: 0xff0000, transparent: true, opacity: 0.5, depthWrite: false } );
				const gray = new MeshBasicMaterial( { color: 0x808080 } );

				// the subject's draws are split between the opaque and transparent phases, and the render list allocates
				// a single occlusion query for them. executing the opaque bundle in between must not end that query

				const subject = new Mesh( subjectGeometry, [ blue, red ] );
				subject.occlusionTest = true;

				const bundled = new Mesh( geometry, gray );
				bundled.position.z = - 1;

				const scene = new Scene();
				scene.add( subject, new BundleGroup().add( bundled ) );

				renderer.setRenderTarget( target );

				await renderer.compileAsync( scene, camera );

				// isOccluded() is only valid during render(), and compileAsync() runs onBeforeRender() as well

				let occluded;
				subject.onBeforeRender = () => {

					occluded = renderer.isOccluded( subject );

				};

				const device = renderer.backend.device;
				device.pushErrorScope( 'validation' );

				// query results are read back asynchronously and become visible a few frames later

				for ( let frame = 0; frame < 6; frame ++ ) {

					renderer.render( scene, camera );
					await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
					await new Promise( resolve => requestAnimationFrame( resolve ) );

				}

				const error = await device.popErrorScope();

				assert.strictEqual( error, null, error ? error.message : 'No validation errors.' );
				assert.strictEqual( occluded, false, 'The visible subject is not occluded.' );

				renderer.setRenderTarget( null );
				target.dispose();
				geometry.dispose();
				subjectGeometry.dispose();
				blue.dispose();
				red.dispose();
				gray.dispose();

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
