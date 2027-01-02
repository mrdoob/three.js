import { AnalyticLightNode, NodeUpdateType, Vector3 } from 'three/webgpu';
import { INFINITY, If, Fn, Loop, array, cameraPosition, float, getShIrradianceAt, int, normalWorld, positionWorld, renderGroup, select, step, texture, texture3D, uniform, vec2, vec3, vec4 } from 'three/tsl';

// Padding texels at each boundary of every atlas sub-volume.
export const ATLAS_PADDING = 1;

// Distance tiles have a one-texel mirrored border and follow bake order.
export const DISTANCE_RESOLUTION = 8;
export const DISTANCE_COLUMNS = 32;

// Negative mean distance excludes hidden probes from lighting.
export const HIDDEN_DISTANCE = - 1;

// Irradiance tiles use the same layout, with one bilinear sample per probe.
export const IRRADIANCE_RESOLUTION = 8;
export const IRRADIANCE_TILE = IRRADIANCE_RESOLUTION + 2;

const signNotZero = ( value ) => select( value.greaterThanEqual( 0.0 ), float( 1.0 ), float( - 1.0 ) );

/**
 * Maps a direction to octahedral coordinates in [0, 1]².
 *
 * @private
 */
export const octEncode = /*@__PURE__*/ Fn( ( [ direction ] ) => {

	const p = direction.div( direction.abs().dot( vec3( 1.0 ) ).max( 1e-6 ) ).toConst();
	const folded = vec2( p.y.abs().oneMinus().mul( signNotZero( p.x ) ), p.x.abs().oneMinus().mul( signNotZero( p.y ) ) );

	return select( p.z.lessThan( 0.0 ), folded, p.xy ).mul( 0.5 ).add( 0.5 );

} ).setLayout( {
	name: 'lightProbeOctEncode',
	type: 'vec2',
	inputs: [ { name: 'direction', type: 'vec3' } ]
} );

/**
 * Returns the probe index and tile texel, mirroring borders across octahedral seams.
 *
 * @private
 */
export function octTileTexel( texel, resolution ) {

	const tileSize = resolution + 2;
	const probeIndex = texel.y.div( tileSize ).mul( DISTANCE_COLUMNS ).add( texel.x.div( tileSize ) );

	const x0 = texel.x.mod( tileSize ).sub( 1 );
	const y0 = texel.y.mod( tileSize ).sub( 1 );
	const x1 = x0.clamp( 0, resolution - 1 );
	const y1 = select( x0.lessThan( 0 ).or( x0.greaterThanEqual( resolution ) ), int( resolution - 1 ).sub( y0 ), y0 );
	const x = select( y1.lessThan( 0 ).or( y1.greaterThanEqual( resolution ) ), int( resolution - 1 ).sub( x1 ), x1 );
	const y = y1.clamp( 0, resolution - 1 );

	return { probeIndex, x, y };

}

/**
 * Returns the atlas UV for a direction in a probe’s octahedral tile.
 *
 * @private
 */
const octTileUV = /*@__PURE__*/ Fn( ( [ probeIndex, direction, resolution, atlasSize ] ) => {

	const tile = vec2( float( probeIndex.mod( DISTANCE_COLUMNS ) ), float( probeIndex.div( DISTANCE_COLUMNS ) ) );

	return tile.mul( resolution.add( 2.0 ) ).add( 1.0 ).add( octEncode( direction ).mul( resolution ) ).div( atlasSize );

} ).setLayout( {
	name: 'lightProbeOctTileUV',
	type: 'vec2',
	inputs: [
		{ name: 'probeIndex', type: 'int' },
		{ name: 'direction', type: 'vec3' },
		{ name: 'resolution', type: 'float' },
		{ name: 'atlasSize', type: 'vec2' }
	]
} );

/**
 * Maps octahedral coordinates in [-1, 1]² to a unit direction.
 *
 * @private
 */
