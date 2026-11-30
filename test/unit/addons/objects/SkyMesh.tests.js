import { CubeCamera, CubeRenderTarget, DataUtils, FloatType, HalfFloatType, MathUtils, PerspectiveCamera, RenderTarget, Scene, Vector3 } from 'three/webgpu';
import { SkyMesh } from '../../../../examples/jsm/objects/SkyMesh.js';
import { getSharedRenderer } from '../../src/nodes/tsl/gpu-test-utils.js';

function luminance( [ r, g, b ] ) {

	return r * 0.2126 + g * 0.7152 + b * 0.0722;

}

async function captureSolarIlluminance( renderer, cubeCamera, scene, sunDirection ) {

	const target = cubeCamera.renderTarget;
	const size = target.width;
	const region = 8;
	const pixelWidth = 2 / size;
	const forward = new Vector3();
	const projected = new Vector3();
	let illuminance = 0;

	cubeCamera.update( renderer, scene );

	for ( const [ face, camera ] of cubeCamera.children.entries() ) {

		// Skip faces that point too far away to contain the disc.
		if ( camera.getWorldDirection( forward ).dot( sunDirection ) < 0.5 ) continue;

		projected.copy( sunDirection ).project( camera );
		const x = MathUtils.clamp( Math.floor( ( 0.5 + 0.5 * projected.x ) * size ) - region / 2, 0, size - region );
		const y = MathUtils.clamp( Math.floor( ( 0.5 - 0.5 * projected.y ) * size ) - region / 2, 0, size - region );
		const pixels = await renderer.readRenderTargetPixelsAsync( target, x, y, region, region, 0, face );

		for ( let i = 0; i < pixels.length; i += 4 ) {

			const u = ( x + i / 4 % region + 0.5 ) * pixelWidth - 1;
			const v = ( y + Math.floor( i / ( 4 * region ) ) + 0.5 ) * pixelWidth - 1;
			const solidAngle = pixelWidth ** 2 / ( 1 + u * u + v * v ) ** 1.5;
			const rgb = Array.from( pixels.subarray( i, i + 3 ), DataUtils.fromHalfFloat );
			illuminance += luminance( rgb ) * solidAngle;

		}

	}

	return illuminance;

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
				const evenTarget = new CubeRenderTarget( 256, { type: HalfFloatType } );
				const oddTarget = new CubeRenderTarget( 255, { type: HalfFloatType } );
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

					// Capture the same half-float cubemap size as the example with extinction disabled.
					const cubeCamera = new CubeCamera( 0.1, 100, evenTarget );
					const pixelWidth = 2 / evenTarget.width;
					sky.sunSize.value = 1;
					sky.absorptionScale.value = 0;
					sky.luminanceScale.value = 1e-5;
					const capture = async ( x, y, z ) => {

						const sunDirection = sky.sunPosition.value.set( x, y, z ).normalize();
						return await captureSolarIlluminance( renderer, cubeCamera, scene, sunDirection ) / sky.luminanceScale.value;

					};

					for ( const [ x, z ] of [[ 0, 0 ], [ 0.5, 0 ], [ 0.5, 0.5 ], [ 0.25, 0.35 ]] ) {

						const illuminance = await capture( x * pixelWidth, 1, z * pixelWidth );
						assert.ok( Math.abs( illuminance / 127500 - 1 ) < 0.02, `the disc conserves illuminance at texel offset (${ x }, ${ z }) (${ illuminance } lx)` );

					}

					for ( const [ x, z ] of [[ 1, 0 ], [ 1 - pixelWidth / 2, 0 ], [ 1, 1 ], [ 1 - pixelWidth / 2, 1 + pixelWidth / 3 ]] ) {

						const illuminance = await capture( x, 1, z );
						assert.ok( Math.abs( illuminance / 127500 - 1 ) < 0.02, `the disc conserves illuminance across the cubemap seam at (${ x }, 1, ${ z }) (${ illuminance } lx)` );

					}

					for ( const cubeTarget of [ oddTarget, evenTarget ] ) {

						cubeCamera.renderTarget = cubeTarget;

						for ( const elevation of [ - 0.15, 0, 0.15 ] ) {

							const angle = MathUtils.degToRad( elevation );
							const height = - Math.tan( angle ) / 0.004675;
							const visibleFraction = ( Math.acos( height ) - height * Math.sqrt( 1 - height * height ) ) / Math.PI;
							const illuminance = await capture( Math.cos( angle ), Math.sin( angle ), 0 );
							assert.ok( Math.abs( illuminance / ( 127500 * visibleFraction ) - 1 ) < 0.02,
								`the horizon clips the disc at ${ elevation }° in a ${ cubeTarget.width }² cubemap (${ illuminance } lx)` );

						}

					}

				} finally {

					renderer.setRenderTarget( previousTarget );
					sky.dispose();
					evenTarget.dispose();
					oddTarget.dispose();
					halfFloatTarget.dispose();
					target.dispose();

				}

			} );

		} );

	} );

} );
