import { DefaultLoadingManager } from 'three';

const END_DELAY = 500; // the loading ends when nothing else started meanwhile
const FINISH_DURATION = 1000; // how long 100% and the check are shown
const FADE_DURATION = 700;

const RESOURCE_TYPES = {
	programs: 'Programs',
	textures: 'Textures',
	attributes: 'Attributes',
	indexAttributes: 'Index Attributes',
	storageAttributes: 'Storage Buffers',
	indirectStorageAttributes: 'Indirect Buffers',
	uniformBuffers: 'Uniform Buffers',
	readbackBuffers: 'Readback Buffers'
};

const HTML = /* html */`
<div class="container" role="status">
	<div class="header">
		<div class="info">
			<div class="status-row">
				<span class="icon"><svg viewBox="0 0 12 12"><path d="M2.8 6.4 5.1 8.6 9.3 3.7" pathLength="100" /></svg></span>
				<span class="status"></span>
				<span class="count"></span>
			</div>
			<div class="asset"></div>
		</div>
		<div class="percent">0<span>%</span></div>
	</div>
	<div class="track"><div class="fill"></div></div>
</div>`;

// The loading screen lives in a shadow root: the styles of the page don't reach it and its styles don't leave it.
// The host resets the inherited properties, its own properties are important to win over the styles of the page.

const STYLE = /* css */`
:host {
	all: initial;
	position: fixed !important;
	inset: 0 !important;
	z-index: 10 !important; /* above the canvas, below the page info and the inspector */
	pointer-events: none !important;
}

.overlay {
	all: initial;

	--accent: #00aaff;

	position: absolute;
	inset: 0;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	justify-content: flex-end;
	padding: clamp(28px, 5vw, 56px);
	background: radial-gradient(circle at 20% 85%, rgba(28, 32, 42, 0.45) 0%, #090a0d 65%) #090a0d;
	font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Inter, sans-serif;
	color: #ffffff;
	-webkit-font-smoothing: antialiased;
	-moz-osx-font-smoothing: grayscale;
	opacity: 0;
	transform: scale(1.015);
	visibility: hidden;
	transition: opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1), transform 0.7s cubic-bezier(0.16, 1, 0.3, 1), visibility 0s linear 0.7s;
}

.overlay.visible {
	opacity: 1;
	transform: none;
	visibility: visible;
	transition: opacity 0.3s ease, transform 0.3s ease, visibility 0s;
}

.container {
	contain: layout;
	max-width: 440px;
	display: flex;
	flex-direction: column;
	gap: 18px;
}

.header {
	display: flex;
	justify-content: space-between;
	align-items: flex-end;
	align-items: last baseline; /* the percentage stands on the line of the file */
	gap: 24px;
}

.info {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-width: 0;
}

.status-row {
	display: flex;
	align-items: center;
	gap: 10px;
}

.status {
	font-size: 11px;
	font-weight: 600;
	text-transform: uppercase;
	letter-spacing: 0.16em;
	color: rgba(255, 255, 255, 0.85);
}

.count {
	flex-shrink: 0;
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	color: rgba(255, 255, 255, 0.4);
}

.asset {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	font: 12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
	color: rgba(255, 255, 255, 0.5);
}

.percent {
	flex-shrink: 0;
	font-size: clamp(40px, 12vw, 56px);
	font-weight: 200;
	line-height: 0.8;
	letter-spacing: -0.04em;
	font-variant-numeric: tabular-nums;
}

.percent span {
	margin-left: 4px;
	font-size: 18px;
	font-weight: 400;
	letter-spacing: 0;
	color: rgba(255, 255, 255, 0.4);
}

/* the icon: a spinning ring, when the loading ends a check draws itself in its place. The ring is an element of its
   own: the compositor keeps it spinning while the app blocks the main thread */

.icon {
	position: relative;
	flex-shrink: 0;
	width: 12px;
	height: 12px;
}

.icon::before {
	content: '';
	position: absolute;
	inset: 0;
	box-sizing: border-box;
	border: 1.5px solid rgba(0, 170, 255, 0.22);
	border-top-color: var(--accent);
	border-radius: 50%;
	animation: spin 0.8s linear infinite;
	transition: opacity 0.25s ease;
}

.icon svg {
	position: absolute;
	inset: 0;
	overflow: visible;
	fill: none;
	stroke: var(--accent);
	stroke-width: 1.5;
	stroke-linecap: round;
	stroke-linejoin: round;
	stroke-dasharray: 100;
	stroke-dashoffset: 100;
}

.done .icon::before {
	opacity: 0;
}

.done .icon svg {
	animation: draw 0.45s cubic-bezier(0.65, 0, 0.35, 1) 0.15s forwards;
}

/* the bar: its glow leaves the track above and below, not at its ends */

.track {
	position: relative;
	flex-shrink: 0;
	height: 3px;
	border-radius: 1.5px;
	background: rgba(255, 255, 255, 0.1);
	clip-path: inset(-16px 0);
}

.fill {
	position: absolute;
	inset: 0 auto 0 0;
	width: 0;
	border-radius: 1.5px;
	background: linear-gradient(90deg, var(--accent) 70%, #8fd8ff);
	box-shadow: 0 0 14px rgba(0, 170, 255, 0.55), 0 0 3px rgba(0, 170, 255, 0.6);
}

/* without files the progress is unknown: a light moves along the track */

.indeterminate .track {
	clip-path: inset(0 round 1.5px);
}

.indeterminate .fill {
	width: 30% !important;
	background: linear-gradient(90deg, transparent, var(--accent) 35%, #8fd8ff 50%, var(--accent) 65%, transparent);
	box-shadow: none;
	animation: indeterminate 1.6s cubic-bezier(0.65, 0, 0.35, 1) infinite;
}

.indeterminate .percent {
	visibility: hidden;
}

@keyframes spin {
	to { transform: rotate(360deg); }
}

@keyframes draw {
	to { stroke-dashoffset: 0; }
}

@keyframes indeterminate {
	from { transform: translateX(-100%); }
	to { transform: translateX(340%); }
}
`;

