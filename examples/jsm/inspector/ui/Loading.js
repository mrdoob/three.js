import { DefaultLoadingManager } from 'three';
import { setText } from './utils.js';

// The default loading manager is tracked from the moment the inspector is imported,
// so the loads started before `new Inspector()` are counted too.

const listeners = new Set();

const state = {
	loaded: 0, // units: a file, the GPU startup
	total: 0,
	files: 0,
	loadedFiles: 0,
	resources: 0,
	failed: 0,
	url: '',
	failedUrl: '',
	pending: [], // items in start order
	completed: [], // items, newest first
	active: false
};

let endTimeout = null;
let nextId = 0;

const reducedMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' );

const PUSH_DURATION = 450;
const SESSION_END_DELAY = 500; // a session ends when nothing was loaded meanwhile
const CHECK_DURATION = 500; // the pause after the check of a loaded file is drawn, before the next push
const COMPLETED_DURATION = 2500; // how long a completed item stays in the log
const LOG_ROWS = 10;

const ROW_HTML = `<span class="loading-row-icon"><svg viewBox="0 0 12 12">
	<circle class="track" cx="6" cy="6" r="4.75" />
	<circle class="arc" cx="6" cy="6" r="4.75" pathLength="100" />
	<path class="mark check" d="M2.8 6.4 5.1 8.6 9.3 3.7" pathLength="100" />
	<path class="mark cross" d="M3.6 3.6 8.4 8.4 M8.4 3.6 3.6 8.4" pathLength="100" />
</svg></span><span class="loading-row-path"></span><span class="loading-row-count"></span><span class="loading-row-ext"></span>`;

// blob and data URIs are embedded in a file which is already listed

const isListed = ( url ) => /^(blob|data):/.test( url ) === false;

// a loader may start the URL it received while its inner file loader starts the URL with the loader path

const isSameFile = ( a, b ) => a === b || a.endsWith( '/' + b ) || b.endsWith( '/' + a );

// files which load other files, e.g. the textures and buffers of a glTF

