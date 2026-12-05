import { WebGLRenderTarget, WebGLRenderer } from 'three';
import { GPUComputationRenderer } from '../../../../examples/jsm/misc/GPUComputationRenderer.js';

// The parts of a renderer that the GPUComputationRenderer uses, recording the materials it draws with.

function createRendererMock() {

	const materials = new Set();

	return {

		materials,
		capabilities: { maxVertexTextures: 16 },
		xr: { enabled: false },
		shadowMap: { autoUpdate: true },
		getRenderTarget() {

			return null;

		},
		setRenderTarget() {},
		render( mesh ) {

			materials.add( mesh.material );

		}

	};

}

export default QUnit.module( 'Misc', () => {

	QUnit.module( 'GPUComputationRenderer', () => {

		QUnit.test( 'dispose() disposes the pass-through material', ( assert ) => {

			const renderer = createRendererMock();
			const gpuCompute = new GPUComputationRenderer( 4, 4, renderer );

			gpuCompute.renderTexture( gpuCompute.createTexture(), new WebGLRenderTarget( 4, 4 ) );

			assert.strictEqual( renderer.materials.size, 1, 'renderTexture() draws with one material, the pass-through material.' );

			const [ passThrough ] = renderer.materials;

			let disposed = 0;
			passThrough.addEventListener( 'dispose', () => disposed ++ );

			gpuCompute.dispose();

			assert.strictEqual( disposed, 1, 'The pass-through material is disposed.' );

		} );

		QUnit.test( 'dispose() disposes the variables', ( assert ) => {

			const renderer = createRendererMock();
			const gpuCompute = new GPUComputationRenderer( 4, 4, renderer );

			const initialValue = gpuCompute.createTexture();
			const variable = gpuCompute.addVariable( 'textureValue', 'void main() { gl_FragColor = vec4( 1.0 ); }', initialValue );

			assert.strictEqual( gpuCompute.init(), null, 'The renderer is initialized.' );

			const disposables = { 'initial value': initialValue, 'material': variable.material, 'first render target': variable.renderTargets[ 0 ], 'second render target': variable.renderTargets[ 1 ] };
			const disposed = {};

			for ( const name in disposables ) disposables[ name ].addEventListener( 'dispose', () => ( disposed[ name ] = true ) );

			gpuCompute.dispose();

			assert.deepEqual( Object.keys( disposed ).sort(), Object.keys( disposables ).sort(), 'The initial value, the material and both render targets of the variable are disposed.' );

		} );

		QUnit.test( 'dispose() leaves no program in the renderer', ( assert ) => {

			const canvas = document.createElement( 'canvas' );
			const context = canvas.getContext( 'webgl2' );

			if ( context === null ) {

				assert.ok( true, 'SKIPPED: WebGL2 is not available in this environment.' );
				return;

			}

			const renderer = new WebGLRenderer( { canvas, context } );

			const gpuCompute = new GPUComputationRenderer( 4, 4, renderer );
			const variable = gpuCompute.addVariable( 'textureValue', 'void main() { gl_FragColor = texture2D( textureValue, gl_FragCoord.xy / resolution.xy ) + vec4( 0.5 ); }', gpuCompute.createTexture() );
			gpuCompute.setVariableDependencies( variable, [ variable ] );

			assert.strictEqual( gpuCompute.init(), null, 'The renderer is initialized.' );

			gpuCompute.compute();

			assert.strictEqual( renderer.info.programs.length, 2, 'The pass-through program and the program of the variable exist.' );

			gpuCompute.dispose();

			assert.strictEqual( renderer.info.programs.length, 0, 'No program is left after dispose().' );

			renderer.dispose();

		} );

	} );

} );
