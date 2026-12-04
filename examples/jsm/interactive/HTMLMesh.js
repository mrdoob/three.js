import {
	CanvasTexture,
	LinearFilter,
	Mesh,
	MeshBasicMaterial,
	PlaneGeometry,
	SRGBColorSpace,
	Color
} from 'three';

// Lines of the wrapped text nodes, see drawWrappedText()
const wrapCache = new WeakMap();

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
 * @augments Mesh
 * @three_import import { HTMLMesh } from 'three/addons/interactive/HTMLMesh.js';
 */
class HTMLMesh extends Mesh {

	/**
	 * Constructs a new HTML mesh.
	 *
	 * @param {HTMLElement} dom - The DOM element to display as a plane mesh.
	 */
	constructor( dom ) {

		const texture = new HTMLTexture( dom );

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

		this.addEventListener( 'mousedown', this._onEvent );
		this.addEventListener( 'mousemove', this._onEvent );
		this.addEventListener( 'mouseup', this._onEvent );
		this.addEventListener( 'click', this._onEvent );

	}

	/**
	 * Frees the GPU-related resources allocated by this instance and removes all event listeners.
	 * Call this method whenever this instance is no longer used in your app.
	 */
	dispose() {

		super.dispose();

		this.geometry.dispose();
		this.material.dispose();

		this.material.map.dispose();

		canvases.delete( this.material.map.dom );

		this.removeEventListener( 'mousedown', this._onEvent );
		this.removeEventListener( 'mousemove', this._onEvent );
		this.removeEventListener( 'mouseup', this._onEvent );
		this.removeEventListener( 'click', this._onEvent );

	}

}

function onEvent( event ) {

	this.material.map.dispatchDOMEvent( event );

}

class HTMLTexture extends CanvasTexture {

