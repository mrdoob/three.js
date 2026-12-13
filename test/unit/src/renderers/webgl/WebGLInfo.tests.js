import { WebGLInfo } from '../../../../../src/renderers/webgl/WebGLInfo.js';

// Minimal stub of a WebGL context with the constants `update()` switches on.

const WebGLContextMock = function () {

	this.TRIANGLES = 'TRIANGLES';
	this.LINES = 'LINES';
	this.LINE_STRIP = 'LINE_STRIP';
	this.LINE_LOOP = 'LINE_LOOP';
	this.POINTS = 'POINTS';

};

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'WebGL', () => {

		QUnit.module( 'WebGLInfo', () => {

			// INSTANCING
			QUnit.test( 'Instancing', ( assert ) => {

				const info = new WebGLInfo( new WebGLContextMock() );
				assert.ok( typeof info === 'object' );

			} );

			QUnit.test( 'defaults', ( assert ) => {

				const info = new WebGLInfo( new WebGLContextMock() );

				assert.ok( info.autoReset === true, 'autoReset is true by default.' );
				assert.ok( info.render.frame === 0, 'frame is 0 by default.' );
				assert.ok( info.render.calls === 0, 'calls is 0 by default.' );

			} );

			QUnit.test( 'reset increments the frame counter and clears the metrics', ( assert ) => {

				const info = new WebGLInfo( new WebGLContextMock() );

				info.update( 3, 'TRIANGLES', 1 ); // one triangle
				info.update( 3, 'TRIANGLES', 2 ); // two triangles

				assert.ok( info.render.calls === 2, 'metrics are counted.' );
				assert.ok( info.render.triangles === 3, 'triangles are counted.' );
				assert.ok( info.render.frame === 0, 'the frame counter is not changed by update().' );

				info.reset();

				assert.ok( info.render.frame === 1, 'reset() increments the frame counter.' );

				info.reset();

				assert.ok( info.render.frame === 2, 'reset() increments the frame counter on each call.' );

				assert.ok( info.render.calls === 0, 'reset() clears calls.' );
				assert.ok( info.render.triangles === 0, 'reset() clears triangles.' );
				assert.ok( info.render.points === 0, 'reset() clears points.' );
				assert.ok( info.render.lines === 0, 'reset() clears lines.' );

			} );

			QUnit.test( 'the frame counter is not incremented without a reset', ( assert ) => {

				// this is what allows per-frame updates (e.g. skeletons) to run only once
				// when several `render()` calls share a single frame, see #31408

				const info = new WebGLInfo( new WebGLContextMock() );

				info.autoReset = false;

				info.update( 3, 'TRIANGLES', 1 );
				info.update( 3, 'TRIANGLES', 1 );
				info.update( 3, 'TRIANGLES', 1 );

				assert.ok( info.render.frame === 0, 'without reset() the frame counter does not advance.' );

				info.reset();

				assert.ok( info.render.frame === 1, 'a manual reset() advances the frame counter by one.' );

			} );

		} );

	} );

} );
