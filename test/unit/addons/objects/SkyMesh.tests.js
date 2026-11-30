import { DataUtils, FloatType, HalfFloatType, PerspectiveCamera, RenderTarget, Scene } from 'three/webgpu';
import { SkyMesh } from '../../../../examples/jsm/objects/SkyMesh.js';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';

function luminance( [ r, g, b ] ) {

	return r * 0.2126 + g * 0.7152 + b * 0.0722;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Objects', () => {

		QUnit.module( 'SkyMesh', () => {

			QUnit.test( 'calibrates the clear sky and solar disc across elevations', async assert => {

				const renderer = await getSharedRenderer( 'webgpu' );

				if ( renderer === null || renderer.backend.isWebGPUBackend !== true ) {

					assert.ok( true, 'SKIPPED: WebGPU is not available in this environment.' );
					return;

				}

				const target = new RenderTarget( 1, 1, { type: FloatType } );
				const halfFloatTarget = new RenderTarget( 1, 1, { type: HalfFloatType } );
				const scene = new Scene();
				const sky = new SkyMesh();
				sky.scale.setScalar( 10 );
				sky.cloudCoverage.value = 0;
				scene.add( sky );

				// Resolve the disc when measuring its central luminance with a single pixel.
				const camera = new PerspectiveCamera( 0.1, 1, 0.1, 100 );
				camera.up.set( 0, 0, 1 );

				const sample = async ( elevation, lookAtSun = false, renderTarget = target ) => {

					const angle = elevation * Math.PI / 180;
					sky.sunPosition.value.set( Math.cos( angle ), Math.sin( angle ), 0 );
					if ( lookAtSun ) camera.lookAt( sky.sunPosition.value );
					else camera.lookAt( 0, 1, 0 );

					renderer.setRenderTarget( renderTarget );
					renderer.render( scene, camera );
					const pixel = await renderer.readRenderTargetPixelsAsync( renderTarget, 0, 0, 1, 1 );
					return luminance( renderTarget === halfFloatTarget ? Array.from( pixel, DataUtils.fromHalfFloat ) : pixel );

				};

				const previousTarget = renderer.getRenderTarget();

				try {

					const scaledSun = await sample( 90, true, halfFloatTarget );
					assert.ok( scaledSun > 1e4 && scaledSun < 65504, 'the default solar disc fits in a half-float target' );

					sky.luminanceScale.value = 1;
					const noonSun = await sample( 90, true );
					assert.ok( noonSun > 1e9 && noonSun < 3e9, 'the solar disc has daylight luminance in cd/m²' );
					assert.ok( Math.abs( scaledSun * 1e5 / noonSun - 1 ) < 0.001, 'the scale applies to the emitted luminance' );

					const lowSun = await sample( 5, true );
					assert.ok( lowSun > 0 && lowSun < noonSun * 0.65, 'the low sun is dimmer through a longer atmospheric path' );

					sky.showSunDisc.value = false;
					const hiddenSun = await sample( 90, true );
					assert.ok( hiddenSun > 0 && hiddenSun < 2e4, 'hiding the disc keeps atmospheric scattering' );

					const daytimeSky = await sample( 45 );
					const sunsetSky = await sample( 0 );
					assert.ok( daytimeSky > 1e3 && daytimeSky < 2e4, 'the clear daytime sky has plausible luminance in cd/m²' );
					assert.ok( sunsetSky > 1 && sunsetSky < daytimeSky, 'the sky dims through sunset' );

					// Paranal V-band fit (Patat et al., Table 1), converted to cd/m².
					for ( const [ elevation, lower, upper ] of [
						[ - 8, 0.040, 0.060 ],
						[ - 9, 0.014, 0.021 ],
						[ - 12, 0.0012, 0.0018 ],
						[ - 15, 0.00026, 0.00040 ]
					] ) {

						const twilight = await sample( elevation );
						assert.ok( twilight > lower && twilight < upper, `the zenith is within the measured range at ${ elevation }° (${ twilight } cd/m²)` );

					}

					const nighttimeSky = await sample( - 18 );
					assert.ok( nighttimeSky > 0.00016 && nighttimeSky < 0.00019, `the full-float capture preserves the attenuated night-sky floor (${ nighttimeSky } cd/m²)` );

					sky.showSunDisc.value = true;
					sky.sunSize.value = 0;
					sky.rayleigh.value = 0;
					sky.mieCoefficient.value = 0;
					const emptySky = await sample( 90, true );
					assert.ok( emptySky >= 0 && emptySky < 0.01, 'zero disc size and zero scattering give finite, dark output' );

					// A 90° camera and 256² target match the zenith face of the example's cubemap.
					const size = 256;
					const pixelWidth = 2 / size;
					halfFloatTarget.setSize( size, size );
					camera.fov = 90;
					camera.updateProjectionMatrix();
					camera.lookAt( 0, 1, 0 );
					sky.sunSize.value = 1;
					sky.absorptionScale.value = 0;
					sky.luminanceScale.value = 1e-5;

					for ( const [ x, y ] of [[ 0, 0 ], [ 0.5, 0 ], [ 0.5, 0.5 ], [ 0.25, 0.35 ]] ) {

						sky.sunPosition.value.set( x * pixelWidth, 1, y * pixelWidth );
						renderer.setRenderTarget( halfFloatTarget );
						renderer.render( scene, camera );

						const pixels = await renderer.readRenderTargetPixelsAsync( halfFloatTarget, size / 2 - 4, size / 2 - 4, 8, 8 );
						let illuminance = 0;

						for ( let i = 0; i < pixels.length; i += 4 ) {

							const rgb = Array.from( pixels.subarray( i, i + 3 ), DataUtils.fromHalfFloat );
							illuminance += luminance( rgb ) * pixelWidth ** 2 / sky.luminanceScale.value;

						}

						assert.ok( Math.abs( illuminance / 127500 - 1 ) < 0.02, `the disc conserves illuminance at texel offset (${ x }, ${ y }) (${ illuminance } lx)` );

					}

				} finally {

					renderer.setRenderTarget( previousTarget );
					sky.dispose();
					halfFloatTarget.dispose();
					target.dispose();

				}

			} );

		} );

	} );

} );
