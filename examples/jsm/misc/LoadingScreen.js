import { DefaultLoadingManager } from 'three';

const LOG_ROWS = 10;
const ROW_HEIGHT = 24;
const PUSH_DURATION = 450; // a row which opens or closes its place
const CHECK_DELAY = 500; // the pause after a check is drawn, before the next push
const COMPLETED_DURATION = 2500; // how long a loaded file stays in the log
const END_DELAY = 500; // the loading ends when nothing else started meanwhile
const FADE_DURATION = 700;
const EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';

const RESOURCE_TYPES = {
	programs: [ 'PROGRAM', 'Programs' ],
	textures: [ 'TEXTURE', 'Textures' ],
	attributes: [ 'ATTRIBUTE', 'Attributes' ],
	indexAttributes: [ 'INDEX', 'Index Attributes' ],
	storageAttributes: [ 'STORAGE', 'Storage Buffers' ],
	indirectStorageAttributes: [ 'INDIRECT', 'Indirect Buffers' ],
	uniformBuffers: [ 'UNIFORM', 'Uniform Buffers' ],
	readbackBuffers: [ 'READBACK', 'Readback Buffers' ]
};

const ASSET_TYPES = {
	jpg: 'Texture', jpeg: 'Texture', png: 'Texture', webp: 'Texture', avif: 'Texture', ktx2: 'Compressed Texture',
	hdr: 'Environment Map', exr: 'Environment Map',
	glb: '3D Scene', gltf: '3D Scene', fbx: '3D Scene', obj: '3D Model', drc: '3D Model', bin: 'Geometry Buffer',
	mp3: 'Audio', ogg: 'Audio', wav: 'Audio',
	mp4: 'Video', webm: 'Video'
};

const HTML = `
<div class="container" role="status">
	<div class="header">
		<div class="info">
			<div class="status-row"><span class="status"></span><span class="count"></span></div>
			<div class="asset"></div>
		</div>
		<div class="percent">0<span>%</span></div>
	</div>
	<div class="track"><div class="fill"></div></div>
	<div class="log"></div>
</div>`;

const ROW_HTML = `<svg viewBox="0 0 12 12">
	<circle class="ring" cx="6" cy="6" r="4.75" />
	<circle class="arc" cx="6" cy="6" r="4.75" pathLength="100" />
	<path class="check" d="M2.8 6.4 5.1 8.6 9.3 3.7" pathLength="100" />
	<path class="cross" d="M3.6 3.6 8.4 8.4 M8.4 3.6 3.6 8.4" pathLength="100" />
</svg><span class="path"></span><span class="detail"></span><span class="tag"></span>`;

// The loading screen lives in a shadow root: the styles of the page don't reach it and its styles don't leave it.
// The host resets the inherited properties, its own properties are important to win over the styles of the page.

