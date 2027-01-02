import { describe, test, expect } from 'vitest';

import { WebGLShadowMap } from '../../../../../src/renderers/webgl/WebGLShadowMap.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { DirectionalLight } from '../../../../../src/lights/DirectionalLight.js';
import { Mesh } from '../../../../../src/objects/Mesh.js';
import { BoxGeometry } from '../../../../../src/geometries/BoxGeometry.js';
import { MeshStandardMaterial } from '../../../../../src/materials/MeshStandardMaterial.js';
import { DataTexture } from '../../../../../src/textures/DataTexture.js';

function renderShadow( material ) {

	const captured = [];
	const renderer = {
		localClippingEnabled: false,
		getRenderTarget: () => null,
		getActiveCubeFace: () => 0,
		getActiveMipmapLevel: () => 0,
		state: {
			setBlending() {},
			setScissorTest() {},
			viewport() {},
			buffers: {
				depth: { getReversed: () => false, setTest() {} },
				color: { setClear() {} }
			}
		},
		setRenderTarget() {},
		clear() {},
		renderBufferDirect( camera, scene, geometry, depthMaterial ) {

			captured.push( depthMaterial );

		},
		properties: { get: () => ( {} ) }
	};
	const objects = { update: object => object.geometry };
	const shadowMap = new WebGLShadowMap( renderer, objects, { maxTextureSize: 8192 } );
	shadowMap.enabled = true;

	const scene = new Scene();
	const light = new DirectionalLight();
	light.castShadow = true;
	light.position.set( 3, 5, 3 );
	scene.add( light );

	const mesh = new Mesh( new BoxGeometry(), material );
	mesh.castShadow = true;
	scene.add( mesh );
	scene.updateMatrixWorld( true );

	shadowMap.render( [ light ], scene, new PerspectiveCamera() );
	return captured[ 0 ];

}

describe( 'Renderers', () => {

	describe( 'WebGL', () => {

		describe( 'WebGLShadowMap', () => {

			test( 'does not leak maps onto the shared depth material when they are not used', () => {

				const texture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
				const material = new MeshStandardMaterial( {
					map: texture,
					alphaMap: texture,
					displacementMap: texture,
					alphaTest: 0,
					displacementScale: 0
				} );

				const depthMaterial = renderShadow( material );

				expect( depthMaterial.map ).toBeNull();
				expect( depthMaterial.alphaMap ).toBeNull();
				expect( depthMaterial.displacementMap ).toBeNull();

			} );

			test( 'keeps the map on the depth material for alpha-tested materials', () => {

				const texture = new DataTexture( new Uint8Array( [ 255, 255, 255, 255 ] ), 1, 1 );
				const material = new MeshStandardMaterial( { map: texture, alphaTest: 0.5 } );

				const depthMaterial = renderShadow( material );

				expect( depthMaterial.map ).toBe( texture );
				expect( depthMaterial.alphaTest ).toBe( 0.5 );

			} );

		} );

	} );

} );
