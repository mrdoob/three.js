import Renderer from '../../../../../src/renderers/common/Renderer.js';
import WebGLBackend from '../../../../../src/renderers/webgl-fallback/WebGLBackend.js';

function createFailingRenderer( error ) {

	let initCalls = 0;

	const fakeCanvas = {
		width: 1,
		height: 1,
		style: {},
		addEventListener() {},
		removeEventListener() {}
	};

	const fakeBackend = {
		isBackend: true,
		async init() {

			initCalls ++;
			throw error;

		},
		async dispose() {},
		getDomElement() {

			return fakeCanvas;

		},
		getDrawingBufferSize() {

			return { width: 1, height: 1 };

		},
		getCoordinateSystem() {

			return 2001;

		},
		getTimestamp() {

			return 0;

		},
		hasFeature() {

			return false;

		},
		getMaxAnisotropy() {

			return 1;

		}
	};

	const renderer = new Renderer( fakeBackend, { canvas: fakeCanvas } );

	return { renderer, getInitCalls: () => initCalls };

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'Renderer', () => {

			QUnit.test( 'dispose resolves cleanly after failed init', async ( assert ) => {

				const { renderer } = createFailingRenderer( new Error( 'init failed' ) );

				await assert.rejects( renderer.init(), /init failed/ );
				await renderer.dispose();

				assert.strictEqual( renderer._initialized, false, 'renderer remains uninitialized' );

			} );

			QUnit.test( 'setAnimationLoop( null ) does not reject after failed init or trigger init', async ( assert ) => {

				const { renderer: idleRenderer, getInitCalls } = createFailingRenderer( new Error( 'should not init' ) );

				await idleRenderer.setAnimationLoop( null );
				assert.strictEqual( getInitCalls(), 0, 'clearing animation loop on idle renderer does not trigger init' );
				assert.strictEqual( idleRenderer.getAnimationLoop(), null, 'getAnimationLoop returns null before init' );

				const { renderer: failedRenderer } = createFailingRenderer( new Error( 'init failed' ) );

				await assert.rejects( failedRenderer.init(), /init failed/ );
				await failedRenderer.setAnimationLoop( null );

				assert.strictEqual( failedRenderer._initialized, false, 'clearing animation loop after failed init resolves cleanly' );

			} );

			QUnit.test( 'failed WebGLBackend init does not leak webglcontextlost listener', async ( assert ) => {

				const listeners = [];
				let deviceLostCalls = 0;

				const fakeCanvas = {
					width: 1,
					height: 1,
					style: {},
					getContext() {

						return null;

					},
					addEventListener( type, listener ) {

						listeners.push( { type, listener } );

					},
					removeEventListener( type, listener ) {

						const index = listeners.findIndex( ( entry ) => entry.type === type && entry.listener === listener );
						if ( index !== - 1 ) listeners.splice( index, 1 );

					}
				};

				const renderer = new Renderer( new WebGLBackend( { canvas: fakeCanvas } ), { canvas: fakeCanvas } );
				renderer.onDeviceLost = () => {

					deviceLostCalls ++;

				};

				await assert.rejects( renderer.init() );
				await renderer.dispose();

				assert.strictEqual( listeners.length, 0, 'no canvas listeners remain after failed init and dispose' );
				assert.strictEqual( deviceLostCalls, 0, 'onDeviceLost is not invoked' );

			} );

		} );

	} );

} );
