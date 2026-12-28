import NodeMaterial from '../../../../src/materials/nodes/NodeMaterial.js';
import { add, color, float, mul, overrideNode, uniform, uv, vec3 } from '../../../../src/nodes/TSL.js';

export default QUnit.module( 'Materials', () => {

	QUnit.module( 'NodeMaterial', () => {

		const getKey = ( colorNode, opacityNode = null ) => {

			const material = new NodeMaterial();
			material.colorNode = colorNode;
			material.opacityNode = opacityNode;

			return material.customProgramCacheKey();

		};

		QUnit.test( 'customProgramCacheKey: equal graphs share a key', ( assert ) => {

			assert.strictEqual( getKey( color( 0xff0000 ) ), getKey( color( 0xff0000 ) ), 'constants' );
			assert.strictEqual( getKey( vec3( uv(), 0.25 ).mul( 0.3 ) ), getKey( vec3( uv(), 0.25 ).mul( 0.3 ) ), 'operators' );

		} );

		QUnit.test( 'customProgramCacheKey: different graphs have different keys', ( assert ) => {

			assert.notStrictEqual( getKey( color( 0xff0000 ) ), getKey( color( 0x00ff00 ) ), 'value' );
			assert.notStrictEqual( getKey( float( 0.1 ) ), getKey( float( 0.2 ) ), 'fraction' );
			assert.notStrictEqual( getKey( uv().add( 0.1 ) ), getKey( uv().sub( 0.1 ) ), 'operator' );
			assert.notStrictEqual( getKey( uv().x ), getKey( uv().y ), 'components' );
			assert.notStrictEqual( getKey( uv( 0 ) ), getKey( uv( 1 ) ), 'attribute' );
			assert.notStrictEqual( getKey( uniform( 1 ) ), getKey( uniform( 1 ) ), 'uniforms hold a value per instance' );
			assert.notStrictEqual( getKey( float( 0.1 ), null ), getKey( null, float( 0.1 ) ), 'slot' );

		} );

		QUnit.test( 'customProgramCacheKey: shared nodes', ( assert ) => {

			const a = uniform( 1 );
			const b = uniform( 2 );

			assert.notStrictEqual( getKey( add( mul( a, b ), a ) ), getKey( add( mul( a, b ), b ) ), 'reused node is identified' );

		} );

		QUnit.test( 'customProgramCacheKey: override targets', ( assert ) => {

			const a = vec3( 0.1, 0.2, 0.3 );
			const b = vec3( 0.1, 0.2, 0.3 );

			assert.strictEqual( getKey( a ), getKey( b ), 'equal before the override' );

			overrideNode( a, () => vec3( 1 ) );

			assert.notStrictEqual( getKey( a ), getKey( b ), 'overrides refer to a specific instance' );

		} );

	} );

} );
