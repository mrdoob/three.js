import {
	BackSide,
	BoxGeometry,
	Color,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	RedFormat,
	RepeatWrapping,
	Vector3,
	Vector4,
	NodeMaterial,
	warnOnce
} from 'three/webgpu';

import { Fn, float, floor, fract, vec2, vec3, abs, add, atan, mul, clamp, dot, exp, inverseSqrt, max, min, mix, modelViewProjection, normalize, positionWorld, smoothstep, sqrt, sub, varyingProperty, vec4, uniform, cameraPosition, time, If, Loop, rtt, uv, log2, luminance } from 'three/tsl';

// The cloud noise is baked into a texture of NOISE_SIZE texels that tiles over NOISE_CELLS noise cells.
const NOISE_SIZE = 512;
const NOISE_CELLS = 32;
const OCTAVE_LEVEL = 1.0566; // log2( 2.08 ), the mipmap step between noise octaves

const _viewport = /*@__PURE__*/ new Vector4();

// Distances are in kilometers. Optical coefficients are per kilometer.
const EARTH_RADIUS = 6371;
const ATMOSPHERE_HEIGHT = 80;
const RAYLEIGH_HEIGHT = 8.4;
const MIE_HEIGHT = 1.25;
const OZONE_BOTTOM = 15;
const OZONE_TOP = 35;

// Mean extraterrestrial solar illuminance in lux (NBS Building Science Series 152).
// https://nvlpubs.nist.gov/nistpubs/Legacy/BSS/nbsbuildingscience152.pdf
const SOLAR_ILLUMINANCE = 127500;
// Mean solar angular radius in radians.
const SOLAR_RADIUS = 0.004675;
// A uniform disc delivers illuminance equal to its luminance times its projected solid angle.
const SOLAR_LUMINANCE = SOLAR_ILLUMINANCE / ( Math.PI * Math.sin( SOLAR_RADIUS ) ** 2 );
const DEFAULT_LUMINANCE_SCALE = 1e-5;

const RAYLEIGH_PHASE = 3 / ( 16 * Math.PI );
const ISOTROPIC_PHASE = 1 / ( 4 * Math.PI );

// Length of the forward ray inside a sphere. Compute the two distances from
// the closest point on the ray to the sphere to avoid subtracting squared radii.
const spherePath = ( radius, projection, boundary ) => {

	const halfChord = sqrt( max( 0.0, projection.mul( projection ).add( sub( boundary, radius ).mul( add( boundary, radius ) ) ) ) );
	const near = projection.negate().sub( halfChord );
	const far = projection.negate().add( halfChord );

	return max( 0.0, far ).sub( max( 0.0, near ) );

};

// Optical lengths to space through the exponential Rayleigh and Mie profiles
// and the ozone layer. The rational approximation matches the vertical column
// and the curved, grazing column sqrt( pi * radius * scaleHeight / 2 ).
const opticalLengths = /*@__PURE__*/ Fn( ( [ height, zenithCos ] ) => {

	const radius = height.add( EARTH_RADIUS );
	const cosSquared = zenithCos.mul( zenithCos );
	const sinSquared = max( 0.0, sub( 1.0, cosSquared ) );
	const scaleHeights = vec2( RAYLEIGH_HEIGHT, MIE_HEIGHT );
	const curvature = scaleHeights.mul( 8 / Math.PI ).div( radius ).mul( sinSquared );
	const air = exp( height.negate().div( scaleHeights ) ).mul( scaleHeights ).mul( 2.0 )
		.div( abs( zenithCos ).add( sqrt( curvature.add( cosSquared ) ) ) ).toVar();

	If( zenithCos.lessThan( 0.0 ), () => {

		// Add both halves of the grazing column and subtract the outward column
		// above the starting height on the other side of the tangent point.
		const sinZenith = sqrt( sinSquared );
		const tangentHeight = max( 0.0, height.sub( radius.mul( cosSquared ).div( sinZenith.add( 1.0 ) ) ) );
		const grazing = sqrt( scaleHeights.mul( tangentHeight.add( EARTH_RADIUS ) ).mul( 2 * Math.PI ) ).mul( exp( tangentHeight.negate().div( scaleHeights ) ) );
		air.assign( max( vec2( 0.0 ), grazing.sub( air ) ) );

	} );

	const projection = radius.mul( zenithCos );
	const ozone = spherePath( radius, projection, EARTH_RADIUS + OZONE_TOP )
		.sub( spherePath( radius, projection, EARTH_RADIUS + OZONE_BOTTOM ) ).div( OZONE_TOP - OZONE_BOTTOM );

	return vec3( air, max( 0.0, ozone ) );

}, { height: 'float', zenithCos: 'float', return: 'vec3' } );

const transmittance = /*@__PURE__*/ Fn( ( [ lengths, betaR, betaM, ozoneDepth ] ) => {

	return exp( betaR.mul( lengths.x ).add( betaM.mul( lengths.y ) ).add( ozoneDepth.mul( lengths.z ) ).negate() );

}, { lengths: 'vec3', betaR: 'vec3', betaM: 'vec3', ozoneDepth: 'vec3', return: 'vec3' } );

const sunlightTransmittance = /*@__PURE__*/ Fn( ( [ height, zenithCos, betaR, betaM, ozoneDepth ] ) => {

	// At altitude, the observer's horizon lies below the local horizontal.
	// Fade over the angular radius of the solar disc as it passes that horizon.
	const radius = height.add( EARTH_RADIUS );
	const horizonDip = sqrt( height.mul( radius.add( EARTH_RADIUS ) ) ).div( radius );
	const visibility = smoothstep( - SOLAR_RADIUS, SOLAR_RADIUS, zenithCos.add( horizonDip ) );

	return transmittance( opticalLengths( height, zenithCos ), betaR, betaM, ozoneDepth ).mul( visibility );

}, { height: 'float', zenithCos: 'float', betaR: 'vec3', betaM: 'vec3', ozoneDepth: 'vec3', return: 'vec3' } );

