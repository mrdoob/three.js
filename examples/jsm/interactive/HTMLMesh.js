import {
	CanvasTexture,
	LinearFilter,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	SRGBColorSpace,
	Color
} from 'three';

const _mouseEvents = [ 'mousedown', 'mousemove', 'mouseup', 'click' ];
const _pointerEvents = [ 'pointerdown', 'pointermove', 'pointerup' ];

/**
 * This class can be used to render a DOM element onto a canvas and use it as a texture
 * for a plane mesh.
 *
 * A typical use case for this class is to render the GUI of `lil-gui` as a texture so it
 * is compatible for VR.
 *
 * ```js
 * const gui = new GUI( { width: 300 } ); // create lil-gui instance
 *
 * const mesh = new HTMLMesh( gui.domElement );
 * scene.add( mesh );
 * ```
 *
 * The pointer and mouse events of the mesh are forwarded to the DOM element. Like in a browser,
 * calling `preventDefault()` on `pointerdown` suppresses the mouse events of this press, except
 * for `click`. The events are synthetic, so methods like `setPointerCapture()` can't be used with them.
 *
 * @augments Mesh
 * @three_import import { HTMLMesh } from 'three/addons/interactive/HTMLMesh.js';
 */
class HTMLMesh extends Mesh {

	/**
	 * Constructs a new HTML mesh.
	 *
	 * @param {HTMLElement} dom - The DOM element to display as a plane mesh.
	 * @param {Object} [options={}] - The options.
	 * @param {boolean} [options.legacyEvents=false] - Whether to only forward mouse events, which can't be canceled.
	 */
	constructor( dom, { legacyEvents = false } = {} ) {

		const texture = new HTMLTexture( dom, legacyEvents );

		const geometry = new PlaneGeometry( texture.image.width * 0.001, texture.image.height * 0.001 );
		const material = new MeshBasicMaterial( { map: texture, toneMapped: false, transparent: true } );

		super( geometry, material );

		/**
		 * Forwards the mesh's pointer events to the DOM element.
		 *
		 * @private
		 * @type {Function}
		 */
		this._onEvent = onEvent.bind( this );

		/**
		 * The types of the forwarded events.
		 *
		 * @private
		 * @type {Array<string>}
		 */
		this._eventTypes = legacyEvents ? _mouseEvents : [ ..._pointerEvents, ..._mouseEvents ];

		for ( const type of this._eventTypes ) this.addEventListener( type, this._onEvent );

		/**
		 * Resizes the plane when the DOM element changes its size.
		 *
		 * @private
		 * @type {Function}
		 */
		this._onResize = onResize.bind( this );

		texture.addEventListener( 'resize', this._onResize );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance and removes all event listeners.
	 * Call this method whenever this instance is no longer used in your app.
	 */
	dispose() {

		super.dispose();

		this.geometry.dispose();
		this.material.dispose();

		this.material.map.removeEventListener( 'resize', this._onResize );
		this.material.map.dispose();

		canvases.delete( this.material.map.dom );

		for ( const type of this._eventTypes ) this.removeEventListener( type, this._onEvent );

	}

}

function onEvent( event ) {

	this.material.map.dispatchDOMEvent( event );

}

function onResize() {

	const image = this.material.map.image;

	this.geometry.dispose();
	this.geometry = new PlaneGeometry( image.width * 0.001, image.height * 0.001 );

}

class HTMLTexture extends CanvasTexture {

	constructor( dom, legacyEvents ) {

		super( html2canvas( dom ) );

		this.dom = dom;

		// The state of the current press, see updatePress(). It is not tracked for legacy events.
		this.press = legacyEvents ? null : { active: false, elements: null, preventMouseEvents: false };

		this.anisotropy = 16;
		this.colorSpace = SRGBColorSpace;
		this.minFilter = LinearFilter;
		this.magFilter = LinearFilter;
		this.generateMipmaps = false;

		this.scheduleUpdate = null;

		const scheduleUpdate = () => {

			if ( ! this.scheduleUpdate ) {

				// ideally should use xr.requestAnimationFrame, here setTimeout to avoid passing the renderer
				this.scheduleUpdate = setTimeout( () => this.update(), 16 );

			}

		};

		// Create an observer on the DOM, and run html2canvas update in the next loop

		const observer = new MutationObserver( scheduleUpdate );

		// The state of form controls lives in properties (checked, value) which
		// are not reported by MutationObserver, so listen to their events as well.

		dom.addEventListener( 'input', scheduleUpdate );
		dom.addEventListener( 'change', scheduleUpdate );

		const config = { attributes: true, childList: true, subtree: true, characterData: true };
		observer.observe( dom, config );

		this.observer = observer;

		this._scheduleUpdate = scheduleUpdate;

	}