const isContainer = ( url ) => /\.(gltf|glb|fbx|obj|mtl|dae|usdz|vrm|3mf)$/i.test( url.split( /[?#]/ )[ 0 ] );

function getParent( url ) {

	// the last pending container in the same folder or in a folder above

	for ( let i = state.pending.length - 1; i >= 0; i -- ) {

		const item = state.pending[ i ];

		if ( item.url !== null && isContainer( item.url ) && url.startsWith( item.url.slice( 0, item.url.lastIndexOf( '/' ) + 1 ) ) ) return item;

	}

	return null;

}

function notify( type ) {

	for ( const listener of listeners ) listener( type );

}

function beginSession() {

	if ( endTimeout !== null ) {

		// examples often load in sequence ( e.g. the environment and then the model, a material and then its
		// textures ), loads that start shortly after the previous ones ended continue the same session

		clearTimeout( endTimeout );
		endTimeout = null;

	} else if ( state.active === false ) {

		state.loaded = 0;
		state.total = 0;
		state.files = 0;
		state.loadedFiles = 0;
		state.resources = 0;
		state.failed = 0;
		state.pending.length = 0;
		state.completed.length = 0;
		state.active = true;

		notify( 'start' );

	}

}

function finishUnits( count ) {

	state.loaded = Math.min( state.loaded + count, state.total );

	notify( 'progress' );

	if ( state.loaded === state.total && endTimeout === null ) {

		endTimeout = setTimeout( () => {

			endTimeout = null;

			state.active = false;

			notify( 'end' );

		}, SESSION_END_DELAY );

	}

}

function createItem( parent, url = null, label = '', tag = '', asset = '' ) {

	return { id: nextId ++, url, label, tag, asset, detail: '', parent, count: 1, loaded: 0, total: 0, failed: false, completedAt: 0 };

}

function completeItem( item ) {

	const index = state.pending.indexOf( item );

	if ( index !== - 1 ) state.pending.splice( index, 1 );

	// the completed items leave the log some seconds later, an update keeps them

	item.completedAt = performance.now();

	// a completed item which is updated keeps its place, so the rows don't cross each other

	if ( state.completed.includes( item ) ) return;

	state.completed.unshift( item );
	state.completed.length = Math.min( state.completed.length, 64 );

}

// files

function trackManager( manager ) {

	const { itemStart, itemEnd, itemError } = manager;

	manager.itemStart = function ( url ) {

		itemStart.call( this, url );

		beginSession();

		state.total ++;
		state.files ++;

		if ( isListed( url ) ) {

			// a loader and its inner file loader start the same file, list it once

			const item = state.pending.find( ( item ) => item.url !== null && isSameFile( item.url, url ) );

			if ( item !== undefined ) {

				item.count ++;

				if ( url.length > item.url.length ) item.url = url;

			} else {

				const parent = getParent( url );

				if ( parent !== null ) parent.total ++;

				state.url = url;
				state.pending.push( createItem( parent, url ) );

			}

		}

		notify( 'progress' );

	};

	manager.itemEnd = function ( url ) {

		itemEnd.call( this, url );

		if ( state.active === false ) return;

		const item = state.pending.find( ( item ) => item.url !== null && isSameFile( item.url, url ) );

		if ( item !== undefined && -- item.count === 0 ) {

			if ( item.parent !== null ) item.parent.loaded ++;

			completeItem( item );

		}

		state.loadedFiles = Math.min( state.loadedFiles + 1, state.files );

		finishUnits( 1 );

	};

	manager.itemError = function ( url ) {

		itemError.call( this, url );

		if ( state.active ) {

			state.failed ++;
			state.failedUrl = url;

			const item = state.pending.find( ( item ) => item.url !== null && isSameFile( item.url, url ) );

			if ( item !== undefined ) item.failed = true;

		}

	};

}

trackManager( DefaultLoadingManager );

// GPU: from the creation of the inspector to the first frame of the renderer, e.g. while the renderer is initialized
// and the scene is prepared and compiled.
// The resources created meanwhile are read from renderer.info and grouped by the call which created them

const resourceTypes = {
	programs: [ 'PROGRAM', 'Programs' ],
	textures: [ 'TEXTURE', 'Textures' ],
	attributes: [ 'ATTRIBUTE', 'Attributes' ],
	indexAttributes: [ 'INDEX', 'Index Attributes' ],
	storageAttributes: [ 'STORAGE', 'Storage Buffers' ],
	indirectStorageAttributes: [ 'INDIRECT', 'Indirect Buffers' ],
	uniformBuffers: [ 'UNIFORM', 'Uniform Buffers' ],
	readbackBuffers: [ 'READBACK', 'Readback Buffers' ]
};

let startup = null;

function formatBytes( bytes ) {

	if ( bytes < 1024 ) return `${ bytes } B`;
	if ( bytes < 1048576 ) return `${ ( bytes / 1024 ).toFixed( 1 ) } KB`;

	return `${ ( bytes / 1048576 ).toFixed( 1 ) } MB`;

}

function beginStartup( label ) {

	beginSession();

	state.total ++;

	startup = createItem( null, null, label, 'GPU', 'Preparing Scene' );
	startup.groups = new Map();
	startup.seen = new WeakSet();

	state.pending.push( startup );

	notify( 'progress' );

}

function updateResources( info, getCreatorPath ) {

	if ( startup === null ) return;

	let changed = false;

	for ( const resource of info.resources ) {

		if ( startup.seen.has( resource ) ) continue;

		startup.seen.add( resource );

		const [ tag, name ] = resourceTypes[ resource.type ] || [ resource.type.toUpperCase(), resource.type ];

		let group = startup.groups.get( resource.type );

		if ( group === undefined ) {

			group = createItem( startup, null, name, tag );
			group.resources = 0;
			group.size = 0;

			startup.groups.set( resource.type, group );

		}

		group.resources ++;
		group.size += resource.size;
		group.detail = `${ group.resources } · ${ formatBytes( group.size ) }`;

		// the last resource with a name, e.g. the compute pipeline of a drawing pipeline, or the call which created it

		const label = resource.name || ( resource.creator !== null ? getCreatorPath( resource.creator ).join( ' / ' ) : '' );

		if ( label !== '' ) startup.asset = `${ name } · ${ label }`;

		state.resources ++;

		completeItem( group );

		changed = true;

	}

	if ( changed ) notify( 'progress' );

}

function finishStartup() {

	if ( startup === null ) return;

	const item = startup;

	startup = null;

	completeItem( item );
	finishUnits( 1 );

}

//

const assetTypes = {
	jpg: 'Texture', jpeg: 'Texture', png: 'Texture', webp: 'Texture', avif: 'Texture', ktx2: 'Compressed Texture',
	hdr: 'Environment Map', exr: 'Environment Map',
	glb: '3D Scene', gltf: '3D Scene', fbx: '3D Scene', obj: '3D Model', drc: '3D Model', bin: 'Geometry Buffer',
	mp3: 'Audio', ogg: 'Audio', wav: 'Audio',
	mp4: 'Video', webm: 'Video'
};

function getFileName( url ) {

	const path = url.split( /[?#]/ )[ 0 ];
	const name = path.slice( path.lastIndexOf( '/' ) + 1 ) || path;

	try {

		return decodeURIComponent( name );

	} catch {

		return name;

	}

}

function getPath( url ) {

	// the file with its folder, e.g. textures/wood.ktx2

	const parts = url.split( /[?#]/ )[ 0 ].split( '/' ).filter( Boolean );
	const path = parts.slice( - 2 ).join( '/' );

	try {

		return decodeURIComponent( path );

	} catch {

		return path;

	}

}

function getExtension( url ) {

	const name = getFileName( url );
	const index = name.lastIndexOf( '.' );

	return index !== - 1 ? name.slice( index + 1 ).toUpperCase() : '';

}

function getAssetName( url ) {

	// hashed file names are shown as their asset type

	const name = getFileName( url );
	const extension = name.slice( name.lastIndexOf( '.' ) + 1 ).toLowerCase();
	const type = assetTypes[ extension ];

	return type !== undefined ? `${ type } · ${ extension.toUpperCase() }` : name;

}

class Loading {

	constructor( profiler ) {

		this.overlay = document.createElement( 'div' );
		this.overlay.className = 'loading-overlay';
		this.overlay.innerHTML = `
<div class="loading-container" role="status">
	<div class="loading-header">
		<div class="loading-info">
			<span class="loading-status-row"><span class="loading-status">Loading</span><span class="loading-count"></span></span>
			<span class="loading-asset"></span>
		</div>
		<div class="loading-percent">0<span>%</span></div>
	</div>
	<div class="loading-track"><div class="loading-fill"></div></div>
	<div class="loading-log"></div>
</div>
`;

		// the overlay has its own layer, right above the canvas: the page info and the inspector stay visible

		this.domElement = document.createElement( 'div' );
		this.domElement.className = 'three-inspector loading-layer';
		this.domElement.append( this.overlay );

		this.bar = document.createElement( 'span' );
		this.bar.className = 'toggle-loading';

		profiler.toggleButton.append( this.bar );

		this.profiler = profiler;

		this.status = this.overlay.querySelector( '.loading-status' );
		this.asset = this.overlay.querySelector( '.loading-asset' );
		this.percent = this.overlay.querySelector( '.loading-percent' );
		this.fill = this.overlay.querySelector( '.loading-fill' );
		this.count = this.overlay.querySelector( '.loading-count' );
		this.log = this.overlay.querySelector( '.loading-log' );
		this.rows = new Map();
		this.order = [];
		this.rowItems = new Map();
		this.rowIds = new WeakMap();
		this.logTimeout = null;
		this.expireTimeout = null;
		this.logHeight = 0;
		this.disposed = false;

		// the shown progress follows the progress of the files over time

		this.progress = 0;
		this.targetProgress = 0;
		this.progressTime = 0;
		this.progressFrame = null;

		this._animateProgress = ( time ) => {

			const delta = Math.max( time - this.progressTime, 0 ) / 1000;

			this.progressTime = time;
			this.progress += ( this.targetProgress - this.progress ) * ( 1 - Math.exp( - delta / 0.2 ) );

			if ( Math.abs( this.targetProgress - this.progress ) < 0.001 ) this.progress = this.targetProgress;

			this.renderProgress();

			this.progressFrame = this.progress !== this.targetProgress ? requestAnimationFrame( this._animateProgress ) : null;

		};

		this.renderer = null;
		this.barTimeout = null;
		this.revealTimeout = null;
		this.hideTimeout = null;

		this._onChange = ( type ) => this.update( type );

		listeners.add( this._onChange );

		// the splash is shown right away for the first session, which lasts until the first frame of the renderer

		this.splash = true;

		beginStartup( 'GPU' );

		this.update( 'start' );

	}

	setVisible( value ) {

		this.overlay.classList.toggle( 'visible', value );

		// the parameters of the mini panel and their button appear when the loading is done, with a slower fade

		const domElement = this.profiler.domElement;

		if ( value === false && domElement.classList.contains( 'loading' ) ) {

			domElement.classList.add( 'revealing' );

			clearTimeout( this.revealTimeout );
			this.revealTimeout = setTimeout( () => domElement.classList.remove( 'revealing' ), 800 );

		}

		domElement.classList.toggle( 'loading', value );

	}

	startup( renderer, inspector ) {

		// called when the renderer is initialized, the resources it creates are listed until its first frame

		this.renderer = renderer;

		if ( startup === null ) return;

		startup.label = `GPU · ${ renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2' }`;

		const getCreatorPath = ( creator ) => inspector.getCreatorPath( creator );

		const poll = () => {

			if ( startup === null ) return;

			updateResources( renderer.info, getCreatorPath );

			requestAnimationFrame( poll );

		};

		poll();

		this._getCreatorPath = getCreatorPath;

	}

	frame() {

		if ( startup === null || this.renderer === null ) return;

		updateResources( this.renderer.info, this._getCreatorPath );
		finishStartup();

	}

	update( type ) {

		// after the splash, the loads are only shown by the bar of the toggle button

		if ( this.splash === false ) {

			this.updateBar( type );
			return;

		}

		const failed = type === 'end' && state.failed > 0;

		// the progress of the files, without files it is unknown and the GPU memory is shown instead

		const files = state.files > 0;

		if ( type === 'start' ) {

			clearTimeout( this.hideTimeout );

			// a new session, not one which continues the previous one

			if ( state.loaded === 0 ) {

				this.progress = 0;
				this.targetProgress = 0;

			}

			this.overlay.classList.remove( 'error' );
			this.bar.classList.add( 'visible' );

			if ( this.splash ) this.setVisible( true );

		} else if ( type === 'end' ) {

			// the splash fades out, the loads which start meanwhile or later only show the bar of the toggle button

			this.splash = false;

			this.overlay.classList.toggle( 'error', failed );
			this.status.textContent = failed ? 'Failed to load' : 'Finalizing';

			// wait two frames so that 100% is painted before the first heavy frame of the scene

			requestAnimationFrame( () => requestAnimationFrame( () => {

				// the log shows its last rows before the splash fades, for at most some seconds

				const deadline = performance.now() + 1500;

				const hide = () => {

					if ( this.logTimeout !== null && performance.now() < deadline ) {

						this.hideTimeout = setTimeout( hide, 100 );
						return;

					}

					this.setVisible( false );

					if ( state.active === false ) this.bar.classList.remove( 'visible' );

				};

				this.hideTimeout = setTimeout( hide, failed ? 2000 : 300 );

			} ) );

		}

		if ( type !== 'end' ) this.status.textContent = files || startup === null ? 'Loading' : 'Preparing';

		this.overlay.classList.toggle( 'indeterminate', files === false && type !== 'end' );

		// a loaded file can reveal other files to load, e.g. the textures of a material: the progress stops below 100%
		// until the session ends and never goes back, it moves smoothly between the values

		this.setProgress( type === 'end' ? 1 : files ? Math.min( state.loadedFiles / state.files, 0.95 ) : 0 );

		if ( files === false ) {

			const megabytes = this.renderer !== null ? this.renderer.info.memory.total / 1048576 : 0;

			this.percent.firstChild.textContent = megabytes < 10 ? megabytes.toFixed( 1 ) : Math.round( megabytes );
			this.percent.lastChild.textContent = 'MB';

		}

		this.count.textContent = failed ? `${ state.failed } of ${ state.files } failed` : files ? `${ state.loadedFiles } / ${ state.files }` : `${ state.resources } resources`;

		this.renderProgress();

		this.updateLog();

		const { current } = this.getItems();

		this.asset.textContent = failed ? getFileName( state.failedUrl ) : current === undefined ? getAssetName( state.url ) : current.url === null ? current.asset : getAssetName( current.url );

	}

	getItems() {

		// one category per root item, e.g. a glTF and its files, the GPU and its resources: the pending ones first, each
		// with its oldest pending child ( likely the next one to finish ) and its last completed children, then the completed ones

		// the same logic for the categories and their children: the pending ones stay on top in the order they
		// started in, a completed one stays lit, gets its check and is pushed below the pending ones. Every
		// category keeps its row, the children fill the other rows in the order of the categories

		const now = performance.now();
		const isShown = ( item ) => item.parent === null || now - item.completedAt < COMPLETED_DURATION; // the categories stay

		const roots = [
			...state.pending.filter( ( item ) => item.parent === null ),
			...state.completed.filter( ( item ) => item.parent === null )
		];

		// too many categories: the oldest completed ones leave

		roots.length = Math.min( roots.length, LOG_ROWS );

		let free = LOG_ROWS - roots.length;

		const items = [];

		for ( const root of roots ) {

			items.push( root );

			const children = state.pending.filter( ( item ) => item.parent === root ).slice( 0, 1 );

			for ( const item of state.completed ) {

				if ( item.parent === root && isShown( item ) ) children.push( item );

			}

			const count = Math.min( children.length, Math.max( free, 0 ) );

			items.push( ...children.slice( 0, count ) );

			free -= count;

		}

		items.length = Math.min( items.length, LOG_ROWS );

		// the most specific item loading now, files first

		const current = roots.find( ( item ) => item.url !== null && state.pending.includes( item ) ) || roots.find( ( item ) => state.pending.includes( item ) );
		const child = current !== undefined ? state.pending.find( ( item ) => item.parent === current ) : undefined;

		return { items, current: child || current };

	}

	updateLog() {

		// the log follows the list one step at a time, a running step continues with the latest list when it ends

		if ( this.logTimeout === null ) this.stepLog();

	}

	stepLog() {

		this.logTimeout = null;

		// the log stays as it is while the splash fades out, also when other loads start meanwhile

		if ( this.splash === false && ( state.active || this.overlay.classList.contains( 'visible' ) === false ) ) return;

		const { items } = this.getItems();
		const ids = items.map( ( item ) => item.id );
		const animate = this.overlay.classList.contains( 'visible' ) && reducedMotion.matches === false;

		for ( const item of items ) this.rowItems.set( item.id, item );

		// a step either draws checks or moves rows, never both: a check is drawn on a row which stands still

		const checks = [];

		for ( const [ id, row ] of this.rows ) {

			if ( this.updateRow( row, this.rowItems.get( id ), animate ) ) checks.push( ...row.getAnimations( { subtree: true } ) );

		}

		if ( checks.length > 0 ) {

			// the check of a loaded file appears first, the next movement waits until it is drawn and seen

			this.waitStep( checks, CHECK_DURATION );

		} else {

			const animations = [];

			// the rows follow the order of the list ( rare, the categories and the rows keep their places )

			const order = ids.filter( ( id ) => this.rows.has( id ) );

			if ( order.join() !== this.order.filter( ( id ) => ids.includes( id ) ).join() ) {

				animations.push( ...this.reorderRows( order, animate ) );

			}

			// the rows of the completed items fade out some seconds later, the categories stay

			const now = performance.now();

			for ( const [ id, row ] of this.rows ) {

				const item = this.rowItems.get( id );

				if ( ids.includes( id ) === false && item.parent !== null && state.pending.includes( item ) === false && now - item.completedAt >= COMPLETED_DURATION ) {

					animations.push( ...this.closeRow( row, animate, true ) );
					this.rows.delete( id );
					this.rowItems.delete( id );

				}

			}

			// the next new item is pushed into the list, like a new line: it opens its place and pushes the rows below it

			const index = items.findIndex( ( item ) => this.rows.has( item.id ) === false );

			if ( index !== - 1 ) {

				// the rows of the items which left the list stay until a push needs their place, the lowest one first

				let excess = this.rows.size + 1 - LOG_ROWS;

				for ( let i = this.order.length - 1; i >= 0 && excess > 0; i -- ) {

					const id = this.order[ i ];

					if ( ids.includes( id ) || this.rows.has( id ) === false ) continue;

					animations.push( ...this.closeRow( this.rows.get( id ), animate ) );
					this.rows.delete( id );
					this.rowItems.delete( id );

					excess --;

				}

				const item = items[ index ];
				const next = ids.slice( index + 1 ).find( ( id ) => this.rows.has( id ) );

				const row = document.createElement( 'div' );
				row.className = 'loading-row' + ( item.parent !== null ? ' child' : '' );
				row.innerHTML = ROW_HTML;

				// every row comes in loading, a loaded file gets its check when the row has landed, in a next step

				this.updateRow( row, item, false, animate );

				this.log.insertBefore( row, next !== undefined ? this.rows.get( next ) : null );
				this.rows.set( item.id, row );
				this.rowIds.set( row, item.id );

				if ( animate ) {

					animations.push( row.animate( [
						{ height: '0px', clipPath: 'inset(0 0 100% 0)' },
						{ height: '24px', clipPath: 'inset(0 0 0 0)' }
					], { duration: PUSH_DURATION, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' } ) );

				}

				this.waitStep( animations, 0 );

			} else if ( animations.length > 0 ) {

				this.waitStep( animations, 0 );

			}

			// the log catches up with the list by skipping the files which already left it

		}

		// the next completed row to fade out

		let expiry = Infinity;

		for ( const [ id ] of this.rows ) {

			const item = this.rowItems.get( id );

			if ( item.parent !== null && state.pending.includes( item ) === false ) expiry = Math.min( expiry, item.completedAt + COMPLETED_DURATION );

		}

		clearTimeout( this.expireTimeout );

		if ( expiry !== Infinity ) this.expireTimeout = setTimeout( () => this.updateLog(), Math.max( expiry - performance.now(), 0 ) + 20 );

		// the ids of the shown rows in their order

		this.order = [];

		for ( const row of this.log.children ) {

			if ( row.classList.contains( 'closing' ) === false ) this.order.push( this.rowIds.get( row ) );

		}

		// the list only grows: once the loading has risen it doesn't go down when rows leave

		const height = Math.min( this.log.children.length, LOG_ROWS ) * 24; // with the rows which are closing

		if ( height > this.logHeight ) {

			this.logHeight = height;
			this.log.style.minHeight = `${ height }px`;

		}

		// the first rows are the brightest, the rows fade until they are transparent at the end of the list

		let position = 0;

		for ( const row of this.log.children ) {

			if ( row.classList.contains( 'closing' ) ) continue;

			row.style.opacity = Math.max( 1 - position ++ / ( LOG_ROWS - 1 ), 0 );

		}

	}

	setProgress( target ) {

		this.targetProgress = Math.max( this.targetProgress, target );

		if ( this.progressFrame === null && this.progress !== this.targetProgress ) {

			this.progressTime = performance.now();
			this.progressFrame = requestAnimationFrame( this._animateProgress );

		}

	}

	renderProgress() {

		const files = state.files > 0;

		if ( files ) {

			this.percent.firstChild.textContent = Math.round( this.progress * 100 );
			this.percent.lastChild.textContent = '%';

		}

		this.fill.style.width = `${ ( files ? this.progress : 1 ) * 100 }%`;

		if ( this.splash ) this.bar.style.width = `${ this.progress * 100 }%`;

	}

	updateBar( type ) {

		if ( type === 'start' ) {

			clearTimeout( this.barTimeout );
			this.bar.classList.add( 'visible' );

		}

		this.bar.style.width = `${ ( type === 'end' ? 1 : state.files > 0 ? state.loadedFiles / state.files : 0 ) * 100 }%`;

		if ( type === 'end' ) this.barTimeout = setTimeout( () => this.bar.classList.remove( 'visible' ), 400 );

	}

	waitStep( animations, delay ) {

		// the next step starts when the animations of this step have ended: with a busy main thread the
		// animations start later than the step which created them, a timer alone would start the next step too soon

		this.logTimeout = - 1;

		const finite = animations.filter( ( animation ) => animation.effect !== null && animation.effect.getComputedTiming().endTime !== Infinity );

		Promise.all( finite.map( ( animation ) => animation.finished.catch( () => {} ) ) ).then( () => {

			if ( this.disposed ) return;

			this.logTimeout = setTimeout( () => this.stepLog(), delay );

		} );

	}

	updateRow( row, item, animate, loading = false ) {

		setText( row.children[ 1 ], item.url === null ? item.label : item.parent !== null ? getFileName( item.url ) : getPath( item.url ) );
		setText( row.children[ 2 ], item.total > 0 ? `${ item.loaded } / ${ item.total }` : item.detail || '' );
		setText( row.children[ 3 ], item.url === null ? item.tag : getExtension( item.url ) );

		return this.setStatus( row, loading || state.pending.includes( item ) ? 'loading' : item.failed ? 'failed' : 'done', animate );

	}

	closeRow( row, animate, fade = false ) {

		if ( animate === false ) {

			row.remove();
			return [];

		}

		row.classList.add( 'closing' );

		// an expired row fades out before it closes, a row pushed out of the list just closes

		const keyframes = fade ? [
			{ height: '24px', opacity: row.style.opacity },
			{ height: '24px', opacity: 0, offset: 0.6 },
			{ height: '0px', opacity: 0 }
		] : [
			{ height: '24px', clipPath: 'inset(0 0 0 0)' },
			{ height: '0px', clipPath: 'inset(0 0 100% 0)' }
		];

		const animation = row.animate( keyframes, { duration: fade ? PUSH_DURATION * 2 : PUSH_DURATION, easing: 'cubic-bezier(0.33, 1, 0.68, 1)', fill: 'forwards' } );
		animation.onfinish = () => row.remove();

		return [ animation ];

	}

	reorderRows( list, animate ) {

		let order = list;

		// FLIP: the rows slide from where they are seen now to their new place

		const tops = new Map();

		if ( animate ) {

			for ( const row of this.rows.values() ) tops.set( row, row.getBoundingClientRect().top );

		}

		for ( const row of this.log.querySelectorAll( '.closing' ) ) row.remove();

		// the rows which left the list move with their category, after its last row

		const rootOf = ( id ) => {

			const item = this.rowItems.get( id );

			return item.parent !== null ? item.parent : item;

		};

		const sequence = [ ...order ];

		for ( const id of this.order ) {

			if ( order.includes( id ) || this.rows.has( id ) === false ) continue;

			const root = rootOf( id );

			let index = sequence.length;

			for ( let i = sequence.length - 1; i >= 0; i -- ) {

				if ( rootOf( sequence[ i ] ) === root ) {

					index = i + 1;
					break;

				}

			}

			sequence.splice( index, 0, id );

		}

		order = sequence;

		for ( const id of order ) this.log.appendChild( this.rows.get( id ) );

		const animations = [];

		if ( animate === false ) return animations;

		for ( const [ row, top ] of tops ) {

			const offset = top - row.getBoundingClientRect().top;

			if ( offset !== 0 ) {

				animations.push( row.animate( [
					{ transform: `translateY(${ offset }px)` },
					{ transform: 'none' }
				], { duration: PUSH_DURATION, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' } ) );

			}

		}

		return animations;

	}

	setStatus( row, status, animate ) {

		const current = row.classList.contains( 'loading' ) ? 'loading' : row.classList.contains( 'failed' ) ? 'failed' : row.classList.contains( 'done' ) ? 'done' : null;

		if ( current === status ) return false;

		row.classList.remove( 'loading', 'done', 'failed' );
		row.classList.add( status );

		if ( current !== 'loading' || animate === false ) return false;

		// a loaded file turns its spinner into a check where it is, before the next row pushes it down

		row.classList.add( 'finishing' );

		setTimeout( () => row.classList.remove( 'finishing' ), 900 );

		return true;

	}

	dispose() {

		this.disposed = true;

		listeners.delete( this._onChange );

		cancelAnimationFrame( this.progressFrame );

		clearTimeout( this.hideTimeout );
		clearTimeout( this.barTimeout );
		clearTimeout( this.logTimeout );
		clearTimeout( this.expireTimeout );
		clearTimeout( this.revealTimeout );

		this.profiler.domElement.classList.remove( 'loading', 'revealing' );
		this.domElement.remove();
		this.bar.remove();

	}

}

export { Loading };