export const octDecode = /*@__PURE__*/ Fn( ( [ e ] ) => {

	const z = float( 1.0 ).sub( e.x.abs() ).sub( e.y.abs() ).toConst();
	const folded = vec2( e.y.abs().oneMinus().mul( signNotZero( e.x ) ), e.x.abs().oneMinus().mul( signNotZero( e.y ) ) );

	return vec3( select( z.lessThan( 0.0 ), folded, e ), z ).normalize();

} ).setLayout( {
	name: 'lightProbeOctDecode',
	type: 'vec3',
	inputs: [ { name: 'e', type: 'vec2' } ]
} );

/**
 * Packs nine RGB SH coefficients into seven RGBA texels, requesting only the required coefficients.
 *
 * @private
 */
export function packGridSH( c, textureIndex ) {

	switch ( textureIndex ) {

		case 0: return vec4( c( 0 ).xyz, c( 1 ).x );
		case 1: return vec4( c( 1 ).yz, c( 2 ).xy );
		case 2: return vec4( c( 2 ).z, c( 3 ).xyz );
		case 3: return vec4( c( 4 ).xyz, c( 5 ).x );
		case 4: return vec4( c( 5 ).yz, c( 6 ).xy );
		case 5: return vec4( c( 6 ).z, c( 7 ).xyz );
		default: return vec4( c( 8 ).xyz, 0.0 );

	}

}

/**
 * Unpacks nine RGB SH coefficients from seven RGBA texels.
 *
 * @private
 */
export function unpackGridSH( s ) {

	return array( [
		s[ 0 ].xyz,
		vec3( s[ 0 ].w, s[ 1 ].xy ),
		vec3( s[ 1 ].zw, s[ 2 ].x ),
		s[ 2 ].yzw,
		s[ 3 ].xyz,
		vec3( s[ 3 ].w, s[ 4 ].xy ),
		vec3( s[ 4 ].zw, s[ 5 ].x ),
		s[ 5 ].yzw,
		s[ 6 ].xyz
	] );

}

/**
 * Samples the packed SH atlas and evaluates L2 irradiance for the given normal.
 *
 * The atlas stores the seven RGBA sub-volumes stacked along Z, each occupying
 * `( nz + 2 )` slices: one padding slice (a copy of the nearest edge slice) at
 * each end to prevent color bleeding when the hardware trilinear filter reads
 * across a sub-volume boundary.
 *
 * @tsl
 * @function
 * @param {Texture3DNode} atlas - The atlas texture node.
 * @param {Node<vec3>} uvw - The probe-grid sample coordinate (texel centers).
 * @param {Node<vec3>} res - The probe resolution.
 * @param {Node<vec3>} normal - The world-space normal.
 * @return {Node<vec3>} The non-negative irradiance.
 */
export function evaluateGridIrradiance( atlas, uvw, res, normal ) {

	const nz = res.z;
	const paddedSlices = nz.add( 2.0 * ATLAS_PADDING );
	const atlasDepth = paddedSlices.mul( 7.0 );
	const uvZBase = uvw.z.mul( nz ).add( ATLAS_PADDING );

	const slice = ( t ) => atlas.sample( vec3( uvw.xy, uvZBase.add( paddedSlices.mul( t ) ).div( atlasDepth ) ) ).level( 0 );

	const sh = unpackGridSH( [ slice( 0 ), slice( 1 ), slice( 2 ), slice( 3 ), slice( 4 ), slice( 5 ), slice( 6 ) ] );

	return getShIrradianceAt( normal, sh ).max( vec3( 0.0 ) );

}

/**
 * Evaluates the irradiance of a light probe grid at the given world-space position and normal.
 *
 * @private
 * @param {LightProbeGrid} light - The light probe grid.
 * @param {Node<vec3>} min - The minimum of the grid bounds.
 * @param {Node<vec3>} max - The maximum of the grid bounds.
 * @param {Node<vec3>} res - The probe resolution.
 * @param {Node<float>} intensity - The intensity.
 * @param {Node<vec3>} position - The world-space position.
 * @param {Node<vec3>} normal - The world-space normal.
 * @return {Node<vec3>} The irradiance.
 */
