import { DataTexture } from '../../../../../src/textures/DataTexture.js';
import { CubeTexture } from '../../../../../src/textures/CubeTexture.js';
import { texture } from '../../../../../src/nodes/accessors/TextureNode.js';
import { cubeTexture } from '../../../../../src/nodes/accessors/CubeTextureNode.js';
import { uv } from '../../../../../src/nodes/accessors/UV.js';
import { normalWorld } from '../../../../../src/nodes/accessors/Normal.js';
import { ivec2 } from '../../../../../src/nodes/tsl/TSLCore.js';

function createTexture() {

	return new DataTexture( new Uint8Array( 4 ), 1, 1 );

}

// what TextureNode.setup() needs from a builder

function createBuilder() {

	return {
		context: {},
		renderer: { hasCompatibility: () => true },
		getNodeProperties: () => ( {} ),
		addSamplerNode: () => {}
	};

}

// whether one of the properties of the node is the given object

function holds( node, object ) {

	return Object.values( node ).includes( object );

}

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Accessors', () => {

		QUnit.module( 'TextureNode', () => {

			QUnit.test( 'a view of a texture node does not hold the texture it was cloned with', ( assert ) => {

				const first = createTexture();
				const second = createTexture();

				const base = texture( first );
				const sampled = base.sample( uv() );

				assert.strictEqual( sampled.referenceNode, base, 'The view refers to the base node' );

				sampled.setup( createBuilder() );
				base.value = second;

				assert.notOk( holds( sampled, first ), 'The view does not hold the first texture after the base node got another one' );
				assert.notOk( holds( base, first ), 'The base node does not hold the first texture either' );
				assert.strictEqual( sampled.value, second, 'The view reads the texture of the base node' );

				sampled.setup( createBuilder() );

				assert.strictEqual( sampled.value, second, 'The view still reads the texture of the base node after another setup' );

			} );

			QUnit.test( 'every kind of view releases the texture it was cloned with', ( assert ) => {

				const first = createTexture();
				const second = createTexture();
				const base = texture( first );

				const views = {
					'texture( node, uv )': texture( base, uv() ),
					'sample()': base.sample( uv() ),
					'load()': base.load( uv() ),
					'level()': base.level( 2 ),
					'bias()': base.bias( 1 ),
					'blur()': base.blur( 0.5 ),
					'compare()': base.compare( 0.5 ),
					'grad()': base.grad( uv(), uv() ),
					'gather()': base.gather(),
					'depth()': base.depth( 1 ),
					'offset()': base.offset( ivec2( 1, 1 ) )
				};

				for ( const name in views ) views[ name ].setup( createBuilder() );

				base.value = second;

				for ( const name in views ) {

					assert.notOk( holds( views[ name ], first ), `${ name } does not hold the first texture` );
					assert.strictEqual( views[ name ].value, second, `${ name } reads the texture of the base node` );

				}

			} );

			QUnit.test( 'a view of a cube texture node does not hold the texture it was cloned with', ( assert ) => {

				const first = new CubeTexture();
				const second = new CubeTexture();

				const base = cubeTexture( first );
				const sampled = base.sample( normalWorld );

				sampled.setup( createBuilder() );
				base.value = second;

				assert.notOk( holds( sampled, first ), 'The view does not hold the first cube texture' );
				assert.strictEqual( sampled.value, second, 'The view reads the cube texture of the base node' );

			} );

			QUnit.test( 'a texture node without a reference node keeps its texture', ( assert ) => {

				const map = createTexture();
				const node = texture( map );

				node.setup( createBuilder() );

				assert.strictEqual( node.referenceNode, null, 'The node has no reference node' );
				assert.strictEqual( node.value, map, 'The node keeps its texture after the setup' );

				node.setup( createBuilder() );

				assert.strictEqual( node.value, map, 'The node keeps its texture after another setup' );

			} );

		} );

	} );

} );
