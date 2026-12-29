# JoltPhysics

Can be used to include Jolt as a Physics engine into `three.js` apps. The API can be initialized via:

The component automatically imports Jolt from a CDN so make sure to use the component with an active Internet connection.

## Code Example

```js
const physics = await JoltPhysics();
```

## Import

JoltPhysics is an addon, and must be imported explicitly, see [Installation#Addons](https://threejs.org/manual/#installation#addons).

```js
import { JoltPhysics } from 'three/addons/physics/JoltPhysics.js';
```

## Methods

### .addMesh( mesh : Mesh, mass : number, restitution : number, friction : number, linearDamping : number, angularDamping : number )

Adds the given mesh to this physics simulation.

**mesh**

The mesh to add.

**mass**

The mass in kg of the mesh.

Default is `0`.

**restitution**

The restitution of the mesh, usually from 0 to 1. Represents how "bouncy" objects are when they collide with each other.

Default is `0`.

**friction**

The friction of the mesh, usually from 0 to 1.

Default is `0.2`.

**linearDamping**

The linear damping of the mesh. Represents how quickly its translation slows down.

Default is `0.05`.

**angularDamping**

The angular damping of the mesh. Represents how quickly its rotation slows down.

Default is `0.05`.

### .addScene( scene : Object3D )

Adds the given scene to this physics simulation. Only meshes with a `physics` object in their [Object3D#userData](Object3D.html#userData) field will be honored. The object can be used to store the mass, restitution, friction, linear damping and angular damping of the mesh. E.g.:

```js
box.userData.physics = { mass: 1, restitution: 0, friction: 0.5, linearDamping: 0.1, angularDamping: 0.1 };
```

**scene**

The scene or any type of 3D object to add.

### .setMeshPosition( mesh : Mesh, position : Vector3, index : number )

Set the position of the given mesh which is part of the physics simulation. Calling this method will reset the current simulated velocity of the mesh.

**mesh**

The mesh to update the position for.

**position**

The new position.

**index**

If the mesh is instanced, the index represents the instanced ID.

Default is `0`.

## Source

[examples/jsm/physics/JoltPhysics.js](https://github.com/mrdoob/three.js/blob/master/examples/jsm/physics/JoltPhysics.js)