	constructor( dom ) {

		super( html2canvas( dom ) );

		this.dom = dom;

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

			htmlevent( this.dom, event.type, event.data.x, event.data.y );

		}

	}

	update() {

		this.image = html2canvas( this.dom );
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
			context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
			context.textBaseline = 'top';
			context.fillStyle = style.color;
			context.fillText( string, x, y + parseFloat( style.fontSize ) * 0.1 );

		}

	}

	function computeLines( node, rects, nodeRect ) {

		// Split the text node into lines using the layout of the browser: for each
		// line, search the largest range [start, end) that still gives a single rect.
		// The search starts at the expected end of the line (the length of the
		// previous line, or for the first line a guess from the width of the first
		// rect), then gallops and ends with a binary search. Usually 3 or 4 probes
		// per line.

		const text = node.nodeValue;
		const length = text.length;

		function fitsInOneLine( start, end ) {

			range.setStart( node, start );
			range.setEnd( node, end );

			const r = range.getClientRects();

			let count = 0;

			for ( let i = 0; i < r.length; i ++ ) {

				if ( r[ i ].width > 0 ) count ++;

			}

			return count <= 1;

		}

		function nextBoundary( index ) {

			// do not split surrogate pairs

			return text.codePointAt( index ) > 0xFFFF ? index + 2 : index + 1;

		}

		let firstWidth = 0, totalWidth = 0;

		for ( let i = 0; i < rects.length; i ++ ) {

			const width = rects[ i ].width;
			if ( firstWidth === 0 ) firstWidth = width;
			totalWidth += width;

		}

		const lines = [];
		let start = 0;
		let previous = 0;

		while ( start < length ) {

			// skip white space at the start of a line

			while ( start < length && text[ start ].trim() === '' ) start ++;

			if ( start >= length ) break;

			const min = Math.min( nextBoundary( start ), length );
			let guess = previous > 0 ? start + previous : ( totalWidth > 0 ? start + Math.round( length * firstWidth / totalWidth ) : start + 16 );
			guess = Math.max( min, Math.min( guess, length ) );

			let low, high, step = 4;

			if ( fitsInOneLine( start, guess ) ) {

				low = guess;
				high = Math.min( low + step, length );

				while ( high > low && fitsInOneLine( start, high ) ) {

					low = high;
					step *= 2;
					high = Math.min( low + step, length );

				}

			} else {

				high = guess;
				low = Math.max( min, high - step );

				while ( low < high && ! fitsInOneLine( start, low ) ) {

					high = low;
					step *= 2;
					low = Math.max( min, high - step );

				}

			}

			while ( high - low > 1 ) {

				const middle = ( low + high ) >> 1;

				if ( fitsInOneLine( start, middle ) ) low = middle; else high = middle;

			}

			let end = low;
			while ( end > start && text[ end - 1 ].trim() === '' ) end --;

			range.setStart( node, start );
			range.setEnd( node, end );

			const rect = range.getBoundingClientRect();

			// spaces to stretch for text-align: justify (0 for Chinese and Japanese,
			// which are justified between characters, not at spaces)
			const string = text.slice( start, end );
			let spaces = 0;

			if ( ! /[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]/u.test( string ) ) {

				for ( let i = 0; i < string.length; i ++ ) if ( string[ i ] === ' ' ) spaces ++;

			}

			lines.push( { dx: rect.left - nodeRect.left, dy: rect.top - nodeRect.top, width: rect.width, text: string, spaces, wordSpacing: null } );

			previous = low - start;
			start = low;

		}

		return lines;

	}

	function sameRects( values, rects, nodeRect ) {

		if ( values.length !== rects.length * 4 ) return false;

		for ( let i = 0, j = 0; i < rects.length; i ++ ) {

			const r = rects[ i ];

			if ( values[ j ++ ] !== r.left - nodeRect.left || values[ j ++ ] !== r.top - nodeRect.top || values[ j ++ ] !== r.width || values[ j ++ ] !== r.height ) return false;

		}

		return true;

	}

	function drawWrappedText( style, node, rects, nodeRect ) {

		// rects: the DOMRectList of the whole text node (rects of width 0 included).
		// The line breaks only depend on the text and on the size and relative
		// position of the line boxes, so they are cached per text node.

		const text = node.nodeValue;
		let cached = wrapCache.get( node );

		if ( cached === undefined || cached.text !== text || ! sameRects( cached.values, rects, nodeRect ) ) {

			const values = [];

			for ( let i = 0; i < rects.length; i ++ ) {

				const r = rects[ i ];
				values.push( r.left - nodeRect.left, r.top - nodeRect.top, r.width, r.height );

			}

			cached = { text, values, lines: computeLines( node, rects, nodeRect ) };
			wrapCache.set( node, cached );

		}

		const lines = cached.lines;
		const x = nodeRect.left - offset.left - 0.5;
		const y = nodeRect.top - offset.top - 0.5;

		// all the lines of a text node have the same style: set it once

		context.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
		context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
		context.textBaseline = 'top';
		context.fillStyle = style.color;

		const baseline = parseFloat( style.fontSize ) * 0.1;
		const uppercase = style.textTransform === 'uppercase';

		// text-align: justify -> context.wordSpacing stretches the spaces to the
		// width of the line box (0 for the last line). direction: rtl -> let the
		// canvas reorder the line and align it on the right of the line box.

		const justify = style.textAlign === 'justify' && 'wordSpacing' in context;
		const rtl = style.direction === 'rtl';

		for ( let i = 0; i < lines.length; i ++ ) {

			const line = lines[ i ];
			let lx = x + line.dx;

			if ( justify && line.spaces > 0 ) {

				if ( line.wordSpacing === null ) {

					// computed once per cached line
					context.wordSpacing = '0px';
					const extra = ( line.width - context.measureText( uppercase ? line.text.toUpperCase() : line.text ).width ) / line.spaces;
					line.wordSpacing = extra > 0.01 ? extra + 'px' : '0px';

				}

				context.wordSpacing = line.wordSpacing;

			}

			if ( rtl ) {

				context.direction = 'rtl';
				context.textAlign = 'right';
				lx += line.width;

			}

			context.fillText( uppercase ? line.text.toUpperCase() : line.text, lx, y + line.dy + baseline );

			if ( justify && line.spaces > 0 ) context.wordSpacing = '0px';

			if ( rtl ) {

				context.direction = 'inherit';
				context.textAlign = 'start';

			}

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

function htmlevent( element, event, x, y ) {

	const mouseEventInit = {
		clientX: ( x * element.offsetWidth ) + element.offsetLeft,
		clientY: ( y * element.offsetHeight ) + element.offsetTop,
		view: element.ownerDocument.defaultView
	};

	window.dispatchEvent( new MouseEvent( event, mouseEventInit ) );

	const rect = element.getBoundingClientRect();

	x = x * rect.width + rect.left;
	y = y * rect.height + rect.top;

	function traverse( element ) {

		if ( element.nodeType !== Node.TEXT_NODE && element.nodeType !== Node.COMMENT_NODE ) {

			const rect = element.getBoundingClientRect();

			if ( x > rect.left && x < rect.right && y > rect.top && y < rect.bottom ) {

				element.dispatchEvent( new MouseEvent( event, mouseEventInit ) );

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
