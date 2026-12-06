import * as THREE from 'three/webgpu';
import {
	pass, mrt, output, normalView, diffuseColor, velocity,
	vec4, packNormalToRGB, unpackRGBToNormal, sample
} from 'three/tsl';
import { GLTFLoader } from '../../loaders/GLTFLoader.js';
import { OrbitControls } from '../../controls/OrbitControls.js';
import { RoomEnvironment } from '../../environments/RoomEnvironment.js';
import { ssgi } from '../../tsl/display/SSGINode.js';
import { traa } from '../../tsl/display/TRAANode.js';
import { bloom } from '../../tsl/display/BloomNode.js';
import { AdaptiveQuality } from '../../utils/AdaptiveQuality.js';
import { addSkinDetail } from './Skin.js';
import { createEyeTracking } from './Eyes.js';
import { addCoinScene } from './Coin.js';
import { GPUQuality } from './GPUQuality.js';

const $ = ( id ) => document.getElementById( id );
const presets = [
	{ name: 'Light', scale: 0.55, slices: 1, steps: 4, shadow: 512 },
	{ name: 'Balanced', scale: 0.75, slices: 1, steps: 12, shadow: 1024 },
	{ name: 'High', scale: 1, slices: 2, steps: 8, shadow: 2048 },
	{ name: 'Rich', scale: 1.35, slices: 3, steps: 16, shadow: 2048 }
];
const viewport = $( 'viewport' );
const status = {
	ready: false, backend: '', mode: 'manual', transitions: [], error: null,
	frameCount: 0, frameMs: null, cpuSubmitMs: null, gpuMs: null, gpuTimingSupported: false, drawCalls: 0,
	quality: 'High', giEnabled: true, resolutionPercent: 100,
	eyeTwinkleCount: 0, focusPoint: null, focusObject: null
};
window.chroma = status;

let renderer;
let failed = false;

function showError( error ) {

	failed = true;
	status.ready = false;
	status.error = error.message;
	console.error( 'Chroma:', error );
	renderer?.setAnimationLoop( null );
	$( 'loading' ).hidden = true;
	$( 'error' ).hidden = false;
	$( 'error' ).textContent = `The render could not continue: ${error.message}. See the browser console for details.`;
	$( 'controls' ).disabled = true;

}

function leafGeometry() {

	const positions = [];
	const uvs = [];
	const indices = [];
	const rows = 18;
	const columns = 8;
	for ( let row = 0; row <= rows; row ++ ) {

		const t = row / rows;
		for ( let column = 0; column <= columns; column ++ ) {

			const s = column / columns * 2 - 1;
			const width = Math.sin( t * Math.PI ) * 0.46 + 0.002;
			positions.push( s * width, t * 1.75, Math.sin( t * Math.PI ) * 0.22 - s * s * width * 0.35 );
			uvs.push( column / columns, t );
			if ( row < rows && column < columns ) {

				const a = row * ( columns + 1 ) + column;
				indices.push( a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1 );

			}

		}

	}

	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute( 'position', new THREE.Float32BufferAttribute( positions, 3 ) );
	geometry.setAttribute( 'uv', new THREE.Float32BufferAttribute( uvs, 2 ) );
	geometry.setIndex( indices );
	geometry.computeVertexNormals();
	return geometry;

}

