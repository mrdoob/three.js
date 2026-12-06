import {
	Color, FloatType, Mesh, MeshBasicMaterial, OrthographicCamera, PlaneGeometry, RenderTarget, Scene
} from '../../../../src/Three.Core.js';
import { getSharedRenderer } from '../nodes/tsl/gpu-test-utils.js';

// The red channel of the center pixel of a full screen white quad drawn on black: 1 if the fragment is drawn, 0 if it is discarded.
async function drawQuad( renderer, options ) {

	const geometry = new PlaneGeometry( 2, 2 );
	const material = new MeshBasicMaterial( { color: 0xffffff, ...options } );

	const scene = new Scene();
	scene.add( new Mesh( geometry, material ) );

	const camera = new OrthographicCamera( - 1, 1, 1, - 1, 0, 2 );
	camera.position.z = 1;

	const target = new RenderTarget( 4, 4, { type: FloatType } );
	const previousTarget = renderer.getRenderTarget();
	const previousColor = renderer.getClearColor( new Color() );
	const previousAlpha = renderer.getClearAlpha();

	try {

		renderer.setClearColor( 0x000000, 1 );
		renderer.setRenderTarget( target );

		await renderer.compileAsync( scene, camera );
		renderer.render( scene, camera );

		const pixel = await renderer.readRenderTargetPixelsAsync( target, 2, 2, 1, 1 );

		return pixel[ 0 ];

	} finally {

		renderer.setRenderTarget( previousTarget );
		renderer.setClearColor( previousColor, previousAlpha );

		target.dispose();
		material.dispose();
		geometry.dispose();

	}

}

// [ description, opacity, alphaTest, drawn ]: Material.alphaTest documents that the material is not rendered
// if the opacity is lower than the value, which is what WebGLRenderer does ( if ( diffuseColor.a < alphaTest ) discard )
const CASES = [
	[ 'opacity above alphaTest', 0.75, 0.5, true ],
	[ 'opacity equal to alphaTest', 0.5, 0.5, true ],
	[ 'opacity below alphaTest', 0.25, 0.5, false ],
	[ 'opacity 1 equal to alphaTest 1', 1, 1, true ]
];

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'NodeMaterial', () => {

		for ( const backend of [ 'webgpu', 'webgl' ] ) {

			QUnit.test( `alphaTest: only fragments with an opacity lower than the value are discarded (${ backend })`, async ( assert ) => {

				const renderer = await getSharedRenderer( backend );

				if ( renderer === null ) {

					assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
					return;

				}

				for ( const [ description, opacity, alphaTest, drawn ] of CASES ) {

					const value = await drawQuad( renderer, { opacity, alphaTest } );

					assert.true( ( value > 0.5 ) === drawn, `${ description }: ${ value > 0.5 ? 'drawn' : 'discarded' }, expected ${ drawn ? 'drawn' : 'discarded' }` );

				}

			} );

		}

	} );

} );
