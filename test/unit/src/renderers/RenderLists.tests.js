import { assert, describe, test } from 'vitest';

import { Camera } from '../../../../src/cameras/Camera.js';
import { DoubleSide } from '../../../../src/constants.js';
import { MeshBasicMaterial } from '../../../../src/materials/MeshBasicMaterial.js';
import { MeshPhysicalMaterial } from '../../../../src/materials/MeshPhysicalMaterial.js';
import { Scene } from '../../../../src/scenes/Scene.js';
import RenderList from '../../../../src/renderers/common/RenderList.js';
import { WebGLRenderLists } from '../../../../src/renderers/webgl/WebGLRenderLists.js';

describe( 'Scene override material sorting', () => {

	const camera = new Camera();
	const lighting = { getNode: () => null };

	test( 'Scene.copy', () => {

		const scene = new Scene();
		assert.strictEqual( scene.overrideMaterialTransparency, false );
		scene.overrideMaterialTransparency = true;
		assert.strictEqual( scene.clone().overrideMaterialTransparency, true );

	} );

	for ( const webgl of [ true, false ] ) {

		test( webgl ? 'WebGLRenderList' : 'RenderList', () => {

			const scene = new Scene();
			const material = new MeshBasicMaterial();
			const excluded = new MeshBasicMaterial( { allowOverride: false } );
			scene.overrideMaterial = new MeshBasicMaterial( { transparent: true } );

			const list = webgl ? new WebGLRenderLists().get( scene, 0 ) : new RenderList( lighting, scene, camera );

			function project() {

				if ( webgl ) list.init();
				else list.begin();

				list.unshift( { id: 1 }, null, material, 0, 0.2, null );
				list.push( { id: 2 }, null, material, 0, 0.8, null, webgl ? camera : null );
				list.unshift( { id: 3 }, null, excluded, 0, 0, null );
				list.sort();

			}

			project();
			assert.strictEqual( list.opaque.length, 3 );

			scene.overrideMaterialTransparency = true;
			project();
			assert.deepEqual( list.transparent.map( item => item.id ), [ 2, 1 ] );
			assert.deepEqual( list.opaque.map( item => item.id ), [ 3 ] );

			scene.overrideMaterial = new MeshPhysicalMaterial( { transmission: 1, side: DoubleSide } );
			project();
			assert.strictEqual( ( webgl ? list.transmissive : list.transparentDoublePass ).length, 2 );

			material.transparent = true;
			scene.overrideMaterial = new MeshBasicMaterial();
			project();
			assert.strictEqual( list.opaque.length, 3 );

			if ( ! webgl ) {

				scene.overrideMaterial.isShadowPassMaterial = true;
				project();
				assert.strictEqual( list.transparent.length, 2 );

			}

			scene.overrideMaterial = null;
			project();
			assert.strictEqual( list.transparent.length, 2 );

		} );

	}

} );