const STYLE = /* css */`
:host {
	all: initial !important;
	position: fixed !important;
	inset: 0 !important;
	z-index: 10 !important; /* above the canvas, below the page info and the inspector */
	display: block !important;
	pointer-events: none !important;
}

.overlay {
	--accent: #00aaff;
	--red: #f44336;
	--mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;

	position: absolute;
	inset: 0;
	box-sizing: border-box;
	display: flex;
	flex-direction: column;
	justify-content: flex-end;
	padding: clamp(28px, 5vw, 56px) clamp(28px, 5vw, 56px) clamp(16px, 3vw, 32px);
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
	contain: layout paint;
	max-width: 440px;
	display: flex;
	flex-direction: column;
	gap: 14px;
}

.header {
	display: flex;
	justify-content: space-between;
	align-items: flex-end;
	gap: 16px;
}

.info {
	display: flex;
	flex-direction: column;
	gap: 5px;
	min-width: 0;
}

.status-row {
	display: flex;
	align-items: baseline;
	gap: 10px;
}

.status {
	font-size: 11px;
	font-weight: 500;
	text-transform: uppercase;
	letter-spacing: 0.14em;
	color: rgba(255, 255, 255, 0.45);
}

.count, .detail {
	flex-shrink: 0;
	font-size: 11px;
	font-variant-numeric: tabular-nums;
	color: rgba(255, 255, 255, 0.35);
}

.asset, .path {
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.asset {
	font: 12px var(--mono);
	color: rgba(255, 255, 255, 0.78);
}

.percent {
	flex-shrink: 0;
	font-size: 40px;
	font-weight: 300;
	line-height: 0.95;
	letter-spacing: -0.03em;
	font-variant-numeric: tabular-nums;
}

.percent span {
	margin-left: 2px;
	font-size: 18px;
	font-weight: 400;
	color: rgba(255, 255, 255, 0.45);
}

.track {
	position: relative;
	height: 1px;
	overflow: hidden;
	background: rgba(255, 255, 255, 0.14);
}

.fill {
	position: absolute;
	top: -0.5px;
	width: 0;
	height: 2px;
	background: #ffffff;
	box-shadow: 0 0 12px rgba(255, 255, 255, 0.5);
}

.indeterminate .fill {
	width: 30% !important;
	animation: indeterminate 1.6s cubic-bezier(0.65, 0, 0.35, 1) infinite;
}

.error :is(.status, .count) {
	color: var(--red);
}

.error .fill {
	background: var(--red);
	box-shadow: 0 0 12px rgba(244, 67, 54, 0.5);
}

/* the log: a category per row ( e.g. a glTF, the GPU ) with its files or resources below it */

.log {
	display: flex;
	flex-direction: column;
	max-height: ${ LOG_ROWS * ROW_HEIGHT }px;
	margin-top: 4px;
	overflow: hidden;
	font: 12px var(--mono);
	transition: min-height 0.45s ${ EASING };
}

.row {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: 12px;
	height: ${ ROW_HEIGHT }px;
	color: rgba(255, 255, 255, 0.7);
	transition: color 1.2s ease, opacity 0.45s ease;
}

.row.child {
	margin-left: 5px;
	padding-left: 14px;
	border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.path {
	flex: 1;
}

.tag {
	flex-shrink: 0;
	font-size: 11px;
	font-weight: 600;
	letter-spacing: 0.06em;
	color: rgba(255, 255, 255, 0.3);
	transition: color 1.2s ease;
}

.row:is(.loading, .finishing) {
	color: #ffffff;
}

:is(.loading, .finishing) .tag {
	color: var(--accent);
}

.failed, .failed .tag {
	color: var(--red);
}

/* the icon: a spinning arc, which retracts when the file is loaded while a check draws itself in its place */

svg {
	flex-shrink: 0;
	width: 12px;
	height: 12px;
	overflow: visible;
	fill: none;
	stroke-width: 1.5;
	stroke-linecap: round;
	stroke-linejoin: round;
}

svg * {
	opacity: 0;
}

.ring {
	stroke: rgba(0, 170, 255, 0.2);
}

.arc {
	stroke: var(--accent);
	stroke-dasharray: 28 72;
	transform-origin: 6px 6px;
	will-change: transform;
}

.check, .cross {
	stroke-dasharray: 100;
	stroke-dashoffset: 100;
}

:is(.loading, .finishing) :is(.ring, .arc) {
	opacity: 1;
}

.loading .arc {
	animation: spin 0.8s linear infinite;
}

.finishing .arc {
	animation: spin 0.8s linear infinite, retract 0.35s ease-in forwards;
}

.finishing .ring {
	animation: fade 0.35s ease-in forwards;
}

.done .check, .failed .cross {
	opacity: 1;
	animation: draw 0.45s cubic-bezier(0.65, 0, 0.35, 1) 0.15s forwards;
}

.done .check {
	stroke: var(--accent);
}

.failed .cross {
	stroke: var(--red);
}

@keyframes spin {
	to { transform: rotate(360deg); }
}

@keyframes retract {
	80% { opacity: 1; }
	to { stroke-dasharray: 0 100; opacity: 0; }
}

@keyframes fade {
	to { opacity: 0; }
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

const reducedMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' );

// blob and data URIs are embedded in a file which is already listed

const isListed = ( url ) => /^(blob|data):/.test( url ) === false;

// a loader may start the URL it received while its inner file loader starts the URL with the loader path

const isSameFile = ( a, b ) => a === b || a.endsWith( '/' + b ) || b.endsWith( '/' + a );

// files which load other files, e.g. the textures and buffers of a glTF

const isContainer = ( url ) => /\.(gltf|glb|fbx|obj|mtl|dae|usdz|vrm|3mf)$/i.test( url.split( /[?#]/ )[ 0 ] );

function getName( url, parts = 1 ) {

	// the file name, or the file with its folders, e.g. textures/wood.ktx2

	const name = url.split( /[?#]/ )[ 0 ].split( '/' ).filter( Boolean ).slice( - parts ).join( '/' );

	try {

		return decodeURIComponent( name );

	} catch {

		return name;

	}

}

function getExtension( url ) {

	const name = getName( url );
	const index = name.lastIndexOf( '.' );

	return index !== - 1 ? name.slice( index + 1 ).toUpperCase() : '';

}

function getAssetName( url ) {

	// hashed file names are shown as their asset type

	const extension = getExtension( url );
	const type = ASSET_TYPES[ extension.toLowerCase() ];

	return type !== undefined ? `${ type } · ${ extension }` : getName( url );

}

function getCallName( call ) {

	// the render or compute call which created a resource

	if ( call.computeNode ) return call.computeNode.name || 'Compute';

	const { scene, camera } = call;

	return scene.name || ( scene.material && scene.material.name ) || camera.name || ( scene.isQuadMesh ? 'Quad Mesh' : scene.type );

}

function formatBytes( bytes ) {

	if ( bytes < 1024 ) return `${ bytes } B`;
	if ( bytes < 1048576 ) return `${ ( bytes / 1024 ).toFixed( 1 ) } KB`;

	return `${ ( bytes / 1048576 ).toFixed( 1 ) } MB`;

}

function createItem( item ) {

	return { url: null, parent: null, label: '', tag: '', asset: '', detail: '', count: 1, loaded: 0, total: 0, failed: false, completedAt: 0, ...item };

}

function setText( element, text ) {

	if ( element.textContent !== text ) element.textContent = text;

}

/**
 * A loading screen for the startup of an app. When shown, it lists the files loaded by the default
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
		this._log = query( '.log' );

		// the loads: an item per file or GPU resource type, a category is an item without parent

		this._files = 0;
		this._loadedFiles = 0;
		this._failed = 0;
		this._resources = 0;
		this._lastUrl = '';
		this._failedUrl = '';
		this._pending = []; // in start order
		this._completed = []; // newest first
		this._startup = null; // the GPU, until the first frame
		this._endTimeout = null;

		// the log: a row per shown item

		this._rows = new Map(); // item -> row
		this._rowItems = new WeakMap(); // row -> item
		this._order = []; // the items of the rows in their order
		this._logHeight = 0;
		this._logTimeout = null;
		this._expireTimeout = null;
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

		if ( this.visible || this._disposed ) return this;

		if ( styleSheet === null ) {

			styleSheet = new CSSStyleSheet();
			styleSheet.replaceSync( STYLE );

		}

		this.domElement.shadowRoot.adoptedStyleSheets = [ styleSheet ];

		document.body.appendChild( this.domElement );

		this.visible = true;
		this._overlay.classList.add( 'visible' );

		this._startup = createItem( { label: 'GPU', tag: 'GPU', asset: 'Preparing Scene' } );
		this._startup.groups = new Map();
		this._startup.seen = new WeakSet();

		this._pending.push( this._startup );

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
		clearTimeout( this._logTimeout );
		clearTimeout( this._expireTimeout );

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

		const { itemStart, itemEnd, itemError } = manager;
		const { beginRender } = info;
		const scope = this;

		manager.itemStart = function ( url ) {

			itemStart.call( this, url );
			scope._onStart( url );

		};

		manager.itemEnd = function ( url ) {

			itemEnd.call( this, url );
			scope._onEnd( url );

		};

		manager.itemError = function ( url ) {

			itemError.call( this, url );
			scope._onError( url );

		};

		// the first render on the screen ends the GPU startup

		info.beginRender = function ( scene, camera, renderTarget, ...args ) {

			beginRender.call( this, scene, camera, renderTarget, ...args );

			if ( renderTarget === null || renderTarget.isPostProcessingRenderTarget === true ) scope._finishStartup();

		};

		this._untrack = () => {

			Object.assign( manager, { itemStart, itemEnd, itemError } );

			delete info.beginRender;

			this._untrack = () => {};

		};

	}

	/**
	 * Returns the pending item of a file.
	 *
	 * @private
	 * @param {string} url - The URL of the file.
	 * @return {Object|undefined} The item.
	 */
	_findPending( url ) {

		return this._pending.find( ( item ) => item.url !== null && isSameFile( item.url, url ) );

	}

	/**
	 * Marks an item as completed.
	 *
	 * @private
	 * @param {Object} item - The item.
	 */
	_complete( item ) {

		// a completed item leaves the log some seconds later, an update keeps it

		item.completedAt = performance.now();

		const index = this._pending.indexOf( item );

		if ( index !== - 1 ) this._pending.splice( index, 1 );

		// an updated item keeps its place, so the rows don't cross each other

		if ( this._completed.includes( item ) === false ) this._completed.unshift( item );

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
		this._lastUrl = url;

		if ( isListed( url ) ) {

			// a loader and its inner file loader start the same file, it's listed once

			const item = this._findPending( url );

			if ( item !== undefined ) {

				item.count ++;

				if ( url.length > item.url.length ) item.url = url;

			} else {

				// the last pending container in the same folder or in a folder above, e.g. the glTF of a texture

				const parent = this._pending.findLast( ( item ) => item.url !== null && isContainer( item.url ) && url.startsWith( item.url.slice( 0, item.url.lastIndexOf( '/' ) + 1 ) ) ) || null;

				if ( parent !== null ) parent.total ++;

				this._pending.push( createItem( { url, parent } ) );

			}

		}

		this._update();

	}

	/**
	 * Called when the loading manager has loaded a file, or failed to.
	 *
	 * @private
	 * @param {string} url - The URL of the file.
	 */
	_onEnd( url ) {

		const item = this._findPending( url );

		if ( item !== undefined && -- item.count === 0 ) {

			if ( item.parent !== null ) item.parent.loaded ++;

			this._complete( item );

		}

		this._loadedFiles = Math.min( this._loadedFiles + 1, this._files );

		this._update();
		this._checkEnd();

	}

	/**
	 * Called when the loading manager failed to load a file.
	 *
	 * @private
	 * @param {string} url - The URL of the file.
	 */
	_onError( url ) {

		const item = this._findPending( url );

		if ( item !== undefined ) item.failed = true;

		this._failed ++;
		this._failedUrl = url;

	}

	/**
	 * Lists the GPU resources created since the last call.
	 *
	 * @private
	 */
	_updateResources() {

		// the resources created since the last frame, grouped by type

		const startup = this._startup;

		let changed = false;

		for ( const resource of this.renderer.info.resources ) {

			if ( startup.seen.has( resource ) ) continue;

			startup.seen.add( resource );

			const [ tag, label ] = RESOURCE_TYPES[ resource.type ] || [ resource.type.toUpperCase(), resource.type ];

			let group = startup.groups.get( resource.type );

			if ( group === undefined ) {

				group = createItem( { parent: startup, label, tag, resources: 0, size: 0 } );

				startup.groups.set( resource.type, group );

			}

			group.resources ++;
			group.size += resource.size;
			group.detail = `${ group.resources } · ${ formatBytes( group.size ) }`;

			this._complete( group );

			// the resource with its name, e.g. a pipeline, or with the call which created it

			const name = resource.name || ( resource.creator !== null ? resource.creator.map( getCallName ).join( ' / ' ) : '' );

			if ( name !== '' ) startup.asset = `${ label } · ${ name }`;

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

		if ( this._startup === null ) return;

		this._updateResources();
		this._complete( this._startup );

		this._startup = null;

		this._update();
		this._checkEnd();

	}

	/**
	 * Ends the loading when the files are loaded and the first frame is drawn, and nothing else starts meanwhile.
	 *
	 * @private
	 */
	_checkEnd() {

		if ( this._loadedFiles < this._files || this._startup !== null ) return;

		clearTimeout( this._endTimeout );

		this._endTimeout = setTimeout( () => this._finish(), END_DELAY );

	}

	/**
	 * Shows 100% and the last rows of the log, then fades out.
	 *
	 * @private
	 */
	_finish() {

		// the loading screen shows 100% and its last rows, then fades out

		this.visible = false;
		this._untrack();

		const failed = this._failed > 0;

		this._overlay.classList.remove( 'indeterminate' );
		this._overlay.classList.toggle( 'error', failed );

		this._status.textContent = failed ? 'Failed to load' : 'Finalizing';

		if ( failed ) {

			this._count.textContent = `${ this._failed } of ${ this._files } failed`;
			this._asset.textContent = getName( this._failedUrl );

		}

		this._targetProgress = 1;

		// wait two frames so that 100% is painted before the first heavy frame of the scene

		requestAnimationFrame( () => requestAnimationFrame( () => {

			const deadline = performance.now() + 1500;

			const hide = () => {

				// the log ends its steps, for at most some seconds

				if ( this._logTimeout !== null && performance.now() < deadline ) {

					this._hideTimeout = setTimeout( hide, 100 );
					return;

				}

				this._overlay.classList.remove( 'visible' );
				this._showParameters();

				this._hideTimeout = setTimeout( () => this.dispose(), FADE_DURATION );

			};

			this._hideTimeout = setTimeout( hide, failed ? 2000 : 300 );

		} ) );

	}

	/**
	 * Called every frame while the loading screen is shown.
	 *
	 * @private
	 * @param {number} time - The time of the frame.
	 */
	_tick( time ) {

		const renderer = this.renderer;

		if ( this._startup !== null ) {

			if ( renderer.initialized ) this._startup.label = `GPU · ${ renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2' }`;

			this._updateResources();

		}

		// the parameters of the inspector can be created while loading

		if ( this.visible ) this._hideParameters();

		// the progress moves smoothly to its target

		const delta = this._time > 0 ? ( time - this._time ) / 1000 : 0;

		this._time = time;
		this._progress += ( this._targetProgress - this._progress ) * ( 1 - Math.exp( - delta / 0.2 ) );

		if ( this._targetProgress - this._progress < 0.001 ) this._progress = this._targetProgress;

		if ( this._files > 0 ) {

			setText( this._percent.firstChild, `${ Math.round( this._progress * 100 ) }` );
			setText( this._percent.lastChild, '%' );

		}

		this._fill.style.width = `${ ( this._files > 0 ? this._progress : 1 ) * 100 }%`;

	}

	/**
	 * Updates the header and the log after a change of the loads.
	 *
	 * @private
	 */
	_update() {

		const files = this._files > 0;

		// a loaded file can reveal other files to load, e.g. the textures of a material: the progress stays below 100%
		// until the loading ends and never goes back

		this._targetProgress = Math.max( this._targetProgress, files ? Math.min( this._loadedFiles / this._files, 0.95 ) : 0 );

		setText( this._status, files || this._startup === null ? 'Loading' : 'Preparing' );
		setText( this._count, files ? `${ this._loadedFiles } / ${ this._files }` : `${ this._resources } resources` );

		// without files the progress is unknown, the GPU memory is shown instead

		this._overlay.classList.toggle( 'indeterminate', files === false );

		if ( files === false ) {

			const megabytes = this.renderer.info.memory.total / 1048576;

			setText( this._percent.firstChild, megabytes < 10 ? megabytes.toFixed( 1 ) : `${ Math.round( megabytes ) }` );
			setText( this._percent.lastChild, 'MB' );

		}

		const { current } = this._getItems();

		setText( this._asset, current === undefined ? getAssetName( this._lastUrl ) : current.url === null ? current.asset : getAssetName( current.url ) );

		this._updateLog();

	}

	/**
	 * Starts the next step of the log, unless a step is running.
	 *
	 * @private
	 */
	_updateLog() {

		// a running step continues with the latest items when it ends

		if ( this._logTimeout === null ) this._stepLog();

	}

	/**
	 * Returns the items of the log in their order, and the item loading now.
	 *
	 * @private
	 * @return {{items: Array<Object>, current: Object|undefined}} The items.
	 */
	_getItems() {

		// a row per category: the pending ones stay on top in the order they started in, a completed one gets its
		// check and is pushed below them. The children fill the other rows in the order of the categories: the
		// oldest pending child ( likely the next one to finish ) and the children completed some seconds ago

		const now = performance.now();

		const roots = [ ...this._pending, ...this._completed ].filter( ( item ) => item.parent === null ).slice( 0, LOG_ROWS );
		const items = [];

		let free = LOG_ROWS - roots.length;

		for ( const root of roots ) {

			const children = [
				...this._pending.filter( ( item ) => item.parent === root ).slice( 0, 1 ),
				...this._completed.filter( ( item ) => item.parent === root && now - item.completedAt < COMPLETED_DURATION )
			].slice( 0, Math.max( free, 0 ) );

			items.push( root, ...children );

			free -= children.length;

		}

		// the most specific item loading now, files first

		const current = roots.find( ( item ) => item.url !== null && item.completedAt === 0 ) || roots.find( ( item ) => item.completedAt === 0 );
		const child = current !== undefined ? this._pending.find( ( item ) => item.parent === current ) : undefined;

		return { items, current: child || current };

	}

	/**
	 * Moves the log one step closer to its items.
	 *
	 * @private
	 */
	_stepLog() {

		// the log follows the items one step at a time, like a list which is typed: a step either draws checks or
		// moves rows, never both, the next step waits for the animations of this one

		this._logTimeout = null;

		const { items } = this._getItems();
		const animate = this._overlay.classList.contains( 'visible' ) && reducedMotion.matches === false;

		// a loaded file gets its check where it is, before the next row pushes it down

		const checks = [];

		for ( const [ item, row ] of this._rows ) {

			if ( this._updateRow( row, item, animate ) ) checks.push( ...row.getAnimations( { subtree: true } ) );

		}

		if ( checks.length > 0 ) {

			this._waitStep( checks, CHECK_DELAY );

		} else {

			const animations = [];

			// the rows follow the order of the items ( rare, the rows keep their places )

			const order = items.filter( ( item ) => this._rows.has( item ) );
			const shown = this._order.filter( ( item ) => items.includes( item ) );

			if ( order.some( ( item, i ) => item !== shown[ i ] ) ) {

				animations.push( ...this._reorderRows( order, animate ) );

			}

			// the rows of the files loaded some seconds ago fade out, the categories stay

			const now = performance.now();

			for ( const [ item, row ] of this._rows ) {

				if ( items.includes( item ) === false && item.parent !== null && item.completedAt > 0 && now - item.completedAt >= COMPLETED_DURATION ) {

					animations.push( ...this._closeRow( item, row, animate, true ) );

				}

			}

			// the next new item is pushed into the list, like a new line: it opens its place and pushes the rows below it

			const index = items.findIndex( ( item ) => this._rows.has( item ) === false );

			if ( index !== - 1 ) {

				// the rows of the items which left the list stay until a push needs their place, the lowest one first

				let excess = this._rows.size + 1 - LOG_ROWS;

				for ( let i = this._order.length - 1; i >= 0 && excess > 0; i -- ) {

					const item = this._order[ i ];

					if ( items.includes( item ) || this._rows.has( item ) === false ) continue;

					animations.push( ...this._closeRow( item, this._rows.get( item ), animate ) );

					excess --;

				}

				animations.push( ...this._insertRow( items[ index ], items.slice( index + 1 ).find( ( item ) => this._rows.has( item ) ), animate ) );

			}

			if ( index !== - 1 || animations.length > 0 ) this._waitStep( animations, 0 );

		}

		// the next row to fade out

		let expiry = Infinity;

		for ( const item of this._rows.keys() ) {

			if ( item.parent !== null && item.completedAt > 0 ) expiry = Math.min( expiry, item.completedAt + COMPLETED_DURATION );

		}

		clearTimeout( this._expireTimeout );

		if ( expiry !== Infinity ) this._expireTimeout = setTimeout( () => this._updateLog(), Math.max( expiry - performance.now(), 0 ) + 20 );

		// the first rows are the brightest, the rows fade until they are transparent at the end of the list

		this._order = [];

		for ( const row of this._log.children ) {

			if ( row.classList.contains( 'closing' ) ) continue;

			row.style.opacity = Math.max( 1 - this._order.length / ( LOG_ROWS - 1 ), 0 );

			this._order.push( this._rowItems.get( row ) );

		}

		// the list only grows: once the loading screen has risen it doesn't go down when rows leave

		const height = Math.min( this._log.children.length, LOG_ROWS ) * ROW_HEIGHT;

		if ( height > this._logHeight ) {

			this._logHeight = height;
			this._log.style.minHeight = `${ height }px`;

		}

	}

	/**
	 * Starts the next step of the log when the animations of this step have ended.
	 *
	 * @private
	 * @param {Array<Animation>} animations - The animations of this step.
	 * @param {number} delay - The delay after the animations, in milliseconds.
	 */
	_waitStep( animations, delay ) {

		// with a busy main thread the animations start later than the step which created them, the next step waits
		// until they have ended

		this._logTimeout = - 1;

		const finite = animations.filter( ( animation ) => animation.effect.getComputedTiming().endTime !== Infinity );

		Promise.all( finite.map( ( animation ) => animation.finished.catch( () => {} ) ) ).then( () => {

			if ( this._disposed === false ) this._logTimeout = setTimeout( () => this._stepLog(), delay );

		} );

	}

	/**
	 * Inserts the row of an item.
	 *
	 * @private
	 * @param {Object} item - The item.
	 * @param {Object|undefined} next - The item of the row below.
	 * @param {boolean} animate - Whether the row opens its place.
	 * @return {Array<Animation>} The animations.
	 */
	_insertRow( item, next, animate ) {

		const row = document.createElement( 'div' );
		row.className = item.parent !== null ? 'row child' : 'row';
		row.innerHTML = ROW_HTML;

		// every row comes in loading, a loaded file gets its check when the row has landed, in a next step

		this._updateRow( row, item, false, true );

		this._log.insertBefore( row, next !== undefined ? this._rows.get( next ) : null );
		this._rows.set( item, row );
		this._rowItems.set( row, item );

		if ( animate === false ) return [];

		return [ row.animate( [
			{ height: '0px', clipPath: 'inset(0 0 100% 0)' },
			{ height: `${ ROW_HEIGHT }px`, clipPath: 'inset(0 0 0 0)' }
		], { duration: PUSH_DURATION, easing: EASING } ) ];

	}

	/**
	 * Removes the row of an item.
	 *
	 * @private
	 * @param {Object} item - The item.
	 * @param {HTMLDivElement} row - The row.
	 * @param {boolean} animate - Whether the row closes its place.
	 * @param {boolean} [fade=false] - Whether the row fades out before.
	 * @return {Array<Animation>} The animations.
	 */
	_closeRow( item, row, animate, fade = false ) {

		this._rows.delete( item );

		if ( animate === false ) {

			row.remove();
			return [];

		}

		row.classList.add( 'closing' );

		// a row which expired fades out before it closes, a row pushed out of the list just closes

		const keyframes = fade ? [
			{ height: `${ ROW_HEIGHT }px`, opacity: row.style.opacity },
			{ height: `${ ROW_HEIGHT }px`, opacity: 0, offset: 0.6 },
			{ height: '0px', opacity: 0 }
		] : [
			{ height: `${ ROW_HEIGHT }px`, clipPath: 'inset(0 0 0 0)' },
			{ height: '0px', clipPath: 'inset(0 0 100% 0)' }
		];

		const animation = row.animate( keyframes, { duration: fade ? PUSH_DURATION * 2 : PUSH_DURATION, easing: EASING, fill: 'forwards' } );
		animation.onfinish = () => row.remove();

		return [ animation ];

	}

	/**
	 * Moves the rows to the order of their items.
	 *
	 * @private
	 * @param {Array<Object>} order - The items in their order.
	 * @param {boolean} animate - Whether the rows slide to their places.
	 * @return {Array<Animation>} The animations.
	 */
	_reorderRows( order, animate ) {

		// FLIP: the rows slide from where they are seen now to their new place

		const tops = new Map();

		if ( animate ) {

			for ( const row of this._rows.values() ) tops.set( row, row.getBoundingClientRect().top );

		}

		for ( const row of this._log.querySelectorAll( '.closing' ) ) row.remove();

		// the rows which left the list move with their category, after its last row

		const rootOf = ( item ) => item.parent || item;
		const sequence = [ ...order ];

		for ( const item of this._order ) {

			if ( order.includes( item ) || this._rows.has( item ) === false ) continue;

			const index = sequence.findLastIndex( ( other ) => rootOf( other ) === rootOf( item ) );

			sequence.splice( index !== - 1 ? index + 1 : sequence.length, 0, item );

		}

		for ( const item of sequence ) this._log.appendChild( this._rows.get( item ) );

		const animations = [];

		for ( const [ row, top ] of tops ) {

			const offset = top - row.getBoundingClientRect().top;

			if ( offset !== 0 ) {

				animations.push( row.animate( [
					{ transform: `translateY(${ offset }px)` },
					{ transform: 'none' }
				], { duration: PUSH_DURATION, easing: EASING } ) );

			}

		}

		return animations;

	}

	/**
	 * Updates the texts and the status of a row.
	 *
	 * @private
	 * @param {HTMLDivElement} row - The row.
	 * @param {Object} item - The item.
	 * @param {boolean} animate - Whether a check is drawn.
	 * @param {boolean} [loading=false] - Whether the row is shown as loading.
	 * @return {boolean} Whether a check is drawn.
	 */
	_updateRow( row, item, animate, loading = false ) {

		setText( row.children[ 1 ], item.url === null ? item.label : getName( item.url, item.parent !== null ? 1 : 2 ) );
		setText( row.children[ 2 ], item.total > 0 ? `${ item.loaded } / ${ item.total }` : item.detail );
		setText( row.children[ 3 ], item.url === null ? item.tag : getExtension( item.url ) );

		// returns whether the check of a loaded file is drawn

		const status = loading || item.completedAt === 0 ? 'loading' : item.failed ? 'failed' : 'done';

		if ( row.classList.contains( status ) ) return false;

		const wasLoading = row.classList.contains( 'loading' );

		row.classList.remove( 'loading', 'done', 'failed' );
		row.classList.add( status );

		if ( wasLoading === false || animate === false ) return false;

		// the spinner retracts while the check draws itself

		row.classList.add( 'finishing' );

		setTimeout( () => row.classList.remove( 'finishing' ), 900 );

		return true;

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
