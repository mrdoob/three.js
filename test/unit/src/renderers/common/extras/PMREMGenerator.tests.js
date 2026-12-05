import { CubeTexture } from '../../../../../../src/textures/CubeTexture.js';
import { DataTexture } from '../../../../../../src/textures/DataTexture.js';
import { EquirectangularReflectionMapping, FloatType, RGBAFormat } from '../../../../../../src/constants.js';
import PMREMGenerator from '../../../../../../src/renderers/common/extras/PMREMGenerator.js';
import { getSharedRenderer } from '../../../nodes/tsl/gpu-test-utils.js';

function createEquirect( seed ) {

	const data = new Float32Array( 16 * 8 * 4 );

	for ( let i = 0; i < data.length; i += 4 ) {

		data[ i ] = ( ( i / 4 ) % 16 ) * seed / 8;
		data[ i + 1 ] = Math.floor( ( i / 4 ) / 16 ) / 8;
		data[ i + 2 ] = seed / 4;
		data[ i + 3 ] = 1;

	}

	const texture = new DataTexture( data, 16, 8, RGBAFormat, FloatType );
	texture.mapping = EquirectangularReflectionMapping;
	texture.needsUpdate = true;

	return texture;

}

export default QUnit.module( 'Renderers', () => {

	QUnit.module( 'Common', () => {

		QUnit.module( 'PMREMGenerator', () => {

			QUnit.test( 'the source texture is not kept after it was converted', ( assert ) => {

				const generator = new PMREMGenerator( null );
				generator._setSize( 16 );

				// no GPU, the texture the cube is rendered with is read from the node of the material

				let used = null;
				generator._renderCube = ( target, lod, material ) => {

					used = material.fragmentNode.referenceNode.value;

				};

				const cube = new CubeTexture();

				generator._textureToCubemap( cube );

				const node = generator._cubemapMaterial.fragmentNode.referenceNode;

				assert.strictEqual( used, cube, 'The cube is rendered with the source texture' );
				assert.notStrictEqual( node.value, cube, 'The generator does not hold the source texture after the cube was rendered' );

				generator.dispose();

			} );

			for ( const backend of [ 'webgpu', 'webgl' ] ) {

				QUnit.test( `the generator converts the same source to the same PMREM after other conversions (${ backend })`, async ( assert ) => {

					const renderer = await getSharedRenderer( backend );

					if ( renderer === null ) {

						assert.ok( true, `SKIPPED: "${ backend }" backend is not available in this environment.` );
						return;

					}

					const generator = new PMREMGenerator( renderer );
					const source = createEquirect( 1 );
					const other = createEquirect( 2 );

					const read = async ( target ) => Array.from( await renderer.readRenderTargetPixelsAsync( target, 0, 0, 4, 4, 0, 2 ) ).join( ',' );

					try {

						const first = generator.fromEquirectangular( source );
						const expected = await read( first );
						first.dispose();

						generator.fromEquirectangular( other ).dispose();
						await generator.compileEquirectangularShader();

						const again = generator.fromEquirectangular( source );
						assert.strictEqual( await read( again ), expected, 'The same source gives the same PMREM after another source was converted' );
						again.dispose();

						generator.dispose();

						const afterDispose = generator.fromEquirectangular( source );
						assert.strictEqual( await read( afterDispose ), expected, 'The same source gives the same PMREM after the generator was disposed' );
						afterDispose.dispose();

					} finally {

						generator.dispose();
						source.dispose();
						other.dispose();

					}

				} );

			}

		} );

	} );

} );
