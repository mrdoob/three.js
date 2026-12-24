*Inheritance: EventDispatcher → Object3D →*

# LOD

A component for providing a basic Level of Detail (LOD) mechanism.

Every LOD level is associated with an object, and rendering can be switched between them at the distances specified. Typically you would create, say, three meshes, one for far away (low detail), one for mid range (medium detail) and one for close up (high detail).

## Code Example

```js
const lod = new THREE.LOD();
const material = new THREE.MeshBasicMaterial( { color: 0xffff00 } );
//Create spheres with 3 levels of detail and create new LOD levels for them
for( let i = 0; i < 3; i++ ) {
	const geometry = new THREE.IcosahedronGeometry( 10, 3 - i );
	const mesh = new THREE.Mesh( geometry, material );
	lod.addLevel( mesh, i * 75 );
}
scene.add( lod );
```

## Constructor

### new LOD()

Constructs a new LOD.

## Properties

### .autoUpdate : boolean

Whether the LOD object is updated automatically by the renderer per frame or not. If set to `false`, you have to call [LOD#update](LOD.html#update) in the render loop by yourself.

Default is `true`.

### .isLOD : boolean (readonly)

This flag can be used for type testing.

Default is `true`.

### .levels : Array.<{object:Object3D, distance:number, hysteresis:number}>

This array holds the LOD levels.

### .transition : boolean

Whether adjacent levels crossfade instead of switching at once. The `hysteresis` of a level becomes the band before its distance over which it fades in while the previous level fades out: both levels are visible in the band, their materials blend them with [lodTransition](TSL.html#lodTransition) or [lodDither](TSL.html#lodDither).

Default is `false`.

## Methods

### .addLevel( object : Object3D, distance : number, hysteresis : number ) : LOD

Adds a mesh that will display at a certain distance and greater. Typically the further away the distance, the lower the detail on the mesh.

**object**

The 3D object to display at this level.

**distance**

The distance at which to display this level of detail.

Default is `0`.

**hysteresis**

Threshold used to avoid flickering at LOD boundaries, as a fraction of distance. With [LOD#transition](LOD.html#transition), the band before the distance over which this level crossfades with the previous one.

Default is `0`.

**Returns:** A reference to this instance.

### .getCurrentLevel() : number

Returns the currently active LOD level index.

**Returns:** The current active LOD level index.

### .getObjectForDistance( distance : number ) : Object3D

Returns a reference to the 3D object of the level that is active at the given distance, i.e. the last level whose distance (reduced by `distance * hysteresis` if its object is visible) is less than or equal to the given distance, or the first level if there is none.

**distance**

The LOD distance.

**Returns:** The found 3D object. `null` if no levels are defined.

### .getTransitionProgress() : number

Returns the progress of the crossfade from the current level to the next one, from `0` to `1`. `0` when the current level is drawn alone, see [LOD#transition](LOD.html#transition).

**Returns:** The progress of the transition.

### .raycast( raycaster : Raycaster, intersects : Array.<Object> )

Computes intersection points between a casted ray and this LOD.

**raycaster**

The raycaster.

**intersects**

The target array that holds the intersection points.

**Overrides:** [Object3D#raycast](Object3D.html#raycast)

### .removeLevel( distance : number ) : boolean

Removes the level whose distance value equals the given distance. Returns `true` when the level has been removed. Otherwise `false`.

**distance**

Distance of the level to remove.

**Returns:** Whether the level has been removed or not.

### .update( camera : Camera )

Updates the LOD by computing which LOD level should be visible according to the current distance of the given camera.

**camera**

The camera the scene is rendered with.

## Source

[src/objects/LOD.js](https://github.com/mrdoob/three.js/blob/master/src/objects/LOD.js)