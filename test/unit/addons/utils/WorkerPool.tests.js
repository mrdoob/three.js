import { WorkerPool } from '../../../../examples/jsm/utils/WorkerPool.js';

// A worker that answers a message with the message itself, except for 'hold' which it never answers.

const WORKER_SOURCE = 'onmessage = ( e ) => { if ( e.data !== \'hold\' ) postMessage( e.data ); };';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Utils', () => {

		QUnit.module( 'WorkerPool', () => {

			QUnit.test( 'rejects the messages that are pending when it is disposed', async ( assert ) => {

				assert.timeout( 10000 );

				const url = URL.createObjectURL( new Blob( [ WORKER_SOURCE ] ) );
				const pool = new WorkerPool( 1 );

				pool.setWorkerCreator( () => new Worker( url ) );

				try {

					// the only worker holds the first message, and the other messages are queued

					const results = [ 'hold', 'queued', 'queued' ].map( ( message ) => {

						return pool.postMessage( message ).then( () => 'resolved', ( error ) => error.message );

					} );

					pool.dispose();

					const message = 'THREE.WorkerPool: Pool disposed.';

					assert.deepEqual( await Promise.all( results ), [ message, message, message ], 'The message of the worker and the queued messages are rejected.' );

					assert.strictEqual( ( await pool.postMessage( 'after' ) ).data, 'after', 'A new worker answers after dispose().' );

				} finally {

					pool.dispose();

					URL.revokeObjectURL( url );

				}

			} );

		} );

	} );

} );
