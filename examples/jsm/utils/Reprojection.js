import { DepthTexture, RenderTarget, Vector2 } from 'three/webgpu';
import { depthToViewZ, getViewPosition, projectionDepth, texture, uniform, vec2, vec4, viewZToOrthographicDepth, viewZToPerspectiveDepth } from 'three/tsl';

const _createPreviousDepthRenderTarget = ( isDepthTexture ) => isDepthTexture
	? new RenderTarget( 1, 1, { depthBuffer: false, depthTexture: new DepthTexture(), count: 0 } )
	: new RenderTarget( 1, 1, { depthBuffer: false } );

/**
 * Maps the current frame to the previous one, for effects that reuse data of the
 * previous frame like temporal anti-aliasing, denoising or reflections.
 *
 * It holds the previous frame's depth and camera matrices for validating the history.
 *
 * Note: This class can only be used with `WebGPURenderer`.
 *
 * @private
 */
class Reprojection {

	/**
	 * Constructs a new reprojection.
	 *
	 * @param {TextureNode} depthNode - The scene's depth.
	 * @param {TextureNode} velocityNode - The scene's velocity.
	 * @param {Camera} camera - The camera the scene is rendered with.
	 */
	constructor( depthNode, velocityNode, camera ) {

		/**
		 * The scene's depth.
		 *
		 * @type {TextureNode}
		 */
		this.depthNode = depthNode;

		/**
		 * The scene's velocity.
		 *
		 * @type {TextureNode}
		 */
		this.velocityNode = velocityNode;

		/**
		 * The camera the scene is rendered with.
		 *
		 * @type {Camera}
		 */
		this.camera = camera;

		/**
		 * The render target that holds the depth of the previous frame.
		 *
		 * @private
		 * @type {RenderTarget}
		 */
		this._previousDepthRenderTarget = _createPreviousDepthRenderTarget( true );
		this._previousDepthRenderTarget.depthTexture.name = 'Reprojection / Previous Depth';

		/**
		 * The previous frame's depth.
		 *
		 * @type {TextureNode}
		 */
		this.previousDepthNode = texture( this._previousDepthRenderTarget.depthTexture );

		/**
		 * The camera's world matrix.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.cameraWorldMatrix = uniform( camera.matrixWorld );

		/**
		 * The camera's view matrix.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.cameraViewMatrix = uniform( camera.matrixWorldInverse );

		/**
		 * The camera's projection matrix inverse.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.cameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse );

		/**
		 * The previous frame's camera world matrix.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.previousCameraWorldMatrix = uniform( camera.matrixWorld.clone() );

		/**
		 * The previous frame's camera view matrix.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.previousCameraViewMatrix = uniform( camera.matrixWorldInverse.clone() );

		/**
		 * The previous frame's camera projection matrix.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.previousCameraProjectionMatrix = uniform( camera.projectionMatrix.clone() );

		/**
		 * The previous frame's camera projection matrix inverse.
		 *
		 * @type {UniformNode<mat4>}
		 */
		this.previousCameraProjectionMatrixInverse = uniform( camera.projectionMatrixInverse.clone() );

		/**
		 * The previous frame's camera near and far, for decoding the previous frame's depth.
		 *
		 * @type {UniformNode<vec2>}
		 */
		this.previousCameraNearFar = uniform( new Vector2( camera.near, camera.far ) );

	}

	/**
	 * Sets the scene's depth and velocity, e.g. to switch to downsampled inputs. A
	 * downsampled depth is a color texture, so the previous depth is recreated to match.
	 * Call it before the effect is built.
	 *
	 * @param {TextureNode} depthNode - The scene's depth.
	 * @param {TextureNode} velocityNode - The scene's velocity.
	 */
	setInputs( depthNode, velocityNode ) {

		this.depthNode = depthNode;
		this.velocityNode = velocityNode;

		const isDepthTexture = depthNode.value.isDepthTexture === true;

		if ( isDepthTexture !== ( this.previousDepthNode.value.isDepthTexture === true ) ) {

			const name = this.previousDepthNode.value.name;

			this._previousDepthRenderTarget.dispose();
			this._previousDepthRenderTarget = _createPreviousDepthRenderTarget( isDepthTexture );

			this.previousDepthNode.value = isDepthTexture ? this._previousDepthRenderTarget.depthTexture : this._previousDepthRenderTarget.texture;
			this.previousDepthNode.value.name = name;

		}

	}

	/**
	 * Returns the UV the surface at the given UV had in the previous frame.
	 *
	 * @param {Node<vec2>} uvNode - The UV in the current frame.
	 * @param {Node<ivec2>} texel - The texel to load the velocity from.
	 * @return {Node<vec2>} The UV in the previous frame.
	 */
	getHistoryUV( uvNode, texel ) {

		const velocity = this.velocityNode.load( texel );

		// convert the NDC offset to UV offset

		return uvNode.sub( velocity.xy.mul( vec2( 0.5, - 0.5 ) ) );

	}

