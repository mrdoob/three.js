import LightsNode from '../../../../../src/nodes/lighting/LightsNode.js';
import { PointLight } from '../../../../../src/lights/PointLight.js';
import { SpotLight } from '../../../../../src/lights/SpotLight.js';
import { Texture } from '../../../../../src/textures/Texture.js';
import { color } from '../../../../../src/Three.TSL.js';

export default QUnit.module( 'Nodes', () => {

	QUnit.module( 'Lighting', () => {

		QUnit.module( 'LightsNode', () => {

			QUnit.test( 'getCacheKey( true ) caches child node traversal', ( assert ) => {

				const lightsNode = new LightsNode();
				const light = new PointLight();
				lightsNode.setLights( [ light ] );

				let getChildrenCalls = 0;
				const originalGetChildren = lightsNode._getChildren.bind( lightsNode );
				lightsNode._getChildren = ( ignores ) => {

					getChildrenCalls ++;
					return originalGetChildren( ignores );

				};

				const key1 = lightsNode.getCacheKey( true );
				const key2 = lightsNode.getCacheKey( true );

				assert.strictEqual( key1, key2, 'Cache key is stable when lights and properties do not change' );
				assert.strictEqual( getChildrenCalls, 1, '_getChildren is only called once across forced getCacheKey calls' );

				lightsNode.needsUpdate = true;
				const key3 = lightsNode.getCacheKey( true );

				assert.strictEqual( key3, key1, 'Cache key remains consistent after version bump with unchanged children' );
				assert.strictEqual( getChildrenCalls, 2, '_getChildren is called again when version changes' );

			} );

			QUnit.test( 'getCacheKey( true ) reflects dynamic light state changes', ( assert ) => {

				const lightsNode = new LightsNode();
				const spotLight = new SpotLight();
				lightsNode.setLights( [ spotLight ] );

				const initialKey = lightsNode.getCacheKey( true );

				spotLight.castShadow = true;
				const shadowKey = lightsNode.getCacheKey( true );
				assert.notStrictEqual( shadowKey, initialKey, 'Cache key updates when castShadow changes' );

				spotLight.map = new Texture();
				const mapKey = lightsNode.getCacheKey( true );
				assert.notStrictEqual( mapKey, shadowKey, 'Cache key updates when spotLight.map changes' );

				spotLight.colorNode = color( 0xff0000 );
				const colorNodeKey = lightsNode.getCacheKey( true );
				assert.notStrictEqual( colorNodeKey, mapKey, 'Cache key updates when spotLight.colorNode changes' );

				lightsNode.setLights( [] );
				const emptyKey = lightsNode.getCacheKey( true );
				assert.notStrictEqual( emptyKey, colorNodeKey, 'Cache key updates when lights array changes' );

			} );

		} );

	} );

} );
