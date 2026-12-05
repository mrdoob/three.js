import Info from '../../../../../src/renderers/common/Info.js';
import { Scene } from '../../../../../src/scenes/Scene.js';
import { PerspectiveCamera } from '../../../../../src/cameras/PerspectiveCamera.js';
import { RenderTarget } from '../../../../../src/core/RenderTarget.js';

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Info', () => {

			QUnit.test( 'resources do not keep the objects of the call that created them alive', ( assert ) => {

				const info = new Info();

				const scene = new Scene();
				const camera = new PerspectiveCamera();
				const renderTarget = new RenderTarget();
				const computeNode = {};

				info.beginRender( scene, camera, renderTarget, 0, 0 );
				info.createProgram( { code: 'render' } );
				info.finishRender();

				info.beginCompute( computeNode );
				info.createProgram( { code: 'compute' } );
				info.finishCompute();

				const resources = Array.from( info.resources );

				assert.strictEqual( resources.length, 2, 'The programs are tracked.' );
				assert.ok( resources.every( ( resource ) => resource.creator.length === 1 ), 'The resources know the call that created them.' );

				// the resources can outlive the scene, camera, render target and compute node of the call

				const references = resources.flatMap( ( resource ) => resource.creator.flatMap( ( call ) => Object.values( call ) ) );
				const kept = [ scene, camera, renderTarget, computeNode ].filter( ( object ) => references.includes( object ) );

				assert.strictEqual( kept.length, 0, 'The calls do not reference their objects directly.' );

			} );

		} );

	} );

} );