function getGridIrradiance( light, min, max, res, intensity, position, normal ) {

	const range = max.sub( min );
	const spacing = range.div( res );

	// Offset along the normal by half a probe spacing. The bounds hold one cell per
	// probe, so they map directly to the probe grid; clamp to the outermost texel centers.

	const samplePos = position.add( normal.mul( spacing ).mul( 0.5 ) );
	const halfTexel = vec3( 0.5 ).div( res );
	const uvw = samplePos.sub( min ).div( range ).clamp( halfTexel, halfTexel.oneMinus() );

	return evaluateGridIrradiance( texture3D( light.texture ), uvw, res, normal ).mul( intensity );

}

/**
 * Returns the cubed Chebyshev visibility bound from distance moments (Majercik et al., 2019).
 *
 * @private
 */
function chebyshevVisibility( moments, distance ) {

	const variance = moments.y.sub( moments.x.mul( moments.x ) ).max( 1e-6 );
	const delta = distance.sub( moments.x ).max( 0.0 );

	return variance.div( variance.add( delta.mul( delta ) ) ).pow( 3.0 );

}

// Share the visibility and interpolation math across grids. Texture bindings
// remain per grid, so each volume still performs its own atlas lookups.
const probeInterpolationWeight = /*@__PURE__*/ Fn( ( [ moments, distance, normal, toProbe ] ) => {

	const visibility = chebyshevVisibility( moments, distance );
	const direction = toProbe.div( toProbe.length().max( 1e-6 ) ).toConst();
	const wrap = normal.dot( direction ).mul( 0.5 ).add( 0.5 ).pow( 2.0 ).add( 0.2 );
	const weight = wrap.mul( visibility.max( 0.05 ) ).max( 1e-6 ).toVar();

	If( weight.lessThan( 0.2 ), () => {

		weight.mulAssign( weight.mul( weight ).div( 0.04 ) );

	} );

	return weight;

} ).setLayout( {
	name: 'lightProbeInterpolationWeight',
	type: 'float',
	inputs: [
		{ name: 'moments', type: 'vec2' },
		{ name: 'distance', type: 'float' },
		{ name: 'normal', type: 'vec3' },
		{ name: 'toProbe', type: 'vec3' }
	]
} );

/**
 * Blends probes with trilinear or tetrahedral interpolation and visibility weights.
 *
 * @private
 * @see {@link https://github.com/NVIDIAGameWorks/RTXGI-DDGI/blob/main/rtxgi-sdk/shaders/ddgi/Irradiance.hlsl}
 * @see {@link https://diglib.eg.org/items/1059265a-b11c-41ce-b1f0-4953c34a5105}
 */
