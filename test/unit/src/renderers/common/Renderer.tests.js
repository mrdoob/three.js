import { assert, test } from 'vitest';

import { Color, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from '../../../../../src/Three.Core.js';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

test( 'override material transparency can change between draws', async ( context ) => {

	const renderer = await getSharedRenderer( import.meta.env.THREE_GPU_BACKEND, context );
	const previousTarget = renderer.getRenderTarget();
	const target = new RenderTarget( 4, 4 );
	const scene = new Scene();
	scene.background = new Color( 0x000000 );
	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0.1, 10 );
	const geometry = new PlaneGeometry( 2, 2 );
	const opaque = new MeshBasicMaterial( { opacity: 0.5 } );
	const transparent = new MeshBasicMaterial( { transparent: true, opacity: 0.5 } );

	for ( const z of [ - 2, - 3 ] ) {

		const mesh = new Mesh( geometry, opaque );
		mesh.position.z = z;
		scene.add( mesh );

	}

	async function draw( enabled ) {

		scene.overrideMaterialTransparency = enabled;
		renderer.render( scene, camera );
		return ( await renderer.readRenderTargetPixelsAsync( target, 2, 2, 1, 1 ) )[ 0 ];

	}

	try {

		renderer.setRenderTarget( target );
		scene.overrideMaterial = transparent;
		await renderer.compileAsync( scene, camera );
		assert.strictEqual( transparent.transparent, true );
		assert.closeTo( await draw( false ), 128, 1 );
		assert.closeTo( await draw( true ), 192, 1 );

		for ( const mesh of scene.children ) mesh.material = transparent;
		scene.overrideMaterial = opaque;
		assert.closeTo( await draw( false ), 192, 1 );
		assert.strictEqual( await draw( true ), 255 );
		assert.closeTo( await draw( false ), 192, 1 );
		assert.strictEqual( opaque.transparent, false );

	} finally {

		renderer.setRenderTarget( previousTarget );
		geometry.dispose();
		opaque.dispose();
		transparent.dispose();
		target.dispose();

	}

} );
