import {
	LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene,
	Storage3DTexture, StorageArrayTexture, StorageTexture
} from 'three/webgpu';
import { Fn, float, instanceIndex, texture, texture3D, textureStore, uv, uvec2, vec3, vec4 } from 'three/tsl';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

const SIZE = 32;
const FRAMES = 3;

// the levels of a texture on the GPU and the number of times the renderer generated its mipmaps in FRAMES frames: the texture is
// sampled by a plane, drawn into a render target, and a compute shader writes it before every frame if it is a 2D storage texture

const measure = ( renderer, storageTexture, sampled, write = null ) => {

	const material = new MeshBasicNodeMaterial();
	material.colorNode = sampled;

	const scene = new Scene();
	scene.add( new Mesh( new PlaneGeometry( 2, 2 ), material ) );

	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0, 2 );
	camera.position.z = 1;

	const target = new RenderTarget( 4, 4, { depthBuffer: false } );

	const generateMipmaps = renderer.backend.generateMipmaps;
	let generated = 0;

	renderer.backend.generateMipmaps = function ( texture ) {

		if ( texture === storageTexture ) generated ++;

		return generateMipmaps.call( this, texture );

	};

	try {

		for ( let i = 0; i < FRAMES; i ++ ) {

			if ( write !== null ) renderer.compute( write );

			renderer.setRenderTarget( target );
			renderer.render( scene, camera );
			renderer.setRenderTarget( null );

		}

		return { levels: renderer.backend.get( storageTexture ).texture.mipLevelCount, generated };

	} finally {

		renderer.backend.generateMipmaps = generateMipmaps;

		target.dispose();
		material.dispose();
		scene.children[ 0 ].geometry.dispose();
		storageTexture.dispose();

	}

};

const measure2D = ( renderer, configure ) => {

	const storageTexture = new StorageTexture( SIZE, SIZE );
	configure( storageTexture );

	const write = Fn( () => {

		const x = instanceIndex.mod( SIZE );
		const y = instanceIndex.div( SIZE );

		textureStore( storageTexture, uvec2( x, y ), vec4( float( x ).div( SIZE ), float( y ).div( SIZE ), 0.5, 1 ) ).toWriteOnly();

	} )().compute( SIZE * SIZE );

	return measure( renderer, storageTexture, texture( storageTexture ), write );

};

// only the native WebGPU backend has storage textures

const nativeRenderer = async ( assert ) => {

	const renderer = await getSharedRenderer( 'webgpu' );

	if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

		assert.ok( true, 'SKIPPED: the WebGPU backend is not available in this environment.' );
		return null;

	}

	return renderer;

};

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'StorageTexture', () => {

			QUnit.test( 'the storage textures do not generate mipmaps by default', ( assert ) => {

				assert.strictEqual( new StorageTexture().generateMipmaps, false, 'StorageTexture' );
				assert.strictEqual( new Storage3DTexture().generateMipmaps, false, 'Storage3DTexture' );
				assert.strictEqual( new StorageArrayTexture().generateMipmaps, false, 'StorageArrayTexture' );

			} );

			QUnit.test( 'a storage texture has one level and the renderer does not generate mipmaps after the compute shader wrote it', async ( assert ) => {

				const renderer = await nativeRenderer( assert );

				if ( renderer === null ) return;

				const { levels, generated } = measure2D( renderer, () => {} );

				assert.strictEqual( levels, 1, 'the levels of the texture on the GPU' );
				assert.strictEqual( generated, 0, `the mipmaps generated in ${ FRAMES } frames` );

			} );

			QUnit.test( 'generateMipmaps with a mipmap filter allocates the chain, the renderer regenerates it after every dispatch', async ( assert ) => {

				const renderer = await nativeRenderer( assert );

				if ( renderer === null ) return;

				const { levels, generated } = measure2D( renderer, ( storageTexture ) => {

					storageTexture.generateMipmaps = true;
					storageTexture.minFilter = LinearMipmapLinearFilter;

				} );

				assert.strictEqual( levels, Math.log2( SIZE ) + 1, 'the levels of the texture on the GPU' );
				assert.strictEqual( generated, FRAMES, `the mipmaps generated in ${ FRAMES } frames` );

			} );

			QUnit.test( 'the 3D and the array storage textures have one level by default, generateMipmaps allocates the chain', async ( assert ) => {

				const renderer = await nativeRenderer( assert );

				if ( renderer === null ) return;

				for ( const generateMipmaps of [ undefined, false, true ] ) {

					const storage3D = new Storage3DTexture( SIZE, SIZE, SIZE );
					const storageArray = new StorageArrayTexture( SIZE, SIZE, 4 );

					if ( generateMipmaps !== undefined ) storage3D.generateMipmaps = storageArray.generateMipmaps = generateMipmaps;

					const expected = generateMipmaps === true ? Math.log2( SIZE ) + 1 : 1;
					const setting = generateMipmaps === undefined ? 'by default' : `generateMipmaps ${ generateMipmaps }`;

					assert.strictEqual( measure( renderer, storage3D, texture3D( storage3D, null, 0 ).sample( vec3( uv(), 0.5 ) ) ).levels, expected, `Storage3DTexture ${ setting }: the levels of the texture on the GPU` );
					assert.strictEqual( measure( renderer, storageArray, texture( storageArray, uv() ).depth( 0 ) ).levels, expected, `StorageArrayTexture ${ setting }: the levels of the texture on the GPU` );

				}

			} );

		} );

	} );

} );
