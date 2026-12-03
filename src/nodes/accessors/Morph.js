
import { float, Fn, ivec2, int, If, uniform, vec4 } from '../tsl/TSLBase.js';
import { Loop } from '../utils/LoopNode.js';
import { OnObjectUpdate } from '../utils/EventNode.js';
import { textureLoad } from './TextureNode.js';
import { positionLocal, positionPrevious } from './Position.js';
import { normalLocal } from './Normal.js';
import { property } from '../core/PropertyNode.js';
import { varying } from '../core/VaryingNode.js';
import { instanceIndex, vertexIndex } from '../core/IndexNode.js';

import { DataArrayTexture } from '../../textures/DataArrayTexture.js';
import { DataTexture } from '../../textures/DataTexture.js';
import { Vector2 } from '../../math/Vector2.js';
import { Vector4 } from '../../math/Vector4.js';
import { FloatType } from '../../constants.js';
import { uniformArray } from './UniformArrayNode.js';

const _morphTextures = /*@__PURE__*/ new WeakMap();
const _morphVec4 = /*@__PURE__*/ new Vector4();
const _morphInfluencesData = /*@__PURE__*/ new WeakMap();
const _previousMorphInfluences = /*@__PURE__*/ new WeakMap();
const _previousMorphTextures = /*@__PURE__*/ new WeakMap();

/**
 * Computes the base morph influence for the given geometry and influence array.
 *
 * @param {BufferGeometry} geometry - The geometry.
 * @param {Array<number>|Float32Array} influences - The morph target influences.
 * @return {number} The base morph influence.
 */
function getBaseInfluence( geometry, influences ) {

	if ( geometry.morphTargetsRelative ) return 1;

	let sum = 0;

	for ( let i = 0; i < influences.length; i ++ ) {

		sum += influences[ i ];

	}

	return 1 - sum;

}

/**
 * Updates and returns the previous-frame morph influences for the given mesh.
 *
 * @param {Mesh} object - The mesh.
 * @param {number} count - The number of morph targets.
 * @param {number} frameId - The current frame id.
 * @return {Float32Array} The morph target influences of the previous frame.
 */
function getPreviousMorphInfluences( object, count, frameId ) {

	let data = _previousMorphInfluences.get( object );

	if ( data === undefined || data.previous.length !== count ) {

		data = {
			frameId: - 1,
			previous: new Float32Array( count ),
			current: new Float32Array( count )
		};

		_previousMorphInfluences.set( object, data );

	}

	if ( data.frameId !== frameId ) {

		const isFirstFrame = data.frameId === - 1;

		data.frameId = frameId;

		if ( isFirstFrame === false ) data.previous.set( data.current );

		const current = data.current;
		const influences = object.morphTargetInfluences;

		for ( let i = 0; i < count; i ++ ) {

			current[ i ] = influences[ i ] || 0;

		}

		if ( isFirstFrame === true ) data.previous.set( current );

	}

	return data.previous;

}

/**
 * Returns the previous-frame morph texture data for an instanced mesh's morph texture.
 *
 * @param {DataTexture} morphTexture - The instanced mesh's morph texture.
 * @return {Object} The previous-frame morph texture tracking record.
 */
function getPreviousMorphTextureData( morphTexture ) {

	let data = _previousMorphTextures.get( morphTexture );

	if ( data === undefined ) {

		const { image, format, type, version } = morphTexture;

		const previousData = new Float32Array( image.data );
		const currentData = new Float32Array( image.data );

		const texture = new DataTexture( previousData, image.width, image.height, format, type );
		texture.needsUpdate = true;

		data = {
			frameId: - 1,
			texture,
			previousData,
			currentData,
			previousVersion: version,
			currentVersion: version
		};

		_previousMorphTextures.set( morphTexture, data );

		function onDispose() {

			texture.dispose();

			_previousMorphTextures.delete( morphTexture );

			morphTexture.removeEventListener( 'dispose', onDispose );

		}

		morphTexture.addEventListener( 'dispose', onDispose );

	}

	return data;

}

/**
 * Advances the previous-frame morph texture of an instanced mesh once per frame.
 *
 * @param {DataTexture} morphTexture - The instanced mesh's morph texture.
 * @param {number} frameId - The current frame id.
 */