function evaluateGridIrradianceVisibility( grid, irradianceAtlas, position, normal ) {

	const { min, res, spacing, moments, distanceScale, normalBias, viewBias, momentsSize, irradianceSize, visibilityGridSize } = grid;

	const nx = int( res.x ), nz = int( res.z );

	const clearance = spacing.x.min( spacing.y ).min( spacing.z );
	const viewDirection = cameraPosition.sub( position ).normalize();
	const biased = position.add( normal.mul( clearance.mul( normalBias ) ) ).add( viewDirection.mul( clearance.mul( viewBias ) ) ).toVar();

	// Probes sit at the center of their cells.
	const gridPosition = biased.sub( min ).div( spacing ).sub( 0.5 ).clamp( vec3( 0.0 ), res.sub( 1.0 ) ).toVar();
	const base = gridPosition.floor().min( res.sub( 2.0 ) ).max( 0.0 ).toVar();
	const alpha = gridPosition.sub( base ).clamp( 0.0, 1.0 ).toVar();

	const total = vec3( 0.0 ).toVar();
	const weights = float( 0.0 ).toVar();

	// Every probe is sampled in the direction of the normal.
	const normalOct = octEncode( normal ).mul( IRRADIANCE_RESOLUTION ).add( 1.0 ).toVar();

	const tetrahedral = grid.visibilityInterpolation === 'tetrahedral';
	let maxCorner, minCorner, alphaMax, alphaMid, alphaMin;

	if ( tetrahedral ) {

		// Split each cell into six tetrahedra along its minimum-to-maximum diagonal.
		// Resolve ties with opposite priorities to keep max/min axes distinct.
		const maxAxis = select( alpha.x.greaterThanEqual( alpha.y ).and( alpha.x.greaterThanEqual( alpha.z ) ), int( 0 ), select( alpha.y.greaterThanEqual( alpha.z ), int( 1 ), int( 2 ) ) ).toConst();
		const minAxis = select( alpha.z.lessThanEqual( alpha.x ).and( alpha.z.lessThanEqual( alpha.y ) ), int( 2 ), select( alpha.y.lessThanEqual( alpha.x ), int( 1 ), int( 0 ) ) ).toConst();
		maxCorner = vec3( select( maxAxis.equal( 0 ), 1.0, 0.0 ), select( maxAxis.equal( 1 ), 1.0, 0.0 ), select( maxAxis.equal( 2 ), 1.0, 0.0 ) ).toConst();
		minCorner = vec3( select( minAxis.equal( 0 ), 1.0, 0.0 ), select( minAxis.equal( 1 ), 1.0, 0.0 ), select( minAxis.equal( 2 ), 1.0, 0.0 ) ).toConst();
		alphaMax = alpha.x.max( alpha.y ).max( alpha.z ).toConst();
		alphaMin = alpha.x.min( alpha.y ).min( alpha.z ).toConst();
		alphaMid = alpha.x.add( alpha.y ).add( alpha.z ).sub( alphaMax ).sub( alphaMin ).toConst();

	}

	Loop( tetrahedral ? 4 : 8, ( { i: corner } ) => {

		let offset, interpolationWeight;

		if ( tetrahedral ) {

			offset = select( corner.equal( 0 ), vec3( 0.0 ), select( corner.equal( 1 ), maxCorner, select( corner.equal( 2 ), minCorner.oneMinus(), vec3( 1.0 ) ) ) ).toVar();

			// Keep zero barycentric weights at shared faces to preserve continuity.
			interpolationWeight = select( corner.equal( 0 ), alphaMax.oneMinus(), select( corner.equal( 1 ), alphaMax.sub( alphaMid ), select( corner.equal( 2 ), alphaMid.sub( alphaMin ), alphaMin ) ) ).max( 0.0 ).toConst();

		} else {

			offset = vec3( corner.bitAnd( 1 ), corner.shiftRight( 1 ).bitAnd( 1 ), corner.shiftRight( 2 ).bitAnd( 1 ) ).toVar();
			const blend = offset.mul( alpha ).add( offset.oneMinus().mul( alpha.oneMinus() ) ).max( vec3( 0.001 ) ).toConst();
			interpolationWeight = blend.x.mul( blend.y ).mul( blend.z ).toConst();

		}

		const cell = base.add( offset ).min( res.sub( 1.0 ) ).toVar();
		const probePosition = min.add( cell.add( 0.5 ).mul( spacing ) ).toVar();

		// Chebyshev visibility from the probe's distance moments toward the receiver.

		const toReceiver = biased.sub( probePosition ).toConst();
		const distance = toReceiver.length().max( 1e-6 ).toConst();

		// Octahedral mapping is homogeneous; retain the distance only for visibility.

		const direction = toReceiver;

		const ix = int( cell.x ).toVar(), iy = int( cell.y ).toVar(), iz = int( cell.z ).toVar();
		const probeIndex = ix.add( iz.mul( nx ) ).add( iy.mul( nx ).mul( nz ) ).toVar();
		const momentsUV = octTileUV( probeIndex, direction, visibilityGridSize, momentsSize );
		const probeMoments = moments.sample( momentsUV ).level( 0 ).xy.toVar();

		// Inactive probes are excluded before accumulating any weights.

		If( probeMoments.x.greaterThanEqual( 0.0 ), () => {

			const weight = probeInterpolationWeight( probeMoments, distance.div( distanceScale ), normal, probePosition.sub( position ) ).mul( interpolationWeight ).toConst();

			const tile = vec2( float( probeIndex.mod( DISTANCE_COLUMNS ) ), float( probeIndex.div( DISTANCE_COLUMNS ) ) );
			const irradianceUV = tile.mul( IRRADIANCE_TILE ).add( normalOct ).div( irradianceSize );

			total.addAssign( irradianceAtlas.sample( irradianceUV ).level( 0 ).rgb.mul( weight ) );
			weights.addAssign( weight );

		} );

	} );

	// Normalize only the active probes. With no active neighbors, return black.

	const result = vec3( 0.0 ).toVar();

	If( weights.greaterThan( 0.0 ), () => {

		result.assign( total.div( weights ) );

	} );

	return result;

}

