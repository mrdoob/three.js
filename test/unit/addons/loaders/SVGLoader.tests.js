import { SVGLoader } from '../../../../examples/jsm/loaders/SVGLoader.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'SVGLoader', () => {

			const d = 'M0 0L10 0L10 10Z';

			QUnit.test( 'currentColor resolves to the inherited color property', ( assert ) => {

				const { paths } = new SVGLoader().parse( `<svg xmlns="http://www.w3.org/2000/svg" color="#ff0000">
					<path fill="currentColor" d="${ d }"/>
					<path fill="none" stroke="CurrentColor" d="${ d }"/>
					<g style="color: #00ff00"><path fill="currentColor" d="${ d }"/></g>
				</svg>` );

				assert.strictEqual( paths[ 0 ].color.getHexString(), 'ff0000', 'fill' );
				assert.strictEqual( SVGLoader.createStrokeMaterial( paths[ 1 ] ).color.getHexString(), 'ff0000', 'stroke, case-insensitive' );
				assert.strictEqual( paths[ 2 ].color.getHexString(), '00ff00', 'color from an inline style' );

			} );

			QUnit.test( 'currentColor uses the color of the element it is applied to', ( assert ) => {

				const { paths } = new SVGLoader().parse( `<svg xmlns="http://www.w3.org/2000/svg">
					<g fill="currentColor">
						<path d="${ d }"/>
						<path color="#0000ff" d="${ d }"/>
					</g>
				</svg>` );

				assert.strictEqual( paths[ 0 ].color.getHexString(), '000000', 'defaults to black' );
				assert.strictEqual( paths[ 1 ].color.getHexString(), '0000ff', 'inherited keyword uses the child color' );

			} );

		} );

	} );

} );
