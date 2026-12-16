import assert from 'node:assert/strict';
import puppeteer from 'puppeteer';
import { createServer } from '../../utils/server.js';

// Run from the repository root with: npm run benchmark-node-material-instance
// Rotate ordering to reduce the effect of browser and driver warm-up.
const runs = 3;
const modes = [
	{ name: 'node material', page: 'node-material', builds: 10000 },
	{ name: 'material instance', page: 'material-instance', builds: 1 },
	{ name: 'shader material', page: 'shader-material', webgl: true }
];
const metrics = {
	firstRender: 'first render',
	secondRender: 'second render',
	fullRender: 'uniform update (100%)',
	partialRender: 'uniform update (10%)'
};
const samples = Object.fromEntries( modes.map( mode => [ mode.name, []] ) );
const server = createServer();
let browser;

try {

	await new Promise( resolve => server.listen( 0, resolve ) );
	browser = await puppeteer.launch( { headless: true, args: [ '--enable-unsafe-webgpu' ] } );

	for ( let run = 0; run < runs; run ++ ) {

		const order = [ ...modes.slice( run % modes.length ), ...modes.slice( 0, run % modes.length ) ];

		for ( const mode of order ) {

			const page = await browser.newPage();
			const errors = [];
			page.on( 'pageerror', error => errors.push( error.message ) );
			await page.goto( `http://localhost:${ server.address().port }/test/benchmarks/node-material-instance/${ mode.page }.html` );
			await page.waitForFunction( () => window.benchmarkResults !== undefined, { timeout: 120000 } );
			await page.click( '#update' );
			await page.waitForFunction( () => window.benchmarkResults.uniformRender !== undefined );
			const result = await page.evaluate( () => {

				const full = [];
				const partial = [];

				// Warm up both cases, then alternate which one renders first.
				for ( let i = 0; i < 26; i ++ ) {

					const partialFirst = i % 2 === 0;
					const first = window.updateUniforms( partialFirst );
					const second = window.updateUniforms( ! partialFirst );

					if ( i >= 5 ) {

						full.push( partialFirst ? second : first );
						partial.push( partialFirst ? first : second );

					}

				}

				const median = values => values.sort( ( a, b ) => a - b )[ Math.floor( values.length / 2 ) ];
				return { ...window.benchmarkResults, fullRender: median( full ), partialRender: median( partial ) };

			} );

			assert.deepEqual( errors, [], 'The example must run without errors' );
			assert.equal( result.count, 10000 );
			assert.ok( result.drawCalls >= 10000, 'All meshes must be drawn, plus any output pass' );

			if ( mode.webgl ) {

				assert.equal( result.backend, 'WebGLRenderer' );
				assert.equal( result.drawCalls, 10000 );
				assert.equal( result.firstPrograms, 1, 'WebGL materials must share one program' );
				assert.equal( result.updatePrograms, 0, 'Uniform updates must not create programs' );

			} else {

				assert.equal( result.firstBuilds, mode.builds );
				assert.equal( result.updateBuilds, 0, 'Uniform updates must not rebuild shaders' );

			}

			samples[ mode.name ].push( result );
			const builds = mode.webgl ? `${ result.firstPrograms } WebGL programs` : `${ result.firstBuilds } node builds`;
			console.log( `Run ${ run + 1 }, ${ mode.name }: ${ result.firstRender.toFixed( 1 ) } ms, ${ builds } (${ result.backend })` );

			await page.close();

		}

	}

	const nodeSamples = modes.filter( mode => ! mode.webgl ).flatMap( mode => samples[ mode.name ] );
	const backends = new Set( nodeSamples.map( sample => sample.backend ) );
	assert.equal( backends.size, 1, 'Node material examples must use the same backend' );
	assert.equal( new Set( nodeSamples.map( sample => sample.drawCalls ) ).size, 1, 'Node material examples must issue the same number of draws' );

	const rows = {};

	for ( const metric in metrics ) {

		const row = rows[ metrics[ metric ] ] = {};

		for ( const mode of modes ) {

			const values = samples[ mode.name ].map( sample => sample[ metric ] ).sort( ( a, b ) => a - b );
			row[ mode.name ] = `${ values[ Math.floor( values.length / 2 ) ].toFixed( 1 ) } ms`;

		}

	}

	console.log( 'Uniform updates use the median of 21 renders after 5 warm-ups per case.' );
	console.log( `Median of ${ runs } runs, CPU milliseconds (${ [ ...backends ][ 0 ] } vs WebGLRenderer). GPU completion is not timed.` );
	console.table( rows );

} finally {

	if ( browser !== undefined ) await browser.close();
	server.close();

}
