import { assert, describe, test } from 'vitest';

import { Cache, LoadingManager } from 'three';
import { USDLoader } from '../../../../examples/jsm/loaders/USDLoader.js';
import { USDComposer, SpecType } from '../../../../examples/jsm/loaders/usd/USDComposer.js';
import { USDAParser } from '../../../../examples/jsm/loaders/usd/USDAParser.js';
import { USDCParser } from '../../../../examples/jsm/loaders/usd/USDCParser.js';
import { strToU8, zipSync } from '../../../../examples/jsm/libs/fflate.module.js';

// Loads a package. Its first file is the root layer.
function loadPackage( files ) {

	const entries = Object.entries( files ).map( ( [ name, data ] ) => [ name, typeof data === 'string' ? strToU8( data ) : data ] );

	return new USDLoader().parse( zipSync( Object.fromEntries( entries ) ).buffer );

}

describe( 'Addons', () => {

	describe( 'Loaders', () => {

		describe( 'USDLoader', () => {

			test( 'textures inherit CORS, resolve URLs once, and use the loading manager and image cache', async () => {

				const url = '/examples/textures/uv_grid_opengl.jpg?usd-loader-settings';
				const manager = new LoadingManager();
				let completed = 0;
				manager.onLoad = () => completed ++;
				manager.setURLModifier( ( requestedURL ) => {

					assert.strictEqual( requestedURL, 'textures/image.png', 'The URL modifier receives the unresolved texture URL once per load.' );
					return url;

				} );
				const enabled = Cache.enabled;
				Cache.enabled = true;

				try {

					const composer = new USDComposer( manager );
					composer.imageLoader.setCrossOrigin( 'use-credentials' );
					const texture = composer._createTextureFromData( 'textures/image.png', null, null );
					await Promise.all( composer.texturePromises );

					assert.ok( texture.image.naturalWidth > 0 );
					assert.strictEqual( texture.image.crossOrigin, 'use-credentials' );
					assert.strictEqual( completed, 1, 'The loading manager observes texture completion.' );
					assert.strictEqual( Cache.get( `image:${ url }` ), texture.image, 'The image participates in the shared cache.' );

					const secondComposer = new USDComposer( manager );
					secondComposer.imageLoader.setCrossOrigin( 'use-credentials' );
					const secondTexture = secondComposer._createTextureFromData( 'textures/image.png', null, null );
					await Promise.all( secondComposer.texturePromises );
					assert.strictEqual( secondTexture.image, texture.image, 'Repeated texture loads reuse the cached image.' );
					assert.strictEqual( completed, 2, 'Cached loads also notify the loading manager.' );

				} finally {

					Cache.remove( `image:${ url }` );
					Cache.enabled = enabled;

				}

			} );

			test( 'strips USDA block comments', () => {

				const parser = new USDAParser();

				assert.strictEqual( parser._stripBlockComments( '/* x */a/* y */b/**/c' ), 'abc', 'Multiple and empty comments are removed.' );
				assert.strictEqual( parser._stripBlockComments( 'a */ b /*/ c */ d' ), 'a */ b  d', 'A stray closer is kept and the closer search starts after the opener.' );
				assert.strictEqual( parser._stripBlockComments( 'a /* unclosed' ), 'a ', 'An unclosed comment extends to the end.' );
				assert.strictEqual( parser._stripBlockComments( 'a = "x /* y" /* c */b' ), 'a = "x /* y" b', 'A /* inside a string is text.' );

			} );

			test( 'collapses USDA triple-quoted strings into single lines', () => {

				const parser = new USDAParser();

				assert.strictEqual( parser._collapseTripleQuotedStrings( 'b = \'\'\'x\r\ny\'\'\' c = """z"""' ), 'b = \'\'\'x\\ny\'\'\' c = """z"""', 'Both quote types are collapsed, removing \\r and escaping \\n.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'c = """ it\'s \'\'\' inside """' ), 'c = """ it\'s \'\'\' inside """', 'The other quote type does not close the string.' );
				assert.strictEqual( parser._collapseTripleQuotedStrings( 'd = """unclosed\nend' ), 'd = """unclosed\\nend', 'An unclosed string extends to the end.' );

			} );

			test( 'reads the USDC string table after its count prefix', () => {

				const parser = new USDCParser();
				const stringIndices = [ 4, 7, 9 ];
				let readIndex = 0;
				let seekOffset = null;

				parser.sections = { STRINGS: { start: 32, size: 20 } };
				parser.reader = {
					seek( offset ) {

						seekOffset = offset;

					},
					readUint64() {

						return stringIndices.length;

					},
					readUint32() {

						return stringIndices[ readIndex ++ ];

					}
				};

				parser._readStrings();

				assert.strictEqual( seekOffset, 32, 'The string section start is used.' );
				assert.deepEqual( parser.strings, stringIndices, 'Only string indices after the count are read.' );

			} );

			test( 'resolves inherited material bindings by strength', () => {

				const composer = new USDComposer();
				const parentBinding = {
					specType: SpecType.Relationship,
					fields: {
						bindMaterialAs: 'strongerThanDescendants',
						targetPaths: [ '/Root/Materials/Green' ]
					}
				};

				composer.externalVariantSelections = {};
				composer.specsByPath = {
					'/Root': {
						specType: SpecType.Prim,
						fields: {
							typeName: 'Xform',
							variantSelection: { Material: 'Green' },
							variantSetChildren: [ 'Material' ]
						}
					},
					'/Root/{Material=Green}/Parent.material:binding': parentBinding,
					'/Root/Parent/Mesh.material:binding': {
						specType: SpecType.Relationship,
						fields: {
							bindMaterialAs: 'weakerThanDescendants',
							targetPaths: [ '/Root/Materials/White' ]
						}
					}
				};

				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/Green',
					'A stronger inherited variant binding overrides the descendant binding.'
				);

				parentBinding.fields.bindMaterialAs = 'weakerThanDescendants';
				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/White',
					'A descendant binding overrides a weaker inherited binding.'
				);

			} );

			test( 'reads USDA material binding strength metadata', () => {

				const usda = `#usda 1.0

def Xform "Root"
{
	def Xform "Parent"
	{
		rel material:binding = </Root/Materials/Green> (
			bindMaterialAs = "strongerThanDescendants"
		)

		def Mesh "Mesh"
		{
			rel material:binding = </Root/Materials/White> (
				bindMaterialAs = "weakerThanDescendants"
			)
		}
	}
}`;

				const parsedData = new USDAParser().parseData( usda );
				const parentBinding = parsedData.specsByPath[ '/Root/Parent.material:binding' ];
				const childBinding = parsedData.specsByPath[ '/Root/Parent/Mesh.material:binding' ];

				assert.strictEqual(
					parentBinding.fields.bindMaterialAs,
					'strongerThanDescendants',
					'The parent relationship preserves stronger binding metadata.'
				);
				assert.strictEqual(
					childBinding.fields.bindMaterialAs,
					'weakerThanDescendants',
					'The child relationship preserves weaker binding metadata.'
				);

				const composer = new USDComposer();
				composer.externalVariantSelections = {};
				composer.specsByPath = parsedData.specsByPath;

				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/Green',
					'A stronger USDA parent binding overrides the descendant binding.'
				);

				parentBinding.fields.bindMaterialAs = 'weakerThanDescendants';
				assert.strictEqual(
					composer._getMaterialBindingTarget( '/Root/Parent/Mesh' ),
					'/Root/Materials/White',
					'A USDA descendant binding overrides a weaker parent binding.'
				);

			} );

			test( 'resolves connected asset inputs before fallback values', () => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
)

def Xform "Root"
{
	def Material "PlaneMaterial"
	{
		asset inputs:baseColorTexture = @base-color.png@
		token outputs:surface.connect = </Root/PlaneMaterial/PreviewSurface.outputs:surface>

		def Shader "BaseColor"
		{
			uniform token info:id = "UsdUVTexture"
			asset inputs:file = @fallback-orm.png@
			asset inputs:file.connect = </Root/PlaneMaterial.inputs:baseColorTexture>
			float3 outputs:rgb
		}

		def Shader "PreviewSurface"
		{
			uniform token info:id = "UsdPreviewSurface"
			color3f inputs:diffuseColor.connect = </Root/PlaneMaterial/BaseColor.outputs:rgb>
			token outputs:surface
		}
	}

	def Cube "Plane"
	{
		rel material:binding = </Root/PlaneMaterial>
	}
}`;

				const requestedURLs = [];
				const manager = new LoadingManager();
				manager.setURLModifier( ( url ) => {

					requestedURLs.push( url );
					return 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

				} );

				new USDLoader( manager ).parse( usda );

				assert.deepEqual(
					requestedURLs,
					[ 'base-color.png' ],
					'The connected material input overrides the texture node fallback.'
				);

			} );

			test( 'interprets USD color3f material inputs as linear', () => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
)

def Xform "Root"
{
	def Material "Material"
	{
		token outputs:surface.connect = </Root/Material/PreviewSurface.outputs:surface>

		def Shader "PreviewSurface"
		{
			uniform token info:id = "UsdPreviewSurface"
			color3f inputs:diffuseColor = (0.18, 0.18, 0.18)
			color3f inputs:emissiveColor = (0.18, 0.18, 0.18)
			token outputs:surface
		}
	}

	def Cube "Mesh"
	{
		rel material:binding = </Root/Material>
	}
}`;

				const scene = new USDLoader().parse( usda );
				const mesh = scene.getObjectByName( 'Mesh' );

				assert.closeTo( mesh.material.color.r, 0.18, 0.000001, 'Diffuse color is kept in linear Rec.709.' );
				assert.closeTo( mesh.material.emissive.r, 0.18, 0.000001, 'Emissive color is kept in linear Rec.709.' );

			} );

			test( 'uses timeCodesPerSecond for USDA animation timing', () => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
	framesPerSecond = 24
	timeCodesPerSecond = 60
)

def Xform "Root"
{
	def Xform "Animated"
	{
		float3 xformOp:translate = (0, 0, 0)
		float3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			60: (1, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}`;

				const loader = new USDLoader();
				const scene = loader.parse( usda );
				const clip = scene.animations[ 0 ];
				const track = clip.tracks[ 0 ];

				assert.strictEqual( scene.animations.length, 1, 'One animation clip is created.' );
				assert.strictEqual( clip.name, 'TransformAnimation', 'Transform animation is created.' );
				assert.closeTo( clip.duration, 1, 0.000001, 'Animation duration uses timeCodesPerSecond.' );
				assert.strictEqual( track.name, 'Animated.position', 'Track targets the animated Xform.' );
				assert.deepEqual(
					Array.from( track.times ),
					[ 0, 1 ],
					'Time samples are converted to seconds.'
				);

			} );

			test( 'keeps USDA time samples at negative time codes', () => {

				const usda = `#usda 1.0
(
	defaultPrim = "Root"
	timeCodesPerSecond = 10
	startTimeCode = -10
	endTimeCode = 10
)

def Xform "Root"
{
	def Xform "Animated"
	{
		float3 xformOp:translate.timeSamples = {
			-10: (0, 0, 0),
			-2.5: (1, 0, 0),
			10: (2, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}`;

				const { specsByPath } = new USDAParser().parseData( usda );

				assert.deepEqual(
					specsByPath[ '/Root/Animated.xformOp:translate' ].fields.timeSamples.times,
					[ - 10, - 2.5, 10 ],
					'Negative time codes are kept.'
				);

				const track = new USDLoader().parse( usda ).animations[ 0 ].tracks[ 0 ];

				assert.deepEqual(
					Array.from( track.times ),
					[ - 1, - 0.25, 1 ],
					'Every time sample becomes a keyframe.'
				);

			} );

			test( 'applies displayColor and displayOpacity to geometric primitives', () => {

				const usda = `#usda 1.0

def Xform "Root"
{
	def Cube "Box"
	{
		double size = 1
		color3f[] primvars:displayColor = [(0.25, 0.5, 0.75)]
		float[] primvars:displayOpacity = [0.5]
	}

	def Cylinder "Can"
	{
		color3f[] primvars:displayColor = [(1, 0, 0)]
	}
}`;

				const group = new USDLoader().parse( usda );
				const box = group.getObjectByName( 'Box' );
				const can = group.getObjectByName( 'Can' );

				assert.deepEqual( box.material.color.toArray(), [ 0.25, 0.5, 0.75 ], 'A Cube takes its displayColor.' );
				assert.strictEqual( box.material.opacity, 0.5, 'A Cube takes its displayOpacity.' );
				assert.ok( box.material.transparent, 'A Cube with displayOpacity below 1 is transparent.' );
				assert.deepEqual( can.material.color.toArray(), [ 1, 0, 0 ], 'A Cylinder takes its displayColor.' );

			} );

			test( 'composes sublayers by strength', () => {

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [@./look.usda@, @./shape.usda@]
)

over "World"
{
	over "Ball"
	{
		double radius = 3
	}
}
`,
					'look.usda': `#usda 1.0
(
	subLayers = [@./paint.usda@]
)

over "World"
{
	over "Ball"
	{
		double radius = 5
	}
}
`,
					'paint.usda': `#usda 1.0

over "World"
{
	over "Ball"
	{
		color3f[] primvars:displayColor = [(1, 0, 0)]
	}
}
`,
					'shape.usda': `#usda 1.0

def Xform "World"
{
	def Sphere "Ball"
	{
		double radius = 1
		color3f[] primvars:displayColor = [(0, 0, 1)]
		double3 xformOp:translate = (1, 2, 3)
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}
`
				} );

				const ball = scene.getObjectByName( 'Ball' );

				assert.strictEqual( ball.geometry.parameters.radius, 3, 'A layer is stronger than its sublayers.' );
				assert.deepEqual( ball.material.color.toArray(), [ 1, 0, 0 ], 'An earlier sublayer, with everything below it, is stronger than a later one.' );
				assert.deepEqual( ball.position.toArray(), [ 1, 2, 3 ], 'Other properties keep the value of the weaker layer.' );

			} );

			test( 'hides weaker values and animation', () => {

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [@./base.usda@]
)

over "World"
{
	over "Still"
	{
		double3 xformOp:translate = (5, 0, 0)
	}

	over "Moving"
	{
		double3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			24: (1, 0, 0),
		}
	}

	over "Blocked"
	{
		double radius = None
	}
}
`,
					'base.usda': `#usda 1.0

def Xform "World"
{
	def Xform "Still"
	{
		double3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			24: (9, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}

	def Xform "Moving"
	{
		double3 xformOp:translate = (9, 0, 0)
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}

	def Sphere "Blocked"
	{
		double radius = 9
	}
}
`
				} );

				const tracks = scene.animations[ 0 ].tracks;

				assert.deepEqual( tracks.map( track => track.name ), [ 'Moving.position' ], 'A value hides weaker time samples.' );
				assert.deepEqual( Array.from( tracks[ 0 ].values ), [ 0, 0, 0, 1, 0, 0 ], 'Time samples hide a weaker value.' );
				assert.deepEqual( scene.getObjectByName( 'Still' ).position.toArray(), [ 5, 0, 0 ] );
				assert.strictEqual( scene.getObjectByName( 'Blocked' ).geometry.parameters.radius, 1, '`None` leaves the property without a value.' );

			} );

			test( 'ignores classes and overrides of undefined prims', () => {

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [@./base.usda@]
)

over "World"
{
	over "Missing"
	{
		def Sphere "Child"
		{
		}
	}

	def Sphere "Added"
	{
	}
}
`,
					'base.usda': `#usda 1.0

def Xform "World"
{
	class Sphere "Template"
	{
	}
}
`
				} );

				assert.ok( scene.getObjectByName( 'Added' ) );
				assert.notOk( scene.getObjectByName( 'Missing' ) );
				assert.notOk( scene.getObjectByName( 'Child' ) );
				assert.notOk( scene.getObjectByName( 'Template' ) );

			} );

			test( 'retimes the animation of sublayers', () => {

				const walk = ( name, rate ) => `#usda 1.0
(
	timeCodesPerSecond = ${ rate }
)

def Xform "${ name }"
{
	def Xform "${ name }Walker"
	{
		double3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			${ rate }: (1, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}
`;

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [
		@./slow.usda@ (offset = 24; scale = 2),
		@./fine.usda@
	]
	timeCodesPerSecond = 24
)
`,
					'slow.usda': walk( 'Slow', 24 ),
					'fine.usda': walk( 'Fine', 48 )
				} );

				const times = name => Array.from( scene.animations[ 0 ].tracks.find( track => track.name === name + '.position' ).times );

				assert.deepEqual( times( 'SlowWalker' ), [ 1, 3 ], 'The offset and scale of a sublayer are applied.' );
				assert.deepEqual( times( 'FineWalker' ), [ 0, 1 ], 'A sublayer with another rate keeps its speed.' );

			} );

			test( 'resolves references from the layer that contains them', () => {

				const lamp = name => `#usda 1.0
(
	subLayers = [@./shade.usda@]
)

def Xform "Lamp"
{
	def Cube "${ name }"
	{
	}
}
`;
				const shade = radius => `#usda 1.0

def Xform "Lamp"
{
	def Sphere "Shade${ radius }"
	{
		double radius = ${ radius }
	}
}
`;

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [@./room/room.usda@]
)

over "World"
{
	over "Table" (
		prepend references = @./lamp.usda@</Lamp>
	)
	{
	}
}
`,
					'lamp.usda': lamp( 'Big' ),
					'shade.usda': shade( 2 ),
					'room/room.usda': `#usda 1.0

def Xform "World"
{
	def Xform "Table" (
		prepend references = [@./lamp.usda@</Lamp>, @../lamp.usda@</Lamp>]
	)
	{
	}
}
`,
					'room/lamp.usda': lamp( 'Small' ),
					'room/shade.usda': shade( 1 )
				} );

				const names = [];
				scene.getObjectByName( 'Table' ).traverse( object => object.isMesh && names.push( object.name ) );

				assert.deepEqual( names.sort(), [ 'Big', 'Shade1', 'Shade2', 'Small' ], 'The references of both layers are loaded once, with their sublayers.' );

			} );

			test( 'skips missing and recursive sublayers', () => {

				const scene = loadPackage( {
					'root.usda': `#usda 1.0
(
	subLayers = [@./missing.usda@, @./ball.usda@]
)
`,
					'ball.usda': `#usda 1.0
(
	subLayers = [@./root.usda@]
)

def Sphere "Ball"
{
}
`
				} );

				assert.ok( scene.getObjectByName( 'Ball' ).isMesh );

			} );

			test( 'composes binary layers', () => {

				// (
				//     subLayers = [
				//         @./ball.usda@ (offset = 24; scale = 2)
				//     ]
				// )
				//
				// over "World"
				// {
				//     over "Ball"
				//     {
				//         double radius = None
				//     }
				// }
				const root = 'UFhSLVVTREMACAAAAAAAAB8CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAOEAAAAAAAAAAQAEAAAAAAAAABAAAAAEAAAAAAAAABwAAAAEAAAAAAAAACAAAAA0AAAAAAAAAbQAAAAAAAABrAAAAAAAAAAD1CjstKQAuL2JhbGwudXNkYQBzdWJMYXllcnMKAPA8T2Zmc2V0cwBXb3JsZABwcmltQ2hpbGRyZW4AAEJhbGwAcmFkaXVzAHByb3BlcnRpZXMAZG91YmxlAHR5cGVOYW1lAGRlZmF1bHQAAQAAAAAAAAABAAAABwAAAAAAAAAMAAAAAAAAAACgAgAAAEQRAQAEASwAAAAAAAAAACBYAAEAMDIAZAcAQQAxAHwIADMpAIgIABOUCAARCggAoAtAAAAAAAAAM0ALAAAAAAAAABIAAAAAAAAAAPAAAQAAAEFVEQD9BPwF+wb5BAAAAAAAAAAEAAAAAAAAAAgAAAAAAAAAAGABAAAAAQAKAAAAAAAAAACABgAAAFT+A/EJAAAAAAAAAABwAAAAAEH//wQAAAAAAAAACAAAAAAAAAAAYAEAAAABAAkAAAAAAAAAAHACAAAABQAECgAAAAAAAAAAgAcAAABU/wD7BgAAAAAAAABUT0tFTlMAAAAAAAAAAAAAoAAAAAAAAACDAAAAAAAAAFNUUklOR1MAAAAAAAAAAAAjAQAAAAAAAAwAAAAAAAAARklFTERTAAAAAAAAAAAAAC8BAAAAAAAAUAAAAAAAAABGSUVMRFNFVFMAAAAAAAAAfwEAAAAAAAAiAAAAAAAAAFBBVEhTAAAAAAAAAAAAAAChAQAAAAAAAEMAAAAAAAAAU1BFQ1MAAAAAAAAAAAAAAOQBAAAAAAAAOwAAAAAAAAA=';

				const scene = loadPackage( {
					'root.usdc': Uint8Array.from( atob( root ), char => char.charCodeAt( 0 ) ),
					'ball.usda': `#usda 1.0

def Xform "World"
{
	def Sphere "Ball"
	{
		double radius = 3
	}

	def Xform "Walker"
	{
		double3 xformOp:translate.timeSamples = {
			0: (0, 0, 0),
			24: (1, 0, 0),
		}
		uniform token[] xformOpOrder = ["xformOp:translate"]
	}
}
`
				} );

				assert.strictEqual( scene.getObjectByName( 'Ball' ).geometry.parameters.radius, 1, 'A blocked value is read from the binary layer.' );
				assert.deepEqual( Array.from( scene.animations[ 0 ].tracks[ 0 ].times ), [ 1, 3 ], 'Sublayers and their offsets are read from the binary layer.' );

			} );

		} );

	} );

} );
