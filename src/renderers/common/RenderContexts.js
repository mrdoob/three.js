import RenderContext from './RenderContext.js';

/**
 * Creates the listener that releases a render context when its MRT is disposed. The MRT
 * belongs to the application and can outlive the renderer, so the listener only holds the
 * render contexts and the render context weakly. A closure that is created in RenderContexts.get()
 * would share its context with `this` and keep the renderer alive.
 *
 * @private
 * @param {RenderContexts} renderContexts - The render context management component.
 * @param {MRTNode} mrt - The MRT.
 * @param {string} contextKey - The key of the render context.
 * @param {RenderContext} renderContext - The render context.
 * @return {Function} The listener.
 */
function createMRTDisposeListener( renderContexts, mrt, contextKey, renderContext ) {

	const renderContextsRef = new WeakRef( renderContexts );
	const renderContextRef = new WeakRef( renderContext );

	const onDispose = () => {

		mrt.removeEventListener( 'dispose', onDispose );

		const contexts = renderContextsRef.deref();
		const context = renderContextRef.deref();

		if ( contexts === undefined || context === undefined ) return;

		if ( contexts._renderContexts[ contextKey ] === context ) delete contexts._renderContexts[ contextKey ];

		contexts.renderer._objects.disposeContext( context );

	};

	return onDispose;

}

/**
 * This module manages the render contexts of the renderer.
 *
 * @private
 */
class RenderContexts {

	/**
	 * Constructs a new render context management component.
	 *
	 * @param {Renderer} renderer - The renderer.
	 */
	constructor( renderer ) {

		/**
		 * The renderer.
		 *
		 * @type {Renderer}
		 */
		this.renderer = renderer;

		/**
		 * A dictionary that manages render contexts.
		 *
		 * @type {Object<string,RenderContext>}
		 */
		this._renderContexts = {};

	}

	/**
	 * Returns a render context for the given scene, camera and render target.
	 *
	 * @param {?RenderTarget} [renderTarget=null] - The active render target.
	 * @param {?MRTNode} [mrt=null] - The MRT configuration
	 * @param {?number} [callDepth=0] - The call depth of the renderer.
	 * @param {?Camera} [camera=null] - The camera of the render call.
	 * @return {RenderContext} The render context.
	 */
	get( renderTarget = null, mrt = null, callDepth = 0, camera = null ) {

		//

		let attachmentState;
		let samples = 0;

		if ( renderTarget === null ) {

			attachmentState = 'default';

		} else {

			const format = renderTarget.texture?.format;
			const type = renderTarget.texture?.type;
			const count = renderTarget.textures.length;

			attachmentState = `${ count }:${ format }:${ type }:${ renderTarget.depthBuffer }:${ renderTarget.stencilBuffer }`;
			samples = renderTarget.samples;

		}

		//

		const mrtState = ( mrt !== null ) ? mrt.id : 'default';

		//

		// materials check the camera type at build time, so camera types must not share render objects

		const cameraState = camera?.isOrthographicCamera === true ? 'orthographic' : 'perspective';

		//

		const buildKey = attachmentState + '-' + mrtState + '-' + cameraState;
		const contextKey = buildKey + '-' + samples + '-' + callDepth; // one render context per call depth keeps the bindings of nested renders separate

		let renderContext = this._renderContexts[ contextKey ];

		if ( renderContext === undefined ) {

			renderContext = new RenderContext();
			renderContext.mrt = mrt;
			renderContext.buildKey = buildKey;

			this._renderContexts[ contextKey ] = renderContext;

			if ( mrt !== null ) {

				// the context and its render objects are specific to the MRT, release them when the MRT is disposed

				mrt.addEventListener( 'dispose', createMRTDisposeListener( this, mrt, contextKey, renderContext ) );

			}

		}

		if ( renderTarget !== null ) renderContext.sampleCount = renderTarget.samples === 0 ? 1 : renderTarget.samples;

		renderContext.clearDepthValue = this.renderer.getClearDepth();
		renderContext.clearStencilValue = this.renderer.getClearStencil();

		return renderContext;

	}

	/**
	 * Frees internal resources.
	 */
	dispose() {

		this._renderContexts = {};

	}

}

export default RenderContexts;
