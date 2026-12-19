import WGSLNodeBuilder from '../../../src/renderers/webgpu/nodes/WGSLNodeBuilder.js';
import GLSLNodeBuilder from '../../../src/renderers/webgl-fallback/nodes/GLSLNodeBuilder.js';
import { BufferAttribute } from '../../../src/core/BufferAttribute.js';
import { BufferGeometry } from '../../../src/core/BufferGeometry.js';
import { WebGLCoordinateSystem, WebGPUCoordinateSystem } from '../../../src/constants.js';

export const builders = {
	wgsl: WGSLNodeBuilder,
	glsl: GLSLNodeBuilder
};

export function createRenderer( language ) {

	// These cases exercise node code generation without a GPU or renderer init.
	const coordinateSystem = language === 'glsl' ? WebGLCoordinateSystem : WebGPUCoordinateSystem;

	return { backend: { utils: { getTextureSampleData: () => ( { primarySamples: 1 } ) } }, coordinateSystem, debug: { diagnostics: { keywords: false } } };

}

export function generateCode( createNode, language, renderer = createRenderer( language ) ) {

	const geometry = new BufferGeometry();
	geometry.setAttribute( 'uv', new BufferAttribute( new Float32Array( 2 ), 2 ) );
	const builder = new builders[ language ]( { geometry }, renderer );
	builder.setShaderStage( 'fragment' );

	const flow = builder.flowStagesNode( createNode( language ) );

	const globalVars = builder.getVars( 'fragment', true ); // variables in module scope

	return normalizeCode( [
		globalVars && globalVars + '\n',
		builder.getCodes( 'fragment' ),
		flow.vars.replace( /^\t/gm, '' ),
		flow.code.replace( /^\t/gm, '' ),
		flow.result
	].filter( Boolean ).join( '\n' ) );

}

export function normalizeCode( code ) {

	// Simplified layouts use generated names whose IDs depend on module import order.
	const functionNames = new Map();

	return code
		.replace( /\bfn\d+\b/g, name => {

			if ( ! functionNames.has( name ) ) functionNames.set( name, 'fn' + functionNames.size );
			return functionNames.get( name );

		} )
		.replace( /\r\n/g, '\n' )
		.replace( /[ \t]+$/gm, '' )
		.replace( /\n(?:[ \t]*\n)+/g, '\n\n' )
		.trim() + '\n';

}
