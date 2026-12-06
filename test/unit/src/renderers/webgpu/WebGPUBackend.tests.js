import { mrt, vec4 } from 'three/tsl';
import {
	Color, ConstantAlphaFactor, ConstantColorFactor, CustomBlending, HalfFloatType, NodeMaterial, OneFactor, OneMinusConstantAlphaFactor, QuadMesh,
	RenderTarget, UnsignedByteType, ZeroFactor
} from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// The pixel of a white fragment that is blended into a white target with the blend color ( 0.25, 0.5, 0.75 ) and the blend alpha 0.625.
// WebGL reads the alpha of the blend constant in all components for ConstantAlphaFactor and OneMinusConstantAlphaFactor, and the
// color of the blend constant for ConstantColorFactor and OneMinusConstantColorFactor.
const BLEND_CASES = [
	{
		description: 'ConstantAlphaFactor of the color is the blend alpha', blendSrc: ConstantAlphaFactor, blendDst: ZeroFactor, blendSrcAlpha: OneFactor,
		blendDstAlpha: ZeroFactor, expected: [ 0.625, 0.625, 0.625, 1 ]
	},
	{
		description: 'OneMinusConstantAlphaFactor of the color is one minus the blend alpha', blendSrc: ZeroFactor, blendDst: OneMinusConstantAlphaFactor,
		blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, expected: [ 0.375, 0.375, 0.375, 1 ]
	},
	{
		description: 'ConstantColorFactor of the color is the blend color, ConstantAlphaFactor of the alpha the blend alpha', blendSrc: ConstantColorFactor,
		blendDst: ZeroFactor, blendSrcAlpha: ConstantAlphaFactor, blendDstAlpha: ZeroFactor, expected: [ 0.25, 0.5, 0.75, 0.625 ]
	}
];

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGPU', () => {

		QUnit.module( 'WebGPUBackend', () => {

			QUnit.test( 'render pipelines honor the formats of all color attachments', async ( assert ) => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available.' );
					return;

				}

				// both targets share the format of the first attachment

				const targetA = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				const targetB = new RenderTarget( 1, 1, { count: 2, type: UnsignedByteType, depthBuffer: false } );
				targetB.textures[ 1 ].type = HalfFloatType;

				const material = new NodeMaterial();
				material.fragmentNode = mrt( { output: vec4( 1 ), data: vec4( 0 ) } );

				const quad = new QuadMesh( material );
				const device = renderer.backend.device;

				device.pushErrorScope( 'validation' );

				for ( const target of [ targetA, targetB ] ) {

					target.textures[ 0 ].name = 'output';
					target.textures[ 1 ].name = 'data';

					renderer.setRenderTarget( target );
					quad.render( renderer );

				}

				const error = await device.popErrorScope();

				assert.strictEqual( error, null, 'No validation error.' );

				renderer.setRenderTarget( null );
				targetA.dispose();
				targetB.dispose();
				material.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `custom blending with constant alpha factors reads the blend alpha for the color (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null || ( backend === 'webgpu' && renderer.backend.isWebGPUBackend !== true ) ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const target = new RenderTarget( 1, 1, { type: UnsignedByteType, depthBuffer: false } );
					const clearColor = renderer.getClearColor( new Color() );
					const clearAlpha = renderer.getClearAlpha();

					renderer.setRenderTarget( target );
					renderer.setClearColor( 0xffffff, 1 );

					for ( const { description, blendSrc, blendDst, blendSrcAlpha, blendDstAlpha, expected } of BLEND_CASES ) {

						const material = new NodeMaterial();
						material.fragmentNode = vec4( 1 );
						material.blending = CustomBlending;
						material.blendSrc = blendSrc;
						material.blendDst = blendDst;
						material.blendSrcAlpha = blendSrcAlpha;
						material.blendDstAlpha = blendDstAlpha;
						material.blendColor.setRGB( 0.25, 0.5, 0.75 );
						material.blendAlpha = 0.625;

						new QuadMesh( material ).render( renderer );

						const pixel = await renderer.readRenderTargetPixelsAsync( target, 0, 0, 1, 1 );
						const values = Array.from( pixel, ( value ) => value / 255 );
						const error = Math.max( ...values.map( ( value, index ) => Math.abs( value - expected[ index ] ) ) );

						assert.true( error < 2 / 255, `${ description }: ${ values.map( ( value ) => value.toFixed( 3 ) ).join( ', ' ) }, expected ${ expected.join( ', ' ) }` );

						material.dispose();

					}

					renderer.setClearColor( clearColor, clearAlpha );
					renderer.setRenderTarget( null );
					target.dispose();

				} );

			}

		} );

	} );

} );
