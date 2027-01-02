import { LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene, StorageTexture } from 'three/webgpu';
import { Fn, instanceIndex, textureStore, uniform, uvec2, vec4 } from 'three/tsl';
import { rawComputeTest } from './gpu-raw-test-utils.js';

rawComputeTest( 'classic materials sample updated storage texture mipmaps', {}, async ( { assert, renderer } ) => {

	const map = new StorageTexture( 8, 8 );
	map.minFilter = LinearMipmapLinearFilter;

	const red = uniform( 0 );
	const fill = Fn( () => {

		textureStore( map, uvec2( instanceIndex.mod( 8 ), instanceIndex.div( 8 ) ), vec4( red, 0, 0, 1 ) );

	} )().compute( 64 );

	const scene = new Scene();
	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0, 2 );
	const mesh = new Mesh( new PlaneGeometry( 2, 2 ), new MeshBasicMaterial( { map } ) );
	scene.add( mesh );

	const target = new RenderTarget( 2, 2 );
	const previous = renderer.getRenderTarget();

	try {

		renderer.setRenderTarget( target );

		for ( const value of [ 0, 1 ] ) {

			red.value = value;
			renderer.compute( fill );
			renderer.render( scene, camera );

			const pixel = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
			assert.strictEqual( pixel[ 0 ], value * 255 );

		}

	} finally {

		renderer.setRenderTarget( previous );
		target.dispose();
		mesh.material.dispose();
		mesh.geometry.dispose();
		map.dispose();
		fill.dispose();

	}

} );
