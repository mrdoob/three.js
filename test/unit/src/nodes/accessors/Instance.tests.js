import { assert, describe, test } from 'vitest';

import { InstancedMesh, Matrix4, MeshBasicNodeMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene, StorageInstancedBufferAttribute } from 'three/webgpu';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

describe( 'Nodes', () => {

	describe( 'Accessors', () => {

		describe( 'Instance', () => {

			test( 'renders all instances with a StorageInstancedBufferAttribute as instanceMatrix', async ( context ) => {

				const renderer = await getSharedRenderer( import.meta.env.THREE_GPU_BACKEND, context );

				// one instance per pixel

				const count = 4;
				const mesh = new InstancedMesh( new PlaneGeometry(), new MeshBasicNodeMaterial(), count );
				mesh.instanceMatrix = new StorageInstancedBufferAttribute( new Float32Array( count * 16 ), 16 );
				mesh.frustumCulled = false;

				for ( let i = 0; i < count; i ++ ) mesh.setMatrixAt( i, new Matrix4().makeTranslation( i + 0.5, 0.5, 0 ) );

				const scene = new Scene();
				scene.add( mesh );

				const camera = new OrthographicCamera( 0, count, 1, 0, - 1, 1 );
				const renderTarget = new RenderTarget( count, 1 );

				renderer.setRenderTarget( renderTarget );
				renderer.render( scene, camera );
				renderer.setRenderTarget( null );

				const pixels = await renderer.readRenderTargetPixelsAsync( renderTarget, 0, 0, count, 1 );
				const red = Array.from( { length: count }, ( _, i ) => pixels[ i * 4 ] );

				assert.deepEqual( red, [ 255, 255, 255, 255 ] );

				renderTarget.dispose();
				mesh.geometry.dispose();
				mesh.material.dispose();
				mesh.dispose();

			} );

		} );

	} );

} );
