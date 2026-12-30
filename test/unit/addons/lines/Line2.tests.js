import { assert, describe, test } from 'vitest';

import { MaterialLoader, ObjectLoader } from 'three';
import { Line2 } from '../../../../examples/jsm/lines/Line2.js';
import { LineGeometry } from '../../../../examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from '../../../../examples/jsm/lines/LineMaterial.js';

describe( 'Addons', () => {

	describe( 'Lines', () => {

		describe( 'Line2', () => {

			test( 'toJSON/fromJSON', () => {

				ObjectLoader.registerObject( 'Line2', Line2 );
				ObjectLoader.registerGeometry( 'LineGeometry', LineGeometry );
				MaterialLoader.registerMaterial( 'LineMaterial', LineMaterial );

				const geometry = new LineGeometry().setPositions( [ 0, 0, 0, 1, 2, 3, 4, 5, 6 ] );
				const materials = [ new LineMaterial( { linewidth: 5, dashed: true } ), new LineMaterial( { linewidth: 7 } ) ];

				const json = JSON.parse( JSON.stringify( new Line2( geometry, materials ) ) );
				const loaded = new ObjectLoader().parse( json );

				assert.instanceOf( loaded, Line2 );
				assert.instanceOf( loaded.geometry, LineGeometry );
				assert.strictEqual( loaded.geometry.instanceCount, 2 );
				assert.deepEqual( Array.from( loaded.geometry.attributes.instanceStart.data.array ), [ 0, 0, 0, 1, 2, 3, 1, 2, 3, 4, 5, 6 ] );
				assert.instanceOf( loaded.material[ 0 ], LineMaterial );
				assert.strictEqual( loaded.material[ 0 ].dashed, true );
				assert.deepEqual( loaded.material.map( m => m.linewidth ), [ 5, 7 ] );

			} );

		} );

	} );

} );