	/**
	 * Samples the previous frame's depth at the given UV and reprojects it into the current view.
	 *
	 * @param {Node<vec2>} uvNode - The UV in the previous frame.
	 * @param {Node<vec2>} cameraNearFar - The camera's near and far.
	 * @return {Node<float>} The reprojected depth.
	 */
	getPreviousDepth( uvNode, cameraNearFar ) {

		const depth = projectionDepth( this.previousDepthNode.sample( uvNode ).r, cameraNearFar.x, cameraNearFar.y );
		const positionView = getViewPosition( uvNode, depth, this.previousCameraProjectionMatrixInverse );
		const positionWorld = this.previousCameraWorldMatrix.mul( vec4( positionView, 1 ) ).xyz;
		const viewZ = this.cameraViewMatrix.mul( vec4( positionWorld, 1 ) ).z;

		return this.camera.isOrthographicCamera
			? viewZToOrthographicDepth( viewZ, cameraNearFar.x, cameraNearFar.y )
			: viewZToPerspectiveDepth( viewZ, cameraNearFar.x, cameraNearFar.y );

	}

	/**
	 * Compares the depth a moving surface had in the previous frame with the depth visible there,
	 * as distances in the previous camera's view space.
	 *
	 * @param {Node<vec2>} historyUV - The UV of the surface in the previous frame.
	 * @param {Node<vec2>} texel - The texel of the surface in the current frame.
	 * @param {Node<vec2>} farthestTexel - The texel with the farthest depth around the surface in the current frame.
	 * @param {Node<vec2>} cameraNearFar - The camera's current near and far values.
	 * @return {{isDisocclusion: Node<bool>, isInRange: Node<bool>, depthDelta: Node<float>}} Whether the surface was hidden,
	 * whether it was in the previous camera's clip range, and how far it was behind the visible one in normalized depth.
	 */
	getMotionDepthTest( historyUV, texel, farthestTexel, cameraNearFar ) {

		const { x: near, y: far } = this.previousCameraNearFar;

		const sampledDistance = depthToViewZ( this.previousDepthNode.sample( historyUV ).r, near, far, this.camera ).negate().toConst();

		// the previous view z of the surface is its current view z minus the change since then

		const viewZ = depthToViewZ( this.depthNode.load( texel ).r, cameraNearFar.x, cameraNearFar.y, this.camera ).toConst();
		const expectedDistance = viewZ.sub( this.velocityNode.load( texel ).z ).negate().toConst();

		// tolerate small depth errors and larger ones on sloped surfaces

		const relativeTolerance = 0.002; // not based on a reference
		const depthRange = viewZ.sub( depthToViewZ( this.depthNode.load( farthestTexel ).r, cameraNearFar.x, cameraNearFar.y, this.camera ) );
		const tolerance = expectedDistance.mul( relativeTolerance ).max( depthRange );

		const toDepth = this.camera.isOrthographicCamera ? viewZToOrthographicDepth : viewZToPerspectiveDepth;

		return {
			isDisocclusion: expectedDistance.sub( sampledDistance ).greaterThan( tolerance ),
			isInRange: expectedDistance.greaterThanEqual( near.mul( 1 - relativeTolerance ) )
				.and( expectedDistance.lessThanEqual( far.mul( 1 + relativeTolerance ) ) ),
			depthDelta: toDepth( expectedDistance.negate(), near, far ).sub( toDepth( sampledDistance.negate(), near, far ) )
		};

	}

	/**
	 * Returns whether the stored depth has a different size, format or type from
	 * the current depth. Check before rendering to restart incompatible history.
	 *
	 * @return {boolean} Whether the history needs to be reset.
	 */
	needsHistoryReset() {

		const depth = this.depthNode.value;
		const previousDepth = this.previousDepthNode.value;

		return previousDepth.image.width !== depth.image.width ||
			previousDepth.image.height !== depth.image.height ||
			previousDepth.format !== depth.format ||
			previousDepth.type !== depth.type;

	}

	/**
	 * Stores the scene's depth and the camera matrices for the next frame. Call it
	 * once per frame after the effect has rendered.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	update( renderer ) {

		const depth = this.depthNode.value;
		const previousDepth = this.previousDepthNode.value;

		const { width, height } = depth.image;

		if ( this.needsHistoryReset() ) {

			previousDepth.image.width = width;
			previousDepth.image.height = height;
			previousDepth.format = depth.format;
			previousDepth.type = depth.type;
			previousDepth.needsUpdate = true;

		}

		renderer.copyTextureToTexture( depth, previousDepth );

		this.previousCameraWorldMatrix.value.copy( this.camera.matrixWorld );
		this.previousCameraViewMatrix.value.copy( this.camera.matrixWorldInverse );
		this.previousCameraProjectionMatrix.value.copy( this.camera.projectionMatrix );
		this.previousCameraProjectionMatrixInverse.value.copy( this.camera.projectionMatrixInverse );
		this.previousCameraNearFar.value.set( this.camera.near, this.camera.far );

	}

	/**
	 * Frees internal resources. This method should be called
	 * when the reprojection is no longer required.
	 */
	dispose() {

		this._previousDepthRenderTarget.dispose();

	}

}

export { Reprojection };