const cross2 = ( a, b ) => a.x.mul( b.y ).sub( a.y.mul( b.x ) );

// Signed area of the unit disc within the triangle formed by an edge and the
// origin. The section inside the circle gives a triangle and the sections
// outside it give circular sectors. Summing the edges gives the overlap area.
const discEdgeArea = /*@__PURE__*/ Fn( ( [ a, b ] ) => {

	const edge = b.sub( a ).toVar();
	const lengthSquared = max( dot( edge, edge ), 1e-12 ).toVar();
	const closest = dot( a, edge ).negate().div( lengthSquared ).toVar();
	const edgeCross = cross2( a, edge ).toVar();
	const halfSpan = sqrt( max( 0.0, lengthSquared.sub( edgeCross.mul( edgeCross ) ) ) ).div( lengthSquared );
	const start = clamp( closest.sub( halfSpan ), 0.0, 1.0 ).toVar();
	const end = clamp( closest.add( halfSpan ), 0.0, 1.0 ).toVar();
	const area = edgeCross.mul( end.sub( start ) ).toVar();

	If( start.greaterThan( 0.0 ), () => {

		area.addAssign( atan( edgeCross.mul( start ), dot( a, mix( a, b, start ) ) ) );

	} );

	If( end.lessThan( 1.0 ), () => {

		area.addAssign( atan( edgeCross.mul( sub( 1.0, end ) ), dot( mix( a, b, end ), b ) ) );

	} );

	return area.mul( 0.5 );

}, { a: 'vec2', b: 'vec2', return: 'float' } );

// Keep the visible part of the edge and close the clipped polygon along the
// horizon. The horizon segments meet at the same point for every edge.
const visibleDiscEdgeArea = /*@__PURE__*/ Fn( ( [ a, b, horizon ] ) => {

	const heightA = dot( a, horizon.xy ).add( horizon.z ).toVar();
	const heightB = dot( b, horizon.xy ).add( horizon.z ).toVar();
	const aboveA = heightA.greaterThanEqual( 0.0 ).toVar();
	const aboveB = heightB.greaterThanEqual( 0.0 ).toVar();
	const area = float( 0.0 ).toVar();

	If( aboveA.and( aboveB ), () => {

		area.assign( discEdgeArea( a, b ) );

	} ).ElseIf( aboveA.or( aboveB ), () => {

		const crossing = mix( a, b, heightA.div( heightA.sub( heightB ) ) ).toVar();
		const foot = horizon.xy.mul( horizon.z.negate().div( dot( horizon.xy, horizon.xy ) ) ).toVar();
		const start = aboveA.select( a, foot );
		const end = aboveB.select( b, foot );
		area.assign( discEdgeArea( start, crossing ).add( discEdgeArea( crossing, end ) ) );

	} );

	return area;

}, { a: 'vec2', b: 'vec2', horizon: 'vec3', return: 'float' } );

// warns when the deprecated uniform is set, reads stay silent for the renderer
function deprecateValue( uniform, message ) {

	let value = uniform.value;

	Object.defineProperty( uniform, 'value', {
		get: () => value,
		set: ( newValue ) => {

			warnOnce( message );
			value = newValue;

		}
	} );

}

// gradient at a lattice corner, wrapped so the texture tiles; sinless hash so every GPU produces the same clouds
const gradient = /*@__PURE__*/ Fn( ( [ i ] ) => {

	const p = fract( i.mod( NOISE_CELLS ).xyx.mul( vec3( 0.1031, 0.1030, 0.0973 ) ) ).toVar();
	p.addAssign( dot( p, p.yzx.add( 33.33 ) ) );

	return fract( p.xx.add( p.yz ).mul( p.zy ) ).mul( 2.0 ).sub( 1.0 );

}, { i: 'vec2', return: 'vec2' } );

// 2D gradient noise: isotropic lobes like Perlin at value-noise cost
const noise = /*@__PURE__*/ Fn( ( [ p ] ) => {

	const i = floor( p );
	const f = fract( p );
	const u = f.mul( f ).mul( f ).mul( f.mul( f.mul( 6.0 ).sub( 15.0 ) ).add( 10.0 ) ); // quintic fade

	const a = dot( gradient( i ), f );
	const b = dot( gradient( i.add( vec2( 1.0, 0.0 ) ) ), f.sub( vec2( 1.0, 0.0 ) ) );
	const c = dot( gradient( i.add( vec2( 0.0, 1.0 ) ) ), f.sub( vec2( 0.0, 1.0 ) ) );
	const d = dot( gradient( i.add( vec2( 1.0, 1.0 ) ) ), f.sub( vec2( 1.0, 1.0 ) ) );

	return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ).mul( 1.6 ); // ~[-1,1]

}, { p: 'vec2', return: 'float' } );

/**
 * Represents a skydome for scene backgrounds. It approximates clear-sky daylight
 * with single scattering in a spherical atmosphere and an empirical twilight
 * contribution calibrated at the zenith. It includes a solar disc and procedural
 * clouds. The model assumes a ground-level observer. It approximates cloud lighting
 * using direct sunlight and ambient skylight.
 *
 * The sky emits linear RGB values. With the default {@link SkyMesh#luminanceScale}
 * of `1e-5`, multiply the stored linear color's luminance by `100000` to recover cd/m²
 * within the precision of the render target. The default scale keeps the solar disc
 * in range for half-float HDR targets, where night-sky values can round to zero.
 * To capture the full range from the night sky through the solar disc, set
 * `sky.luminanceScale.value = 1` and render to a {@link FloatType} target before tone mapping.
 * Adjust the exposure when displaying the sky.
 * For the default Linear-sRGB working space, compute luminance with
 * `0.2126 * r + 0.7152 * g + 0.0722 * b`.
 *
 * Note that this class can only be used with {@link WebGPURenderer}.
 * When using {@link WebGLRenderer}, use {@link Sky}.
 *
 * ```js
 * const sky = new SkyMesh();
 * sky.scale.setScalar( 10000 );
 * scene.add( sky );
 * ```
 *
 * It can be useful to hide the sun disc when generating an environment map to avoid artifacts
 *
 * ```js
 * // disable before rendering environment map
 * sky.showSunDisc.value = false;
 * // ...
 * // re-enable before scene sky box rendering
 * sky.showSunDisc.value = true;
 * ```
 *
 * @augments Mesh
 * @three_import import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
 */