/**
 * The light node that applies a {@link LightProbeGrid} to the scene. It samples
 * the baked L2 spherical-harmonic atlas at the surface position and adds the
 * resulting irradiance to the lighting context, so every standard node material
 * picks up the grid automatically (same role as the WebGL `lights_fragment_begin`
 * integration).
 *
 * @private
 * @augments AnalyticLightNode
 */
class LightProbeGridNode extends AnalyticLightNode {

	static get type() {

		return 'LightProbeGridNode';

	}

	constructor( light = null ) {

		super( light );

		// Bounce grid intensity changes between bake passes within a frame.

		this._min = uniform( new Vector3() );
		this._max = uniform( new Vector3() );
		this._resolution = uniform( new Vector3() );
		this._intensity = uniform( 1 ).setGroup( renderGroup );
		this._priority = uniform( 0 ).setGroup( renderGroup );
		this._distanceScale = uniform( 1 ).setGroup( renderGroup );
		this._normalBias = uniform( 0 ).setGroup( renderGroup );
		this._viewBias = uniform( 0 ).setGroup( renderGroup );

		this.updateType = NodeUpdateType.RENDER;

	}

	update( /* frame */ ) {

		const light = this.light;

		this._min.value.copy( light.boundingBox.min );
		this._max.value.copy( light.boundingBox.max );
		this._resolution.value.copy( light.resolution );
		this._intensity.value = light.intensity;
		this._priority.value = light.priority;
		this._distanceScale.value = light._distanceScale;
		this._normalBias.value = light.normalBias;
		this._viewBias.value = light.viewBias;

	}

	setup( builder ) {

		const light = this.light;

		const min = this._min;
		const max = this._max;
		const res = this._resolution;

		const spacing = max.sub( min ).div( res );

		// An axis with a single probe isn't offset along the normal, since that offset would span the whole grid.

		const samplePos = positionWorld.add( normalWorld.mul( spacing ).mul( 0.5 ).mul( step( 1.5, res ) ) );

		// Grow the bounds by 1% of a cell, so fragments on the bounds aren't left out by
		// precision errors or samples outside of the triangle.

		const margin = spacing.mul( 0.01 );
		const inside = samplePos.greaterThanEqual( min.sub( margin ) ).all().and( samplePos.lessThanEqual( max.add( margin ) ).all() );

		builder.context.lightProbeIrradiance ||= vec3().toVar( 'lightProbeIrradiance' );
		builder.context.lightProbePriority ||= INFINITY.negate().toVar( 'lightProbePriority' );

		const prioritized = this._priority.greaterThanEqual( builder.context.lightProbePriority );

		If( inside.and( prioritized ), () => {

			let irradiance;

			if ( light.visibility && light._distanceTarget !== null ) {

				const distanceTarget = light._distanceTarget;
				const irradianceTarget = light._irradianceTarget;

				irradiance = evaluateGridIrradianceVisibility( {
					min,
					res,
					spacing,
					moments: texture( distanceTarget.texture ),
					distanceScale: this._distanceScale,
					normalBias: this._normalBias,
					viewBias: this._viewBias,
					visibilityGridSize: light.visibilityGridSize,
					visibilityInterpolation: light.visibilityInterpolation,
					momentsSize: vec2( distanceTarget.width, distanceTarget.height ),
					irradianceSize: vec2( irradianceTarget.width, irradianceTarget.height )
				}, texture( irradianceTarget.texture ), positionWorld, normalWorld ).mul( this._intensity ).toConst();

			} else {

				irradiance = getGridIrradiance( light, min, max, res, this._intensity, positionWorld, normalWorld ).toConst();

			}

			// fragments can be located in multiple grids but only the one with the highest priority defines the irradiance,
			// on ties the most recently created grid wins, see #34798

			builder.context.lightProbeIrradiance.assign( irradiance );
			builder.context.lightProbePriority.assign( this._priority );

		} );

	}

}

export { LightProbeGridNode };
