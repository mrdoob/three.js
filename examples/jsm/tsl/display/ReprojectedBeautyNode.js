import { SampleNode, Vector2 } from 'three/webgpu';
import { Fn, depthToViewZ, float, isBackgroundDepth, ivec2, texture, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl';

/**
 * Reprojects the beauty of the previous frame into the current one, so screen-space
 * effects like SSR or SSGI can trace it before the beauty of the current frame is
 * rendered. RGB holds the color, alpha the history support (zero if missing).
 *
 * The effect runs between a pre-pass and the beauty pass. The pre-pass provides the
 * depth and a `velocity` output with `vec3( velocity, velocityViewZ )`. The beauty
 * pass still holds the previous frame at that time, so it must not swap its output
 * via `getPreviousTextureNode()`. Use `rtt()` to cache the result when sampling it
 * many times per pixel.
 *
 * ```js
 * const prePass = pass( scene, camera );
 * prePass.setMRT( mrt( { normal: packNormalToOctahedral( normalView ), velocity: vec3( velocity, velocityViewZ ) } ) );
 *
 * const beautyPass = pass( scene, camera );
 * const beauty = reprojectedBeauty( beautyPass, prePass );
 *
 * const reflection = ssr( beauty, prePassDepth, prePassNormal, { camera } );
 * ```
 *
 * Note: This node can only be used with `WebGPURenderer`.
 *
 * @augments SampleNode
 * @three_import import { reprojectedBeauty } from 'three/addons/tsl/display/ReprojectedBeautyNode.js';
 */
class ReprojectedBeautyNode extends SampleNode {

	static get type() {

		return 'ReprojectedBeautyNode';

	}

	/**
	 * Constructs a new reprojected beauty node.
	 *
	 * @param {PassNode} beautyPass - The beauty pass. It is rendered after the effect.
	 * @param {PassNode} prePass - The pre-pass providing the depth and velocity.
	 */
	constructor( beautyPass, prePass ) {

		super( ( uvNode ) => Fn( () => this._reproject( uvNode ) )() );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isReprojectedBeautyNode = true;

		/**
		 * The beauty pass.
		 *
		 * @type {PassNode}
		 */
		this.beautyPass = beautyPass;

		/**
		 * The pre-pass providing the depth and velocity.
		 *
		 * @type {PassNode}
		 */
		this.prePass = prePass;

		/**
		 * The size of the pre-pass in the previous frame.
		 *
		 * @private
		 * @type {Vector2}
		 */
		this._previousSize = new Vector2();

		/**
		 * The x and y offsets of the camera's projection matrix in the previous frame.
		 *
		 * @private
		 * @type {Vector2}
		 */
		this._previousProjectionOffset = new Vector2();

		/**
		 * The camera's near and far planes.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._cameraNearFar = uniform( new Vector2() );

		/**
		 * The camera's near and far planes in the previous frame.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._previousCameraNearFar = uniform( new Vector2() );

		/**
		 * The inverse projection matrix of the camera.
		 *
		 * @private
		 * @type {UniformNode<mat4>}
		 */
		this._cameraProjectionMatrixInverse = uniform( prePass.camera.projectionMatrixInverse );

		/**
		 * The jitter of the previous frame relative to the current one in uv space,
		 * e.g. from TRAA. Velocity does not contain the jitter.
		 *
		 * @private
		 * @type {UniformNode<vec2>}
		 */
		this._jitterDelta = uniform( new Vector2() );

		/**
		 * Whether the previous frame can be reprojected into the current one.
		 * Its update advances the history once per frame.
		 *
		 * @private
		 * @type {UniformNode<bool>}
		 */
		this._historyValid = uniform( false ).onFrameUpdate( () => this._updateHistory() );

	}

	/**
	 * Advances the history by one frame.
	 *
	 * @private
	 * @return {boolean} Whether the previous frame can be reprojected into the current one.
	 */
	_updateHistory() {

		const { camera, renderTarget } = this.prePass;
		const { width, height } = renderTarget;
		const elements = camera.projectionMatrix.elements;

		const valid = this._previousSize.x === width && this._previousSize.y === height;

		this._jitterDelta.value.set( elements[ 8 ] - this._previousProjectionOffset.x, this._previousProjectionOffset.y - elements[ 9 ] ).multiplyScalar( 0.5 );
		this._previousCameraNearFar.value.copy( this._cameraNearFar.value );
		this._cameraNearFar.value.set( camera.near, camera.far );

		this._previousSize.set( width, height );
		this._previousProjectionOffset.set( elements[ 8 ], elements[ 9 ] );

		return valid;

	}

	/**
	 * Reprojects the beauty of the previous frame at the given uv.
	 *
	 * @private
	 * @param {Node<vec2>} uvNode - The uv in the current frame.
	 * @return {Node<vec4>} The color in RGB and the history support in alpha.
	 */
	_reproject( uvNode ) {

		const { beautyPass, prePass } = this;
		const { camera } = prePass;

		const velocityNode = prePass.getTextureNode( 'velocity' );
		const depthNode = prePass.getTextureNode( 'depth' );
		const previousColorNode = texture( beautyPass.getTexture( 'output' ) ); // A plain texture node is used since a pass texture node would render the beauty pass before the effect.
		const previousDepthNode = prePass.getPreviousTextureNode( 'depth' );

		const cameraNearFar = this._cameraNearFar;
		const previousCameraNearFar = this._previousCameraNearFar;

		const size = vec2( textureSize( velocityNode ) ).toConst();
		const texel = ivec2( uvNode.mul( size ) ).toConst();

		// the view-space depth the surface had in the previous frame

		const previousViewZ = ( position ) => depthToViewZ( depthNode.load( position ).r, cameraNearFar.x, cameraNearFar.y, camera ).sub( velocityNode.load( position ).z );

		const velocity = velocityNode.load( texel ).toConst();
		const depth = depthNode.load( texel ).r.toConst();
		const expectedZ = depthToViewZ( depth, cameraNearFar.x, cameraNearFar.y, camera ).sub( velocity.z ).toConst();
		const historyUV = uvNode.sub( velocity.xy.mul( vec2( 0.5, - 0.5 ) ) ).add( this._jitterDelta ).toConst();

		// the depth slope per pixel, taken from the flatter side so it does not cross silhouettes

		const flatter = ( a, b ) => a.abs().lessThan( b.abs() ).select( a, b );
		const neighborZ = ( x, y ) => previousViewZ( texel.add( ivec2( x, y ) ) );
		const slope = vec2(
			flatter( neighborZ( 1, 0 ).sub( expectedZ ), expectedZ.sub( neighborZ( - 1, 0 ) ) ),
			flatter( neighborZ( 0, 1 ).sub( expectedZ ), expectedZ.sub( neighborZ( 0, - 1 ) ) )
		).toConst();

		const pixel = historyUV.mul( size ).sub( 0.5 ).toConst();
		const base = pixel.floor();
		const fraction = pixel.fract();
		const valid = this._historyValid.and( isBackgroundDepth( depth ).not() )
			.and( historyUV.greaterThanEqual( 0 ).all() ).and( historyUV.lessThanEqual( 1 ).all() ).toConst();

		// allow a small pixel footprint for curved surfaces

		const pixelDepth = this._cameraProjectionMatrixInverse.element( 1 ).y.abs().mul( expectedZ.abs() ).mul( 3 ).div( size.y );
		const tolerance = pixelDepth.max( 0.001 ).toConst();
		const color = vec3( 0 ).toVar();
		const support = float( 0 ).toVar();

		// validate each bilinear tap so interpolation cannot pull color across an occlusion edge

		for ( let y = 0; y <= 1; y ++ ) {

			for ( let x = 0; x <= 1; x ++ ) {

				const tapUV = base.add( vec2( x, y ) ).add( 0.5 ).div( size ).toConst();
				const tapDepth = previousDepthNode.sample( tapUV ).r.toConst();
				const tapViewZ = depthToViewZ( tapDepth, previousCameraNearFar.x, previousCameraNearFar.y, camera );
				const tapExpectedZ = expectedZ.add( slope.dot( vec2( x, y ).sub( fraction ) ) );
				const accepted = isBackgroundDepth( tapDepth ).not().and( tapViewZ.sub( tapExpectedZ ).abs().lessThanEqual( tolerance ) );
				const weightX = x === 0 ? fraction.x.oneMinus() : fraction.x;
				const weightY = y === 0 ? fraction.y.oneMinus() : fraction.y;
				const weight = weightX.mul( weightY ).mul( accepted ).toConst();

				color.addAssign( previousColorNode.sample( tapUV ).rgb.mul( weight ) );
				support.addAssign( weight );

			}

		}

		return valid.select( vec4( color.div( support.max( 1e-6 ) ), support ), vec4( 0 ) );

	}

}

export default ReprojectedBeautyNode;

/**
 * TSL function for creating a reprojected beauty node.
 *
 * @tsl
 * @function
 * @param {PassNode} beautyPass - The beauty pass. It is rendered after the effect.
 * @param {PassNode} prePass - The pre-pass providing the depth and a `velocity` output with `vec3( velocity, velocityViewZ )`.
 * @returns {ReprojectedBeautyNode}
 */
export const reprojectedBeauty = ( beautyPass, prePass ) => new ReprojectedBeautyNode( beautyPass, prePass );