class SkyMesh extends Mesh {

	/**
	 * Constructs a new skydome.
	 */
	constructor() {

		const material = new NodeMaterial();

		super( new BoxGeometry( 1, 1, 1 ), material );

		/**
		 * The atmospheric turbidity which controls the amount of haze.
		 * Higher values produce a hazier sky.
		 *
		 * @type {UniformNode<float>}
		 * @deprecated since r188. Multiply {@link SkyMesh#mieCoefficient} by turbidity / 2 instead.
		 */
		this.turbidity = uniform( 2 );

		deprecateValue( this.turbidity, 'SkyMesh: "turbidity" has been deprecated. Multiply "mieCoefficient" by turbidity / 2 instead.' ); // @deprecated r188

		/**
		 * The strength of Rayleigh scattering by air molecules
		 * which is responsible for the blue color of the sky.
		 * Higher values produce a brighter sky.
		 *
		 * @type {UniformNode<float>}
		 */
		this.rayleigh = uniform( 1 );

		/**
		 * The strength of Mie scattering by aerosol particles
		 * which controls the intensity of the glow around the sun.
		 * Higher values produce a brighter glow.
		 *
		 * @type {UniformNode<float>}
		 */
		this.mieCoefficient = uniform( 0.005 );

		/**
		 * The directionality of Mie scattering which controls
		 * the size of the glow around the sun. Values closer to `1`
		 * produce a smaller and more concentrated halo.
		 *
		 * @type {UniformNode<float>}
		 */
		this.mieDirectionalG = uniform( 0.8 );

		/**
		 * How much more directional Mie scattering is for blue than for red.
		 * Blue uses {@link SkyMesh#mieDirectionalG} plus this value, red uses
		 * it minus this value. Dust grains like those on Mars scatter blue
		 * into a tighter halo around the sun, which turns sunsets blue.
		 *
		 * @type {UniformNode<float>}
		 */
		this.mieDirectionalGSpread = uniform( 0 );

		/**
		 * The color of Mie scattering which defines the spectrum of
		 * the haze around the sun and along the horizon. The default
		 * value represents the atmosphere of Earth.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.mieColor = uniform( new Color( 0.451084, 0.681483, 1.0 ) );

		/**
		 * The albedo of aerosol particles, the part of the light they scatter
		 * instead of absorbing. White particles absorb nothing, like the haze
		 * on Earth. Tinted particles, like the dust on Mars, give the haze
		 * their color.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.mieAlbedo = uniform( new Color( 1, 1, 1 ) );

		/**
		 * The strength of atmospheric absorption. Higher values remove
		 * more of {@link SkyMesh#absorptionColor} from the sunlight and
		 * tint the sky in the complementary color.
		 *
		 * @type {UniformNode<float>}
		 */
		this.absorptionScale = uniform( 1 );

		/**
		 * The wavelengths absorbed by the atmosphere along the path of
		 * the sunlight. The default value represents the ozone layer
		 * of Earth.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.absorptionColor = uniform( new Color( 0.3125, 1.0, 0.04375 ) );

		/**
		 * The direction from the observer to the sun. The vector is normalized
		 * internally. A zero vector places the sun at the zenith.
		 *
		 * @type {UniformNode<vec3>}
		 */
		this.sunPosition = uniform( new Vector3() );

		/**
		 * The angular size of the sun disc relative to the sun seen from Earth.
		 * Changing the size changes the total light emitted by the disc while
		 * keeping its surface luminance fixed. A value of `0` hides the disc.
		 *
		 * @type {UniformNode<float>}
		 */
		this.sunSize = uniform( 1 );

		/**
		 * The cloud scale uniform.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cloudScale = uniform( 0.0002 );

		/**
		 * The cloud speed uniform.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cloudSpeed = uniform( 0.00002 );

		/**
		 * The cloud coverage uniform.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cloudCoverage = uniform( 0.4 );

		/**
		 * The cloud density uniform.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cloudDensity = uniform( 0.4 );

		/**
		 * The cloud elevation uniform.
		 *
		 * @type {UniformNode<float>}
		 */
		this.cloudElevation = uniform( 0.5 );

		/**
		 * Whether to render the solar disc.
		 *
		 * @type {UniformNode<float>}
		 */
		this.showSunDisc = uniform( 1 );

		/**
		 * Multiplier applied to the sky and sun luminance before tone mapping.
		 * Use `1` for absolute luminance in cd/m² with a full-float render target.
		 *
		 * @type {UniformNode<float>}
		 */
		this.luminanceScale = uniform( DEFAULT_LUMINANCE_SCALE );

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 * @deprecated Use isSkyMesh instead.
		 */
		this.isSky = true; // @deprecated, r182

		/**
		 * This flag can be used for type testing.
		 *
		 * @type {boolean}
		 * @readonly
		 * @default true
		 */
		this.isSkyMesh = true;

		// Varyings

		const vSunDirection = varyingProperty( 'vec3' );
		const vCloudSunTransmittance = varyingProperty( 'vec3' );
		const vBetaR = varyingProperty( 'vec3' );
		const vBetaM = varyingProperty( 'vec3' );
		const vBetaMExt = varyingProperty( 'vec3' );

		// Vertical optical depth in the ozone Chappuis band.
		const ozoneDepth = this.absorptionColor.mul( this.absorptionScale.mul( 0.016 ) );

		const vertexNode = /*@__PURE__*/ Fn( ( builder ) => {

			const sunLengthSquared = dot( this.sunPosition, this.sunPosition );
			const sunDirection = normalize( sunLengthSquared.greaterThan( 0.0 ).select( this.sunPosition, vec3( 0.0, 1.0, 0.0 ) ) );
			vSunDirection.assign( sunDirection );

			// Rayleigh coefficients for the red, green and blue wavelengths used by the sky.
			const betaR = vec3( 0.005804543, 0.013562911, 0.030265902 ).mul( this.rayleigh );

			// Preserve the aerosol coefficient and color controls. Only the non-absorbed
			// fraction of aerosol extinction contributes to scattering.
			const totalMie = float( 0.3540613624407144 ).mul( this.turbidity );
			const betaMExt = this.mieCoefficient.mul( totalMie ).mul( this.mieColor );
			const betaM = betaMExt.mul( this.mieAlbedo );

			vBetaR.assign( betaR );
			vBetaM.assign( betaM );
			vBetaMExt.assign( betaMExt );

			// Approximate incident sunlight at the cloud layer, two kilometers up.
			vCloudSunTransmittance.assign( sunlightTransmittance( 2.0, sunDirection.y, betaR, betaMExt, ozoneDepth ) );

			// position

			const position = modelViewProjection;
			position.z.assign( builder.renderer.reversedDepthBuffer === true ? 0 : position.w ); // set z to camera.far

			return position;

		} )();

		// The clouds read their gradient noise from a tiling, mipmapped texture. It is
		// rendered once on the GPU, the first time the sky is drawn.

		const noiseTexture = rtt( noise( uv().mul( NOISE_CELLS ) ), NOISE_SIZE, NOISE_SIZE, {
			format: RedFormat,
			depthBuffer: false,
			generateMipmaps: true,
			minFilter: LinearMipmapLinearFilter,
			magFilter: LinearFilter,
			wrapS: RepeatWrapping,
			wrapT: RepeatWrapping,
			autoUpdate: false
		} );

		/**
		 * The node holding the baked cloud noise.
		 *
		 * @private
		 * @type {RTTNode}
		 */
		this._noiseTexture = noiseTexture;

		// the angle covered by one pixel at the centre of the view, and the view direction,
		// to pick the mipmap level of the cloud noise

		const pixelAngle = uniform( 0.001 ).onRenderUpdate( ( { renderer, camera } ) => {

			const renderTarget = renderer.getRenderTarget();
			const height = renderTarget !== null ? renderTarget.viewport.w : renderer.getViewport( _viewport ).w * renderer.getPixelRatio();

			return 2 / ( camera.projectionMatrix.elements[ 5 ] * height );

		} );

		const viewDirection = new Vector3( 0, 0, - 1 );
		const cameraDirection = uniform( viewDirection ).onRenderUpdate( ( { camera } ) => viewDirection.setFromMatrixColumn( camera.matrixWorld, 2 ).negate() );

		const colorNode = /*@__PURE__*/ Fn( ( { camera } ) => {

			const direction = normalize( positionWorld.sub( cameraPosition ) );
			const viewCos = max( 0.0, direction.y );
			// Continue the horizon color into the fade below the horizon.
			const horizontal = direction.xz.mul( inverseSqrt( max( 1e-6, dot( direction.xz, direction.xz ) ) ) );
			const skyDirection = direction.y.lessThan( 0.0 ).select( vec3( horizontal.x, 0.0, horizontal.y ), direction );
			const cosTheta = clamp( dot( skyDirection, vSunDirection ), - 1.0, 1.0 );
			const horizonMask = smoothstep( - 0.15, 0.0, direction.y );

			const rPhase = float( RAYLEIGH_PHASE ).mul( cosTheta.mul( cosTheta ).add( 1.0 ) );

			// Shorter wavelengths can scatter more strongly forward.
			const g = clamp( this.mieDirectionalG.add( this.mieDirectionalGSpread.mul( vec3( - 1.0, 0.0, 1.0 ) ) ), - 0.99, 0.99 );
			const g2 = g.mul( g );
			const invSqrt = inverseSqrt( max( vec3( 1e-4 ), float( 1.0 ).sub( float( 2.0 ).mul( g ).mul( cosTheta ) ).add( g2 ) ) );
			const mPhase = float( ISOTROPIC_PHASE ).mul( sub( 1.0, g2 ) ).mul( invSqrt.mul( invSqrt ).mul( invSqrt ) );

			const projection = viewCos.mul( EARTH_RADIUS );
			const distance = spherePath( float( EARTH_RADIUS ), projection, EARTH_RADIUS + ATMOSPHERE_HEIGHT ).toVar();
			const lengths = opticalLengths( 0.0, viewCos ).toVar();
			const viewTransmittance = transmittance( lengths, vBetaR, vBetaMExt, ozoneDepth );

			const rayleighLight = vec3( 0.0 ).toVar();
			const mieLight = vec3( 0.0 ).toVar();
			const steps = 8;

			// Integrate single scattering along the view ray. Quadratic spacing puts
			// the most samples in the dense air near the observer.
			Loop( steps, ( { i } ) => {

				const start = float( i ).div( steps );
				const end = float( i ).add( 1.0 ).div( steps );
				const segmentStart = start.mul( start ).mul( distance );
				const segmentEnd = end.mul( end ).mul( distance );
				const sampleDistance = segmentStart.add( segmentEnd ).mul( 0.5 ).toVar();
				const segmentLength = segmentEnd.sub( segmentStart );

				const radialDifference = sampleDistance.mul( sampleDistance.add( projection.mul( 2.0 ) ) );
				const radius = sqrt( radialDifference.add( EARTH_RADIUS * EARTH_RADIUS ) );
				const height = radialDifference.div( radius.add( EARTH_RADIUS ) ).toVar();
				const sampleViewCos = projection.add( sampleDistance ).div( radius );
				const sampleSunCos = vSunDirection.y.mul( EARTH_RADIUS ).add( cosTheta.mul( sampleDistance ) ).div( radius );

				const sunTransmittance = sunlightTransmittance( height, sampleSunCos, vBetaR, vBetaMExt, ozoneDepth );
				const viewLengths = max( vec3( 0.0 ), lengths.sub( opticalLengths( height, sampleViewCos ) ) );
				const sampleTransmittance = transmittance( viewLengths, vBetaR, vBetaMExt, ozoneDepth );
				const light = sampleTransmittance.mul( sunTransmittance ).mul( segmentLength ).toVar();

				rayleighLight.addAssign( light.mul( exp( height.div( - RAYLEIGH_HEIGHT ) ) ) );
				mieLight.addAssign( light.mul( exp( height.div( - MIE_HEIGHT ) ) ) );

			} );

			const rayleighScattered = rayleighLight.mul( vBetaR ).toVar();
			const mieScattered = mieLight.mul( vBetaM ).toVar();
			const skyInscatter = rayleighScattered.mul( rPhase ).add( mieScattered.mul( mPhase ) ).mul( SOLAR_ILLUMINANCE ).mul( horizonMask ).toVar();

			// An approximate clear night-sky luminance in cd/m².
			const texColor = skyInscatter.add( viewTransmittance.mul( 0.0002 ) ).toVar();

			// Fill the missing multiple scattering with the Paranal zenith V-band fit
			// for solar depressions of 5–15 degrees (Patat et al., Table 1).
			// https://arxiv.org/abs/astro-ph/0604128
			// Convert mag/arcsec² to cd/m² using Puschnig et al., Eq. 1.
			// https://arxiv.org/abs/1307.2038
			If( vSunDirection.y.lessThan( 0.0 ).and( vSunDirection.y.greaterThan( Math.sin( - 16 * Math.PI / 180 ) ) ), () => {

				const depression = vSunDirection.y.asin().mul( - 180 / Math.PI ).toVar();
				const x = clamp( depression.sub( 5.0 ), 0.0, 10.0 );
				const magnitude = float( 11.84 ).add( x.mul( float( 1.518 ).sub( x.mul( 0.057 ) ) ) );
				const measured = float( 10.0 ).pow( sub( 12.6, magnitude ).mul( 0.4 ) );
				const missing = max( 0.0, measured.sub( luminance( texColor ) ) );
				const weight = smoothstep( 0.0, 5.0, depression ).mul( sub( 1.0, smoothstep( 15.0, 16.0, depression ) ) );
				const twilightColor = vec3( 0.6, 1.0, 1.6 );
				texColor.addAssign( twilightColor.mul( missing.mul( weight ).mul( clamp( this.rayleigh, 0.0, 1.0 ) ).mul( horizonMask ).div( luminance( twilightColor ) ) ) );

			} );

			// Derivatives must be evaluated before the per-fragment disc branch.
			// Rays on the perspective camera plane vary linearly across a pixel,
			// so adjacent pixels and cubemap faces project to matching edges.
			const ray = ( camera.isOrthographicCamera ? direction : direction.div( max( 1e-6, dot( direction, cameraDirection ) ) ) ).toVar();
			const dx = ray.dFdx().toVar();
			const dy = ray.dFdy().toVar();
			const sunRadius = this.sunSize.mul( SOLAR_RADIUS );
			const sunDelta = vSunDirection.sub( direction ).toVar();
			const distanceSquared = dot( sunDelta, sunDelta ).toVar();
			const pixelWidth = vec2( dx.length(), dy.length() ).div( ray.length() ).toVar();
			const bounds = sunRadius.add( pixelWidth.x ).add( pixelWidth.y ).toVar();

			If( this.sunSize.greaterThan( 0.0 ).and( this.showSunDisc.notEqual( 0.0 ) )
				.and( vSunDirection.y.greaterThan( sunRadius.negate() ) ).and( distanceSquared.lessThan( bounds.mul( bounds ) ) ), () => {

				// Project the pixel onto the plane tangent to the sun direction, in
				// units of the disc radius. Its four corners retain the pixel skew.
				const axis = abs( vSunDirection.y ).lessThan( 0.99 ).select( vec3( 0.0, 1.0, 0.0 ), vec3( 1.0, 0.0, 0.0 ) );
				const right = normalize( axis.cross( vSunDirection ) ).toVar();
				const up = vSunDirection.cross( right ).toVar();
				const radius = max( sunRadius, 1e-8 ).toVar();
				const project = corner => vec2( dot( corner, right ), dot( corner, up ) ).div( max( dot( corner, vSunDirection ), 1e-6 ).mul( radius ) ).toVar();
				const x = dx.mul( 0.5 ).toVar();
				const y = dy.mul( 0.5 ).toVar();
				const a = project( ray.sub( x ).sub( y ) );
				const b = project( ray.add( x ).sub( y ) );
				const c = project( ray.add( x ).add( y ) );
				const d = project( ray.sub( x ).add( y ) );
				const pixelArea = abs( cross2( c.sub( a ), d.sub( b ) ) ).mul( 0.5 ).toVar();
				const area = pixelArea.toVar();

				If( vSunDirection.y.lessThan( sunRadius ), () => {

					const horizon = vec3( right.y, up.y, vSunDirection.y.div( radius ) ).toVar();
					area.assign( abs( visibleDiscEdgeArea( a, b, horizon ).add( visibleDiscEdgeArea( b, c, horizon ) )
						.add( visibleDiscEdgeArea( c, d, horizon ) ).add( visibleDiscEdgeArea( d, a, horizon ) ) ) );

				} ).ElseIf( max( max( dot( a, a ), dot( b, b ) ), max( dot( c, c ), dot( d, d ) ) ).greaterThan( 1.0 ), () => {

					area.assign( abs( discEdgeArea( a, b ).add( discEdgeArea( b, c ) ).add( discEdgeArea( c, d ) ).add( discEdgeArea( d, a ) ) ) );

				} );

				const coverage = clamp( area.div( max( pixelArea, 1e-12 ) ), 0.0, 1.0 );

				// Use the mean disc luminance for unresolved discs, and sample the
				// normalized limb-darkening profile when several pixels span the radius.
				const muSquared = clamp( sub( 1.0, distanceSquared.div( max( 1e-12, sunRadius.mul( sunRadius ) ) ) ), 0.0, 1.0 );
				const limbDarkening = vec3( 0.561, 0.479, 0.3568 ).add( vec3( 0.6585, 0.7815, 0.9648 ).mul( sqrt( muSquared ) ) );
				const radiusInPixels = sunRadius.div( max( max( pixelWidth.x, pixelWidth.y ), 1e-8 ) );
				const limb = mix( vec3( 1.0 ), limbDarkening, smoothstep( 1.0, 3.0, radiusInPixels ) );
				texColor.addAssign( viewTransmittance.mul( limb ).mul( coverage ).mul( this.showSunDisc ).mul( SOLAR_LUMINANCE ) );

			} );

			// gradient noise baked into a tiling texture; level picks the mipmap that fits the pixel footprint
			const sampleNoise = ( p, level ) => noiseTexture.sample( p.div( NOISE_CELLS ) ).level( level ).r;

			// Fast scalar value noise for low-frequency macro weather modulation
			const hash = Fn( ( [ i ] ) => {

				const p = fract( vec3( i.xyx ).mul( 0.1031 ) ).toVar();
				p.addAssign( dot( p, p.yzx.add( 33.33 ) ) );

				return fract( p.x.add( p.y ).mul( p.z ) );

			}, { i: 'vec2', return: 'float' } );

			const vnoise = Fn( ( [ p ] ) => {

				const i = floor( p );
				const f = fract( p );
				const u = f.mul( f ).mul( sub( 3.0, f.mul( 2.0 ) ) );

				const a = hash( i );
				const b = hash( i.add( vec2( 1.0, 0.0 ) ) );
				const c = hash( i.add( vec2( 0.0, 1.0 ) ) );
				const d = hash( i.add( vec2( 1.0, 1.0 ) ) );

				return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y ).mul( 2.0 ).sub( 1.0 );

			}, { p: 'vec2', return: 'float' } );

			// Advance one rotated FBM octave (3-4-5 Pythagorean rotation avoids grid alignment)
			const nextOctave = ( p, drift ) => vec2( p.x.mul( 0.8 ).add( p.y.mul( 0.6 ) ), p.y.mul( 0.8 ).sub( p.x.mul( 0.6 ) ) ).mul( 2.08 ).add( drift );

			// 2-octave turret field for directional sun self-shadowing
			const cloudShadow = ( uv, drift, level ) => {

				const p = uv.mul( 600.0 ).toVar();
				const base = sampleNoise( p, level ).mul( 0.58 ).toVar();
				p.assign( nextOctave( p, drift ) );
				base.addAssign( sampleNoise( p, level.add( OCTAVE_LEVEL ) ).mul( 0.32 ) );

				return base.mul( 0.72 ).add( 0.5 );

			};

			// Volumetric Cloud Slab
			If( direction.y.greaterThan( 0.0 ).and( this.cloudCoverage.greaterThan( 0.0 ) ), () => {

				// Intersect view ray with base and top of a curved planetary cloud slab
				const elevation = mix( 1.0, 0.1, this.cloudElevation );
				const slabThickness = mix( 0.45, 1.0, smoothstep( 0.02, 0.20, direction.y ) ).mul( 0.26 );
				const shellBase = float( 2.0 ).div( sqrt( direction.y.mul( direction.y ).add( 0.015 ) ).add( direction.y ) );
				const topScale = add( 1.0, slabThickness );
				const shellTop = topScale.mul( 2.0 ).div( sqrt( direction.y.mul( direction.y ).add( mul( 0.015, topScale ) ) ).add( direction.y ) );

				const driftUV = vec2( time.mul( this.cloudSpeed ) );
				const uvBase = direction.xz.mul( shellBase.div( elevation ) ).mul( this.cloudScale ).add( driftUV );
				const uvTop = direction.xz.mul( shellTop.div( elevation ) ).mul( this.cloudScale ).add( driftUV ).add( vec2( 0.75, 0.3 ).mul( this.cloudScale ) );

				// mipmap level of the cloud noise, from the footprint of one pixel on the cloud layer:
				// the larger of the tangential and radial rates at which the shell coordinates change with view angle
				const shell = sqrt( direction.y.mul( direction.y ).add( 0.015 ) );
				const tangentialRate = shellBase.mul( 0.5 );
				const radialRate = direction.y.mul( tangentialRate ).add( sub( 1.0, direction.y.mul( direction.y ) ).mul( tangentialRate ).mul( tangentialRate ).mul( direction.y.div( shell ).add( 1.0 ) ) );
				const footprint = pixelAngle.mul( max( dot( direction, cameraDirection ), 0.05 ) ).mul( max( tangentialRate, radialRate ) );
				const noiseLevel = log2( footprint.mul( this.cloudScale ).mul( 1200.0 * NOISE_SIZE / NOISE_CELLS ).div( elevation ).add( 1e-8 ) ).toVar();

				const evolve = time.mul( this.cloudSpeed ).mul( 200.0 );
				const covEnv = this.cloudCoverage.mul( sub( 1.0, this.cloudCoverage ) );
				const minThreshold = sub( 1.0, min( 1.0, this.cloudCoverage.add( covEnv.mul( 0.75 ) ) ) );

				// Evaluate 2-octave macro field at slab base first to reject clear sky in 2 noise calls
				const pBase = uvBase.mul( 600.0 ).toVar();
				const macroBase = sampleNoise( pBase, noiseLevel ).mul( 0.55 ).toVar();
				pBase.assign( nextOctave( pBase, evolve ) );
				macroBase.assign( macroBase.add( sampleNoise( pBase, noiseLevel.add( OCTAVE_LEVEL ) ).mul( 0.275 ) ).mul( 0.72 ).add( 0.5 ) );

				If( macroBase.add( 0.34 ).greaterThan( minThreshold ), () => {

					// Subtle large-scale weather modulation for natural cloud banks and storm breaks
					const localCov = float( this.cloudCoverage ).toVar();
					If( covEnv.greaterThan( 0.005 ), () => {

						const weather = vnoise( add( uvBase, uvTop ).mul( 75.0 ).add( vec2( 2.1, 1.3 ) ) );
						localCov.assign( clamp( this.cloudCoverage.add( weather.mul( covEnv ).mul( 0.65 ) ), 0.0, 1.0 ) );

					} );
					const threshold = sub( 1.0, localCov );

					If( localCov.greaterThan( 0.005 ).and( macroBase.add( 0.34 ).greaterThan( threshold ) ), () => {

						const pTop = uvTop.mul( 600.0 ).toVar();
						const macroTop = sampleNoise( pTop, noiseLevel ).mul( 0.55 ).toVar();
						pTop.assign( nextOctave( pTop, evolve ) );
						macroTop.assign( macroTop.add( sampleNoise( pTop, noiseLevel.add( OCTAVE_LEVEL ) ).mul( 0.275 ) ).mul( 0.72 ).add( 0.5 ) );

						If( max( macroBase, macroTop ).add( 0.24 ).greaterThan( threshold ), () => {

							// Estimate smooth front-surface hit height to sample turret & billow detail once in 3D
							const baseHit = smoothstep( threshold.sub( 0.12 ), threshold.add( 0.18 ), macroBase );
							const slopeDiff = macroTop.sub( macroBase );
							const hPeak = clamp( add( 0.5, slopeDiff.mul( 0.45 ).div( abs( slopeDiff ).add( 0.12 ) ) ), 0.15, 0.82 );
							const hProbe = mix( hPeak, 0.18, baseHit.mul( 0.80 ) );

							const pHit = nextOctave( mix( pBase, pTop, hProbe ), evolve ).toVar();
							const n3 = sampleNoise( pHit, noiseLevel.add( 2 * OCTAVE_LEVEL ) ).toVar();
							pHit.assign( nextOctave( pHit, evolve ) );
							const n4 = sampleNoise( pHit, noiseLevel.add( 3 * OCTAVE_LEVEL ) ).toVar();

							// Feathery fractal wisps at fringes, transitioning to cauliflower billows on cumulus bodies
							const detailFade = smoothstep( 0.025, 0.24, direction.y ).toVar();
							const micro = float( 0.0 ).toVar();
							const midMax = max( macroBase, macroTop ).add( n3.mul( 0.12 ) ).add( n4.mul( 0.06 ).mul( detailFade ) ).toVar();

							If( detailFade.greaterThan( 0.01 ).and( midMax.add( 0.10 ).greaterThan( threshold ) ), () => {

								pHit.assign( nextOctave( pHit, evolve ) );
								const n5 = sampleNoise( pHit, noiseLevel.add( 4 * OCTAVE_LEVEL ) ).toVar();
								const ep = vec2( pHit.x.mul( 0.8 ).add( pHit.y.mul( 0.6 ) ), pHit.y.mul( 0.8 ).sub( pHit.x.mul( 0.6 ) ) ).mul( 2.15 ).sub( evolve.mul( 0.7 ) );
								const n6 = sampleNoise( ep, noiseLevel.add( 4 * OCTAVE_LEVEL + 1.1043 ) ).toVar(); // ep is scaled by 2.15, log2( 2.15 ) = 1.1043

								const wispy = n5.mul( 0.65 ).add( n6.mul( 0.35 ) );
								const billow = abs( n5 ).mul( 0.66 ).add( abs( n6 ).mul( 0.34 ) ).sub( 0.46 ).mul( 1.45 );
								const bodyMask = smoothstep( threshold.sub( 0.01 ), threshold.add( 0.15 ), midMax );
								micro.assign( mix( wispy.mul( 0.09 ), billow.mul( 0.16 ), bodyMask ) );

							} );

							const sculpt = n3.mul( 0.12 ).add( n4.mul( 0.06 ).add( micro ).mul( detailFade ) ).toVar();
							const fieldBase = clamp( macroBase.add( sculpt.mul( mix( 0.90, 0.60, clamp( macroBase, 0.0, 1.0 ) ) ) ), 0.0, 1.0 ).toVar();
							const fieldTop = clamp( macroTop.add( sculpt.mul( mix( 1.20, 0.80, clamp( macroTop, 0.0, 1.0 ) ) ) ), 0.0, 1.0 ).toVar();

							If( max( fieldBase, fieldTop ).greaterThan( threshold ), () => {

								const depthNorm = max( 0.18, sub( 0.88, threshold.mul( 0.88 ) ) );
								const pathStretch = float( 1.0 ).div( max( direction.y, 0.28 ) );
								const stepSigma = this.cloudDensity.mul( 22.0 / 4.0 ).mul( mix( 1.0, pathStretch, 0.55 ) );

								const vis = float( 1.0 ).toVar();
								const densitySum = float( 0.0 ).toVar();
								const accumH = float( 0.0 ).toVar();
								const accumTower = float( 0.0 ).toVar();
								const accumField = float( 0.0 ).toVar();

								// Branchless 4-step slab integration (zero noise, sqrt, or exp inside loop)
								Loop( 4, ( { i } ) => {

									const h = float( i ).add( 0.5 ).mul( 0.25 ).toVar();
									const colNoise = mix( fieldBase, fieldTop, h ).toVar();
									const colClamped = clamp( colNoise.sub( threshold ).div( depthNorm ), 0.0, 1.0 ).toVar();
									const towerHeight = colClamped.mul( 2.25 ).div( add( 1.0, colClamped.mul( 1.25 ) ) ).toVar();

									const baseShape = smoothstep( 0.0, 0.13, h );
									const crownCap = smoothstep( 0.0, 0.32, towerHeight.sub( h ).add( 0.07 ) );
									const localDensity = colClamped.mul( add( 0.45, baseShape.mul( 0.75 ) ) ).mul( crownCap ).toVar();

									const x = localDensity.mul( stepSigma ).toVar();
									const stepTrans = float( 1.0 ).div( add( 1.0, x.add( x.mul( x ).mul( 0.5 ) ) ) ).toVar();
									const w = vis.mul( sub( 1.0, stepTrans ) ).toVar();
									accumH.addAssign( w.mul( h ) );
									accumTower.addAssign( w.mul( towerHeight ) );
									accumField.addAssign( w.mul( colNoise ) );
									vis.mulAssign( stepTrans );
									densitySum.addAssign( localDensity );

								} );

								const horizonFade = smoothstep( 0.0, add( 0.015, mul( 0.03, this.cloudElevation ) ), direction.y );
								const alpha = sub( 1.0, exp( densitySum.mul( stepSigma ).negate() ) ).mul( horizonFade );

								If( alpha.greaterThan( 0.001 ), () => {

									const invW = float( 1.0 ).div( max( sub( 1.0, vis ), 1e-4 ) );
									const hEff = accumH.mul( invW );
									const towerEff = accumTower.mul( invW );
									const fieldEff = accumField.mul( invW );

									// Project from 3D scattering point toward the sun for turret & belly self-shadowing
									const uvHit = mix( uvBase, uvTop, hEff );
									const sunDist = mix( 0.95, 0.50, max( 0.0, vSunDirection.y ) ).mul( sub( 1.15, hEff.mul( 0.50 ) ) );
									const sunStep = vSunDirection.xz.mul( sunDist.div( elevation ).mul( this.cloudScale ) );
									const sunRaw = cloudShadow( uvHit.add( sunStep ), evolve, noiseLevel ).toVar();
									const sunColDepth = clamp( sunRaw.sub( threshold ).div( depthNorm ), 0.0, 1.0 ).toVar();
									const sunTower = sunColDepth.mul( 2.25 ).div( add( 1.0, sunColDepth.mul( 1.25 ) ) );

									const sunRise = max( 0.0, vSunDirection.y ).mul( 0.26 );
									const shadow3D = max( 0.0, sunTower.sub( hEff.add( sunRise ) ) );
									const slopeShadow = max( 0.0, sunRaw.sub( fieldEff ) );
									const overheadDepth = max( 0.0, towerEff.sub( hEff ) );
									const densityExt = this.cloudDensity.mul( add( 0.70, this.cloudDensity.mul( 1.30 ) ) );
									const tau = densityExt.mul( shadow3D.mul( 3.8 ).add( slopeShadow.mul( 6.0 ) ).add( overheadDepth.mul( mix( 0.8, 3.0, max( 0.0, vSunDirection.y ) ) ) ).add( sunColDepth.mul( 0.8 ) ) );

									// Dual-lobe Henyey-Greenstein phase + Beer-powder multiple scattering
									const fwdInv = inverseSqrt( sub( 1.5184, cosTheta.mul( 1.44 ) ) );
									const hgFwd = min( fwdInv.mul( fwdInv ).mul( fwdInv ).mul( 0.4816 ), 4.5 );
									const backInv = inverseSqrt( add( 1.0625, cosTheta.mul( 0.5 ) ) );
									const hgBack = backInv.mul( backInv ).mul( backInv ).mul( 0.9375 );
									const phase = mix( hgBack, hgFwd, 0.6 );

									const optDepth = densitySum.mul( stepSigma );
									const powder = mix( sub( 1.0, exp( optDepth.mul( - 1.3 ) ).mul( 0.36 ) ), 1.0, max( 0.0, cosTheta ) );
									// direct sunlight fades exponentially with depth; multiply scattered sunlight
									// fades with the slower two-stream law, which keeps thick clouds gray
									const scatter = exp( tau.negate() ).mul( phase ).mul( powder )
										.add( float( 0.48 ).div( tau.mul( 0.32 ).add( 1.0 ) ).mul( mix( 1.0, min( phase, 1.3 ), 0.28 ) ) );

									// The cloud phase above is relative to isotropic scattering.
									const sunColor = vCloudSunTransmittance.mul( SOLAR_ILLUMINANCE * ISOTROPIC_PHASE );
									const skyAmbientTop = rayleighScattered.add( mieScattered ).mul( SOLAR_ILLUMINANCE * ISOTROPIC_PHASE );

									const baseAlbedo = mix( 0.42, 0.20, this.cloudDensity );
									const skyAccess = exp( overheadDepth.mul( add( 0.65, this.cloudDensity.mul( 1.65 ) ) ).negate() );
									const heightBounce = add( baseAlbedo, sub( 1.08, baseAlbedo ).mul( skyAccess ).mul( mix( 0.72, 1.0, hEff ) ) );
									const cloudColor = skyAmbientTop.mul( heightBounce ).add( sunColor.mul( scatter ) );

									// Composite through sub-cloud airlight while occluding solar disc and nightsky behind clouds
									const airFraction = mix( 0.35, 0.08, this.cloudElevation );
									const cloudTransmittance = transmittance( lengths.mul( vec3( airFraction, min( 1.0, airFraction.mul( 2.5 ) ), 0.0 ) ), vBetaR, vBetaMExt, ozoneDepth );
									const aerialCloud = mix( skyInscatter, cloudColor, cloudTransmittance );
									texColor.assign( mix( texColor, aerialCloud, alpha ) );

								} );

							} );

						} );

					} );

				} );

			} );

			return vec4( texColor.mul( this.luminanceScale ), 1.0 );

		} )();

		material.side = BackSide;
		material.depthWrite = false;
		material.fog = false;

		material.vertexNode = vertexNode;
		material.colorNode = colorNode;

	}

	/**
	 * Frees the GPU-related resources allocated by this instance. Call this
	 * method whenever the sky is no longer used in your app.
	 */
	dispose() {

		super.dispose();

		this.geometry.dispose();
		this.material.dispose();

		this._noiseTexture.dispose();

	}

}

export { SkyMesh };
