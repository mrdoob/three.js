import { Data3DTexture, LinearFilter, RepeatWrapping } from 'three/webgpu';
import { texture3D } from 'three/tsl';

let _noise = null;

/**
 * Creates the texture of the noise.
 *
 * @private
 * @return {Data3DTexture} The noise texture.
 */
function createNoiseTexture() {

	const size = 64;
	const data = new Uint8Array( size * size * size * 4 );

	// gradient noise with a period

	let state = 1337;
	const random = () => ( state = ( state * 16807 ) % 2147483647 ) / 2147483647;

	const permutation = Array.from( { length: 256 }, ( _, i ) => i );

	for ( let i = 255; i > 0; i -- ) {

		const j = Math.floor( random() * ( i + 1 ) );
		[ permutation[ i ], permutation[ j ] ] = [ permutation[ j ], permutation[ i ] ];

	}

	const fade = ( t ) => t * t * t * ( t * ( t * 6 - 15 ) + 10 );
	const lerp = ( a, b, t ) => a + ( b - a ) * t;

	const gradient = ( x, y, z, fx, fy, fz, offset ) => {

		const h = permutation[ ( permutation[ ( permutation[ ( x + offset ) & 255 ] + y ) & 255 ] + z ) & 255 ] & 15;
		const u = h < 8 ? fx : fy;
		const v = h < 4 ? fy : ( h === 12 || h === 14 ? fx : fz );

		return ( h & 1 ? - u : u ) + ( h & 2 ? - v : v );

	};

	const noise = ( x, y, z, period, offset ) => {

		x *= period / size;
		y *= period / size;
		z *= period / size;

		const x0 = Math.floor( x ), y0 = Math.floor( y ), z0 = Math.floor( z );
		const x1 = ( x0 + 1 ) % period, y1 = ( y0 + 1 ) % period, z1 = ( z0 + 1 ) % period;
		const fx = x - x0, fy = y - y0, fz = z - z0;
		const u = fade( fx ), v = fade( fy ), w = fade( fz );

		return lerp(
			lerp(
				lerp( gradient( x0, y0, z0, fx, fy, fz, offset ), gradient( x1, y0, z0, fx - 1, fy, fz, offset ), u ),
				lerp( gradient( x0, y1, z0, fx, fy - 1, fz, offset ), gradient( x1, y1, z0, fx - 1, fy - 1, fz, offset ), u ), v ),
			lerp(
				lerp( gradient( x0, y0, z1, fx, fy, fz - 1, offset ), gradient( x1, y0, z1, fx - 1, fy, fz - 1, offset ), u ),
				lerp( gradient( x0, y1, z1, fx, fy - 1, fz - 1, offset ), gradient( x1, y1, z1, fx - 1, fy - 1, fz - 1, offset ), u ), v ),
			w );

	};

	let index = 0;

	for ( let z = 0; z < size; z ++ ) {

		for ( let y = 0; y < size; y ++ ) {

			for ( let x = 0; x < size; x ++ ) {

				for ( let channel = 0; channel < 3; channel ++ ) {

					const offset = channel * 53;
					const value = noise( x, y, z, 4, offset ) * 0.62 + noise( x, y, z, 8, offset + 8 ) * 0.31 + noise( x, y, z, 16, offset + 16 ) * 0.155;

					data[ index ++ ] = Math.max( 0, Math.min( 255, ( value * 0.8 + 0.5 ) * 255 ) );

				}

				const billow = Math.abs( noise( x, y, z, 5, 197 ) ) * 0.6 + Math.abs( noise( x, y, z, 10, 207 ) ) * 0.33 + Math.abs( noise( x, y, z, 20, 217 ) ) * 0.18;

				data[ index ++ ] = Math.min( 255, billow * 1.7 * 255 );

			}

		}

	}

	const noiseTexture = new Data3DTexture( data, size, size, size );
	noiseTexture.minFilter = LinearFilter;
	noiseTexture.magFilter = LinearFilter;
	noiseTexture.wrapS = RepeatWrapping;
	noiseTexture.wrapT = RepeatWrapping;
	noiseTexture.wrapR = RepeatWrapping;
	noiseTexture.needsUpdate = true;

	return noiseTexture;

}

/**
 * Samples a precomputed 3D noise that repeats with a period of `1`. RGB holds three independent fields of gradient noise and
 * A holds billowy noise, all of them with several octaves.
 *
 * @tsl
 * @function
 * @param {Node<vec3>} uvw - The coordinates.
 * @return {Node<vec4>} The noise.
 */
export function tileableNoise( uvw ) {

	if ( _noise === null ) _noise = texture3D( createNoiseTexture() );

	return _noise.sample( uvw ).level( 0 );

}
