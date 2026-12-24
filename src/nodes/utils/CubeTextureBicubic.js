import { Fn, float, vec2, vec3 } from '../tsl/TSLBase.js';
import { abs, floor, max, mix } from '../math/MathNode.js';
import { select } from '../math/ConditionalNode.js';
import { textureSize } from '../accessors/TextureSizeNode.js';

// Samples beyond the edges of a face continue in its plane.
const cubeDirection = /*@__PURE__*/ Fn( ( [ axis, side, uv ] ) => {

	const d = vec3( uv.mul( 2 ).sub( 1 ), side );

	return select( axis.equal( 0 ), d.zxy, select( axis.equal( 1 ), d.yzx, d ) );

} );

/**
 * Samples a cube texture with a cubic B-spline filter, folded into four
 * bilinear samples.
 *
 * @private
 * @param {CubeTextureNode} textureNode - The cube texture.
 * @param {Node<vec3>} directionNode - The sampling direction.
 * @return {Node<vec3>} The filtered color.
 */
export const cubeTextureBicubic = ( textureNode, directionNode ) => Fn( () => {

	const direction = directionNode.toVar();
	const a = abs( direction ).toVar();
	const axis = select( a.x.greaterThan( a.z ).and( a.x.greaterThan( a.y ) ), 0, select( a.z.greaterThan( a.y ), 2, 1 ) ).toVar();
	const d = direction.div( max( max( a.x, a.y ), a.z ) ).toVar();
	const side = select( axis.equal( 0 ), d.x, select( axis.equal( 1 ), d.y, d.z ) ).toVar();
	const uv = select( axis.equal( 0 ), d.yz, select( axis.equal( 1 ), d.zx, d.xy ) ).mul( 0.5 ).add( 0.5 ).toVar();
	const size = float( textureSize( textureNode, 0 ).x ).toVar();
	const p = uv.mul( size ).sub( 0.5 ).toVar();
	const i = floor( p ).toVar();
	const f = p.sub( i ).toVar();

	// Fold the cubic weights into two bilinear samples per axis.
	const s1 = f.mul( f.mul( f.mul( - 2 ).add( 3 ) ).add( 3 ) ).add( 1 ).div( 6 ).toVar();
	const s0 = s1.oneMinus().toVar();
	const q = f.oneMinus().toVar();
	const t0 = i.add( 0.5 ).sub( q.mul( q ).mul( q ).div( s0.mul( 6 ) ) ).div( size ).toVar();
	const t1 = i.add( 1.5 ).add( f.mul( f ).mul( f ).div( s1.mul( 6 ) ) ).div( size ).toVar();
	const tap = ( t ) => textureNode.sample( cubeDirection( axis, side, t ) ).rgb;
	return mix(
		mix( tap( t0 ), tap( vec2( t1.x, t0.y ) ), s1.x ),
		mix( tap( vec2( t0.x, t1.y ) ), tap( t1 ), s1.x ),
		s1.y
	);

} )();
