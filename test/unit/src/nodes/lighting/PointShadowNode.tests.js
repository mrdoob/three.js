import {
	BoxGeometry, Mesh, PerspectiveCamera, PlaneGeometry, PointLight, RenderTarget, Scene,
	LinearSRGBColorSpace, WebGPUCoordinateSystem, BasicShadowMap
} from '../../../../../src/Three.Core.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { vec3 } from 'three/tsl';
import { CubeDepthTexture } from '../../../../../src/textures/CubeDepthTexture.js';
import PointShadowNode from '../../../../../src/nodes/lighting/PointShadowNode.js';
import WGSLNodeBuilder from '../../../../../src/renderers/webgpu/nodes/WGSLNodeBuilder.js';
import { getSharedRenderer } from '../tsl/gpu-test-utils.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'PointShadowNode', () => {

			QUnit.test( 'does not retain NodeBuilder via shadow camera uniform callbacks', ( assert ) => {

				const light = new PointLight( 0xffffff, 50, 30 );
				light.castShadow = true;

				const renderer = {
					backend: { utils: { getTextureSampleData: () => ( { primarySamples: 1 } ) }, isWebGPUBackend: true },
					coordinateSystem: WebGPUCoordinateSystem,
					debug: { diagnostics: { keywords: false } },
					shadowMap: { enabled: true, type: BasicShadowMap, transmitted: false },
					logarithmicDepthBuffer: false,
					reversedDepthBuffer: false,
					hasCompatibility: () => true
				};

				const builder = new WGSLNodeBuilder( { geometry: new BoxGeometry() }, renderer );
				builder.setShaderStage( 'fragment' );

				const shadowNode = new PointShadowNode( light );
				const filterFn = shadowNode.getShadowFilterFn( BasicShadowMap );
				const depthTexture = new CubeDepthTexture( 64 );
				const out = shadowNode.setupShadowFilter( builder, {
					filterFn,
					depthTexture,
					shadowCoord: vec3( 1, 2, 3 ),
					shadow: light.shadow
				} );

				builder.flowStagesNode( out );
				builder.buildUpdateNodes();

				const uniformNodes = builder.updateNodes.filter( ( node ) => node.isUniformNode );
				const referenceNodes = builder.updateNodes.filter( ( node ) => node.isNode && node.property !== undefined );

				assert.strictEqual( uniformNodes.length, 0, 'No closure-capturing UniformNodes registered in updateNodes' );
				assert.ok( referenceNodes.some( ( node ) => node.property === 'near' && node.object === light.shadow.camera ), 'near uses ReferenceNode on shadow.camera' );
				assert.ok( referenceNodes.some( ( node ) => node.property === 'far' && node.object === light.shadow.camera ), 'far uses ReferenceNode on shadow.camera' );

				light.shadow.camera.near = 1.25;
				light.shadow.camera.far = 42.5;

				for ( const node of referenceNodes ) {

					node.update();

				}

				const nearRef = referenceNodes.find( ( node ) => node.property === 'near' );
				const farRef = referenceNodes.find( ( node ) => node.property === 'far' );

				assert.strictEqual( nearRef.node.value, 1.25, 'near ReferenceNode tracks shadow.camera.near' );
				assert.strictEqual( farRef.node.value, 42.5, 'far ReferenceNode tracks shadow.camera.far' );

				depthTexture.dispose();
				builder.geometry.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `renders point light shadows and updates shadow camera range (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const previousShadowEnabled = renderer.shadowMap.enabled;
					const previousTarget = renderer.getRenderTarget();

					renderer.shadowMap.enabled = true;

					const scene = new Scene();
					const camera = new PerspectiveCamera( 50, 1, 0.1, 100 );
					camera.position.set( 0, 8, 8 );
					camera.lookAt( 0, 0, 0 );

					const light = new PointLight( 0xffffff, 40, 30, 1 );
					light.position.set( 0, 4, 0 );
					light.castShadow = true;
					light.shadow.bias = - 0.005;
					scene.add( light );

					const groundGeo = new PlaneGeometry( 12, 12 );
					const groundMat = new MeshStandardNodeMaterial( { color: 0xffffff, roughness: 1, metalness: 0 } );
					const ground = new Mesh( groundGeo, groundMat );
					ground.rotation.x = - Math.PI / 2;
					ground.receiveShadow = true;
					scene.add( ground );

					const boxGeo = new BoxGeometry( 1.5, 1.5, 1.5 );
					const boxMat = new MeshStandardNodeMaterial( { color: 0xffffff, roughness: 1, metalness: 0 } );
					const box = new Mesh( boxGeo, boxMat );
					box.position.set( 0, 2, 0 );
					box.castShadow = true;
					scene.add( box );

					const target = new RenderTarget( 64, 64 );
					target.texture.colorSpace = LinearSRGBColorSpace;

					try {

						renderer.setRenderTarget( target );
						renderer.render( scene, camera );

						const shadowed = await renderer.readRenderTargetPixelsAsync( target, 32, 32, 1, 1 );
						const lit = await renderer.readRenderTargetPixelsAsync( target, 10, 32, 1, 1 );

						assert.ok( lit[ 0 ] > shadowed[ 0 ], `Lit region (${ lit[ 0 ] }) is brighter than shadowed center (${ shadowed[ 0 ] })` );

						light.distance = 2;
						renderer.render( scene, camera );

						assert.strictEqual( light.shadow.camera.far, 2, 'Shadow camera far updated from light.distance' );

					} finally {

						renderer.shadowMap.enabled = previousShadowEnabled;
						renderer.setRenderTarget( previousTarget );
						groundMat.dispose();
						boxMat.dispose();
						groundGeo.dispose();
						boxGeo.dispose();
						target.dispose();

					}

				} );

			}

		} );

	} );

} );
