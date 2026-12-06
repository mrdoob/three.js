import * as THREE from 'three';

const sphere = new THREE.SphereGeometry( 1, 20, 12 );
const cylinder = new THREE.CylinderGeometry( 1, 1, 1, 8 );
const ear = new THREE.ConeGeometry( 1, 1, 4 );
const up = new THREE.Vector3( 0, 1, 0 );
const limbDirection = new THREE.Vector3();
const ropeSegments = 48;
const ropeSides = 6;
const period = 1.8;

function setLimb( mesh, from, to, radius ) {

	mesh.position.copy( from ).add( to ).multiplyScalar( 0.5 );
	mesh.scale.set( radius, from.distanceTo( to ), radius );
	mesh.quaternion.setFromUnitVectors( up, limbDirection.subVectors( to, from ).normalize() );

}

function makeCritter( kind, height ) {

	const root = new THREE.Group();
	root.name = kind;
	const colours = {
		frog: { skin: '#81cfa9', belly: '#dfebb2', cheek: '#efa6a1' },
		rabbit: { skin: '#f4d9ba', belly: '#fff0d7', cheek: '#eaa49a' },
		fox: { skin: '#dc9462', belly: '#ffe5ba', cheek: '#bc715f' }
	}[ kind ];
	const material = ( colour ) => new THREE.MeshStandardMaterial( {
		color: colour, roughness: 0.6, emissive: colour, emissiveIntensity: 0.07
	} );
	const skin = material( colours.skin );
	const belly = material( colours.belly );
	const pink = material( colours.cheek );
	const ink = material( '#20343b' );
	const white = material( '#fffbee' );
	const ball = ( parent, mat, position, scale ) => {

		const mesh = new THREE.Mesh( sphere, mat );
		mesh.position.set( ...position );
		mesh.scale.set( ...scale );
		mesh.castShadow = mesh.receiveShadow = true;
		parent.add( mesh );
		return mesh;

	};

	ball( root, skin, [ 0, 0.37, 0 ], [ 0.23, 0.29, 0.18 ] );
	ball( root, belly, [ 0, 0.38, 0.145 ], [ 0.16, 0.21, 0.045 ] );
	for ( const side of [ - 1, 1 ] ) {

		ball( root, skin, [ side * 0.14, 0.07, 0.055 ], [ 0.12, 0.07, 0.16 ] );

	}

	const head = new THREE.Group();
	head.position.set( 0, 0.72, 0.035 );
	root.add( head );
	ball( head, skin, [ 0, 0, 0 ], [ 0.265, 0.215, 0.2 ] );
	for ( const side of [ - 1, 1 ] ) {

		const eyeY = kind === 'frog' ? 0.17 : 0.045;
		const eyeX = kind === 'frog' ? 0.16 : 0.115;
		if ( kind === 'frog' ) ball( head, skin, [ side * eyeX, eyeY, 0.055 ], [ 0.105, 0.105, 0.11 ] );
		ball( head, white, [ side * eyeX, eyeY, 0.165 ], [ 0.073, 0.082, 0.037 ] );
		ball( head, ink, [ side * eyeX, eyeY - 0.005, 0.199 ], [ 0.036, 0.047, 0.016 ] );
		ball( head, white, [ side * eyeX - 0.012, eyeY + 0.015, 0.213 ], [ 0.012, 0.014, 0.007 ] );
		ball( head, pink, [ side * 0.19, - 0.07, 0.164 ], [ 0.036, 0.022, 0.012 ] );
		if ( kind === 'rabbit' ) {

			const outer = ball( head, skin, [ side * 0.125, 0.32, - 0.015 ], [ 0.082, 0.27, 0.065 ] );
			const inner = ball( head, pink, [ side * 0.125, 0.34, 0.038 ], [ 0.041, 0.195, 0.012 ] );
			outer.rotation.z = inner.rotation.z = - side * 0.12;

		} else if ( kind === 'fox' ) {

			const outer = new THREE.Mesh( ear, skin );
			outer.position.set( side * 0.17, 0.235, - 0.015 );
			outer.scale.set( 0.13, 0.29, 0.09 );
			outer.rotation.z = - side * 0.18;
			outer.castShadow = true;
			head.add( outer );
			const inner = new THREE.Mesh( ear, pink );
			inner.position.copy( outer.position ).add( new THREE.Vector3( 0, 0.005, 0.06 ) );
			inner.scale.set( 0.069, 0.18, 0.021 );
			inner.rotation.copy( outer.rotation );
			head.add( inner );

		}

		if ( kind !== 'frog' ) ball( head, belly, [ side * 0.065, - 0.075, 0.18 ], [ 0.085, 0.065, 0.058 ] );

	}

	if ( kind !== 'frog' ) ball( head, kind === 'rabbit' ? pink : ink, [ 0, - 0.025, 0.235 ], [ 0.037, 0.026, 0.023 ] );
	const smile = new THREE.Mesh( new THREE.TorusGeometry( 0.067, 0.009, 5, 14, Math.PI ), ink );
	smile.position.set( 0, - 0.075, kind === 'frog' ? 0.195 : 0.242 );
	smile.rotation.z = Math.PI;
	head.add( smile );
	if ( kind === 'rabbit' ) {

		ball( root, belly, [ 0.16, 0.27, - 0.175 ], [ 0.12, 0.12, 0.12 ] );

	} else if ( kind === 'fox' ) {

		const tail = ball( root, skin, [ 0.26, 0.33, - 0.17 ], [ 0.09, 0.24, 0.085 ] );
		const tip = ball( root, belly, [ 0.34, 0.48, - 0.17 ], [ 0.065, 0.1, 0.064 ] );
		tail.rotation.z = tip.rotation.z = - 0.55;

	}

	const arms = [ - 1, 1 ].map( ( side ) => {

		const shoulder = new THREE.Vector3( side * 0.205, 0.56, 0.02 );
		const hand = ball( root, skin, [ side * 0.43, 0.87, 0.1 ], [ 0.065, 0.065, 0.06 ] );
		const limb = new THREE.Mesh( cylinder, skin );
		limb.castShadow = true;
		root.add( limb );
		setLimb( limb, shoulder, hand.position, 0.032 );
		return { shoulder, hand, limb, side };

	} );
	const bounds = new THREE.Box3().setFromObject( root, true );
	root.scale.setScalar( height / bounds.getSize( new THREE.Vector3() ).y );
	return { root, head, arms, ground: 0 };

}