function updatePreviousMorphTexture( morphTexture, frameId ) {

	const data = getPreviousMorphTextureData( morphTexture );

	if ( data.frameId !== frameId ) {

		data.frameId = frameId;

		if ( data.previousVersion !== data.currentVersion ) {

			data.previousData.set( data.currentData );
			data.previousVersion = data.currentVersion;
			data.texture.needsUpdate = true;

		}

		if ( data.currentVersion !== morphTexture.version ) {

			data.currentData.set( morphTexture.image.data );
			data.currentVersion = morphTexture.version;

		}

	}

}

/**
 * TSL function that retrieves and scales the morphed attribute (position, normal or color) texel value.
 *
 * @param {Object} params - The parameter object.
 * @param {Node<texture>} params.bufferMap - The morph target data array texture.
 * @param {Node<float>} params.influence - The target's animation influence weight.
 * @param {number} params.stride - The vertex data stride (e.g. 1 or 2).
 * @param {Node<int>} params.width - The texture width limit.
 * @param {Node<int>} params.depth - The target layer index (morph target index).
 * @param {Node<int>} params.offset - The texture offset (e.g. 0 for position, 1 for normal, 2 for color).
 * @returns {Node<vec4>} The scaled morph target value.
 */
const getMorph = /*@__PURE__*/ Fn( ( { bufferMap, influence, stride, width, depth, offset } ) => {

	const texelIndex = int( vertexIndex ).mul( stride ).add( offset );

	const y = texelIndex.div( width );
	const x = texelIndex.sub( y.mul( width ) );

	const bufferAttrib = textureLoad( bufferMap, ivec2( x, y ) ).depth( depth );

	return bufferAttrib.mul( influence );

} );

/**
 * The morph target base influence. It is `1` when `morphTargetsRelative`
 * is `true`, otherwise `1 - sum( influences )`.
 *
 * @type {PropertyNode<float>}
 */
const morphBase = /*@__PURE__*/ property( 'float', 'morphBase' );

/**
 * The sum of the weighted color morph targets.
 *
 * @type {PropertyNode<vec4>}
 */
const morphColorSum = /*@__PURE__*/ property( 'vec4', 'morphColorSum' );

/**
 * TSL function that applies the color morph targets to the given color.
 * The result is computed in the vertex stage.
 *
 * @tsl
 * @function
 * @param {Node<vec4>} color - The color to morph. Must be available in the vertex stage.
 * @returns {Node<vec4>} The morphed color.
 */
export const morphColor = /*@__PURE__*/ Fn( ( [ color ], { geometry } ) => {

	if ( geometry.morphAttributes.color[ 0 ].itemSize === 4 ) {

		return varying( color.mul( morphBase ).add( morphColorSum ) );

	}

	return varying( vec4( color.rgb.mul( morphBase ).add( morphColorSum.rgb ), color.a ) );

} );

/**
 * Resolves or creates a compiled DataArrayTexture containing encoded vertex morph targets data for WebGL2/WebGPU.
 *
 * @param {BufferGeometry} geometry - The geometry to parse.
 * @returns {Object} The resolved morph targets texture data mapping entry.
 */
