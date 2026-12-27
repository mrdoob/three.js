// node test/e2e/many-lights.js
// Batch wall time covers JavaScript, command submission and GPU completion.
// This measures throughput after warmup, excluding vsync and presentation.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import puppeteer from 'puppeteer';
import { Image } from './image.js';
import { createServer } from '../../utils/server.js';

const server = createServer();
let browser;

try {

	server.listen( 0, '127.0.0.1' );
	await once( server, 'listening' );
	browser = await puppeteer.launch( { headless: true, args: [ '--enable-unsafe-webgpu' ] } );
	console.log( await browser.version() );

	for ( const count of [ 10000, 1024, 64, 100000, 1000000 ] ) {

		let reference;
		for ( const mode of count >= 100000 ? [ 'volume', 'merged' ] : [ 'volume', 'cluster' ] ) {

			const page = await browser.newPage();
			const errors = [];
			page.on( 'pageerror', e => errors.push( e.message ) );
			page.on( 'console', message => {

				if ( message.type() === 'error' || /GPUValidationError|GPUDeviceLost|WGSL parsing error/i.test( message.text() ) ) errors.push( message.text() );

			} );
			await page.setViewport( { width: 1280, height: 720 } );
			const query = new URLSearchParams( { benchmark: 1, hud: 0, time: 0, mode, lights: count } );
			await page.goto( `http://127.0.0.1:${server.address().port}/examples/webgpu_lights_many.html?${query}` );
			await page.waitForFunction( () => window.lightingTest, { timeout: 30000 } );
			const result = await page.evaluate( measure );
			console.log( JSON.stringify( { mode, count, ...result } ) );
			assert( result.vendor && ! result.isFallbackAdapter, 'Hardware WebGPU required' );
			assert.equal( result.inFrame, count );
			assert.equal( result.clustered, mode === 'cluster', 'Requested lighting mode unavailable on this device' );
			assert.equal( result.merged, mode === 'merged' );
			assert.equal( result.bulbs, count );
			if ( count <= 10000 ) assert.equal( result.distinct, count );
			else assert( result.distinct > 0.7 * Math.min( count, 400000 ), 'Too few distinct projected centers' );
			if ( mode === 'cluster' ) {

				assert.equal( result.registered, count );
				assert( result.peak > 0 && result.peak < result.limit, 'Check clustered light-list capacity' );

			}

			if ( count >= 10000 ) {

				// Hide the bulbs so only the response of the ground is measured.
				const lit = await ground( page, 1 );
				const unlit = await ground( page, 0 );
				let changed = 0;
				for ( let i = 0; i < lit.length; i += 4 ) {

					if ( lit[ i ] + lit[ i + 1 ] + lit[ i + 2 ] > unlit[ i ] + unlit[ i + 1 ] + unlit[ i + 2 ] + 30 ) changed ++;

				}

				console.log( JSON.stringify( { mode, count, changedPixels: changed } ) );
				assert( changed > 0.1 * lit.length / 4, 'Too little surface lighting' );

				if ( mode === 'volume' ) reference = { lit, unlit };

				if ( mode === 'merged' ) {

					assert.equal( result.cells, 6420 );
					assert.equal( result.maxOccupancy, count === 100000 ? 27 : 221 );
					// Compare display-referred ground RGB at t = 0. The reference
					// is the unmerged diffuse grid, with identical cutoff and power.
					let difference = 0, signal = 0;
					for ( let i = 0; i < lit.length; i += 4 ) {

						for ( let c = i; c < i + 3; c ++ ) {

							difference += Math.abs( lit[ c ] - reference.lit[ c ] );
							signal += Math.abs( reference.lit[ c ] - reference.unlit[ c ] );

						}

					}

					console.log( JSON.stringify( {
						mode, count, reference: 'volume', groundMAE8bit: difference / ( lit.length / 4 * 3 ),
						groundRelativeL1: difference / signal
					} ) );

				}

			}

			assert.deepEqual( errors, [] );
			await page.close();

		}

	}

} finally {

	server.close();
	if ( browser ) await browser.close();

}

async function measure() {

	const { render, renderer, camera, scene, points, bulbs, clustered, radius, gain, merged, cells, maxOccupancy } = window.lightingTest;
	const dense = bulbs.count >= 100000;
	const device = renderer.backend.device;
	device.addEventListener( 'uncapturederror', event => console.error( event.error.message ) );
	const { vendor, architecture, isFallbackAdapter } = device.adapterInfo;
	// Distinct projected center pixels at t = 0, not a measure of independent
	// shading contributions. Many centers share one pixel at a million lights.
	const centers = new Set();
	const p = camera.position.clone();
	let inFrame = 0;

	for ( let i = 0; i < points.length; i += 4 ) {

		p.fromArray( points, i );
		p.y += 0.38 * Math.sin( points[ i + 3 ] );
		p.project( camera );
		if ( Math.max( Math.abs( p.x ), Math.abs( p.y ), Math.abs( p.z ) ) <= 1 ) inFrame ++;
		centers.add( Math.floor( ( 1 + p.x ) * 640 ) + 1280 * Math.floor( ( 1 - p.y ) * 360 ) );

	}

	let frame = 0;
	const batch = async frames => {

		await device.queue.onSubmittedWorkDone();
		const start = performance.now();
		for ( let i = 0; i < frames; i ++ ) render( ( dense ? frame ++ : i ) / 30 );
		await device.queue.onSubmittedWorkDone();
		return ( performance.now() - start ) / frames;

	};

	// At high density keep only one frame in flight and time its completion.
	const framesPerBatch = dense ? 1 : 30;
	if ( dense ) {

		for ( let i = 0; i < 4; i ++ ) await batch( 1 );

	} else {

		await batch( 40 );

	}

	const samples = [];
	for ( let i = 0; i < 9; i ++ ) samples.push( await batch( framesPerBatch ) );
	const medianMs = samples.slice().sort( ( a, b ) => a - b )[ 4 ];
	const result = { vendor, architecture, isFallbackAdapter, clustered, merged, cells, maxOccupancy, bulbs: bulbs.count, radius, gain, inFrame, distinct: centers.size, framesPerBatch, samples, medianMs };

	if ( renderer.lighting.maxLights ) {

		const node = renderer.lighting.getNode( scene );
		const indexes = new Int32Array( await renderer.getArrayBufferAsync( node._lightIndexes.value ) );
		result.registered = node._lightsCount.value;
		result.peak = 0;
		result.limit = renderer.lighting.maxLightsPerCluster;
		for ( let i = 0; i < indexes.length; i += result.limit ) {

			let j = 0;
			while ( j < result.limit && indexes[ i + j ] > 0 ) j ++;
			result.peak = Math.max( result.peak, j );

		}

	}

	return result;

}

async function ground( page, power ) {

	await page.evaluate( async value => {

		const { render, renderer, bulbs, power } = window.lightingTest;
		bulbs.visible = false;
		power.value = value;
		for ( let i = 0; i < 3; i ++ ) {

			await new Promise( resolve => requestAnimationFrame( resolve ) );
			render( 0 );
			if ( bulbs.count >= 100000 ) await renderer.backend.device.queue.onSubmittedWorkDone();

		}

		await renderer.backend.device.queue.onSubmittedWorkDone();

	}, power );
	return ( await Image.read( await page.screenshot() ) ).data;

}
