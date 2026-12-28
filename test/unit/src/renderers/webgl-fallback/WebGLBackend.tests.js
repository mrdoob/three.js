import { assert, describe, test } from 'vitest';

import { Fn, instancedArray, instanceIndex } from 'three/tsl';
import { BoxGeometry, Mesh, MeshBasicNodeMaterial, PerspectiveCamera, Scene } from 'three/webgpu';
import { getSharedRenderer } from '../../nodes/tsl/gpu-test-utils.js';

// Keeps programs in the linking state, disposes the resource and expects the compilation to settle.
async function disposeWhileLinking( context, compile, resource ) {

	const renderer = await getSharedRenderer( 'webgl', context );
	const { gl, parallel } = renderer.backend;

	if ( ! parallel ) context.skip( 'KHR_parallel_shader_compile is not available.' );

	const getProgramParameter = gl.getProgramParameter;
	let onPoll;
	const polled = new Promise( resolve => ( onPoll = resolve ) );

	gl.getProgramParameter = function ( program, pname ) {

		if ( pname !== parallel.COMPLETION_STATUS_KHR ) return getProgramParameter.call( gl, program, pname );

		onPoll();

		return false;

	};

	try {

		const compiled = compile( renderer ).then( () => 'resolved' );

		await polled;
		resource.dispose();

		const timeout = new Promise( resolve => setTimeout( resolve, 2000, 'pending' ) );

		assert.strictEqual( await Promise.race( [ compiled, timeout ] ), 'resolved' );

	} finally {

		delete gl.getProgramParameter;

	}

}

describe( 'Renderers', () => {

	describe( 'WebGL Fallback', () => {

		describe.runIf( import.meta.env.THREE_GPU_BACKEND === 'webgl' )( 'WebGLBackend', () => {

			test( 'compileAsync() resolves if a material is disposed while linking', async ( context ) => {

				const material = new MeshBasicNodeMaterial();
				const scene = new Scene();
				scene.add( new Mesh( new BoxGeometry(), material ) );

				await disposeWhileLinking( context, renderer => renderer.compileAsync( scene, new PerspectiveCamera() ), material );

			} );

			test( 'compileComputeAsync() resolves if a compute node is disposed while linking', async ( context ) => {

				const values = instancedArray( 4, 'float' );
				const compute = Fn( () => values.element( instanceIndex ).assign( 1 ) )().compute( 4 );

				await disposeWhileLinking( context, renderer => renderer.compileComputeAsync( compute ), compute );

			} );

		} );

	} );

} );