function getEntry( geometry ) {

	const hasMorphPosition = geometry.morphAttributes.position !== undefined;
	const hasMorphNormals = geometry.morphAttributes.normal !== undefined;
	const hasMorphColors = geometry.morphAttributes.color !== undefined;

	// instead of using attributes, the WebGL 2 code path encodes morph targets
	// into an array of data textures. Each layer represents a single morph target.

	const morphAttribute = geometry.morphAttributes.position || geometry.morphAttributes.normal || geometry.morphAttributes.color;
	const morphTargetsCount = ( morphAttribute !== undefined ) ? morphAttribute.length : 0;

	let entry = _morphTextures.get( geometry );

	if ( entry === undefined || entry.count !== morphTargetsCount ) {

		if ( entry !== undefined ) entry.texture.dispose();

		const morphTargets = geometry.morphAttributes.position || [];
		const morphNormals = geometry.morphAttributes.normal || [];
		const morphColors = geometry.morphAttributes.color || [];

		let vertexDataCount = 0;

		if ( hasMorphPosition === true ) vertexDataCount = 1;
		if ( hasMorphNormals === true ) vertexDataCount = 2;
		if ( hasMorphColors === true ) vertexDataCount = 3;

		let width = geometry.attributes.position.count * vertexDataCount;
		let height = 1;

		const maxTextureSize = 4096; // @TODO: Use 'capabilities.maxTextureSize'

		if ( width > maxTextureSize ) {

			height = Math.ceil( width / maxTextureSize );
			width = maxTextureSize;

		}

		const buffer = new Float32Array( width * height * 4 * morphTargetsCount );

		const bufferTexture = new DataArrayTexture( buffer, width, height, morphTargetsCount );
		bufferTexture.type = FloatType;
		bufferTexture.needsUpdate = true;

		// fill buffer

		const vertexDataStride = vertexDataCount * 4;

		for ( let i = 0; i < morphTargetsCount; i ++ ) {

			const morphTarget = morphTargets[ i ];
			const morphNormal = morphNormals[ i ];
			const morphColor = morphColors[ i ];

			const offset = width * height * 4 * i;

			for ( let j = 0; j < morphTarget.count; j ++ ) {

				const stride = j * vertexDataStride;

				if ( hasMorphPosition === true ) {

					_morphVec4.fromBufferAttribute( morphTarget, j );

					buffer[ offset + stride + 0 ] = _morphVec4.x;
					buffer[ offset + stride + 1 ] = _morphVec4.y;
					buffer[ offset + stride + 2 ] = _morphVec4.z;
					buffer[ offset + stride + 3 ] = 0;

				}

				if ( hasMorphNormals === true ) {

					_morphVec4.fromBufferAttribute( morphNormal, j );

					buffer[ offset + stride + 4 ] = _morphVec4.x;
					buffer[ offset + stride + 5 ] = _morphVec4.y;
					buffer[ offset + stride + 6 ] = _morphVec4.z;
					buffer[ offset + stride + 7 ] = 0;

				}

				if ( hasMorphColors === true ) {

					_morphVec4.fromBufferAttribute( morphColor, j );

					buffer[ offset + stride + 8 ] = _morphVec4.x;
					buffer[ offset + stride + 9 ] = _morphVec4.y;
					buffer[ offset + stride + 10 ] = _morphVec4.z;
					buffer[ offset + stride + 11 ] = ( morphColor.itemSize === 4 ) ? _morphVec4.w : 1;

				}

			}

		}

		entry = {
			count: morphTargetsCount,
			texture: bufferTexture,
			stride: vertexDataCount,
			size: new Vector2( width, height )
		};

		_morphTextures.set( geometry, entry );

		function disposeTexture() {

			bufferTexture.dispose();

			_morphTextures.delete( geometry );

			geometry.removeEventListener( 'dispose', disposeTexture );

		}

		geometry.addEventListener( 'dispose', disposeTexture );

	}

	return entry;

}

/**
 * TSL function representing the vertex shader morph targets blend setup.
 * Dynamically computes morph targets weights and updates positionLocal and normalLocal in-place.
 *
 * @tsl
 * @function
 * @param {Mesh} mesh - The mesh.
 */
