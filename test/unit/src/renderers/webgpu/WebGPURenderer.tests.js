import { positionLocal, sin, vec3 } from 'three/tsl';
import {
	BoxGeometry,
	DirectionalLight,
	DoubleSide,
	Mesh,
	MeshBasicNodeMaterial,
	MeshStandardNodeMaterial,
	PerspectiveCamera,
	PlaneGeometry,
	PointLight,
	RenderTarget,
	Scene,
	SphereGeometry,
	VSMShadowMap,
	WebGPURenderer
} from 'three/webgpu';

async function createWebGPURenderer() {

	if ( typeof navigator === 'undefined' || ! navigator.gpu ) return null;

	const renderer = new WebGPURenderer();
	renderer.setSize( 64, 64 );

	try {

		await renderer.init();

	} catch {

		return null;

	}

	if ( renderer.backend.isWebGPUBackend !== true ) {

		renderer.dispose();
		return null;

	}

	return renderer;

}

function spyDevicePipelines( device ) {

	const created = [];
	const origSync = device.createRenderPipeline.bind( device );
	const origAsync = device.createRenderPipelineAsync.bind( device );

	device.createRenderPipeline = function ( descriptor ) {

		created.push( { mode: 'sync', label: descriptor.label || '' } );
		return origSync( descriptor );

	};

	device.createRenderPipelineAsync = function ( descriptor ) {

		created.push( { mode: 'async', label: descriptor.label || '' } );
		return origAsync( descriptor );

	};

	return {
		created,
		restore() {

			device.createRenderPipeline = origSync;
			device.createRenderPipelineAsync = origAsync;

		}
	};

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPURenderer', () => {

			QUnit.test( 'compileAsync() compiles shadow pass pipelines without rendering shadow maps', async ( assert ) => {

				const renderer = await createWebGPURenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				renderer.shadowMap.enabled = true;

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
				camera.position.set( 0, 4, 8 );
				camera.lookAt( 0, 0, 0 );

				const light = new DirectionalLight( 0xffffff, 3 );
				light.position.set( 3, 6, 2 );
				light.castShadow = true;
				light.shadow.autoUpdate = false;
				light.shadow.needsUpdate = true;
				scene.add( light );

				const ground = new Mesh( new PlaneGeometry( 10, 10 ), new MeshStandardNodeMaterial() );
				ground.rotation.x = - Math.PI / 2;
				ground.receiveShadow = true;
				scene.add( ground );

				const box = new Mesh( new BoxGeometry(), new MeshStandardNodeMaterial() );
				box.position.set( - 1.5, 1, 0 );
				box.castShadow = true;
				scene.add( box );

				const dressedMat = new MeshStandardNodeMaterial( { alphaTest: 0.5, side: DoubleSide } );
				dressedMat.positionNode = positionLocal.add( vec3( 0, sin( positionLocal.x ), 0 ) );
				const dressedBox = new Mesh( new BoxGeometry(), dressedMat );
				dressedBox.position.set( 1.5, 1, 0 );
				dressedBox.castShadow = true;
				scene.add( dressedBox );

				const target = new RenderTarget( 64, 64 );
				renderer.setRenderTarget( target );

				const device = renderer.backend.device;
				const spy = spyDevicePipelines( device );

				let renderCallsDuringCompile = 0;
				const origRender = renderer.render.bind( renderer );
				renderer.render = function ( ...args ) {

					renderCallsDuringCompile ++;
					return origRender( ...args );

				};

				try {

					device.pushErrorScope( 'validation' );

					await renderer.compileAsync( scene, camera );
					const afterCompile = spy.created.splice( 0 );

					assert.strictEqual( renderCallsDuringCompile, 0, 'compileAsync() does not invoke renderer.render().' );
					assert.strictEqual( light.shadow.needsUpdate, true, 'shadow.needsUpdate remains true after compileAsync().' );
					assert.ok( afterCompile.filter( p => p.mode === 'async' && p.label.includes( 'ShadowMaterial' ) ).length >= 2, 'Shadow pipelines are compiled asynchronously.' );

					renderer.render = origRender;
					renderer.render( scene, camera );
					const firstRender = spy.created.splice( 0 );

					assert.strictEqual( firstRender.filter( p => p.mode === 'sync' && p.label.includes( 'ShadowMaterial' ) ).length, 0, 'No synchronous shadow pipeline creation on first render.' );
					assert.strictEqual( light.shadow.needsUpdate, false, 'Shadow map updates on first render.' );

					const validationError = await device.popErrorScope();
					assert.strictEqual( validationError, null, 'No WebGPU validation error.' );

				} finally {

					renderer.render = origRender;
					spy.restore();
					renderer.setRenderTarget( null );
					target.dispose();
					ground.geometry.dispose();
					ground.material.dispose();
					box.geometry.dispose();
					box.material.dispose();
					dressedBox.geometry.dispose();
					dressedMat.dispose();
					renderer.dispose();

				}

			} );

			QUnit.test( 'compileAsync() compiles VSM shadow and blur pass pipelines', async ( assert ) => {

				const renderer = await createWebGPURenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				renderer.shadowMap.enabled = true;
				renderer.shadowMap.type = VSMShadowMap;

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
				camera.position.set( 0, 4, 8 );
				camera.lookAt( 0, 0, 0 );

				const light = new DirectionalLight( 0xffffff, 3 );
				light.position.set( 3, 6, 2 );
				light.castShadow = true;
				scene.add( light );

				const ground = new Mesh( new PlaneGeometry( 10, 10 ), new MeshStandardNodeMaterial() );
				ground.rotation.x = - Math.PI / 2;
				ground.receiveShadow = true;
				scene.add( ground );

				const box = new Mesh( new BoxGeometry(), new MeshStandardNodeMaterial() );
				box.position.y = 1;
				box.castShadow = true;
				scene.add( box );

				const target = new RenderTarget( 64, 64 );
				renderer.setRenderTarget( target );

				const device = renderer.backend.device;
				const spy = spyDevicePipelines( device );

				try {

					device.pushErrorScope( 'validation' );

					await renderer.compileAsync( scene, camera );
					const afterCompile = spy.created.splice( 0 );

					assert.ok( afterCompile.some( p => p.mode === 'async' && p.label.includes( 'ShadowMaterial' ) ), 'VSM shadow pass compiled asynchronously.' );
					assert.ok( afterCompile.some( p => p.mode === 'async' && p.label.includes( 'VSMVertical' ) ), 'VSM vertical pass compiled asynchronously.' );
					assert.ok( afterCompile.some( p => p.mode === 'async' && p.label.includes( 'VSMHorizontal' ) ), 'VSM horizontal pass compiled asynchronously.' );

					renderer.render( scene, camera );
					const firstRender = spy.created.splice( 0 );

					assert.strictEqual( firstRender.filter( p => p.mode === 'sync' && ( p.label.includes( 'ShadowMaterial' ) || p.label.includes( 'VSM' ) ) ).length, 0, 'No synchronous shadow or VSM pipeline creation on first render.' );

					const validationError = await device.popErrorScope();
					assert.strictEqual( validationError, null, 'No WebGPU validation error.' );

				} finally {

					spy.restore();
					renderer.setRenderTarget( null );
					target.dispose();
					ground.geometry.dispose();
					ground.material.dispose();
					box.geometry.dispose();
					box.material.dispose();
					renderer.dispose();

				}

			} );

			QUnit.test( 'compileAsync() compiles PointLight cube shadow pipelines', async ( assert ) => {

				const renderer = await createWebGPURenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				renderer.shadowMap.enabled = true;

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
				camera.position.set( 0, 4, 8 );
				camera.lookAt( 0, 0, 0 );

				const light = new PointLight( 0xffffff, 20, 20 );
				light.position.set( 0, 3, 0 );
				light.castShadow = true;
				scene.add( light );

				const ground = new Mesh( new PlaneGeometry( 10, 10 ), new MeshStandardNodeMaterial() );
				ground.rotation.x = - Math.PI / 2;
				ground.receiveShadow = true;
				scene.add( ground );

				const box1 = new Mesh( new BoxGeometry(), new MeshStandardNodeMaterial() );
				box1.position.set( 2, 1, 0 );
				box1.castShadow = true;
				scene.add( box1 );

				const box2 = new Mesh( new SphereGeometry( 0.6 ), new MeshStandardNodeMaterial( { alphaTest: 0.4 } ) );
				box2.position.set( - 2, 1, - 2 );
				box2.castShadow = true;
				scene.add( box2 );

				const target = new RenderTarget( 64, 64 );
				renderer.setRenderTarget( target );

				const device = renderer.backend.device;
				const spy = spyDevicePipelines( device );

				try {

					device.pushErrorScope( 'validation' );

					await renderer.compileAsync( scene, camera );
					const afterCompile = spy.created.splice( 0 );

					assert.ok( afterCompile.filter( p => p.mode === 'async' && p.label.includes( 'ShadowMaterial' ) ).length >= 2, 'PointLight shadow pipelines compiled asynchronously across cube faces.' );

					renderer.render( scene, camera );
					const firstRender = spy.created.splice( 0 );

					assert.strictEqual( firstRender.filter( p => p.mode === 'sync' && p.label.includes( 'ShadowMaterial' ) ).length, 0, 'No synchronous PointLight shadow pipeline creation on first render.' );

					const validationError = await device.popErrorScope();
					assert.strictEqual( validationError, null, 'No WebGPU validation error.' );

				} finally {

					spy.restore();
					renderer.setRenderTarget( null );
					target.dispose();
					ground.geometry.dispose();
					ground.material.dispose();
					box1.geometry.dispose();
					box1.material.dispose();
					box2.geometry.dispose();
					box2.material.dispose();
					renderer.dispose();

				}

			} );

			QUnit.test( 'compileAsync() preserves overrideMaterial dressing across deferred items', async ( assert ) => {

				const renderer = await createWebGPURenderer();

				if ( renderer === null ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				const scene = new Scene();
				const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
				camera.position.set( 0, 4, 8 );
				camera.lookAt( 0, 0, 0 );

				const overrideMat = new MeshBasicNodeMaterial( { color: 0x00ff00 } );
				overrideMat.name = 'UserOverrideMat';
				scene.overrideMaterial = overrideMat;

				const mat1 = new MeshStandardNodeMaterial( { alphaTest: 0.5 } );
				mat1.positionNode = positionLocal.add( vec3( 0, sin( positionLocal.x ), 0 ) );
				const mesh1 = new Mesh( new BoxGeometry(), mat1 );
				scene.add( mesh1 );

				const mesh2 = new Mesh( new SphereGeometry( 0.6 ), new MeshStandardNodeMaterial() );
				mesh2.position.x = 2;
				scene.add( mesh2 );

				const target = new RenderTarget( 64, 64 );
				renderer.setRenderTarget( target );

				const device = renderer.backend.device;
				const spy = spyDevicePipelines( device );

				try {

					device.pushErrorScope( 'validation' );

					await renderer.compileAsync( scene, camera );
					const afterCompile = spy.created.splice( 0 );

					assert.strictEqual( afterCompile.filter( p => p.mode === 'async' && p.label.includes( 'UserOverrideMat' ) ).length, 2, 'Both dressed override pipelines compiled asynchronously.' );
					assert.strictEqual( overrideMat.positionNode, null, 'overrideMaterial.positionNode restored cleanly.' );
					assert.strictEqual( overrideMat.alphaTest, 0, 'overrideMaterial.alphaTest restored cleanly.' );

					renderer.render( scene, camera );
					const firstRender = spy.created.splice( 0 );

					assert.strictEqual( firstRender.filter( p => p.mode === 'sync' && p.label.includes( 'UserOverrideMat' ) ).length, 0, 'No synchronous overrideMaterial pipeline creation on first render.' );

					const validationError = await device.popErrorScope();
					assert.strictEqual( validationError, null, 'No WebGPU validation error.' );

				} finally {

					spy.restore();
					renderer.setRenderTarget( null );
					target.dispose();
					overrideMat.dispose();
					mesh1.geometry.dispose();
					mat1.dispose();
					mesh2.geometry.dispose();
					mesh2.material.dispose();
					renderer.dispose();

				}

			} );

		} );

	} );

} );