let styleSheet = null;

// blob and data URIs are embedded in a file which is already shown

const isListed = ( url ) => /^(blob|data):/.test( url ) === false;

// a loader may start the URL it received while its inner file loader starts the URL with the loader path

const isSameFile = ( a, b ) => a === b || a.endsWith( '/' + b ) || b.endsWith( '/' + a );

function getName( url ) {

	// the file name, e.g. wood.ktx2

	const name = url.split( /[?#]/ )[ 0 ].split( '/' ).filter( Boolean ).pop() || '';

	try {

		return decodeURIComponent( name );

	} catch {

		return name;

	}

}

function setText( element, text ) {

	if ( element.textContent !== text ) element.textContent = text;

}

/**
 * A loading screen for the startup of an app. When shown, it follows the files loaded by the default
 * loading manager and the GPU resources created by the renderer until its first frame. Then it fades
 * out and removes itself.
 *
 * ```js
 * const renderer = new THREE.WebGPURenderer();
 *
 * const loadingScreen = new LoadingScreen( renderer );
 * loadingScreen.show();
 * ```
 *
 * @three_import import { LoadingScreen } from 'three/addons/misc/LoadingScreen.js';
 */
class LoadingScreen {

	/**
	 * Constructs a new loading screen.
	 *
	 * @param {Renderer} renderer - The renderer whose first frame ends the loading.
	 */
	constructor( renderer ) {

		/**
		 * The renderer whose first frame ends the loading.
		 *
		 * @type {Renderer}
		 */
		this.renderer = renderer;

		/**
		 * The DOM element of the loading screen.
		 *
		 * @type {HTMLDivElement}
		 */
		this.domElement = document.createElement( 'div' );
		this.domElement.className = 'three-loading';

		/**
		 * Whether the loading screen is shown, until it starts to fade out.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default false
		 */
		this.visible = false;

		this._disposed = false;

		this._overlay = document.createElement( 'div' );
		this._overlay.className = 'overlay';
		this._overlay.innerHTML = HTML;

		this.domElement.attachShadow( { mode: 'open' } ).append( this._overlay );

		const query = ( selector ) => this._overlay.querySelector( selector );

		this._status = query( '.status' );
		this._count = query( '.count' );
		this._asset = query( '.asset' );
		this._percent = query( '.percent' );
		this._fill = query( '.fill' );

		// the loads

		this._files = 0;
		this._loadedFiles = 0;
		this._resources = 0;
		this._pending = []; // the URLs of the files, in start order
		this._startup = false; // the GPU, until the first frame
		this._resource = ''; // the last resource of the GPU
		this._seen = new WeakSet(); // the counted resources
		this._endTimeout = null;
		this._hideTimeout = null;

		// the shown progress follows the progress of the loads over time

		this._progress = 0;
		this._targetProgress = 0;
		this._time = 0;

		this._parameters = null;
		this._untrack = () => {};

	}

	/**
	 * Shows the loading screen until the files are loaded and the renderer has drawn its first frame.
	 * It is meant to be called once, when the app starts.
	 *
	 * @return {LoadingScreen} A reference to this loading screen.
	 */
	show() {

		if ( this.domElement.isConnected || this._disposed ) return this;

		if ( styleSheet === null ) {

			styleSheet = new CSSStyleSheet();
			styleSheet.replaceSync( STYLE );

		}

		this.domElement.shadowRoot.adoptedStyleSheets = [ styleSheet ];

		document.body.appendChild( this.domElement );

		this.visible = true;
		this._overlay.classList.add( 'visible' );

		this._startup = true;
		this._resource = 'Preparing Scene';

		this._track( DefaultLoadingManager, this.renderer.info );
		this._update();

		const tick = ( time ) => {

			if ( this._disposed ) return;

			this._tick( time );

			requestAnimationFrame( tick );

		};

		requestAnimationFrame( tick );

		return this;

	}

	/**
	 * Removes the loading screen. It is called automatically when the loading screen has faded out.
	 */
	dispose() {

		if ( this._disposed ) return;

		this._disposed = true;
		this.visible = false;

		this._untrack();

		clearTimeout( this._endTimeout );
		clearTimeout( this._hideTimeout );

		this.domElement.remove();

		this._showParameters();

	}

	/**
	 * Tracks the loads of the loading manager and the first frame of the renderer until the loading ends.
	 *
	 * @private
	 * @param {LoadingManager} manager - The loading manager.
	 * @param {Info} info - The info of the renderer.
	 */
	_track( manager, info ) {

		// calls back after the original method, the returned function restores it

		const wrap = ( target, name, callback ) => {

			const original = target[ name ];

			target[ name ] = function ( ...args ) {

				original.apply( this, args );
				callback( ...args );

			};

			return () => target[ name ] = original;

		};

		const restores = [
			wrap( manager, 'itemStart', ( url ) => this._onStart( url ) ),
			wrap( manager, 'itemEnd', ( url ) => this._onEnd( url ) ),

			// the first render on the screen ends the GPU startup

			wrap( info, 'beginRender', ( scene, camera, renderTarget ) => {

				if ( renderTarget === null || renderTarget.isPostProcessingRenderTarget === true ) this._finishStartup();

			} )
		];

		this._untrack = () => {

			for ( const restore of restores ) restore();

			this._untrack = () => {};

		};

	}

	/**
	 * Called when the loading manager starts a file.
	 *
	 * @private
	 * @param {string} url - The URL of the file.
	 */
	_onStart( url ) {

		// a load which starts shortly after the previous ones continues the loading

		clearTimeout( this._endTimeout );

		this._files ++;

		if ( isListed( url ) ) this._pending.push( url );

		this._update();

	}

	/**
	 * Called when the loading manager has loaded a file, or failed to.
	 *
	 * @private
	 * @param {string} url - The URL of the file.
	 */
	_onEnd( url ) {

		const index = this._pending.findIndex( ( pending ) => isSameFile( pending, url ) );

		if ( index !== - 1 ) this._pending.splice( index, 1 );

		this._loadedFiles = Math.min( this._loadedFiles + 1, this._files );

		this._update();
		this._checkEnd();

	}

	/**
	 * Counts the GPU resources created since the last call.
	 *
	 * @private
	 */
	_updateResources() {

		let changed = false;

		for ( const resource of this.renderer.info.resources ) {

			if ( this._seen.has( resource ) ) continue;

			this._seen.add( resource );

			const label = RESOURCE_TYPES[ resource.type ] || resource.type;

			this._resource = resource.name ? `${ label } · ${ resource.name }` : label;
			this._resources ++;

			changed = true;

		}

		if ( changed ) this._update();

	}

	/**
	 * Ends the GPU startup, when the renderer draws its first frame on the screen.
	 *
	 * @private
	 */
	_finishStartup() {

		if ( this._startup === false ) return;

		this._updateResources();

		this._startup = false;

		this._update();
		this._checkEnd();

	}

	/**
	 * Ends the loading when the files are loaded and the first frame is drawn, and nothing else starts meanwhile.
	 *
	 * @private
	 */
	_checkEnd() {

		if ( this._loadedFiles < this._files || this._startup === true ) return;

		clearTimeout( this._endTimeout );

		this._endTimeout = setTimeout( () => this._finish(), END_DELAY );

	}

	/**
	 * Shows 100% and the check, then fades out.
	 *
	 * @private
	 */
	_finish() {

		this.visible = false;
		this._untrack();

		this._overlay.classList.remove( 'indeterminate' );
		this._overlay.classList.add( 'done' );
		this._status.textContent = 'Ready';

		this._targetProgress = 1;

		this._hideTimeout = setTimeout( () => {

			this._overlay.classList.remove( 'visible' );
			this._showParameters();

			this._hideTimeout = setTimeout( () => this.dispose(), FADE_DURATION );

		}, FINISH_DURATION );

	}

	/**
	 * Called every frame while the loading screen is shown.
	 *
	 * @private
	 * @param {number} time - The time of the frame.
	 */
	_tick( time ) {

		if ( this._startup === true ) this._updateResources();

		// the parameters of the inspector can be created while loading

		if ( this.visible ) this._hideParameters();

		// the progress moves smoothly to its target

		const delta = this._time > 0 ? ( time - this._time ) / 1000 : 0;

		this._time = time;

		if ( this._progress === this._targetProgress ) return;

		this._progress += ( this._targetProgress - this._progress ) * ( 1 - Math.exp( - delta / 0.15 ) );

		if ( this._targetProgress - this._progress < 0.001 ) this._progress = this._targetProgress;

		setText( this._percent.firstChild, `${ Math.round( this._progress * 100 ) }` );

		this._fill.style.width = `${ this._progress * 100 }%`;

	}

	/**
	 * Updates the texts and the progress after a change of the loads.
	 *
	 * @private
	 */
	_update() {

		const files = this._files > 0;

		// a loaded file can reveal other files to load, e.g. the textures of a material: the progress stays below 100%
		// until the loading ends and never goes back

		this._targetProgress = Math.max( this._targetProgress, files ? Math.min( this._loadedFiles / this._files, 0.95 ) : 0 );

		// the files load, then the GPU prepares the first frame

		setText( this._status, this._loadedFiles < this._files ? 'Loading' : 'Preparing' );
		setText( this._count, files ? `${ this._loadedFiles } / ${ this._files }` : `${ this._resources } resources` );

		// without files the progress is unknown

		this._overlay.classList.toggle( 'indeterminate', files === false );

		// the last file which started loading, or the last resource of the GPU

		if ( this._pending.length > 0 ) setText( this._asset, getName( this._pending[ this._pending.length - 1 ] ) );
		else if ( this._startup === true ) setText( this._asset, this._resource );

	}

	/**
	 * Hides the parameters of the inspector, they appear when the loading is done.
	 *
	 * @private
	 */
	_hideParameters() {

		const parameters = this.renderer.inspector.parameters;

		if ( parameters === undefined || parameters.isVisible !== true ) return;

		parameters.hide();

		this._parameters = parameters;

	}

	/**
	 * Shows the parameters of the inspector hidden by the loading screen.
	 *
	 * @private
	 */
	_showParameters() {

		if ( this._parameters === null ) return;

		this._parameters.show();
		this._parameters = null;

	}

}

export { LoadingScreen };