function randomGenerator( seed ) {

	return () => {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

}

function makeEyeGlint() {

	const canvas = document.createElement( 'canvas' );
	canvas.width = canvas.height = 128;
	const context = canvas.getContext( '2d' );
	const glow = context.createRadialGradient( 64, 64, 0, 64, 64, 56 );
	glow.addColorStop( 0, '#fffbdc' );
	glow.addColorStop( 0.18, '#fffbdc99' );
	glow.addColorStop( 1, '#fffbdc00' );
	context.fillStyle = glow;
	context.fillRect( 0, 0, 128, 128 );
	context.fillStyle = '#fffef2';
	context.beginPath();
	context.moveTo( 64, 7 );
	for ( const [ x, y ] of [[ 71, 56 ], [ 118, 64 ], [ 71, 72 ], [ 64, 121 ], [ 57, 72 ], [ 10, 64 ], [ 57, 56 ]] ) context.lineTo( x, y );
	context.closePath();
	context.fill();
	const map = new THREE.CanvasTexture( canvas );
	map.colorSpace = THREE.SRGBColorSpace;
	const sprite = new THREE.Sprite( new THREE.SpriteMaterial( {
		map, color: '#fff4c9', transparent: true, opacity: 0,
		blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
	} ) );
	sprite.name = 'A tiny eye twinkle';
	sprite.visible = false;
	return sprite;

}

function addHabitat( scene ) {

	const random = randomGenerator( 35382 );
	const ground = new THREE.Mesh(
		new THREE.SphereGeometry( 1, 64, 24 ),
		new THREE.MeshStandardMaterial( { color: '#1b3020', roughness: 0.95 } )
	);
	ground.position.set( 0, - 1.65, - 0.5 );
	ground.scale.set( 7, 0.48, 4 );
	ground.receiveShadow = true;
	scene.add( ground );

	const leaves = new THREE.InstancedMesh(
		leafGeometry(),
		new THREE.MeshStandardMaterial( { color: '#477c38', roughness: 0.58, side: THREE.DoubleSide } ),
		55
	);
	const transform = new THREE.Object3D();
	const leafColor = new THREE.Color();
	for ( let i = 0; i < leaves.count; i ++ ) {

		const side = i % 2 === 0 ? - 1 : 1;
		const behind = i < 38;
		transform.position.set(
			side * ( 2.8 + random() * 3 ),
			- 1.6 + ( behind ? random() * 0.6 : 0 ),
			behind ? - 2.5 - random() * 4 : 1 + random() * 1.8
		);
		transform.rotation.set( - 0.15 + random() * 0.6, - 0.7 + random() * 1.4, - side * ( 0.3 + random() * 1.1 ) );
		transform.scale.setScalar( 0.8 + random() * 1.5 );
		transform.updateMatrix();
		leaves.setMatrixAt( i, transform.matrix );
		leaves.setColorAt( i, leafColor.setHSL( 0.23 + random() * 0.1, 0.35 + random() * 0.2, 0.22 + random() * 0.2 ) );

	}

	leaves.castShadow = true;
	leaves.receiveShadow = true;
	scene.add( leaves );

	const moss = new THREE.InstancedMesh(
		new THREE.IcosahedronGeometry( 0.055, 0 ),
		new THREE.MeshStandardMaterial( { color: '#638b37', roughness: 1 } ),
		280
	);
	for ( let i = 0; i < moss.count; i ++ ) {

		transform.position.set( ( random() - 0.5 ) * 10, - 1.18 - random() * 0.12, ( random() - 0.5 ) * 5 );
		transform.rotation.set( random(), random(), random() );
		transform.scale.set( 0.7 + random(), 0.7 + random() * 2, 0.7 + random() );
		transform.updateMatrix();
		moss.setMatrixAt( i, transform.matrix );

	}

	moss.receiveShadow = true;
	scene.add( moss );
	const particlePositions = new Float32Array( 90 * 3 );
	for ( let i = 0; i < particlePositions.length; i += 3 ) {

		particlePositions[ i ] = ( random() - 0.5 ) * 13;
		particlePositions[ i + 1 ] = random() * 5 - 1;
		particlePositions[ i + 2 ] = - 2 - random() * 6;

	}

	const particles = new THREE.BufferGeometry();
	particles.setAttribute( 'position', new THREE.BufferAttribute( particlePositions, 3 ) );
	const motes = new THREE.Points( particles, new THREE.PointsMaterial( {
		color: '#c8d697', size: 0.022, transparent: true, opacity: 0.35, depthWrite: false
	} ) );
	scene.add( motes );
	return { motes, ground };

}

async function main() {

	const scene = new THREE.Scene();
	scene.background = new THREE.Color( '#0a1911' );
	scene.fog = new THREE.FogExp2( '#0a1911', 0.062 );
	const camera = new THREE.PerspectiveCamera( 34, 1, 0.025, 70 );
	const homePosition = new THREE.Vector3( 2.7, 1.85, 9.2 );
	const homeTarget = new THREE.Vector3( - 0.05, 0.35, 0 );
	camera.position.copy( homePosition );
	renderer = new THREE.WebGPURenderer( { antialias: false, alpha: false } );
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.05;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFShadowMap;
	viewport.append( renderer.domElement );
	await renderer.init();
	const isWebGPU = renderer.backend.isWebGPUBackend === true;
	status.backend = isWebGPU ? 'WebGPU' : 'WebGL2 fallback';
	$( 'backend' ).textContent = `${status.backend} / three.js ${THREE.REVISION}`;

	const adaptiveQuality = new AdaptiveQuality( presets.length, { level: 2 } );
	const gpuQuality = new GPUQuality( renderer, adaptiveQuality );
	status.gpuTimingSupported = gpuQuality.supported;
	$( 'automatic' ).disabled = ! gpuQuality.supported;
	if ( ! gpuQuality.supported ) {

		$( 'quality-decision' ).textContent = 'Manual controls available. GPU timestamp queries are unavailable on this browser/backend.';

	}

	const controls = new OrbitControls( camera, renderer.domElement );
	controls.target.copy( homeTarget );
	controls.enableDamping = true;
	controls.enablePan = true;
	controls.zoomToCursor = true;
	controls.minDistance = 0.012;
	controls.maxDistance = 16;
	controls.minPolarAngle = 0.45;
	controls.maxPolarAngle = Math.PI * 0.6;
	controls.autoRotateSpeed = 0.32;
	controls.update();

	const environment = new RoomEnvironment();
	const pmrem = new THREE.PMREMGenerator( renderer );
	const environmentTarget = pmrem.fromScene( environment, 0.04 );
	scene.environment = environmentTarget.texture;
	scene.environmentIntensity = 0.3;
	environment.dispose();
	pmrem.dispose();

	const fill = new THREE.HemisphereLight( '#b8dcb4', '#243b1c', 1.25 );
	scene.add( fill );
	const key = new THREE.DirectionalLight( '#fff0cc', 4.1 );
	key.position.set( 2.5, 5, 4 );
	key.castShadow = true;
	key.shadow.mapSize.set( 2048, 2048 );
	key.shadow.camera.near = 0.5;
	key.shadow.camera.far = 25;
	key.shadow.camera.left = - 6;
	key.shadow.camera.right = 6;
	key.shadow.camera.top = 5;
	key.shadow.camera.bottom = - 5;
	key.shadow.bias = - 0.0002;
	key.shadow.normalBias = 0.02;
	scene.add( key );
	const rim = new THREE.DirectionalLight( '#89edb8', 2.5 );
	rim.position.set( - 3.5, 3, - 3 );
	scene.add( rim );
	const { motes, ground } = addHabitat( scene );

	$( 'loading-text' ).textContent = 'Loading the CC0 specimen...';
	const modelURL = new URL( '../../../models/gltf/Chameleon/chameleon.glb', import.meta.url ).href;
	const gltf = await new GLTFLoader().loadAsync( modelURL, ( event ) => {

		if ( event.total > 0 ) $( 'loading-text' ).textContent = `Loading specimen / ${Math.round( event.loaded / event.total * 100 )}%`;

	} );
	const model = gltf.scene;
	const bounds = new THREE.Box3().setFromObject( model );
	model.scale.setScalar( 5.8 / bounds.getSize( new THREE.Vector3() ).x );
	const unitsPerMeter = model.scale.x;
	addSkinDetail( model, unitsPerMeter );
	bounds.setFromObject( model );
	const center = bounds.getCenter( new THREE.Vector3() );
	model.position.set( - center.x, - bounds.min.y - 1.05, - center.z );
	let triangles = 0;
	let eyeMesh;
	let eyelidMesh;
	model.traverse( ( object ) => {

		if ( ! object.isMesh ) return;
		object.castShadow = true;
		object.receiveShadow = true;
		triangles += ( object.geometry.index?.count ?? object.geometry.attributes.position.count ) / 3;
		const materials = Array.isArray( object.material ) ? object.material : [ object.material ];
		if ( materials.some( ( material ) => material.name === 'Chameleon eye, glossy' ) ) eyeMesh = object;
		if ( materials.some( ( material ) => material.name === 'Chameleon turret eyelids' ) ) eyelidMesh = object;
		for ( const material of materials ) {

			if ( material.map ) material.map.anisotropy = Math.min( 8, renderer.getMaxAnisotropy() );

		}

	} );
	scene.add( model );
	const eyeTracking = createEyeTracking( eyeMesh, eyelidMesh );
	const eyes = eyeTracking.eyes.map( ( eye ) => eye.worldPosition );
	const pupilMeshes = new Set( eyeTracking.eyes.map( ( eye ) => eye.pupil ) );
	const eyeGlint = makeEyeGlint();
	scene.add( eyeGlint );
	$( 'loading-text' ).textContent = 'Preparing the lost coin and its tiny inhabitants...';
	const coin = await addCoinScene( scene, ground, unitsPerMeter, Math.min( 8, renderer.getMaxAnisotropy() ) );
	const focusObjects = [ model, coin.group ];
	$( 'model-stats' ).textContent = `${( triangles / 1000 ).toFixed( 1 )}k specimen + ${( coin.triangles / 1000 ).toFixed( 1 )}k coin triangles`;

	const pipeline = new THREE.RenderPipeline( renderer );
	const scenePass = pass( scene, camera );
	scenePass.setMRT( mrt( { output, diffuseColor, normal: packNormalToRGB( normalView ), velocity } ) );
	const beauty = scenePass.getTextureNode( 'output' );
	const depth = scenePass.getTextureNode( 'depth' );
	const normals = scenePass.getTextureNode( 'normal' );
	const diffuse = scenePass.getTextureNode( 'diffuseColor' );
	const motion = scenePass.getTextureNode( 'velocity' );
	scenePass.getTexture( 'diffuseColor' ).type = THREE.UnsignedByteType;
	scenePass.getTexture( 'normal' ).type = THREE.UnsignedByteType;
	const normalInput = sample( ( uv ) => unpackRGBToNormal( normals.sample( uv ) ) );
	const gi = ssgi( beauty, depth, normalInput, camera );
	gi.radius.value = 2;
	gi.thickness.value = 0.35;
	gi.giIntensity.value = 2.2;
	gi.aoIntensity.value = 1;
	const composite = vec4( beauty.rgb.mul( gi.getAONode() ).add( diffuse.rgb.mul( gi.getGINode().rgb ) ), beauty.a );
	const withGI = traa( composite, depth, motion, camera );
	const withoutGI = traa( beauty, depth, motion, camera );
	const outputGI = withGI.add( bloom( withGI, 0.16, 0.45, 1.2 ) );
	const outputDirect = withoutGI.add( bloom( withoutGI, 0.16, 0.45, 1.2 ) );
	const supportsGI = ! isWebGPU || renderer.hasFeature( 'rg11b10ufloat-renderable' );
	if ( ! supportsGI ) {

		$( 'gi' ).checked = false;
		$( 'gi' ).disabled = true;
		$( 'gi' ).closest( 'label' ).querySelector( 'small' ).textContent = 'Unavailable: required GPU texture format';
		console.warn( 'Chroma: SSGI disabled because rg11b10ufloat-renderable is unavailable.' );

	}

	let presetIndex = 2;
	let previousTime;
	let lastTelemetry = 0;
	let frameTotal = 0;
	let frameSamples = 0;
	let cpuTotal = 0;
	let cpuSamples = 0;
	const size = new THREE.Vector2();
	const reducedMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' ).matches;
	const raycaster = new THREE.Raycaster();
	const pointer = new THREE.Vector2();
	const projectedFocus = new THREE.Vector3();
	let laserMode = false;
	let pointerStart = null;
	let focusPoint = null;
	let focusFlight = null;
	let eyeTwinkleArmed = true;
	let eyeTwinkleStarted = null;
	let twinkleAnchor = null;
	let lastEyeTwinkle = - Infinity;
	const eyeSurface = new THREE.Vector3();
	const eyeViewDirection = new THREE.Vector3();
	const eyeProjection = new THREE.Vector3();
	const eyeRaycaster = new THREE.Raycaster();

	status.inspectQuality = () => {

		renderer.getDrawingBufferSize( size );
		return {
			resolution: size.toArray(), pixelRatio: renderer.getPixelRatio(),
			giSamples: gi.sliceCount.value * gi.stepCount.value * 2,
			shadowMap: key.shadow.map ? [ key.shadow.map.width, key.shadow.map.height ] : null,
			cameraDistance: camera.position.distanceTo( controls.target ),
			cameraPosition: camera.position.toArray(), cameraTarget: controls.target.toArray(),
			coinDiameterMm: 25, performerHeightMm: coin.show.height / unitsPerMeter * 1000,
			twinkle: { visible: eyeGlint.visible, opacity: eyeGlint.material.opacity },
			eyes: eyes.map( ( eye ) => ( { world: eye.toArray(), screen: eye.clone().project( camera ).toArray() } ) )
		};

	};

	function resetTelemetry() {

		frameTotal = frameSamples = cpuTotal = cpuSamples = 0;
		previousTime = undefined;
		gpuQuality.reset();
		status.gpuMs = null;
		$( 'gpu-time' ).textContent = '--';

	}

	function updateResolution() {

		const width = viewport.clientWidth;
		const height = viewport.clientHeight;
		if ( width === 0 || height === 0 ) return;
		resetTelemetry();
		camera.aspect = width / height;
		camera.fov = THREE.MathUtils.radToDeg(
			2 * Math.atan( Math.tan( THREE.MathUtils.degToRad( 34 ) / 2 ) * Math.max( 1, 1.15 / camera.aspect ) )
		);
		camera.updateProjectionMatrix();
		renderer.setSize( width, height );
		renderer.getDrawingBufferSize( size );
		$( 'resolution' ).textContent = `${size.x} x ${size.y}`;

	}

	function recordTransition( reason ) {

		status.transitions.push( {
			at: performance.now(), mode: status.mode, quality: status.quality, gi: status.giEnabled,
			resolutionPercent: status.resolutionPercent, reason
		} );
		if ( status.transitions.length > 30 ) status.transitions.shift();

	}

	function presetResolution( preset ) {

		return Math.min( 200, Math.round( Math.min( window.devicePixelRatio, 1.5 ) * preset.scale * 20 ) * 5 );

	}

	function applyResolution( percent ) {

		renderer.setPixelRatio( percent / 100 );
		$( 'render-scale' ).value = String( percent );
		$( 'render-scale-label' ).textContent = `${percent}%`;
		status.resolutionPercent = percent;
		const preset = presets[ presetIndex ];
		const custom = percent !== presetResolution( preset );
		$( 'quality-name' ).textContent = `${preset.name}${custom ? ' / custom' : ''}`;
		updateResolution();

	}

	function applyQuality( index, reason, usePresetResolution = true ) {

		const preset = presets[ index ];
		presetIndex = index;
		adaptiveQuality.setLevel( index );
		gi.sliceCount.value = preset.slices;
		gi.stepCount.value = preset.steps;
		if ( key.shadow.mapSize.x !== preset.shadow ) {

			key.shadow.mapSize.set( preset.shadow, preset.shadow );
			key.shadow.needsUpdate = true;

		}

		const giEnabled = $( 'gi' ).checked && supportsGI;
		const nextOutput = giEnabled ? outputGI : outputDirect;
		if ( pipeline.outputNode !== nextOutput ) {

			pipeline.outputNode = nextOutput;
			pipeline.needsUpdate = true;

		}

		$( 'quality' ).value = String( index );
		$( 'samples' ).textContent = giEnabled ? String( preset.slices * preset.steps * 2 ) : 'Off';
		$( 'shadow-size' ).textContent = `${preset.shadow} x ${preset.shadow}`;
		status.quality = preset.name;
		status.giEnabled = giEnabled;
		applyResolution( usePresetResolution ? presetResolution( preset ) : status.resolutionPercent );
		recordTransition( reason );

	}

	function setAutomatic( enabled ) {

		gpuQuality.automatic = enabled;
		status.mode = enabled ? 'automatic' : 'manual';
		$( 'automatic' ).checked = enabled;
		resetTelemetry();
		if ( gpuQuality.supported ) {

			$( 'quality-decision' ).textContent = enabled
				? 'Automatic / waiting for stable GPU samples.'
				: 'Manual / moving either slider overrides automatic quality.';

		}

	}

	adaptiveQuality.addEventListener( 'change', ( event ) => {

		if ( event.reason === 'manual' ) return;
		const reason = `${event.duration.toFixed( 1 )} ms GPU / ${event.reason}`;
		applyQuality( event.level, reason );
		$( 'quality-decision' ).textContent = `Automatic / ${presets[ event.level ].name}: ${reason}.`;

	} );

	function setLightStudy( blueHour ) {

		resetTelemetry();
		key.color.set( blueHour ? '#bddcfb' : '#fff0cc' );
		key.intensity = blueHour ? 2 : 4.1;
		fill.color.set( blueHour ? '#5789ba' : '#b8dcb4' );
		fill.intensity = blueHour ? 0.8 : 1.25;
		rim.color.set( blueHour ? '#89cfc8' : '#89edb8' );
		rim.intensity = blueHour ? 3 : 2.5;
		scene.background.set( blueHour ? '#07111d' : '#0a1911' );
		scene.fog.color.copy( scene.background );
		renderer.toneMappingExposure = blueHour ? 1.1 : 1.05;
		$( 'canopy' ).setAttribute( 'aria-pressed', String( ! blueHour ) );
		$( 'blue-hour' ).setAttribute( 'aria-pressed', String( blueHour ) );

	}

	function stopCameraMotion() {

		focusFlight = null;
		controls.autoRotate = false;
		$( 'orbit' ).checked = false;
		// Drain accumulated orbit inertia before positioning the camera.
		controls.enableDamping = false;
		controls.update();
		controls.enableDamping = true;

	}

	function setLaserMode( enabled ) {

		laserMode = enabled;
		$( 'laser-focus' ).setAttribute( 'aria-pressed', String( enabled ) );
		viewport.classList.toggle( 'is-picking', enabled );
		$( 'focus-status' ).textContent = enabled
			? 'Click a surface to zoom to it. Dragging still orbits. Esc cancels.'
			: 'Enable, then click the creature, branch or coin for a close-up.';
		if ( ! enabled ) {

			focusFlight = null;
			$( 'focus-marker' ).hidden = true;

		}

	}

	function startFocus( point, position ) {

		stopCameraMotion();
		resetTelemetry();
		focusPoint = point.clone();
		focusFlight = {
			started: performance.now(), duration: reducedMotion ? 0 : 800,
			fromPosition: camera.position.clone(), fromTarget: controls.target.clone(),
			toPosition: position, toTarget: focusPoint.clone()
		};
		status.focusPoint = focusPoint.toArray();

	}

	function focusAt( clientX, clientY ) {

		const rect = renderer.domElement.getBoundingClientRect();
		pointer.set( ( clientX - rect.left ) / rect.width * 2 - 1, - ( clientY - rect.top ) / rect.height * 2 + 1 );
		raycaster.setFromCamera( pointer, camera );
		const hit = raycaster.intersectObjects( focusObjects, true )[ 0 ];
		if ( ! hit ) {

			$( 'focus-status' ).textContent = 'No surface here. Try the creature, branch or coin.';
			return;

		}

		let preferredDistance = 0.85;
		for ( let object = hit.object; object; object = object.parent ) {

			if ( object.userData.focusDistance ) {

				preferredDistance = object.userData.focusDistance;
				break;

			}

		}

		const viewDirection = camera.position.clone().sub( hit.point ).normalize();
		const distance = Math.max( controls.minDistance, Math.min( preferredDistance, camera.position.distanceTo( hit.point ) ) );
		startFocus( hit.point, hit.point.clone().addScaledVector( viewDirection, distance ) );
		status.focusObject = hit.object.name;
		$( 'focus-status' ).textContent = 'Surface selected. Scroll closer, or click another point.';

	}

	function updateEyeTwinkle( time ) {

		if ( eyes.every( ( eye ) => camera.position.distanceTo( eye ) > 1.8 ) ) {

			eyeTwinkleArmed = true;
			eyeTwinkleStarted = null;
			eyeGlint.visible = false;

		}

		if ( eyeTwinkleArmed && time - lastEyeTwinkle > 5000 ) {

			for ( const eye of eyes ) {

				if ( camera.position.distanceTo( eye ) > 1.3 ) continue;
				eyeProjection.copy( eye ).project( camera );
				if ( Math.abs( eyeProjection.x ) > 0.8 || Math.abs( eyeProjection.y ) > 0.8 || eyeProjection.z < - 1 || eyeProjection.z > 1 ) continue;
				eyeViewDirection.copy( eye ).sub( camera.position ).normalize();
				eyeRaycaster.set( camera.position, eyeViewDirection );
				const hit = eyeRaycaster.intersectObject( model, true )[ 0 ];
				if ( ! hit || ! pupilMeshes.has( hit.object ) ) continue;
				twinkleAnchor = { mesh: hit.object, point: hit.object.worldToLocal( hit.point.clone() ) };
				eyeTwinkleArmed = false;
				eyeTwinkleStarted = time;
				lastEyeTwinkle = time;
				status.eyeTwinkleCount ++;
				break;

			}

		}

		if ( eyeTwinkleStarted === null ) return;
		const progress = ( time - eyeTwinkleStarted ) / 1200;
		if ( progress >= 1 ) {

			eyeGlint.visible = false;
			eyeTwinkleStarted = null;
			return;

		}

		// Start visible so the sparkle survives a slow preview frame.
		const pulse = 1 - THREE.MathUtils.smoothstep( progress, 0.18, 1 );
		twinkleAnchor.mesh.localToWorld( eyeSurface.copy( twinkleAnchor.point ) );
		eyeViewDirection.copy( camera.position ).sub( eyeSurface ).normalize();
		eyeGlint.position.copy( eyeSurface ).addScaledVector( eyeViewDirection, 0.006 );
		const distance = camera.position.distanceTo( eyeSurface );
		const pixels = reducedMotion ? 36 : 22 + 32 * pulse;
		const worldSize = 2 * Math.tan( THREE.MathUtils.degToRad( camera.fov ) / 2 ) * distance * pixels / viewport.clientHeight;
		eyeGlint.scale.setScalar( worldSize );
		eyeGlint.material.opacity = pulse * 0.95;
		eyeGlint.visible = true;

	}

	renderer.domElement.addEventListener( 'pointerdown', ( event ) => {

		pointerStart = event.button === 0 ? { x: event.clientX, y: event.clientY } : null;

	} );
	renderer.domElement.addEventListener( 'pointerup', ( event ) => {

		if ( laserMode && pointerStart && Math.hypot( event.clientX - pointerStart.x, event.clientY - pointerStart.y ) < 5 ) {

			focusAt( event.clientX, event.clientY );

		}

		pointerStart = null;

	} );
	renderer.domElement.addEventListener( 'pointercancel', () => {

		pointerStart = null;

	} );
	controls.addEventListener( 'start', () => {

		focusFlight = null;

	} );
	$( 'laser-focus' ).addEventListener( 'click', () => setLaserMode( ! laserMode ) );
	$( 'tiny-show' ).addEventListener( 'click', () => {

		setLaserMode( false );
		startFocus( coin.focusPoint, coin.focusPoint.clone().add( coin.cameraOffset ) );
		status.focusObject = coin.show.group.name;
		$( 'focus-status' ).textContent = '1.2 mm performers on a 25 mm coin. Scroll to explore.';

	} );
	document.addEventListener( 'keydown', ( event ) => {

		if ( event.key === 'Escape' ) setLaserMode( false );

	} );
	$( 'automatic' ).addEventListener( 'change', () => {

		setAutomatic( $( 'automatic' ).checked );
		if ( gpuQuality.automatic ) {

			applyQuality( presetIndex, 'Automatic GPU budget' );

		} else {

			recordTransition( 'Manual mode' );

		}

	} );
	$( 'quality' ).addEventListener( 'input', ( event ) => {

		setAutomatic( false );
		applyQuality( Number( event.target.value ), 'Manual slider' );

	} );
	$( 'render-scale' ).addEventListener( 'input', ( event ) => {

		setAutomatic( false );
		applyResolution( Number( event.target.value ) );
		recordTransition( 'Manual resolution override' );

	} );
	$( 'gi' ).addEventListener( 'change', () => applyQuality( presetIndex, 'Manual GI toggle', false ) );
	$( 'canopy' ).addEventListener( 'click', () => setLightStudy( false ) );
	$( 'blue-hour' ).addEventListener( 'click', () => setLightStudy( true ) );
	$( 'orbit' ).addEventListener( 'change', () => {

		focusFlight = null;
		controls.autoRotate = $( 'orbit' ).checked;

	} );
	$( 'reset-view' ).addEventListener( 'click', () => {

		stopCameraMotion();
		setLaserMode( false );
		focusPoint = null;
		status.focusPoint = null;
		camera.position.copy( homePosition );
		controls.target.copy( homeTarget );
		controls.update();
		resetTelemetry();

	} );
	const resizeObserver = new ResizeObserver( updateResolution );
	resizeObserver.observe( viewport );
	document.addEventListener( 'visibilitychange', resetTelemetry );
	renderer.domElement.addEventListener( 'webglcontextlost', ( event ) => {

		event.preventDefault();
		showError( new Error( 'The graphics context was lost. Reload to restart the study' ) );

	} );

	applyQuality( 2, 'Initial preset' );
	setLightStudy( false );
	$( 'loading-text' ).textContent = 'Preparing light and temporal history...';

	renderer.setAnimationLoop( ( time ) => {

		if ( failed || document.hidden ) return;
		try {

			const delta = previousTime === undefined ? 0 : ( time - previousTime ) / 1000;
			if ( delta > 0 && Number.isFinite( delta ) ) {

				frameTotal += delta * 1000;
				frameSamples ++;

			}

			previousTime = time;
			if ( focusFlight ) {

				const fraction = focusFlight.duration === 0 ? 1 : Math.min( 1, ( performance.now() - focusFlight.started ) / focusFlight.duration );
				const eased = fraction * fraction * ( 3 - 2 * fraction );
				camera.position.lerpVectors( focusFlight.fromPosition, focusFlight.toPosition, eased );
				controls.target.lerpVectors( focusFlight.fromTarget, focusFlight.toTarget, eased );
				if ( fraction === 1 ) focusFlight = null;

			}

			controls.update( delta );
			// Preserve useful depth precision from the habitat down to millimetre-scale views.
			const near = THREE.MathUtils.clamp( camera.position.distanceTo( controls.target ) * 0.006, 0.00005, 0.025 );
			if ( Math.abs( camera.near - near ) > near * 0.01 ) {

				camera.near = near;
				camera.updateProjectionMatrix();

			}

			eyeTracking.update( camera, delta, reducedMotion );
			coin.show.update( reducedMotion ? 0 : time / 1000 );
			updateEyeTwinkle( time );
			if ( ! reducedMotion ) motes.rotation.y = Math.sin( time * 0.00004 ) * 0.08;
			const measuring = gpuQuality.begin( time );
			const start = performance.now();
			try {

				pipeline.render();
				cpuTotal += performance.now() - start;
				cpuSamples ++;

			} finally {

				if ( measuring ) gpuQuality.end().catch( showError );

			}

			if ( laserMode && focusPoint ) {

				projectedFocus.copy( focusPoint ).project( camera );
				$( 'focus-marker' ).hidden = projectedFocus.z < - 1 || projectedFocus.z > 1 || eyeGlint.visible;
				$( 'focus-marker' ).style.transform = `translate(${( projectedFocus.x * 0.5 + 0.5 ) * viewport.clientWidth}px, ${( - projectedFocus.y * 0.5 + 0.5 ) * viewport.clientHeight}px) translate(-50%, -50%)`;

			}

			status.frameCount ++;
			if ( status.frameCount === 3 ) {

				status.ready = true;
				$( 'loading' ).hidden = true;
				$( 'controls' ).disabled = false;

			}

			if ( time - lastTelemetry > 700 && frameSamples > 0 ) {

				status.frameMs = frameTotal / frameSamples;
				status.cpuSubmitMs = cpuTotal / cpuSamples;
				status.gpuMs = gpuQuality.duration;
				$( 'frame-pace' ).innerHTML = `${status.frameMs.toFixed( 1 )}<small> ms</small>`;
				$( 'cpu-time' ).innerHTML = `${status.cpuSubmitMs.toFixed( 1 )}<small> ms</small>`;
				$( 'gpu-time' ).innerHTML = status.gpuMs === null ? '--' : `${status.gpuMs.toFixed( 1 )}<small> ms</small>`;
				if ( gpuQuality.automatic && adaptiveQuality.duration !== null ) {

					const overBudget = adaptiveQuality.duration > adaptiveQuality.targetTime * 1.1;
					const limit = presetIndex === 0 && overBudget ? ' Lowest preset; budget still exceeded.' : '';
					$( 'quality-decision' ).textContent = `Automatic / ${adaptiveQuality.duration.toFixed( 1 )} ms GPU median; ${adaptiveQuality.targetTime.toFixed( 1 )} ms budget.${limit}`;

				}

				status.drawCalls = renderer.info.render.drawCalls;
				lastTelemetry = time;
				frameTotal = frameSamples = cpuTotal = cpuSamples = 0;

			}

		} catch ( error ) {

			showError( error );

		}

	} );

}

main().catch( showError );
