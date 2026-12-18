import { WebGLPrograms } from '../../../../../src/renderers/webgl/WebGLPrograms.js';
import * as THREE from '../../../../../src/Three.js';

function createFixture() {

	const renderer = {
		getRenderTarget: () => null,
		state: { buffers: { depth: { getReversed: () => false } } },
		shadowMap: { enabled: true, type: THREE.PCFShadowMap },
		outputColorSpace: THREE.SRGBColorSpace,
		toneMapping: THREE.NoToneMapping
	};
	const programs = new WebGLPrograms(
		renderer, { get: () => null }, { has: () => false },
		{ precision: 'highp' }, {}, { numPlanes: 0, numIntersection: 0 }
	);
	const lights = {};
	for ( const name of [ 'sun', 'directional', 'point', 'spot', 'spotLightMap', 'rectArea', 'hemi', 'sunShadowMap', 'directionalShadowMap', 'pointShadowMap', 'spotShadowMap' ] ) {

		lights[ name ] = [];

	}

	lights.numSpotLightShadowsWithMaps = 0;
	const scene = new THREE.Scene();
	const object = new THREE.Mesh( new THREE.BufferGeometry() );
	const parameters = material => programs.getParameters( material, lights, lights.directionalShadowMap, scene, object, [ { texture: {} } ] );
	return { renderer, programs, lights, scene, parameters };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLPrograms', () => {

			QUnit.test( 'unlit materials ignore scene lights and shadows', assert => {

				for ( const type of [ 'MeshBasicMaterial', 'LineBasicMaterial', 'MeshDepthMaterial', 'MeshDistanceMaterial', 'MeshNormalMaterial', 'MeshMatcapMaterial', 'LineDashedMaterial', 'PointsMaterial', 'SpriteMaterial' ] ) {

					const { renderer, programs, lights, parameters } = createFixture();
					const material = new THREE[ type ]();
					const before = parameters( material );
					for ( const name in lights ) {

						if ( Array.isArray( lights[ name ] ) ) lights[ name ].push( {} );

					}

					lights.numSpotLightShadowsWithMaps = 1;
					renderer.shadowMap.type = THREE.BasicShadowMap;
					const after = parameters( material );
					assert.strictEqual( programs.getProgramCacheKey( before ), programs.getProgramCacheKey( after ), type );
					for ( const name in after ) {

						if ( name.startsWith( 'num' ) && ( name.includes( 'Light' ) || name.includes( 'Shadows' ) ) ) assert.strictEqual( after[ name ], 0, type + ': ' + name );

					}

					assert.false( after.shadowMapEnabled, type + ': shadows disabled' );

				}

			} );

			QUnit.test( 'lit and custom materials retain light parameters', assert => {

				for ( const type of [ 'MeshLambertMaterial', 'MeshPhongMaterial', 'MeshToonMaterial', 'MeshStandardMaterial', 'MeshPhysicalMaterial', 'ShadowMaterial', 'ShaderMaterial', 'RawShaderMaterial' ] ) {

					const { programs, lights, parameters } = createFixture();
					const material = new THREE[ type ]();
					const before = parameters( material );
					lights.point.push( {} );
					const after = parameters( material );
					assert.strictEqual( after.numPointLights, 1, type );
					if ( ! material.isRawShaderMaterial ) assert.notEqual( programs.getProgramCacheKey( before ), programs.getProgramCacheKey( after ), type + ': distinct key' );

				}

			} );

			QUnit.test( 'custom compilation hooks retain light parameters', assert => {

				const { programs, lights, parameters } = createFixture();
				const material = new THREE.MeshBasicMaterial();
				material.onBeforeCompile = () => {};

				const before = parameters( material );
				lights.point.push( {} );
				const after = parameters( material );
				assert.strictEqual( after.numPointLights, 1 );
				assert.notEqual( programs.getProgramCacheKey( before ), programs.getProgramCacheKey( after ) );

			} );

			QUnit.test( 'fog only affects materials that use it', assert => {

				for ( const type of [ 'MeshDepthMaterial', 'MeshDistanceMaterial', 'MeshNormalMaterial', 'MeshBasicMaterial', 'MeshMatcapMaterial', 'LineDashedMaterial', 'PointsMaterial', 'SpriteMaterial' ] ) {

					const { programs, scene, parameters } = createFixture();
					const material = new THREE[ type ]();
					const before = programs.getProgramCacheKey( parameters( material ) );
					scene.fog = new THREE.FogExp2();
					const after = programs.getProgramCacheKey( parameters( material ) );
					assert.strictEqual( before === after, material.fog !== true, type );

				}

			} );

		} );

	} );

} );