	dispatchDOMEvent( event ) {

		if ( event.data ) {

			htmlevent( this.dom, event.type, event.data.x, event.data.y, this.press );

		}

	}

	update() {

		const width = this.image.width;
		const height = this.image.height;

		this.image = html2canvas( this.dom );

		if ( this.image.width !== width || this.image.height !== height ) {

			// The GPU texture keeps the size it was allocated with. Texture.dispose() only
			// releases it (unlike HTMLTexture.dispose(), the observer and listeners stay),
			// and the next upload allocates it again with the new size.

			super.dispose();

			this.dispatchEvent( { type: 'resize' } );

		}

		this.needsUpdate = true;

		this.scheduleUpdate = null;

	}

	dispose() {

		if ( this.observer ) {

			this.observer.disconnect();

		}

		this.dom.removeEventListener( 'input', this._scheduleUpdate );
		this.dom.removeEventListener( 'change', this._scheduleUpdate );

		this.scheduleUpdate = clearTimeout( this.scheduleUpdate );

		super.dispose();

	}

}


//

const canvases = new WeakMap();
const wrappedLines = new WeakMap(); // text node -> its lines, see drawWrappedText()

function html2canvas( element ) {

	const range = document.createRange();
	const color = new Color();

	function Clipper( context ) {

		const clips = [];
		let isClipping = false;

		function doClip() {

			if ( isClipping ) {

				isClipping = false;
				context.restore();

			}

			if ( clips.length === 0 ) return;

			let minX = - Infinity, minY = - Infinity;
			let maxX = Infinity, maxY = Infinity;

			for ( let i = 0; i < clips.length; i ++ ) {

				const clip = clips[ i ];

				minX = Math.max( minX, clip.x );
				minY = Math.max( minY, clip.y );
				maxX = Math.min( maxX, clip.x + clip.width );
				maxY = Math.min( maxY, clip.y + clip.height );

			}

			context.save();
			context.beginPath();
			context.rect( minX, minY, maxX - minX, maxY - minY );
			context.clip();

			isClipping = true;

		}

		return {

			add: function ( clip ) {

				clips.push( clip );
				doClip();

			},

			remove: function () {

				clips.pop();
				doClip();

			}

		};

	}

	function drawText( style, x, y, string ) {

		if ( string !== '' ) {

			if ( style.textTransform === 'uppercase' ) {

				string = string.toUpperCase();

			}

			context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
			context.textBaseline = 'top';
			context.fillStyle = style.color;
			context.fillText( string, x, y + parseFloat( style.fontSize ) * 0.1 );

		}

	}

	function computeLines( node, nodeRect, lineHeight ) {

		// Split the text node into lines using the layout of the browser.
		// For each line, search the largest range that is still one line high.

		const text = node.nodeValue;
		const length = text.length;

		function fitsInOneLine( start, end ) {

			range.setStart( node, start );
			range.setEnd( node, end );

			return range.getBoundingClientRect().height < lineHeight + 1;

		}

		const lines = [];
		let start = length - text.trimStart().length; // skip the leading white space

		while ( start < length ) {

			// exponential search, then binary search for the end of the line

			let low = start + ( text.codePointAt( start ) > 0xFFFF ? 2 : 1 ); // do not split surrogate pairs
			let step = 16;
			let high = Math.min( low + step, length );

			while ( high > low && fitsInOneLine( start, high ) ) {

				low = high;
				step *= 2;
				high = Math.min( low + step, length );

			}

			while ( high - low > 1 ) {

				const middle = ( low + high ) >> 1;

				if ( fitsInOneLine( start, middle ) ) low = middle; else high = middle;

			}

			range.setStart( node, start );
			range.setEnd( node, low );

			const rect = range.getBoundingClientRect();

			lines.push( { x: rect.left - nodeRect.left, y: rect.top - nodeRect.top, text: text.slice( start, low ) } );

			start = low;

		}

		return lines;

	}

	function drawWrappedText( style, node, rects, nodeRect ) {

		// Finding the lines is slow, reuse them while the text and its layout don't change

		let key = node.nodeValue;

		for ( let i = 0; i < rects.length; i ++ ) {

			const rect = rects[ i ];
			key += '|' + ( rect.left - nodeRect.left ) + ',' + ( rect.top - nodeRect.top ) + ',' + rect.width;

		}

		let cached = wrappedLines.get( node );

		if ( cached === undefined || cached.key !== key ) {

			cached = { key, lines: computeLines( node, nodeRect, rects[ 0 ].height ) };
			wrappedLines.set( node, cached );

		}

		const x = nodeRect.left - offset.left - 0.5;
		const y = nodeRect.top - offset.top - 0.5;

		for ( const line of cached.lines ) {

			drawText( style, x + line.x, y + line.y, line.text );

		}

	}

	function buildRectPath( x, y, w, h, r ) {

		if ( w < 2 * r ) r = w / 2;
		if ( h < 2 * r ) r = h / 2;

		context.beginPath();
		context.moveTo( x + r, y );
		context.arcTo( x + w, y, x + w, y + h, r );
		context.arcTo( x + w, y + h, x, y + h, r );
		context.arcTo( x, y + h, x, y, r );
		context.arcTo( x, y, x + w, y, r );
		context.closePath();

	}

	function drawBorder( style, which, x, y, width, height ) {

		const borderWidth = style[ which + 'Width' ];
		const borderStyle = style[ which + 'Style' ];
		const borderColor = style[ which + 'Color' ];

		if ( borderWidth !== '0px' && borderStyle !== 'none' && borderColor !== 'transparent' && borderColor !== 'rgba(0, 0, 0, 0)' ) {

			context.strokeStyle = borderColor;
			context.lineWidth = parseFloat( borderWidth );
			context.beginPath();
			context.moveTo( x, y );
			context.lineTo( x + width, y + height );
			context.stroke();

		}

	}

	function drawElement( element, style ) {

		// Do not render invisible elements, comments and scripts.
		if ( element.nodeType === Node.COMMENT_NODE || element.nodeName === 'SCRIPT' || ( element.style && element.style.display === 'none' ) ) {

			return;

		}

		let x = 0, y = 0, width = 0, height = 0;

		if ( element.nodeType === Node.TEXT_NODE ) {

			// text

			range.selectNode( element );

			const rect = range.getBoundingClientRect();

			x = rect.left - offset.left - 0.5;
			y = rect.top - offset.top - 0.5;
			width = rect.width;
			height = rect.height;

			const rects = range.getClientRects();

			if ( rects.length > 1 ) {

				// the text wraps to several lines, draw each line separately

				drawWrappedText( style, element, rects, rect );

			} else {

				drawText( style, x, y, element.nodeValue.trim() );

			}

		} else if ( element instanceof HTMLCanvasElement ) {

			// Canvas element
			const rect = element.getBoundingClientRect();
			x = rect.left - offset.left - 0.5;
			y = rect.top - offset.top - 0.5;
			const width = rect.width;
			const height = rect.height;
			context.drawImage( element, x, y, width, height );

		} else if ( element instanceof HTMLImageElement ) {

			const rect = element.getBoundingClientRect();

			x = rect.left - offset.left - 0.5;
			y = rect.top - offset.top - 0.5;
			width = rect.width;
			height = rect.height;

			context.drawImage( element, x, y, width, height );

		} else {

			const rect = element.getBoundingClientRect();

			x = rect.left - offset.left - 0.5;
			y = rect.top - offset.top - 0.5;
			width = rect.width;
			height = rect.height;

			style = window.getComputedStyle( element );

			// Get the border of the element used for fill and border

			buildRectPath( x, y, width, height, parseFloat( style.borderRadius ) );

			const backgroundColor = style.backgroundColor;

			if ( backgroundColor !== 'transparent' && backgroundColor !== 'rgba(0, 0, 0, 0)' ) {

				context.fillStyle = backgroundColor;
				context.fill();

			}

			// If all the borders match then stroke the round rectangle

			const borders = [ 'borderTop', 'borderLeft', 'borderBottom', 'borderRight' ];

			let match = true;
			let prevBorder = null;

			for ( const border of borders ) {

				if ( prevBorder !== null ) {

					match = ( style[ border + 'Width' ] === style[ prevBorder + 'Width' ] ) &&
					( style[ border + 'Color' ] === style[ prevBorder + 'Color' ] ) &&
					( style[ border + 'Style' ] === style[ prevBorder + 'Style' ] );

				}

				if ( match === false ) break;

				prevBorder = border;

			}

			if ( match === true ) {

				// They all match so stroke the rectangle from before allows for border-radius

				const width = parseFloat( style.borderTopWidth );

				if ( style.borderTopWidth !== '0px' && style.borderTopStyle !== 'none' && style.borderTopColor !== 'transparent' && style.borderTopColor !== 'rgba(0, 0, 0, 0)' ) {

					context.strokeStyle = style.borderTopColor;
					context.lineWidth = width;
					context.stroke();

				}

			} else {

				// Otherwise draw individual borders

				drawBorder( style, 'borderTop', x, y, width, 0 );
				drawBorder( style, 'borderLeft', x, y, 0, height );
				drawBorder( style, 'borderBottom', x, y + height, width, 0 );
				drawBorder( style, 'borderRight', x + width, y, 0, height );

			}

			if ( element instanceof HTMLInputElement ) {

				let accentColor = style.accentColor;

				if ( accentColor === undefined || accentColor === 'auto' ) accentColor = style.color;

				color.set( accentColor );

				const luminance = Math.sqrt( 0.299 * ( color.r ** 2 ) + 0.587 * ( color.g ** 2 ) + 0.114 * ( color.b ** 2 ) );
				const accentTextColor = luminance < 0.5 ? 'white' : '#111111';

				if ( element.type === 'radio' ) {

					buildRectPath( x, y, width, height, height );

					context.fillStyle = 'white';
					context.strokeStyle = accentColor;
					context.lineWidth = 1;
					context.fill();
					context.stroke();

					if ( element.checked ) {

						buildRectPath( x + 2, y + 2, width - 4, height - 4, height );

						context.fillStyle = accentColor;
						context.strokeStyle = accentTextColor;
						context.lineWidth = 2;
						context.fill();
						context.stroke();

					}

				}

				if ( element.type === 'checkbox' ) {

					buildRectPath( x, y, width, height, 2 );

					context.fillStyle = element.checked ? accentColor : 'white';
					context.strokeStyle = element.checked ? accentTextColor : accentColor;
					context.lineWidth = 1;
					context.stroke();
					context.fill();

					if ( element.checked ) {

						const currentTextAlign = context.textAlign;

						context.textAlign = 'center';

						const properties = {
							color: accentTextColor,
							fontFamily: style.fontFamily,
							fontSize: height + 'px',
							fontWeight: 'bold'
						};

						drawText( properties, x + ( width / 2 ), y, '✔' );

						context.textAlign = currentTextAlign;

					}

				}

				if ( element.type === 'range' ) {

					const [ min, max, value ] = [ 'min', 'max', 'value' ].map( property => parseFloat( element[ property ] ) );
					const position = ( ( value - min ) / ( max - min ) ) * ( width - height );

					buildRectPath( x, y + ( height / 4 ), width, height / 2, height / 4 );
					context.fillStyle = accentTextColor;
					context.strokeStyle = accentColor;
					context.lineWidth = 1;
					context.fill();
					context.stroke();

					buildRectPath( x, y + ( height / 4 ), position + ( height / 2 ), height / 2, height / 4 );
					context.fillStyle = accentColor;
					context.fill();

					buildRectPath( x + position, y, height, height, height / 2 );
					context.fillStyle = accentColor;
					context.fill();

				}

				if ( element.type === 'color' || element.type === 'text' || element.type === 'number' || element.type === 'email' || element.type === 'password' ) {

					clipper.add( { x: x, y: y, width: width, height: height } );

					const displayValue = element.type === 'password' ? '*'.repeat( element.value.length ) : element.value;

					drawText( style, x + parseInt( style.paddingLeft ), y + parseInt( style.paddingTop ), displayValue );

					clipper.remove();

				}

			}

		}

		/*
		// debug
		context.strokeStyle = '#' + Math.random().toString( 16 ).slice( - 3 );
		context.strokeRect( x - 0.5, y - 0.5, width + 1, height + 1 );
		*/

		const isClipping = style.overflow === 'auto' || style.overflow === 'hidden';

		if ( isClipping ) clipper.add( { x: x, y: y, width: width, height: height } );

		for ( let i = 0; i < element.childNodes.length; i ++ ) {

			drawElement( element.childNodes[ i ], style );

		}

		if ( isClipping ) clipper.remove();

	}

	const offset = element.getBoundingClientRect();

	let canvas = canvases.get( element );

	if ( canvas === undefined ) {

		canvas = document.createElement( 'canvas' );
		canvases.set( element, canvas );

	}

	canvas.width = offset.width;
	canvas.height = offset.height;

	const context = canvas.getContext( '2d'/*, { alpha: false }*/ );

	const clipper = new Clipper( context );

	// console.time( 'drawElement' );

	context.clearRect( 0, 0, canvas.width, canvas.height );

	drawElement( element );

	// console.timeEnd( 'drawElement' );

	return canvas;

}

function updatePress( press, event ) {

	// Returns false if the event must not be dispatched because pointerdown was canceled.
	// pointerup does not end this, a browser suppresses the mouseup that follows as well.

	const isMouseEvent = event === 'mousedown' || event === 'mousemove' || event === 'mouseup';

	if ( isMouseEvent && press.preventMouseEvents ) return false;

	if ( event === 'pointerdown' || event === 'mousedown' ) {

		press.active = true;
		press.elements = new WeakSet();

	} else if ( event === 'pointerup' || event === 'mouseup' ) {

		press.active = false;

	}

	if ( event === 'pointerdown' || event === 'click' || ( event === 'pointermove' && ! press.active ) ) {

		press.preventMouseEvents = false;

	}

	return true;

}

function htmlevent( element, event, x, y, press ) {

	if ( press !== null && updatePress( press, event ) === false ) return;

	const EventClass = event.startsWith( 'pointer' ) ? PointerEvent : MouseEvent;

	const eventInit = {
		clientX: ( x * element.offsetWidth ) + element.offsetLeft,
		clientY: ( y * element.offsetHeight ) + element.offsetTop,
		view: element.ownerDocument.defaultView
	};

	if ( press !== null ) {

		eventInit.cancelable = true;
		eventInit.buttons = press.active ? 1 : 0;

		if ( EventClass === PointerEvent ) {

			eventInit.button = event === 'pointermove' ? - 1 : 0;
			eventInit.isPrimary = true;
			eventInit.pointerType = 'mouse';

		}

	}

	function dispatch( target ) {

		const canceled = target.dispatchEvent( new EventClass( event, eventInit ) ) === false;

		if ( canceled && event === 'pointerdown' ) press.preventMouseEvents = true;

	}

	// Like in a browser, only the elements a press started on can be clicked.

	const isDown = event === 'pointerdown' || event === 'mousedown';
	const pressedElements = press !== null ? press.elements : null;

	if ( press !== null && event === 'click' ) press.elements = null;

	dispatch( window );

	const rect = element.getBoundingClientRect();

	x = x * rect.width + rect.left;
	y = y * rect.height + rect.top;

	function traverse( element ) {

		if ( element.nodeType !== Node.TEXT_NODE && element.nodeType !== Node.COMMENT_NODE ) {

			const rect = element.getBoundingClientRect();

			if ( x > rect.left && x < rect.right && y > rect.top && y < rect.bottom && ( event !== 'click' || pressedElements === null || pressedElements.has( element ) ) ) {

				if ( isDown && pressedElements !== null ) pressedElements.add( element );

				dispatch( element );

				if ( element instanceof HTMLInputElement && element.type === 'range' && ( event === 'mousedown' || event === 'click' ) ) {

					const [ min, max ] = [ 'min', 'max' ].map( property => parseFloat( element[ property ] ) );

					const width = rect.width;
					const offsetX = x - rect.x;
					const proportion = offsetX / width;
					element.value = min + ( max - min ) * proportion;
					element.dispatchEvent( new InputEvent( 'input', { bubbles: true } ) );

				}

				if ( element instanceof HTMLInputElement && ( element.type === 'text' || element.type === 'number' || element.type === 'email' || element.type === 'password' ) && ( event === 'mousedown' || event === 'click' ) ) {

					element.focus();

				}

			}

			for ( let i = 0; i < element.childNodes.length; i ++ ) {

				traverse( element.childNodes[ i ] );

			}

		}

	}

	traverse( element );

}

export { HTMLMesh };
