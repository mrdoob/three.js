import { MTLLoader } from '../../../../examples/jsm/loaders/MTLLoader.js';

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'MTLLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				const loader = new MTLLoader();

				assert.ok( loader instanceof MTLLoader, 'Can instantiate an MTLLoader.' );

			} );

			QUnit.test( 'getTextureParams() reads the file name after the options', ( assert ) => {

				const creator = new MTLLoader().parse( 'newmtl m\n', '' );
				const read = ( value ) => creator.getTextureParams( value, {} );

				let params = read( '-o 0.5 0.25 0 -s 2 3 1 tex.png' );
				assert.strictEqual( params.url, 'tex.png', 'Three arguments for -o and -s' );
				assert.deepEqual( params.offset.toArray(), [ 0.5, 0.25 ], 'Offset' );
				assert.deepEqual( params.scale.toArray(), [ 2, 3 ], 'Scale' );

				params = read( '-s 2 3 tex.png' );
				assert.strictEqual( params.url, 'tex.png', 'Two arguments for -s' );
				assert.deepEqual( params.scale.toArray(), [ 2, 3 ], 'Scale with two arguments' );

				params = read( '-s 2 -o 0.5 tex.png' );
				assert.strictEqual( params.url, 'tex.png', 'One argument for -s and -o' );
				assert.deepEqual( params.scale.toArray(), [ 2, 1 ], 'v defaults to 1 for -s' );
				assert.deepEqual( params.offset.toArray(), [ 0.5, 0 ], 'v defaults to 0 for -o' );

				assert.strictEqual( read( '-clamp on -blendu off -blendv off tex.png' ).url, 'tex.png', 'On/off options are skipped' );
				assert.strictEqual( read( '-imfchan l -texres 512 -cc on -boost 2 tex.png' ).url, 'tex.png', 'Options with one argument are skipped' );
				assert.strictEqual( read( '-t 0.1 0.1 tex.png' ).url, 'tex.png', '-t is skipped' );
				assert.strictEqual( read( '-s 1 1 1 my texture.png' ).url, 'my texture.png', 'File name with a space' );

			} );

			QUnit.test( 'getTextureParams() sets the bump and displacement options on the material', ( assert ) => {

				const creator = new MTLLoader().parse( 'newmtl m\n', '' );
				const matParams = {};

				assert.strictEqual( creator.getTextureParams( '-bm 0.5 bump.png', matParams ).url, 'bump.png', 'Bump map' );
				assert.strictEqual( matParams.bumpScale, 0.5, 'Bump scale' );

				assert.strictEqual( creator.getTextureParams( '-mm 0.1 2 disp.png', matParams ).url, 'disp.png', 'Displacement map' );
				assert.strictEqual( matParams.displacementBias, 0.1, 'Displacement bias' );
				assert.strictEqual( matParams.displacementScale, 2, 'Displacement scale' );

			} );

		} );

	} );

} );
