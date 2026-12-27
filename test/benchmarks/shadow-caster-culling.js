import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer';
import { createServer } from '../../utils/server.js';

// Run from the repository root with: node test/benchmarks/shadow-caster-culling.js
const scenarios = [
	'closeup-standard',
	'closeup-highpoly',
	'medium-standard',
	'medium-highpoly',
	'overview-worstcase'
];

function findExecutablePath() {

	if ( process.env.CHROME_PATH && fs.existsSync( process.env.CHROME_PATH ) ) {

		return process.env.CHROME_PATH;

	}

	const candidates = [
		'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
		'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
	];

	for ( const candidate of candidates ) {

		if ( fs.existsSync( candidate ) ) return candidate;

	}

	return undefined;

}

const server = createServer();
let browser;

try {

	await new Promise( ( resolve ) => server.listen( 0, resolve ) );
	const port = server.address().port;

	const executablePath = findExecutablePath();
	browser = await puppeteer.launch( {
		headless: true,
		executablePath,
		args: [
			'--enable-unsafe-webgpu',
			'--ignore-gpu-blocklist',
			'--no-sandbox'
		]
	} );

	const summary = [];

	for ( const scenario of scenarios ) {

		const page = await browser.newPage();
		const errors = [];
		page.on( 'pageerror', ( err ) => errors.push( err.message ) );

		await page.goto( `http://localhost:${ port }/test/benchmarks/shadow-caster-culling/index.html?scenario=${ scenario }` );
		await page.waitForFunction( () => window.benchmarkResults !== undefined, { timeout: 120000 } );
		const r = await page.evaluate( () => window.benchmarkResults );
		await page.close();

		assert.deepEqual( errors, [], `Page errors in ${ scenario }: ${ errors.join( '; ' ) }` );
		assert.equal( r.pixelsIdentical, true, `Culled and unculled renders must be pixel-identical in ${ scenario }` );
		assert.ok( r.minCastersOff > 0 && r.minCastersOn > 0, `Shadow pass must run on every measured frame in ${ scenario }` );

		if ( summary.length === 0 ) {

			console.log( `Backend: ${ r.backend }`, r.adapterInfo ? JSON.stringify( r.adapterInfo ) : '' );

		}

		const shadowCpuSpeedup = r.shadowCpuOnMs > 0 ? `${ ( r.shadowCpuOffMs / r.shadowCpuOnMs ).toFixed( 2 ) }x` : 'n/a';
		const shadowGpuSpeedup = r.shadowGpuOffMs !== null && r.shadowGpuOnMs > 0 ? `${ ( r.shadowGpuOffMs / r.shadowGpuOnMs ).toFixed( 2 ) }x` : 'n/a';

		summary.push( {
			scenario,
			trisPerMesh: r.trianglesPerMesh,
			castersOff: r.castersOff,
			castersOn: r.castersOn,
			culledPct: `${ ( ( 1 - r.castersOn / r.castersOff ) * 100 ).toFixed( 1 ) }%`,
			cullCostMs: `${ r.cullCpuCostMs.toFixed( 3 ) } ms`,
			frameCpuOff: `${ r.frameCpuOffMs.toFixed( 2 ) } ms`,
			frameCpuOn: `${ r.frameCpuOnMs.toFixed( 2 ) } ms`,
			shadowCpuOff: `${ r.shadowCpuOffMs.toFixed( 2 ) } ms`,
			shadowCpuOn: `${ r.shadowCpuOnMs.toFixed( 2 ) } ms`,
			shadowCpuGain: shadowCpuSpeedup,
			shadowGpuOff: r.shadowGpuOffMs !== null ? `${ r.shadowGpuOffMs.toFixed( 2 ) } ms` : 'n/a',
			shadowGpuOn: r.shadowGpuOnMs !== null ? `${ r.shadowGpuOnMs.toFixed( 2 ) } ms` : 'n/a',
			shadowGpuGain: shadowGpuSpeedup
		} );

	}

	console.table( summary );
	console.log( 'JSON_SUMMARY:' + JSON.stringify( summary ) );

} finally {

	if ( browser !== undefined ) await browser.close();
	server.close();

}