function makeShadowTexture() {

	const size = 32;
	const pixels = new Uint8Array( size * size * 4 );
	for ( let y = 0; y < size; y ++ ) {

		for ( let x = 0; x < size; x ++ ) {

			const radiusSquared = ( ( x + 0.5 ) / size * 2 - 1 ) ** 2 + ( ( y + 0.5 ) / size * 2 - 1 ) ** 2;
			pixels[ ( y * size + x ) * 4 + 3 ] = Math.round( Math.max( 0, 1 - radiusSquared ) ** 2 * 110 );

		}

	}

	const texture = new THREE.DataTexture( pixels, size, size );
	texture.magFilter = texture.minFilter = THREE.LinearFilter;
	texture.needsUpdate = true;
	return texture;

}

export function createMiniatureShow( unitsPerMeter, surfaceAt ) {

	if ( ! Number.isFinite( unitsPerMeter ) || unitsPerMeter <= 0 ) throw new Error( 'The miniature scale must be positive' );
	const group = new THREE.Group();
	group.name = 'The 1.2 mm skipping club';
	const height = 0.0012 * unitsPerMeter;
	const actors = [ 'frog', 'rabbit', 'fox' ].map( ( kind, index ) => {

		const actor = makeCritter( kind, height );
		const x = ( index - 1 ) * 0.00165 * unitsPerMeter;
		const ground = surfaceAt( x, 0 );
		if ( ! Number.isFinite( ground ) ) throw new Error( `No coin surface under the ${kind}` );
		actor.root.position.set( x, ground, 0 );
		actor.ground = ground;
		group.add( actor.root );
		return actor;

	} );
	const shadowTexture = makeShadowTexture();
	const shadows = actors.map( ( actor ) => {

		const geometry = new THREE.PlaneGeometry( 0.0008 * unitsPerMeter, 0.0006 * unitsPerMeter, 2, 2 );
		geometry.rotateX( - Math.PI / 2 );
		const positions = geometry.getAttribute( 'position' );
		for ( let i = 0; i < positions.count; i ++ ) {

			positions.setY( i, surfaceAt( actor.root.position.x + positions.getX( i ), positions.getZ( i ) ) + 0.000004 * unitsPerMeter );

		}

		const shadow = new THREE.Mesh( geometry, new THREE.MeshBasicMaterial( {
			map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false
		} ) );
		shadow.position.x = actor.root.position.x;
		group.add( shadow );
		return shadow;

	} );

	const geometry = new THREE.BufferGeometry();
	const positions = new THREE.Float32BufferAttribute( new Float32Array( ( ropeSegments + 1 ) * ropeSides * 3 ), 3 );
	const normals = new THREE.Float32BufferAttribute( new Float32Array( positions.array.length ), 3 );
	positions.setUsage( THREE.DynamicDrawUsage );
	normals.setUsage( THREE.DynamicDrawUsage );
	geometry.setAttribute( 'position', positions );
	geometry.setAttribute( 'normal', normals );
	const indices = [];
	for ( let ring = 0; ring < ropeSegments; ring ++ ) {

		for ( let side = 0; side < ropeSides; side ++ ) {

			const a = ring * ropeSides + side;
			const b = ring * ropeSides + ( side + 1 ) % ropeSides;
			indices.push( a, b, a + ropeSides, b, b + ropeSides, a + ropeSides );

		}

	}

	geometry.setIndex( indices );
	const rope = new THREE.Mesh( geometry, new THREE.MeshStandardMaterial( {
		color: '#eea079', roughness: 0.85, emissive: '#a94623', emissiveIntensity: 0.12
	} ) );
	rope.name = 'One shared skipping rope';
	group.add( rope );
	const handles = [ actors[ 0 ].arms[ 1 ].hand, actors[ 2 ].arms[ 0 ].hand ];
	const a = new THREE.Vector3();
	const b = new THREE.Vector3();
	const axis = new THREE.Vector3();
	const vertical = new THREE.Vector3();
	const sideways = new THREE.Vector3();
	const sweep = new THREE.Vector3();
	const binormal = new THREE.Vector3();
	const tangent = new THREE.Vector3();
	const normal = new THREE.Vector3();
	const center = new THREE.Vector3();
	const radial = new THREE.Vector3();
	const ropeRadius = 0.000013 * unitsPerMeter;
	const jumpHeight = 0.00038 * unitsPerMeter;
	const focus = new THREE.Vector3( 0, actors[ 1 ].ground + height * 0.7, 0 );

	const update = ( seconds ) => {

		const phase = seconds * Math.PI * 2 / period;
		const jump = Math.max( 0, - Math.cos( phase ) ) ** 2 * jumpHeight;
		actors[ 1 ].root.position.y = actors[ 1 ].ground + jump;
		shadows[ 1 ].material.opacity = 1 - jump / jumpHeight * 0.6;
		actors.forEach( ( actor, index ) => {

			actor.head.rotation.z = Math.sin( phase + index * 0.5 ) * 0.055;
			actor.arms.forEach( ( arm ) => {

				const holding = index === 0 && arm.side === 1 || index === 2 && arm.side === - 1;
				arm.hand.position.set(
					arm.side * 0.43,
					holding ? 0.87 + Math.cos( phase ) * 0.045 : 0.61 + Math.sin( phase ) * 0.025,
					holding ? 0.1 + Math.sin( phase ) * 0.045 : 0.11
				);
				setLimb( arm.limb, arm.shoulder, arm.hand.position, 0.032 );

			} );

		} );
		group.updateWorldMatrix( true, true );
		group.worldToLocal( handles[ 0 ].getWorldPosition( a ) );
		group.worldToLocal( handles[ 1 ].getWorldPosition( b ) );
		axis.subVectors( b, a ).normalize();
		vertical.copy( up ).addScaledVector( axis, - up.dot( axis ) ).normalize();
		sideways.crossVectors( axis, vertical ).normalize();
		sweep.copy( vertical ).multiplyScalar( Math.cos( phase ) ).addScaledVector( sideways, Math.sin( phase ) );
		binormal.crossVectors( axis, sweep ).normalize();
		// The same phase drives the wrists, rope and jump; the lowest pass clears the coin.
		const swingRadius = ( ( a.y + b.y ) / 2 - actors[ 1 ].ground - ropeRadius * 2 ) / vertical.y;
		for ( let ring = 0; ring <= ropeSegments; ring ++ ) {

			const u = ring / ropeSegments;
			center.lerpVectors( a, b, u ).addScaledVector( sweep, Math.sin( Math.PI * u ) * swingRadius );
			tangent.subVectors( b, a ).addScaledVector( sweep, Math.cos( Math.PI * u ) * Math.PI * swingRadius ).normalize();
			normal.crossVectors( binormal, tangent ).normalize();
			for ( let side = 0; side < ropeSides; side ++ ) {

				const angle = side / ropeSides * Math.PI * 2;
				radial.copy( normal ).multiplyScalar( Math.cos( angle ) ).addScaledVector( binormal, Math.sin( angle ) );
				const index = ring * ropeSides + side;
				positions.setXYZ( index, center.x + radial.x * ropeRadius, center.y + radial.y * ropeRadius, center.z + radial.z * ropeRadius );
				normals.setXYZ( index, radial.x, radial.y, radial.z );

			}

		}

		positions.needsUpdate = normals.needsUpdate = true;
		geometry.computeBoundingSphere();

	};

	update( 0 );
	return { group, actors, rope, handles, focus, update, height, period, ropeSides };

}