export const morphReference = /*@__PURE__*/ Fn( ( [ mesh ], builder ) => {

	const { geometry } = mesh;

	const hasMorphPosition = geometry.morphAttributes.position !== undefined;
	const hasMorphNormals = geometry.hasAttribute( 'normal' ) && geometry.morphAttributes.normal !== undefined;
	const hasMorphColors = builder.material.vertexColors === true && geometry.morphAttributes.color !== undefined;
	const hasColorAlpha = hasMorphColors === true && geometry.morphAttributes.color[ 0 ].itemSize === 4;
	const needsPreviousData = hasMorphPosition === true && builder.needsPreviousData();

	const morphAttribute = geometry.morphAttributes.position || geometry.morphAttributes.normal || geometry.morphAttributes.color;
	const morphTargetsCount = ( morphAttribute !== undefined ) ? morphAttribute.length : 0;

	if ( morphTargetsCount === 0 ) return;

	if ( mesh.isInstancedMesh === true ) builder.objectSpecific = true;

	// Init

	let morphInfluenceData = _morphInfluencesData.get( mesh );

	if ( morphInfluenceData === undefined || morphInfluenceData.count !== morphTargetsCount ) {

		morphInfluenceData = {
			influences: mesh.morphTargetInfluences ? uniformArray( mesh.morphTargetInfluences, 'float' ) : null,
			count: morphTargetsCount
		};

		_morphInfluencesData.set( mesh, morphInfluenceData );

	}

	const { influences } = morphInfluenceData;

	// Shader

	const { texture: bufferMap, stride, size } = getEntry( geometry );

	let previousMorphBase = null;
	let previousInfluences = null;
	let previousMorphTexture = null;

	if ( mesh.isInstancedMesh === true ) {

		morphBase.assign( textureLoad( mesh.morphTexture, ivec2( 0, int( instanceIndex ) ) ).r );

		if ( needsPreviousData === true ) {

			previousMorphTexture = getPreviousMorphTextureData( mesh.morphTexture ).texture;
			previousMorphBase = textureLoad( previousMorphTexture, ivec2( 0, int( instanceIndex ) ) ).r;

		}

	} else {

		morphBase.assign( uniform( 1 ).onObjectUpdate( ( { object } ) => {

			return getBaseInfluence( object.geometry, object.morphTargetInfluences );

		} ) );

		if ( needsPreviousData === true ) {

			previousMorphBase = uniform( 1 );
			previousInfluences = uniformArray( new Float32Array( morphTargetsCount ), 'float' );

		}

	}

	if ( hasMorphPosition === true ) positionLocal.mulAssign( morphBase );
	if ( needsPreviousData === true ) positionPrevious.mulAssign( previousMorphBase );
	if ( hasMorphNormals === true ) normalLocal.mulAssign( morphBase );
	if ( hasMorphColors === true ) morphColorSum.assign( 0 );

	const width = int( size.width );

	Loop( morphTargetsCount, ( { i } ) => {

		const influence = float( 0 ).toVar();

		if ( mesh.isInstancedMesh === true ) {

			influence.assign( textureLoad( mesh.morphTexture, ivec2( int( i ).add( 1 ), int( instanceIndex ) ) ).r );

		} else {

			influence.assign( influences.element( i ).toVar() );

		}

		If( influence.notEqual( 0 ), () => {

			if ( hasMorphPosition === true ) {

				positionLocal.addAssign( getMorph( {
					bufferMap,
					influence,
					stride,
					width,
					depth: i,
					offset: int( 0 )
				} ).xyz );

			}

			if ( hasMorphNormals === true ) {

				normalLocal.addAssign( getMorph( {
					bufferMap,
					influence,
					stride,
					width,
					depth: i,
					offset: int( 1 )
				} ).xyz );

			}

			if ( hasMorphColors === true ) {

				const morph = getMorph( {
					bufferMap,
					influence,
					stride,
					width,
					depth: i,
					offset: int( 2 )
				} );

				if ( hasColorAlpha === true ) {

					morphColorSum.addAssign( morph );

				} else {

					morphColorSum.rgb.addAssign( morph.rgb );

				}

			}

		} );

		if ( needsPreviousData === true ) {

			const previousInfluence = ( mesh.isInstancedMesh === true
				? textureLoad( previousMorphTexture, ivec2( int( i ).add( 1 ), int( instanceIndex ) ) ).r
				: previousInfluences.element( i )
			).toVar();

			If( previousInfluence.notEqual( 0 ), () => {

				positionPrevious.addAssign( getMorph( {
					bufferMap,
					influence: previousInfluence,
					stride,
					width,
					depth: i,
					offset: int( 0 )
				} ).xyz );

			} );

		}

	} );

	// Update

	OnObjectUpdate( ( { object, frameId } ) => {

		const { influences } = morphInfluenceData;

		if ( influences ) {

			influences.array = object.morphTargetInfluences;
			influences.update();

		}

		if ( needsPreviousData === true ) {

			if ( object.isInstancedMesh === true ) {

				updatePreviousMorphTexture( object.morphTexture, frameId );

			} else {

				const previous = getPreviousMorphInfluences( object, morphTargetsCount, frameId );

				previousMorphBase.value = getBaseInfluence( object.geometry, previous );
				previousInfluences.array = previous;
				previousInfluences.update();

			}

		}

	} );

}, 'void' );


