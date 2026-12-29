# TSL

## Properties

### .EPSILON : Node.<float> (constant)

A small value used to handle floating-point precision errors.

### .HALF_PI : Node.<float> (constant)

Represents PI / 2.

### .INFINITY : Node.<float> (constant)

A large finite value (`1e6`) used as a stand-in for infinity.

### .PI : Node.<float> (constant)

Represents PI.

### .PI2 : Node.<float> (constant)

Represents PI \* 2. Please use the non-deprecated version `TWO_PI`.

**Deprecated:** Yes

### .TBNViewMatrix : Node.<mat3> (constant)

TSL object that represents the TBN matrix in view space.

### .TWO_PI : Node.<float> (constant)

Represents PI \* 2.

### .alphaT : PropertyNode.<float> (constant)

TSL object that represents the shader variable `AlphaT`.

### .ambientOcclusion : PropertyNode.<float> (constant)

TSL object that represents the shader variable `AmbientOcclusion`. If no value is assigned to this property, it defaults to a placeholder value of `1.0`.

### .anisotropy : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Anisotropy`.

### .anisotropyB : PropertyNode.<vec3> (constant)

TSL object that represents the shader variable `AnisotropyB`.

### .anisotropyT : PropertyNode.<vec3> (constant)

TSL object that represents the shader variable `AnisotropyT`.

### .applyVarianceClipping (constant)

Variance clipping in YCoCg and coverage space (Salvi, GDC 2016), so the premultiplied colour and its coverage are clipped together. Uses the moments gathered by [collectNeighborhood](TSL.html#collectNeighborhood); `gamma` widens the AABB and is kept out of the gather so the neighbourhood pass stays independent of the per-pixel motion factor.

### .attenuationColor : PropertyNode.<color> (constant)

TSL object that represents the shader variable `AttenuationColor`.

### .attenuationDistance : PropertyNode.<float> (constant)

TSL object that represents the shader variable `AttenuationDistance`.

### .backgroundBlurriness : Node.<float> (constant)

TSL object that represents the scene's background blurriness.

### .backgroundIntensity : Node.<float> (constant)

TSL object that represents the scene's background intensity.

### .backgroundRotation : Node.<mat4> (constant)

TSL object that represents the scene's background rotation.

### .beautyTexelFromScreen (constant)

Maps a resolve (screen) texel to the corresponding beauty-input texel when resolutions differ.

### .bentNormalView : Node.<vec3> (constant)

TSL object that represents the bent normal in view space, used for anisotropic image-based lighting.

### .bitangentGeometry : Node.<vec3> (constant)

TSL object that represents the bitangent attribute of the current rendered object.

### .bitangentLocal : Node.<vec3> (constant)

TSL object that represents the vertex bitangent in local space of the current rendered object.

### .bitangentView : Node.<vec3> (constant)

TSL object that represents the bitangent in view space of the current rendered object. In the fragment stage, it is derived from the shading normal [normalView](TSL.html#normalView), so it follows normal or bump mapping.

### .bitangentViewFrame : Node.<vec3> (constant)

Bitangent vector in view space, computed dynamically from geometry and UV derivatives. Complements the tangentViewFrame for constructing the tangent space basis.

Reference: http://www.thetenthplanet.de/archives/1180

### .bitangentWorld : Node.<vec3> (constant)

TSL object that represents the bitangent in world space of the current rendered object. In the fragment stage, it is derived from the shading normal [normalWorld](TSL.html#normalWorld), so it follows normal or bump mapping.

### .cameraFar : UniformNode.<float> (constant)

TSL object that represents the `far` value of the camera used for the current render.

### .cameraIndex : UniformNode.<uint> (constant)

TSL object that represents the current `index` value of the camera if used ArrayCamera.

### .cameraNear : UniformNode.<float> (constant)

TSL object that represents the `near` value of the camera used for the current render.

### .cameraNormalMatrix : UniformNode.<mat3> (constant)

TSL object that represents the normal matrix of the camera used for the current render.

### .cameraPosition : UniformNode.<vec3> (constant)

TSL object that represents the position in world space of the camera used for the current render.

### .cameraProjectionMatrix : UniformNode.<mat4> (constant)

TSL object that represents the projection matrix of the camera used for the current render.

### .cameraProjectionMatrixInverse : UniformNode.<mat4> (constant)

TSL object that represents the inverse projection matrix of the camera used for the current render.

### .cameraViewMatrix : UniformNode.<mat4> (constant)

TSL object that represents the view matrix of the camera used for the current render.

### .cameraViewport : UniformNode.<vec4> (constant)

TSL object that represents the viewport of the camera used for the current render.

### .cameraWorldMatrix : UniformNode.<mat4> (constant)

TSL object that represents the world matrix of the camera used for the current render.

### .clearcoat : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Clearcoat`.

### .clearcoatNormalView : Node.<vec3> (constant)

TSL object that represents the clearcoat normal of the current rendered object in view space. In the fragment stage, the value includes the material's `clearcoatNormalMap` (or `clearcoatNormalNode`).

### .clearcoatRoughness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `ClearcoatRoughness`.

### .clipSpace : VaryingNode.<vec4> (constant)

TSL object that represents the clip space position of the current rendered object.

### .clipToAABB (constant)

Clips the history sample to the neighbourhood AABB by projecting it toward the box centre. Reference: https://github.com/playdeadgames/temporal

### .collectNeighborhood (constant)

Single 3×3 neighbourhood pass: the beauty buffer feeds the YCoCg and coverage variance-clipping box, the hit distance texture the SSR ray-length statistics.

Sampling is done on the beauty-texel grid (`beautyTexel + offset`), so the taps are distinct source texels even when the beauty buffer is lower resolution than the resolve pass (upscaling).

### .computeFrustumSize (constant)

World-space frustum height at `viewZ`. Algorithm originally from REBLUR (NRD). `tanHalfFovY` is `tan( verticalFov / 2 )`, hoisted by the caller since it is loop-invariant.

### .computeHitDistFactor (constant)

Maps world-space SSR ray length to `[0, 1]`. Environment rays (`worldRayLength == 0`) map to `1`. Algorithm originally from REBLUR (NRD).

### .dashSize : PropertyNode.<float> (constant)

TSL object that represents the shader variable `dashSize`.

### .deltaTime : UniformNode.<float> (constant)

Represents the delta time in seconds.

### .depth : ViewportDepthNode (constant)

TSL object that represents the depth value for the current fragment.

### .diffuseColor : PropertyNode.<vec4> (constant)

TSL object that represents the shader variable `DiffuseColor`.

### .diffuseColorDistance (constant)

Chromatic color-similarity distance between two linear base colors (albedo).

### .diffuseContribution : PropertyNode.<vec3> (constant)

TSL object that represents the shader variable `DiffuseContribution`.

### .diffuseRoughness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `DiffuseRoughness`.

### .dispersion : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Dispersion`.

### .drawIndex : IndexNode (constant)

TSL object that represents the index of a draw call.

### .emissive : PropertyNode.<vec3> (constant)

TSL object that represents the shader variable `EmissiveColor`.

### .faceDirection : Node.<float> (constant)

TSL object that represents the front facing status as a number instead of a bool. `1` means front facing, `-1` means back facing.

### .frameGroup : UniformGroupNode (constant)

TSL object that represents a shared uniform group node which is updated once per frame.

### .frameId : UniformNode.<uint> (constant)

Represents the current frame ID.

### .frontFacing : FrontFacingNode.<bool> (constant)

TSL object that represents whether a primitive is front or back facing

### .gapSize : PropertyNode.<float> (constant)

TSL object that represents the shader variable `gapSize`.

### .getSpecularDominantDirection (constant)

Specular dominant direction — smooth surfaces lean toward reflection, rough toward normal.

### .getTemporalVarianceFactor (constant)

Temporal accumulation variance factor in `[0, 1]`. Higher values mean more history confidence.

### .ggxReflectionSample (constant)

Importance-samples the GGX/VNDF specular lobe for one pixel and returns the reflected view-space ray direction.

### .globalId : ComputeBuiltinNode.<uvec3> (constant)

A non-linearized 3-dimensional representation of the current invocation's position within a 3D global grid.

### .highpModelNormalViewMatrix : Node.<mat3> (constant)

TSL object that represents the object's model normal view in `highp` precision which is achieved by computing the matrix in JS and not in the shader.

### .highpModelViewMatrix : Node.<mat4> (constant)

TSL object that represents the object's model view in `highp` precision which is achieved by computing the matrix in JS and not in the shader.

### .instanceIndex : IndexNode (constant)

TSL object that contextually represents specific index data depending on the shader stage.

Within the vertex and fragment stages, `instanceIndex` will represent the index of the current mesh instance being evaluated by the shader. In these stages, use `instanceIndex` to modify a mesh based on its instance or to select per-instance data.

```js
// instanceIndex will equal the current mesh's instance index between 0-499
const material = new THREE.MeshBasicNodeMaterial();
material.positionNode = vec3( instanceIndex.mod( 10 ), instanceIndex.div( 10 ), 0 );
const mesh = new THREE.InstancedMesh( geometry, material, 500 );
```

Within the compute stage, `instanceIndex` will represent the global index of a compute invocation within the 3-dimensional compute workgroup load. In this stage, use `instanceIndex` to modify or select data at a given index within a buffer, or derive values from the index itself.

```js
// instanceIndex will equal value between 0 - 255
const computeFn = Fn( () => {
	storageBuffer.element( instanceIndex ).assign( instanceIndex );
} )().compute( 256 )
```

### .invocationLocalIndex : IndexNode (constant)

TSL object that represents the index of a compute invocation within the scope of a workgroup.

```js
// Execute 12 compute threads with a workgroup size of 4.
const computeFn = Fn( () => {
	storageBufferOne.element( instanceIndex ).assign( invocationLocalIndex );
	storageBufferTwo.element( instanceIndex ).assign( workgroupId.x );
} )().compute( 12, [ 4 ] );
// instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
// Buffer One ( Invocation Local Index ) =     [ 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2, 3 ];
// Buffer Two ( Workgroup ID )           =     [ 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2 ];
```

### .invocationSubgroupIndex : IndexNode (constant)

TSL object that represents the index of a compute invocation within the scope of a subgroup.

```js
// Execute 12 compute threads with a workgroup size of 12. Example assumes a subgroup size of 3.
const computeFn = Fn( () => {
	storageBufferOne.element( instanceIndex ).assign( invocationSubgroupIndex );
	storageBufferTwo.element( instanceIndex ).assign( subgroupIndex );
} )().compute( 12, [ 12 ] );
// instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
// Buffer One ( Invocation Subgroup Index ) =  [ 0, 1, 2, 0, 1, 2, 0, 1, 2, 0, 1, 2 ];
// Buffer Two ( Subgroup Index )            =  [ 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3 ];
```

### .ior : PropertyNode.<float> (constant)

TSL object that represents the shader variable `IOR`.

### .iridescence : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Iridescence`.

### .iridescenceIOR : PropertyNode.<float> (constant)

TSL object that represents the shader variable `IridescenceIOR`.

### .iridescenceThickness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `IridescenceThickness`.

### .karisTemporalBlend (constant)

Inverse-luminance temporal blend with optional adaptive trust (Karis-style). Returns the weight of the raw input, so the coverage blends like the color.

### .lobeNormalFalloff (constant)

Loop-invariant part of the adaptive normal edge-stopping weight: the Gaussian falloff constant `2·EXP_WEIGHT_SCALE / lobeHalfAngle²`. `roughness`/`aggressivity`/`invNormalPhi` are constant across the kernel, so this is hoisted out of the tap loop and evaluated once per pixel. Lobe half-angle from REBLUR (NRD).

### .lobeNormalWeight (constant)

Adaptive lobe normal edge-stopping weight

Evaluated entirely in cosine space: with `angle² ≈ 2(1 − cosθ)`, the original `exp( −SCALE·angle/halfAngle )` becomes a Gaussian `exp( falloff·(cosθ − 1) )`, so a single `exp` replaces the per-tap `acos`. Matches the original at the half-angle for narrow lobes and is slightly more permissive for wide (diffuse) ones.

### .localId : ComputeBuiltinNode.<uvec3> (constant)

A non-linearized 3-dimensional representation of the current invocation's position within a 3D workgroup grid.

### .lodTransition : Node.<float> (constant)

TSL object that represents the opacity of the level of detail drawn by the current object, from `0` to `1`: the levels of a [LOD](LOD.html) with [LOD#transition](LOD.html#transition) crossfade over their hysteresis band. `1` for objects outside of LODs and levels drawn alone. The opacities of the two levels in a transition add up to `1`.

```js
material.opacityNode = lodTransition;
```

### .lodTransitionState : UniformNode.<float> (constant)

TSL object that represents the crossfade state of the level of the nearest [LOD](LOD.html) above the object: the progress of the transition when the level fades in, the progress minus one when it fades out ( the current level ) and `1` when it is drawn alone. Drawing pipelines which select the levels on the GPU override it per instance.

### .mapAo (constant)

Maps an AO factor for edge-stopping comparisons.

### .matcapUV : Node.<vec2> (constant)

TSL object that represents the matcap uv coordinates.

Can be used to compute texture coordinates for projecting a matcap onto a mesh. Used by [MeshMatcapNodeMaterial](MeshMatcapNodeMaterial.html).

### .materialAO : Node.<float> (constant)

TSL object that represents the ambient occlusion map of the current material. The value is composed via ( `aoMap.r` - 1 ) \* `aoMapIntensity` + 1.

### .materialAlphaTest : Node.<float> (constant)

TSL object that represents alpha test of the current material.

### .materialAnisotropy : Node.<vec2> (constant)

TSL object that represents the anisotropy of the current material.

### .materialAnisotropyVector : Node.<vec2> (constant)

TSL object that represents the anisotropy vector of the current material.

### .materialAttenuationColor : Node.<vec3> (constant)

TSL object that represents the attenuation color of the current material.

### .materialAttenuationDistance : Node.<float> (constant)

TSL object that represents the attenuation distance of the current material.

### .materialClearcoat : Node.<float> (constant)

TSL object that represents the clearcoat of the current material. The value is composed via `clearcoat` \* `clearcoatMap.r`

### .materialClearcoatNormal : Node.<vec3> (constant)

TSL object that represents the clearcoat normal of the current material. The value will be either the normal perturbed by `clearcoatNormalMap` (scaled by `clearcoatNormalScale`) or `normalView`.

### .materialClearcoatRoughness : Node.<float> (constant)

TSL object that represents the clearcoat roughness of the current material. The value is composed via `clearcoatRoughness` \* `clearcoatRoughnessMap.g`.

### .materialColor : Node.<vec3> (constant)

TSL object that represents the diffuse color of the current material. The value is composed via `color` \* `map`.

### .materialDiffuseRoughness : Node.<float> (constant)

TSL object that represents the diffuse roughness of the current material. The value is composed via `diffuseRoughness` \* `diffuseRoughnessMap.r`.

### .materialDispersion : Node.<float> (constant)

TSL object that represents the dispersion of the current material.

### .materialEmissive : Node.<vec3> (constant)

TSL object that represents the emissive color of the current material. The value is composed via `emissive` \* `emissiveIntensity` \* `emissiveMap`.

### .materialEnvIntensity : Node.<float> (constant)

TSL object that represents the intensity of environment maps of PBR materials. When `material.envMap` is set, the value is `material.envMapIntensity` otherwise `scene.environmentIntensity`.

### .materialEnvRotation : Node.<mat4> (constant)

TSL object that represents the rotation of environment maps. When `material.envMap` is set, the value is `material.envMapRotation`. `scene.environmentRotation` controls the rotation of `scene.environment` or `scene.environmentNode` instead.

### .materialIOR : Node.<float> (constant)

TSL object that represents the IOR of the current material.

### .materialIridescence : Node.<float> (constant)

TSL object that represents the iridescence of the current material.

### .materialIridescenceIOR : Node.<float> (constant)

TSL object that represents the iridescence IOR of the current material.

### .materialIridescenceThickness : Node.<float> (constant)

TSL object that represents the iridescence thickness of the current material.

### .materialLightMap : Node.<vec3> (constant)

TSL object that represents the light map of the current material. The value is composed via `lightMapIntensity` \* `lightMap.rgb`.

### .materialLineDashOffset : Node.<float> (constant)

TSL object that represents the dash offset of the current line material.

### .materialLineDashSize : Node.<float> (constant)

TSL object that represents the dash size of the current dashed line material.

### .materialLineGapSize : Node.<float> (constant)

TSL object that represents the gap size of the current dashed line material.

### .materialLineScale : Node.<float> (constant)

TSL object that represents the scale of the current dashed line material.

### .materialLineWidth : Node.<float> (constant)

TSL object that represents the line width of the current line material.

### .materialMetalness : Node.<float> (constant)

TSL object that represents the metalness of the current material. The value is composed via `metalness` \* `metalnessMap.b`.

### .materialNormal : Node.<vec3> (constant)

TSL object that represents the normal of the current material in view space. The value will be either the normal perturbed by `normalMap` (scaled by `normalScale`), the normal perturbed by `bumpMap` (scaled by `bumpScale`) or `normalView`.

### .materialOpacity : Node.<float> (constant)

TSL object that represents the opacity of the current material. The value is composed via `opacity` \* `alphaMap`.

### .materialPointSize : Node.<float> (constant)

TSL object that represents the point size of the current points material.

### .materialReflectivity : Node.<float> (constant)

TSL object that represents the reflectivity of the current material.

### .materialRefractionRatio : UniformNode.<float> (constant)

TSL object that represents the refraction ratio of the material used for rendering the current object.

### .materialRetroreflectivity : Node.<float> (constant)

TSL object that represents the retroreflective strength of the current material.

### .materialRotation : Node.<float> (constant)

TSL object that represents the rotation of the current sprite material.

### .materialRoughness : Node.<float> (constant)

TSL object that represents the roughness of the current material. The value is composed via `roughness` \* `roughnessMap.g`.

### .materialSheen : Node.<vec3> (constant)

TSL object that represents the sheen color of the current material. The value is composed via `sheen` \* `sheenColor` \* `sheenColorMap`.

### .materialSheenRoughness : Node.<float> (constant)

TSL object that represents the sheen roughness of the current material. The value is composed via `sheenRoughness` \* `sheenRoughnessMap.a`.

### .materialShininess : Node.<float> (constant)

TSL object that represents the shininess of the current material.

### .materialSpecular : Node.<vec3> (constant)

TSL object that represents the specular of the current material.

### .materialSpecularColor : Node.<vec3> (constant)

TSL object that represents the specular color of the current material. The value is composed via `specularColor` \* `specularColorMap.rgb`.

### .materialSpecularIntensity : Node.<float> (constant)

TSL object that represents the specular intensity of the current material. The value is composed via `specularIntensity` \* `specularIntensityMap.a`.

### .materialSpecularStrength : Node.<float> (constant)

TSL object that represents the specular strength of the current material. The value is composed via `specularMap.r`.

### .materialThickness : Node.<float> (constant)

TSL object that represents the thickness of the current material. The value is composed via `thickness` \* `thicknessMap.g`.

### .materialTransmission : Node.<float> (constant)

TSL object that represents the transmission of the current material. The value is composed via `transmission` \* `transmissionMap.r`.

### .mediumpModelViewMatrix : Node.<mat4> (constant)

TSL object that represents the object's model view in `mediump` precision.

### .metalness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Metalness`.

### .modelDirection : ModelNode.<vec3> (constant)

TSL object that represents the object's direction in world space.

### .modelNormalMatrix : UniformNode.<mat3> (constant)

TSL object that represents the normal matrix of the object's world matrix. It transforms normals from local to world space. Unlike [Object3D#normalMatrix](Object3D.html#normalMatrix), it does not include the camera's view matrix.

### .modelPosition : ModelNode.<vec3> (constant)

TSL object that represents the object's position in world space.

### .modelRadius : ModelNode.<float> (constant)

TSL object that represents the object's radius.

### .modelScale : ModelNode.<vec3> (constant)

TSL object that represents the object's scale in world space.

### .modelViewMatrix : Node.<mat4> (constant)

TSL object that represents the object's model view matrix.

### .modelViewPosition : ModelNode.<vec3> (constant)

TSL object that represents the object's position in view/camera space.

### .modelViewProjection : VaryingNode.<vec4> (constant)

TSL object that represents the position in clip space after the model-view-projection transform of the current rendered object.

### .modelWorldMatrix : ModelNode.<mat4> (constant)

TSL object that represents the object's world matrix.

### .modelWorldMatrixInverse : UniformNode.<mat4> (constant)

TSL object that represents the object's inverse world matrix.

### .normalFlat : Node.<vec3> (constant)

TSL object that represents the flat vertex normal of the current rendered object in view space.

### .normalGeometry : Node.<vec3> (constant)

TSL object that represents the normal attribute of the current rendered object in local space.

### .normalLocal : Node.<vec3> (constant)

TSL object that represents the vertex normal of the current rendered object in local space.

### .normalView : Node.<vec3> (constant)

TSL object that represents the shading normal of the current rendered object in view space. In the fragment stage, the value is the material's `normalNode` if set, otherwise the normal with the material's normal or bump mapping applied, flipped on back faces (`MeshBasicNodeMaterial` always uses the vertex normal). Use [normalViewGeometry](TSL.html#normalViewGeometry) for the unperturbed vertex normal.

### .normalViewGeometry : Node.<vec3> (constant)

TSL object that represents the vertex normal of the current rendered object in view space.

### .normalWorld : Node.<vec3> (constant)

TSL object that represents the shading normal of the current rendered object in world space. It is derived from [normalView](TSL.html#normalView), so it includes normal or bump mapping. Use [normalWorldGeometry](TSL.html#normalWorldGeometry) for the unperturbed vertex normal.

### .normalWorldGeometry : Node.<vec3> (constant)

TSL object that represents the vertex normal of the current rendered object in world space.

### .numWorkgroups : ComputeBuiltinNode.<uvec3> (constant)

Represents the number of workgroups dispatched by the compute shader.

```js
// Run 512 invocations/threads with a workgroup size of 128.
const computeFn = Fn(() => {
    // numWorkgroups.x = 4
    storageBuffer.element(0).assign(numWorkgroups.x)
})().compute(512, [128]);
// Run 512 invocations/threads with the default workgroup size of 64.
const computeFn = Fn(() => {
    // numWorkgroups.x = 8
    storageBuffer.element(0).assign(numWorkgroups.x)
})().compute(512);
```

### .objectGroup : UniformGroupNode (constant)

TSL object that represents a uniform group node which is updated once per object.

### .output : PropertyNode.<vec4> (constant)

TSL object that represents the shader variable `Output`.

### .parallaxDirection : Node.<vec3> (constant)

TSL object that represents the parallax direction, which is the surface-to-camera direction in tangent space.

### .planeDistance (constant)

View-space plane distance between two surface points (edge-stopping geometry term).

### .pointUV : PointUVNode (constant)

TSL object that represents the uv coordinates of points.

### .pointWidth : PropertyNode.<float> (constant)

TSL object that represents the shader variable `pointWidth`.

### .positionGeometry : AttributeNode.<vec3> (constant)

TSL object that represents the position attribute of the current rendered object.

### .positionLocal : AttributeNode.<vec3> (constant)

TSL object that represents the transformed vertex position in local space of the current rendered object.

The term "transformed" indicates that an object or material's properties, such as skinning, batch, instancing, or displacement mapping, will change the vertex position of the node when present. To use the pre-transformed local space position of the object, use [positionGeometry](TSL.html#positionGeometry).

### .positionPrevious : AttributeNode.<vec3> (constant)

TSL object that represents the previous vertex position in local space of the current rendered object. Used in context of [VelocityNode](VelocityNode.html) for rendering motion vectors.

### .positionView : VaryingNode.<vec3> (constant)

TSL object that represents the vertex position in view space of the current rendered object.

### .positionViewDirection : VaryingNode.<vec3> (constant)

TSL object that represents the normalized direction from the fragment toward the camera in view space. For orthographic cameras, the value is `( 0, 0, 1 )`.

### .positionWorld : VaryingNode.<vec3> (constant)

TSL object that represents the vertex position in world space of the current rendered object.

### .positionWorldDirection : Node.<vec3> (constant)

TSL object that represents the normalized direction from the origin of the current rendered object to the vertex in world space. The rotation and scale of the world matrix are applied, the translation is ignored.

### .projectWorldToUV (constant)

Projects a world-space position into previous-frame UV coordinates.

### .recurrentDenoise (constant)

### .reflectVector : Node.<vec3> (constant)

Used for sampling cube maps when using cube reflection mapping.

### .reflectView : Node.<vec3> (constant)

The reflect vector in view space.

### .refractVector : Node.<vec3> (constant)

Used for sampling cube maps when using cube refraction mapping.

### .refractView : Node.<vec3> (constant)

The refract vector in view space.

### .renderGroup : UniformGroupNode (constant)

TSL object that represents a shared uniform group node which is updated once per render.

### .reprojectHitPoint (constant)

Parallax-corrected hit-point reprojection into previous-frame UVs.

### .reprojectionStretchConfidence (constant)

Reprojection-stretch confidence — detects history magnification (surface stretching).

Differentiates the per-pixel history UV with hardware screen-space derivatives to form the reprojection Jacobian `J = ∂(historyPixel)/∂(screenPixel)`, then returns its **minimum singular value**, clamped to `[0,1]`.

`σ_min < 1` means the most-stretched axis magnifies history — a few history pixels are smeared over many current pixels (e.g. a surface seen at grazing in the previous frame, face-on now), so history is undersampled and its confidence should be reduced. `σ_min ≥ 1` (history minified) is safe and clamps to 1. Using the minimum singular value rather than the Jacobian determinant catches anisotropic 1-D stretch that an area-only measure would smear out.

Works for any reprojection (surface-velocity or parallax hit-point) since it differentiates the final history UV, so the same factor applies to both the diffuse and specular paths.

### .retroreflectivity : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Retroreflectivity`.

### .roughness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Roughness`.

### .screenCoordinate : Node.<vec2> (constant)

TSL object that represents the current `x`/`y` pixel position on the screen in physical pixel units. The coordinates are window-relative according to WebGPU standards.

### .screenDPR : UniformNode.<float> (constant)

TSL object that represents the current DPR.

### .screenSize : UniformNode.<vec2> (constant)

TSL object that represents the screen resolution in physical pixel units.

### .screenUV : Node.<vec2> (constant)

TSL object that represents normalized screen coordinates, unitless in `[0, 1]`.

### .shadowPositionWorld : Node.<vec3> (constant)

TSL object that represents the world space position used to look up the shadow map when receiving shadows. Defaults to `positionWorld`. It is replaced by `material.receivedShadowPositionNode` if set, or by the ray sample position when rendering volumetric lighting.

### .sheen : PropertyNode.<vec3> (constant)

TSL object that represents the shader variable `Sheen`.

### .sheenRoughness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `SheenRoughness`.

### .shininess : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Shininess`.

### .specularColor : PropertyNode.<color> (constant)

TSL object that represents the shader variable `SpecularColor`.

### .specularColorBlended : PropertyNode.<color> (constant)

TSL object that represents the shader variable `SpecularColorBlended`.

### .specularF90 : PropertyNode.<float> (constant)

TSL object that represents the shader variable `SpecularF90`.

### .specularLobeTanHalfAngle (constant)

GGX inverse-CDF: half-angle tangent enclosing `percent` of the specular lobe volume. `roughness` is perceptual (alpha = roughness²).

### .subgroupIndex : IndexNode (constant)

TSL object that represents the index of the subgroup the current compute invocation belongs to. Subgroup indices are local to the workgroups to which they belong.

```js
// Execute 12 compute threads with a workgroup size of 9. Example assumes a subgroup size of 3.
const computeFn = Fn( () => {
	storageBufferOne.element( instanceIndex ).assign( subgroupIndex );
	storageBufferTwo.element( instanceIndex ).assign( workgroupId.x );
} )().compute( 12, [ 9 ] );
// instanceIndex =  [ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11 ];
// Buffer One ( Subgroup Index ) =  [ 0, 0, 0, 1, 1, 1, 2, 2, 2, 0, 0, 0 ];
// Buffer Two ( Workgroup ID )   =  [ 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1 ];
```

### .subgroupSize : ComputeBuiltinNode.<uint> (constant)

A device dependent variable that exposes the size of the current invocation's subgroup.

### .tangentGeometry : Node.<vec4> (constant)

TSL object that represents the tangent attribute of the current rendered object.

### .tangentLocal : Node.<vec3> (constant)

TSL object that represents the vertex tangent in local space of the current rendered object.

### .tangentView : Node.<vec3> (constant)

TSL object that represents the vertex tangent in view space of the current rendered object.

### .tangentViewFrame : Node.<vec3> (constant)

Tangent vector in view space, computed dynamically from geometry and UV derivatives. Useful for normal mapping without precomputed tangents.

Reference: http://www.thetenthplanet.de/archives/1180

### .tangentWorld : Node.<vec3> (constant)

TSL object that represents the vertex tangent in world space of the current rendered object.

### .thickness : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Thickness`.

### .time : UniformNode.<float> (constant)

Represents the elapsed time in seconds.

### .toneMappingExposure : RendererReferenceNode.<float> (constant)

TSL object that represents the global tone mapping exposure of the renderer.

### .transmission : PropertyNode.<float> (constant)

TSL object that represents the shader variable `Transmission`.

### .velocity : VelocityNode (constant)

TSL object that represents the velocity of a render pass. The value is the difference between the current and previous position in NDC space (`xy`, Y up), not a uv offset.

### .velocityViewZ : Node.<float> (constant)

TSL object that represents the change of the view-space depth since the previous frame. It depends on the uniforms of [velocity](TSL.html#velocity), so it must be used together with it in the same material.

### .vertexIndex : IndexNode (constant)

TSL object that represents the index of a vertex within a mesh.

### .viewport : UniformNode.<vec4> (constant)

TSL object that represents the viewport rectangle as `x`, `y`, `width` and `height` in physical pixel units.

### .viewportCoordinate : Node.<vec2> (constant)

TSL object that represents the current `x`/`y` pixel position on the viewport in physical pixel units.

### .viewportLinearDepth : ViewportDepthNode (constant)

TSL object that represents the linear (orthographic) depth stored in the viewport depth texture at the current fragment's screen position, i.e. the depth of the geometry behind the fragment. Use `linearDepth()` for the depth of the current fragment itself.

### .viewportSize : Node.<vec2> (constant)

TSL object that represents the viewport resolution in physical pixel units.

### .viewportUV : Node.<vec2> (constant)

TSL object that represents normalized viewport coordinates, unitless in `[0, 1]`.

### .vogelDisk (constant)

Golden-angle Vogel disk offset.

### .workgroupId : ComputeBuiltinNode.<uvec3> (constant)

Represents the 3-dimensional index of the workgroup the current compute invocation belongs to.

```js
// Execute 12 compute threads with a workgroup size of 3.
const computeFn = Fn( () => {
	If( workgroupId.x.mod( 2 ).equal( 0 ), () => {
		storageBuffer.element( instanceIndex ).assign( instanceIndex );
	} ).Else( () => {
		storageBuffer.element( instanceIndex ).assign( 0 );
	} );
} )().compute( 12, [ 3 ] );
// workgroupId.x =  [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3];
// Buffer Output =  [0, 1, 2, 0, 0, 0, 6, 7, 8, 0, 0, 0];
```

### .workingLuminanceCoefficients : VarNode.<vec3> (constant)

TSL object that represents the luminance coefficients of the current working color space. It is evaluated once per build, so it can also be used as the default value of a parameter of a function with layout.

## Methods

### .Break() : ExpressionNode

TSL function for inserting a `break` expression into the shader.

### .Const( node : Node, name : string ) : VarNode

TSL function for creating a const node.

**node**

The node for which a constant should be created.

**name**

The name of the constant in the shader.

Default is `null`.

### .Continue() : ExpressionNode

TSL function for inserting a `continue` expression into the shader.

### .Discard( conditional : ConditionalNode ) : Node

Represents a `discard` shader operation in TSL.

**conditional**

An optional conditional node. It allows to decide whether the discard should be executed or not.

**Returns:** The `discard` expression.

### .If( …params : any ) : StackNode

Represent a conditional node using if/else statements.

```js
If( condition, function )
	.ElseIf( condition, function )
	.Else( function )
```

**params**

The parameters for the conditional node.

**Returns:** The conditional node.

### .Loop( …params : LoopNode~Params | loopBodyCallback ) : LoopNode

TSL function for creating a loop node.

**params**

Any number of loop parameters followed by the loop body.

### .Return() : ExpressionNode

Represents a `return` shader operation in TSL.

**Returns:** The `return` expression.

### .Switch( …params : any ) : StackNode

Represent a conditional node using switch/case statements.

```js
Switch( value )
	.Case( 1, function )
	.Case( 2, 3, 4, function )
	.Default( function )
```

**params**

The parameters for the conditional node.

**Returns:** The conditional node.

### .Var( node : Node, name : string, addressSpace : 'private' ) : VarNode

TSL function for creating a var node.

**node**

The node for which a variable should be created.

**name**

The name of the variable in the shader.

Default is `null`.

**addressSpace**

The address space of the variable. A `'private'` variable is declared in module scope.

Default is `null`.

### .abs( x : Node | number ) : Node

Returns the absolute value of the parameter.

**x**

The parameter.

### .acesFilmicToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

ACESFilmic tone mapping.

Reference: [https://github.com/selfshadow/ltc\_code/blob/master/webgl/shaders/ltc/ltc\_blit.fs](https://github.com/selfshadow/ltc_code/blob/master/webgl/shaders/ltc/ltc_blit.fs)

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .acos( x : Node | number ) : Node

Returns the arccosine of the parameter.

**x**

The parameter.

### .acosh( x : Node | number ) : Node

Returns the inverse hyperbolic cosine of the parameter.

**x**

The parameter.

### .add( a : Node, b : Node, …params : Node ) : OperatorNode

Returns the addition of two or more value.

**a**

The first input.

**b**

The second input.

**params**

Additional input parameters.

### .afterImage( node : Node.<vec4>, damp : Node.<float> | number ) : AfterImageNode

TSL function for creating an after image node for post processing.

**node**

The node that represents the input of the effect.

**damp**

The damping intensity. A higher value means a stronger after image effect.

Default is `0.96`.

### .agxToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

AgX tone mapping.

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .all( x : Node | number ) : Node.<bool>

Returns `true` if all components of `x` are `true`.

**x**

The parameter.

### .anaglyphPass( scene : Scene, camera : Camera ) : AnaglyphPassNode

TSL function for creating an anaglyph pass node.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

### .and( …nodes : Node ) : OperatorNode

Performs a logical AND operation on multiple nodes.

**nodes**

The input nodes to be combined using AND.

### .any( x : Node | number ) : Node.<bool>

Returns `true` if any components of `x` are `true`.

**x**

The parameter.

### .ao( depthNode : Node.<float>, normalNode : Node.<vec3>, camera : Camera ) : GTAONode

TSL function for creating a Ground Truth Ambient Occlusion (GTAO) effect.

**depthNode**

A node that represents the scene's depth.

**normalNode**

A node that represents the scene's normals.

**camera**

The camera the scene is rendered with.

### .array( nodeTypeOrValues : string | Array.<Node>, count : number ) : ArrayNode

TSL function for creating an array node.

**nodeTypeOrValues**

A string representing the element type (e.g., 'vec3') or an array containing the default values (e.g., \[ vec3() \]).

**count**

Size of the array.

### .asin( x : Node | number ) : Node

Returns the arcsine of the parameter.

**x**

The parameter.

### .asinh( x : Node | number ) : Node

Returns the inverse hyperbolic sine of the parameter.

**x**

The parameter.

### .assign( targetNode : Node, sourceNode : Node ) : AssignNode

TSL function for creating an assign node.

**targetNode**

The target node.

**sourceNode**

The source type.

### .atan( y : Node | number, x : Node | number ) : Node

Returns the arc-tangent of the parameter. If two parameters are provided, the result is `atan2( y, x )`.

**y**

The y parameter.

**x**

The x parameter.

### .atanh( x : Node | number ) : Node

Returns the inverse hyperbolic tangent of the parameter.

**x**

The parameter.

### .atomicAdd( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Increments the value stored in the atomic variable and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicAnd( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores, in an atomic variable, the bitwise AND of its value with a parameter and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicExchange( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores a value in the atomic variable and returns the original value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicFunc( method : string, pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

TSL function for appending an atomic function call into the programmatic flow of a compute shader.

**method**

The signature of the atomic function to construct.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicLoad( pointerNode : Node ) : AtomicFunctionNode

Loads the value stored in the atomic variable.

**pointerNode**

An atomic variable or element of an atomic buffer.

### .atomicMax( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores, in an atomic variable, the maximum between its current value and a parameter and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicMin( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores, in an atomic variable, the minimum between its current value and a parameter and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicNode( method : string, pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

TSL function for creating an atomic function node.

**method**

The signature of the atomic function to construct.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicOr( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores, in an atomic variable, the bitwise OR of its value with a parameter and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicStore( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores a value in the atomic variable.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicSub( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Decrements the value stored in the atomic variable and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .atomicXor( pointerNode : Node, valueNode : Node.<(uint|int)> ) : AtomicFunctionNode

Stores, in an atomic variable, the bitwise XOR of its value with a parameter and returns the value stored in the atomic variable before the operation.

**pointerNode**

An atomic variable or element of an atomic buffer.

**valueNode**

The value that mutates the atomic variable.

### .attribute( name : string, nodeType : string ) : AttributeNode

TSL function for creating an attribute node.

**name**

The name of the attribute.

**nodeType**

The node type.

Default is `null`.

### .attributeArray( count : number | TypedArray, type : string | Struct ) : StorageBufferNode

TSL function for creating a storage buffer node with a configured `StorageBufferAttribute`.

**count**

The data count. It is also valid to pass a typed array as an argument.

**type**

The data type.

Default is `'float'`.

### .barrelMask( coord : Node.<vec2> ) : Node.<float>

Checks if UV coordinates are inside the valid 0-1 range. Useful for masking areas inside the distorted screen.

**coord**

The UV coordinates to check.

**Returns:** 1.0 if inside bounds, 0.0 if outside.

### .barrelUV( curvature : Node.<float>, coord : Node.<vec2> ) : Node.<vec2>

Creates barrel-distorted UV coordinates. The center of the screen appears to bulge outward (convex distortion).

**curvature**

The amount of curvature (0 = flat, 0.5 = very curved).

Default is `0.1`.

**coord**

The input UV coordinates.

Default is `uv()`.

**Returns:** The distorted UV coordinates.

### .barrier( scope : string ) : BarrierNode

TSL function for creating a barrier node.

**scope**

The scope defines the behavior of the node..

### .batch( batchMesh : BatchedMesh )

TSL function representing the vertex shader batching setup. Applies the batch transformation matrix to positionLocal, normalLocal, and tangentLocal. Also assigns the batch color if a color texture is present.

**batchMesh**

The batched mesh.

### .bilateralBlur( node : Node.<vec4>, directionNode : Node.<(vec2|float)>, sigma : number, sigmaColor : number ) : BilateralBlurNode

TSL function for creating a bilateral blur node for post processing.

Bilateral blur smooths an image while preserving sharp edges by considering both spatial distance and color/intensity differences between pixels.

**node**

The node that represents the input of the effect.

**directionNode**

Defines the direction and radius of the blur.

**sigma**

Controls the spatial kernel of the blur filter. Higher values mean a wider blur radius.

**sigmaColor**

Controls the intensity kernel. Higher values allow more color difference to be blurred together.

### .billboarding( config : Object ) : Node.<vec4>

This can be used to achieve a billboarding behavior for flat meshes. That means they are oriented always towards the camera.

```js
material.vertexNode = billboarding();
```

**config**

The configuration object.

**position**

Can be used to define the billboard center position directly. When null, the center is derived automatically from `positionWorld`.

Default is `null`.

**horizontal**

Whether to follow the camera rotation horizontally or not.

Default is `true`.

**vertical**

Whether to follow the camera rotation vertically or not.

Default is `false`.

**horizontalRotation**

Whether to rotate around the Y axis to face the camera.

Default is `false`.

**Returns:** The updated vertex position in clip space.

### .bitAnd( a : Node, b : Node ) : OperatorNode

Performs bitwise AND on two nodes.

**a**

The first input.

**b**

The second input.

### .bitNot( a : Node ) : OperatorNode

Performs bitwise NOT on a node.

**a**

The input value.

### .bitOr( a : Node, b : Node ) : OperatorNode

Performs bitwise OR on two nodes.

**a**

The first input.

**b**

The second input.

### .bitXor( a : Node, b : Node ) : OperatorNode

Performs bitwise XOR on two nodes.

**a**

The first input.

**b**

The second input.

### .bitcast( x : Node | number, y : string ) : Node

Reinterpret the bit representation of a value in one type as a value in another type.

**x**

The parameter.

**y**

The new type.

### .bleach( color : Node.<vec4>, opacity : Node.<float> ) : Node.<vec4>

Applies a bleach bypass effect to the given color node.

**color**

The color node to apply the sepia for.

**opacity**

Influences how strong the effect is blended with the original color.

Default is `1`.

**Returns:** The updated color node.

### .blendBurn( base : Node.<vec3>, blend : Node.<vec3> ) : Node.<vec3>

Represents a "Color Burn" blend mode.

It's designed to darken the base layer's colors based on the color of the blend layer. It significantly increases the contrast of the base layer, making the colors more vibrant and saturated. The darker the color in the blend layer, the stronger the darkening and contrast effect on the base layer.

**base**

The base color.

**blend**

The blend color. A white (#ffffff) blend color does not alter the base color.

**Returns:** The result.

### .blendColor( base : Node.<vec4>, blend : Node.<vec4> ) : Node.<vec4>

This function blends two color based on their alpha values by replicating the behavior of `THREE.NormalBlending`. It assumes both input colors have non-premultiplied alpha.

**base**

The base color.

**blend**

The blend color

**Returns:** The result.

### .blendDodge( base : Node.<vec3>, blend : Node.<vec3> ) : Node.<vec3>

Represents a "Color Dodge" blend mode.

It's designed to lighten the base layer's colors based on the color of the blend layer. It significantly increases the brightness of the base layer, making the colors lighter and more vibrant. The brighter the color in the blend layer, the stronger the lightening and contrast effect on the base layer.

**base**

The base color.

**blend**

The blend color. A black (#000000) blend color does not alter the base color.

**Returns:** The result.

### .blendOverlay( base : Node.<vec3>, blend : Node.<vec3> ) : Node.<vec3>

Represents a "Overlay" blend mode.

It's designed to increase the contrast of the base layer based on the color of the blend layer. It amplifies the existing colors and contrast in the base layer, making lighter areas lighter and darker areas darker. The color of the blend layer significantly influences the resulting contrast and color shift in the base layer.

**base**

The base color.

**blend**

The blend color

**Returns:** The result.

### .blendScreen( base : Node.<vec3>, blend : Node.<vec3> ) : Node.<vec3>

Represents a "Screen" blend mode.

Similar to `blendDodge()`, this mode also lightens the base layer's colors based on the color of the blend layer. The "Screen" blend mode is better for general brightening whereas the "Dodge" results in more subtle and nuanced effects.

**base**

The base color.

**blend**

The blend color. A black (#000000) blend color does not alter the base color.

**Returns:** The result.

### .bloom( node : Node.<vec4>, strength : number, radius : number, threshold : number ) : BloomNode

TSL function for creating a bloom effect.

**node**

The node that represents the input of the effect.

**strength**

The strength of the bloom.

Default is `1`.

**radius**

The radius of the bloom.

Default is `0`.

**threshold**

The luminance threshold limits which bright areas contribute to the bloom effect.

Default is `0`.

### .boxBlur( textureNode : Node.<vec4>, options : Object ) : Node.<vec4>

Applies a box blur effect to the given texture node.

Compared to Gaussian blur, box blur produces a more blocky result but with better performance when correctly configured. It is intended for mobile devices or performance restricted use cases where Gaussian is too heavy.

The (kernel) `size` parameter should be small (1, 2 or 3) since it determines the number of samples based on (size \* 2 + 1)^2. This implementation uses a single pass approach so the kernel is not applied as a separable filter. That means larger kernels won't perform well. Use Gaussian instead if you need a more high-quality blur.

To produce wider blurs, increase the `separation` parameter instead which has no influence on the performance.

Reference: [https://github.com/lettier/3d-game-shaders-for-beginners/blob/master/demonstration/shaders/fragment/box-blur.frag](https://github.com/lettier/3d-game-shaders-for-beginners/blob/master/demonstration/shaders/fragment/box-blur.frag).

**textureNode**

The texture node that should be blurred.

**options**

Additional options for the hash blur effect.

Default is `{}`.

**size**

Controls the blur's kernel. For performant results, the range should within \[1, 3\].

Default is `int(1)`.

**separation**

Spreads out the blur without having to sample additional fragments. Ranges from \[1, Infinity\].

Default is `int(1)`.

**premultipliedAlpha**

Whether to use premultiplied alpha for the blur effect.

Default is `false`.

**Returns:** The blurred texture node.

### .buffer( value : Array.<number>, type : string, count : number ) : BufferNode

TSL function for creating a buffer node.

**value**

Array-like buffer data.

**type**

The data type of a buffer element.

**count**

The count of buffer elements.

### .bufferAttribute( array : BufferAttribute | InterleavedBuffer | TypedArray, type : string, stride : number, offset : number ) : BufferAttributeNode | Node

TSL function for creating a buffer attribute node.

**array**

The attribute data.

**type**

The buffer type (e.g. `'vec3'`).

Default is `null`.

**stride**

The buffer stride.

Default is `0`.

**offset**

The buffer offset.

Default is `0`.

### .builtin( name : string ) : BuiltinNode

TSL function for creating a builtin node.

**name**

The name of the built-in shader variable.

### .builtinAOContext( aoNode : Node, node : Node ) : ContextNode

TSL function for defining a built-in ambient occlusion context for a given node.

**aoNode**

The ambient occlusion value node to apply.

**node**

The node whose context should be modified.

Default is `null`.

### .builtinIndirectDiffuseContext( diffuseNode : Node.<vec4>, node : Node ) : ContextNode

TSL function for defining a built-in indirect diffuse context for a given node. The node holds irradiance in RGB and coverage in alpha, e.g. global illumination. The materials add the irradiance as is, without applying occlusion, and scale their own occluded irradiance by one minus the coverage. The context skips materials with `transparent` enabled.

**diffuseNode**

The indirect diffuse irradiance and coverage node to apply.

**node**

The node whose context should be modified.

Default is `null`.

### .builtinIndirectSpecularContext( specularNode : Node.<vec4>, node : Node ) : ContextNode

TSL function for defining a built-in indirect specular context for a given node. The node holds radiance in RGB and coverage in alpha, e.g. screen space reflections. The materials add the radiance as is and scale their own radiance by one minus the coverage, then shade the sum with their BRDF. The context skips materials with `transparent` enabled.

**specularNode**

The indirect specular radiance and coverage node to apply.

**node**

The node whose context should be modified.

Default is `null`.

### .builtinShadowContext( shadowNode : ShadowNode, light : Light, node : Node ) : ContextNode

TSL function for defining a built-in shadow context for a given node.

**shadowNode**

The shadow node representing the light's shadow.

**light**

The light associated with the shadow.

**node**

The node whose context should be modified.

Default is `null`.

### .bumpMap( textureNode : Node.<float>, scaleNode : Node.<float>, normalNode : Node.<vec3> ) : BumpMapNode

TSL function for creating a bump map node.

**textureNode**

Represents the bump map data.

**scaleNode**

Controls the intensity of the bump effect.

Default is `null`.

**normalNode**

The view-space normal to perturb.

Default is `normalView`.

### .bypass( outputNode : Node, callNode : Node ) : BypassNode

TSL function for creating a bypass node.

**outputNode**

The output node.

**callNode**

The call node.

### .cache( node : Node, parent : boolean ) : IsolateNode

TSL function for creating a cache node.

**node**

The node that should be cached.

**parent**

Whether this node refers to a shared parent cache or not.

Default is `true`.

**Deprecated:** Yes

### .cbrt( a : Node | number ) : Node

Returns the cube root of a number.

**a**

The first parameter.

### .cdl( color : Node.<vec4>, slope : Node.<vec3>, offset : Node.<vec3>, power : Node.<vec3>, saturation : Node.<float>, luminanceCoefficients : Node.<vec3> ) : Node.<vec4>

Color Decision List (CDL) v1.2

Compact representation of color grading information, defined by slope, offset, power, and saturation. The CDL should be typically be given input in a log space (such as LogC, ACEScc, or AgX Log), and will return output in the same space. Output may require clamping >=0.

**color**

Input (-Infinity < input < +Infinity)

**slope**

Slope (0 ≤ slope < +Infinity)

**offset**

Offset (-Infinity < offset < +Infinity; typically -1 < offset < 1)

**power**

Power (0 < power < +Infinity)

**saturation**

Saturation (0 ≤ saturation < +Infinity; typically 0 ≤ saturation < 4)

**luminanceCoefficients**

Luminance coefficients for saturation term, typically Rec. 709

**Returns:**

Output, -Infinity < output < +Infinity

References:

*   ASC CDL v1.2
*   [https://blender.stackexchange.com/a/55239/43930](https://blender.stackexchange.com/a/55239/43930)
*   [https://docs.acescentral.com/encodings/acescc/](https://docs.acescentral.com/encodings/acescc/)

### .ceil( x : Node | number ) : Node

Finds the nearest integer that is greater than or equal to the parameter.

**x**

The parameter.

### .checker( coord : Node.<vec2> ) : Node.<float>

Creates a 2x2 checkerboard pattern that can be used as procedural texture data.

**coord**

The uv coordinates.

Default is `uv()`.

**Returns:** The result data.

### .chromaticAberration( node : Node.<vec4>, strength : Node | number, center : Node | Vector2, scale : Node | number ) : ChromaticAberrationNode

TSL function for creating a chromatic aberration node for post processing.

**node**

The node that represents the input of the effect.

**strength**

The strength of the chromatic aberration effect as a node or value.

Default is `1.0`.

**center**

The center point of the effect as a node or value. If null, uses screen center (0.5, 0.5).

Default is `null`.

**scale**

The scale factor for stepped scaling from center as a node or value.

Default is `1.1`.

### .cineonToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

Cineon tone mapping.

Reference: [http://filmicworlds.com/blog/filmic-tonemapping-operators/](http://filmicworlds.com/blog/filmic-tonemapping-operators/)

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .circle( scale : Node.<float>, softness : Node.<float>, coord : Node.<vec2> ) : Node.<float>

Returns a radial gradient from center (white) to edges (black). Useful for masking effects based on distance from center.

**scale**

Controls the size of the gradient (0 = all black, 1 = full circle).

Default is `1.0`.

**softness**

Controls the edge softness (0 = hard edge, 1 = soft gradient).

Default is `0.5`.

**coord**

The input UV coordinates.

Default is `uv()`.

**Returns:** 1.0 at center, 0.0 at edges.

### .clamp( value : Node | number, low : Node | number, high : Node | number ) : Node

Constrains a value to lie between two further values.

**value**

The value to constrain.

**low**

The lower bound.

Default is `0`.

**high**

The upper bound.

Default is `1`.

### .clipping() : ClippingNode

TSL function for setting up the default clipping logic.

### .clippingAlpha() : ClippingNode

TSL function for setting up alpha to coverage.

### .clusteredLights( maxLights : number, tileSize : number, zSlices : number, maxLightsPerCluster : number ) : ClusteredLightsNode

TSL function that creates a clustered lights node.

**maxLights**

Maximum number of point and spot lights.

Default is `1024`.

**tileSize**

Screen tile size in pixels.

Default is `32`.

**zSlices**

Depth slice count.

Default is `24`.

**maxLightsPerCluster**

Per-cluster light-list capacity.

Default is `64`.

**Returns:** The clustered lights node.

### .code( code : string, includes : Array.<Node>, language : 'js' | 'wgsl' | 'glsl' ) : CodeNode

TSL function for creating a code node.

**code**

The native code.

**includes**

An array of includes.

Default is `[]`.

**language**

The used language.

Default is `''`.

### .colorBleeding( color : Node, amount : Node.<float> ) : Node.<vec3>

Applies color bleeding effect to simulate horizontal color smearing. Simulates the analog signal bleeding in CRT displays where colors "leak" into adjacent pixels horizontally.

**color**

The input texture node.

**amount**

The amount of color bleeding (0-0.01).

Default is `0.002`.

**Returns:** The color with bleeding effect applied.

### .colorSpaceToWorking( node : Node, sourceColorSpace : string ) : ColorSpaceNode

TSL function for converting a given color node from the given color space to the current working color space.

**node**

Represents the node to convert.

**sourceColorSpace**

The source color space.

### .colorToDirection( node : Node.<vec3> ) : Node.<vec3>

**node**

The color to unpack.

**Deprecated:** since r185. Use [unpackRGBToNormal](TSL.html#unpackRGBToNormal) instead.

### .compute( node : Node, count : number | Array.<number> | IndirectStorageBufferAttribute, workgroupSize : Array.<number> ) : ComputeNode

TSL function for creating a compute node.

**node**

The TSL logic for the compute shader.

**count**

The compute count or dispatch size. A number defines the total number of invocations. An array \[x, y, z\] defines the number of workgroups per dimension, each executing `workgroupSize` invocations. An `IndirectStorageBufferAttribute` defines the workgroup grid via its first three values. Arrays and indirect dispatches require the WebGPU backend.

**workgroupSize**

The workgroup size.

Default is `[64]`.

### .computeBuiltin( name : string, nodeType : string ) : ComputeBuiltinNode

TSL function for creating a compute builtin node.

**name**

The built-in name.

**nodeType**

The node type.

### .computeKernel( node : Node, workgroupSize : Array.<number> ) : ComputeNode

TSL function for creating a compute kernel node.

**node**

The TSL logic for the compute shader.

**workgroupSize**

The workgroup size.

Default is `[64]`.

### .computeSkinning( skinnedMesh : SkinnedMesh, toPosition : Node.<vec3> ) : Node.<vec3>

TSL function that computes skeletal animation for custom compute passes.

**skinnedMesh**

The skinned mesh.

**toPosition**

The target position node to assign.

Default is `null`.

**Returns:** The computed skinned position node.

### .context( nodeOrValue : Node | Object, value : Object ) : ContextNode

TSL function for creating a context node.

**nodeOrValue**

The node whose context should be modified or the modified context data.

Default is `{}`.

**value**

The modified context data.

Default is `{}`.

### .convertColorSpace( node : Node, sourceColorSpace : string, targetColorSpace : string ) : ColorSpaceNode

TSL function for converting a given color node from one color space to another one.

**node**

Represents the node to convert.

**sourceColorSpace**

The source color space.

**targetColorSpace**

The target color space.

### .convertToTexture( node : Node, width : number, height : number, options : Object ) : RTTNode

TSL function for converting nodes to textures nodes.

**node**

The node to render a texture with.

**width**

The width of the internal render target. If no width is applied, the render target is automatically resized.

Default is `null`.

**height**

The height of the internal render target.

Default is `null`.

**options**

The options for the internal render target.

Default is `{}`.

**type**

The texture type.

Default is `HalfFloatType`.

**autoUpdate**

Whether the texture should automatically be updated or not.

Default is `true`.

**resolutionScale**

The resolution scale.

Default is `1`.

### .cos( x : Node | number ) : Node

Returns the cosine of the parameter.

**x**

The parameter.

### .cosh( x : Node | number ) : Node

Returns the hyperbolic cosine of the parameter.

**x**

The parameter.

### .countLeadingZeros( x : Node | number ) : Node

Finds the number of consecutive 0 bits starting from the most significant bit of the input value.

Can only be used with [WebGPURenderer](WebGPURenderer.html). The WebGL 2 backend uses an emulated implementation.

**x**

The input value.

### .countOneBits( x : Node | number ) : Node

Finds the number of '1' bits set in the input value

Can only be used with [WebGPURenderer](WebGPURenderer.html). The WebGL 2 backend uses an emulated implementation.

**x**

The input value.

### .countTrailingZeros( x : Node | number ) : Node

Finds the number of consecutive 0 bits from the least significant bit of the input value, which is also the index of the least significant bit of the input value.

Can only be used with [WebGPURenderer](WebGPURenderer.html). The WebGL 2 backend uses an emulated implementation.

**x**

The input value.

### .createSampleBilinearTap()

Single bilinear history tap with plane-distance and normal confidence.

### .createSampleHistory4Tap()

Geometrically-weighted 4-tap bilinear history sample.

### .createVar( node : Node, name : string ) : VarNode

TSL function for creating a var node.

**node**

The node for which a variable should be created.

**name**

The name of the variable in the shader.

### .cross( x : Node.<vec3>, y : Node.<vec3> ) : Node.<vec3>

Calculates the cross product of two vectors.

**x**

The first vector.

**y**

The second vector.

### .cubeMapNode( envNode : Node ) : CubeMapNode

TSL function for creating a cube map node.

**envNode**

The node representing the environment map.

### .cubeTexture( value : CubeTexture | CubeTextureNode, uvNode : Node.<vec3>, levelNode : Node.<int>, biasNode : Node.<float> ) : CubeTextureNode

TSL function for creating a cube texture uniform node.

**value**

The cube texture.

Default is `EmptyTexture`.

**uvNode**

The uv node.

Default is `null`.

**levelNode**

The level node.

Default is `null`.

**biasNode**

The bias node.

Default is `null`.

### .cubeTextureBase( value : CubeTexture, uvNode : Node.<vec3>, levelNode : Node.<int>, biasNode : Node.<float> ) : CubeTextureNode

TSL function for creating a cube texture node.

**value**

The cube texture.

**uvNode**

The uv node.

Default is `null`.

**levelNode**

The level node.

Default is `null`.

**biasNode**

The bias node.

Default is `null`.

### .curlNoise( p : Node.<vec3> ) : Node.<vec3>

3D Curl noise in TSL. Generates a divergence-free vector field from simplex noise.

**p**

Input coordinate vector.

**Returns:** Curl noise vector.

### .dFdx( x : Node | number ) : Node

Returns the partial derivative of the parameter with respect to x. Only available in the fragment stage.

**x**

The parameter.

### .dFdy( x : Node | number ) : Node

Returns the partial derivative of the parameter with respect to y. Only available in the fragment stage.

**x**

The parameter.

### .debug( node : Node, callback : function ) : DebugNode

TSL function for creating a debug node.

**node**

The node to debug.

**callback**

Optional callback function to handle the debug output.

Default is `null`.

### .decrement( a : Node ) : OperatorNode

Decrements a node by 1 and returns the previous value.

**a**

The node to decrement.

### .decrementBefore( a : Node ) : OperatorNode

Decrements a node by 1.

**a**

The node to decrement.

### .degrees( x : Node | number ) : Node

Convert a quantity in radians to degrees.

**x**

The input in radians.

### .denoise( node : Node, options : Object ) : DenoiseNode

TSL function for creating a denoise node that filters a single noisy frame or texture, see [DenoiseNode](DenoiseNode.html).

**node**

The noisy input.

**options**

The guides and options, see [DenoiseNode](DenoiseNode.html).

Default is `{}`.

### .densityFogFactor( density : Node )

Represents an exponential squared fog. This type of fog gives a clear view near the camera and a faster than exponentially densening fog farther from the camera.

**density**

Defines the fog density.

### .depthAwareBlur( inputNode : Node.<vec4>, depthNode : Node.<float>, directionNode : Node.<vec2>, camera : Camera, sharpness : Node.<float> | number, radius : Node.<float> | number ) : Node.<float>

Applies one pass of a separable, depth-aware (bilateral) blur to a screen-space signal.

The spatial term is a fixed 5-tap gaussian along `directionNode`; the edge-stopping term rejects neighbours whose view-space depth differs from the center, so the signal is smoothed across surfaces but not across silhouettes. Depth rejection is measured relative to `radius`, which keeps it scale invariant. Run it twice (horizontal then vertical) for a full separable blur. Handy for denoising a half-resolution effect such as ambient occlusion.

**inputNode**

The texture node to blur; its red channel is filtered.

**depthNode**

The scene depth texture node.

**directionNode**

One texel step along the blur axis, e.g. `vec2( 1 / width, 0 )`.

**camera**

The camera the scene is rendered with.

**sharpness**

How strongly a depth difference rejects a neighbour.

Default is `2`.

**radius**

The world-space scale the depth rejection is relative to.

Default is `1`.

**Returns:** The blurred value.

### .depthBase( value : Node.<float> ) : ViewportDepthNode.<float>

TSL function for defining a value for the current fragment's depth.

**value**

The depth value to set.

### .depthPass( scene : Scene, camera : Camera, options : Object ) : PassNode

TSL function for creating a depth pass node.

**scene**

A reference to the scene.

**camera**

A reference to the camera.

**options**

Options for the internal render target.

### .depthToViewZ( depth : Node.<float>, near : Node.<float>, far : Node.<float>, camera : Camera ) : Node.<float>

TSL function for converting a depth value to a viewZ value.

It supports perspective and orthographic cameras and any depth buffer type.

**depth**

The depth value.

**near**

The camera's near value.

**far**

The camera's far value.

**camera**

The camera that produced the depth value.

### .determinant( x : Node.<(mat2|mat3|mat4)> ) : Node.<float>

Returns the determinant of a matrix.

**x**

The parameter.

### .difference( x : Node | number, y : Node | number ) : Node

Calculates the absolute difference between two values.

**x**

The first parameter.

**y**

The second parameter.

### .directionToColor( node : Node.<vec3> ) : Node.<vec3>

**node**

The direction to pack.

**Deprecated:** since r185. Use [packNormalToRGB](TSL.html#packNormalToRGB) instead.

### .directionToFaceDirection( vector : Node.<vec3> ) : Node.<vec3>

Negates a vector if the rendering occurs on the back side of a face, based on the material's side configuration.

*   If the material's side is `BackSide`, the vector is inverted (negated).
*   If the material's side is `DoubleSide`, the vector is multiplied by `faceDirection` (negated only for back-facing fragments).
*   If the material's side is `FrontSide` (default), the vector remains unchanged.

**vector**

The vector to convert.

**Deprecated:** since r185. Use [negateOnBackSide](TSL.html#negateOnBackSide) instead.

**Returns:** The converted vector.

### .distance( x : Node.<(vec2|vec3|vec4)>, y : Node.<(vec2|vec3|vec4)> ) : Node.<float>

Calculates the distance between two points.

**x**

The first point.

**y**

The second point.

### .dither( color : Node.<vec4> ) : Node.<vec4>

Adds a small amount of screen-space noise to the given color to remove the appearance of banding. The noise is in the range of ±0.5/255 and should be applied to the final color right before it is written to an 8-bit target.

Based on Iestyn's RGB dither from [https://alex.vlachos.com/graphics/Alex\_Vlachos\_Advanced\_VR\_Rendering\_GDC2015.pdf](https://alex.vlachos.com/graphics/Alex_Vlachos_Advanced_VR_Rendering_GDC2015.pdf).

**color**

The input color.

**Returns:** The dithered color.

### .div( a : Node, b : Node, …params : Node ) : OperatorNode

Returns the division of two or more value.

**a**

The first input.

**b**

The second input.

**params**

Additional input parameters.

### .dof( node : Node.<vec4>, viewZNode : Node.<float>, focusDistance : Node.<float> | number, focalLength : Node.<float> | number, bokehScale : Node.<float> | number ) : DepthOfFieldNode

TSL function for creating a depth-of-field effect (DOF) for post processing.

**node**

The node that represents the input of the effect.

**viewZNode**

Represents the viewZ depth values of the scene.

**focusDistance**

Defines the effect's focus which is the distance along the camera's look direction in world units.

Default is `1`.

**focalLength**

How far an object can be from the focal plane before it goes completely out-of-focus in world units.

Default is `1`.

**bokehScale**

A unitless value for artistic purposes to adjust the size of the bokeh.

Default is `1`.

### .dot( x : Node.<(vec2|vec3|vec4)>, y : Node.<(vec2|vec3|vec4)> ) : Node.<float>

Calculates the dot product of two vectors.

**x**

The first vector.

**y**

The second vector.

### .dot4I8Packed( a : Node.<uint>, b : Node.<uint> ) : Node.<int>

Computes the dot product of four signed 8-bit integer components packed into each input.

**a**

The first packed signed integer vector.

**b**

The second packed signed integer vector.

**Returns:** The dot product.

### .dot4U8Packed( a : Node.<uint>, b : Node.<uint> ) : Node.<uint>

Computes the dot product of four unsigned 8-bit integer components packed into each input.

**a**

The first packed unsigned integer vector.

**b**

The second packed unsigned integer vector.

**Returns:** The dot product.

### .dotScreen( node : Node.<vec4>, angle : number | Node.<float>, scale : number | Node.<float> ) : DotScreenNode

TSL function for creating a dot-screen node for post processing.

**node**

The node that represents the input of the effect.

**angle**

The rotation of the effect in radians.

Default is `1.57`.

**scale**

The scale of the effect. A higher value means smaller dots.

Default is `1`.

### .dynamicBufferAttribute( array : BufferAttribute | InterleavedBuffer | TypedArray, type : string, stride : number, offset : number ) : BufferAttributeNode | Node

TSL function for creating a buffer attribute node but with dynamic draw usage. Use this function if attribute data are updated per frame.

**array**

The attribute data.

**type**

The buffer type (e.g. `'vec3'`).

Default is `null`.

**stride**

The buffer stride.

Default is `0`.

**offset**

The buffer offset.

Default is `0`.

### .dynamicLights( options : Object ) : DynamicLightsNode

TSL function that creates a dynamic lights node.

**options**

Dynamic lighting configuration.

Default is `{}`.

**Returns:** The created dynamic lights node.

### .equal( a : Node, b : Node ) : OperatorNode

Checks if two nodes are equal.

**a**

The first input.

**b**

The second input.

### .equirectDirection( uv : Node.<vec2> ) : Node.<vec3>

TSL function for creating an equirect direction node.

Can be used to compute a direction vector from the given equirectangular UV coordinates.

**uv**

The equirectangular UV coordinates.

Default is `UV()`.

**Returns:** The computed direction vector.

### .equirectUV( direction : Node.<vec3> ) : Node.<vec2>

TSL function for creating an equirect uv node.

Can be used to compute texture coordinates for projecting an equirectangular texture onto a mesh for using it as the scene's background.

```js
scene.backgroundNode = texture( equirectTexture, equirectUV() );
```

**direction**

A direction vector for sampling which is by default `positionWorldDirection`.

Default is `positionWorldDirection`.

### .evaluateGridIrradiance( atlas : Texture3DNode, uvw : Node.<vec3>, res : Node.<vec3>, normal : Node.<vec3> ) : Node.<vec3>

Samples the packed SH atlas and evaluates L2 irradiance for the given normal.

The atlas stores the seven RGBA sub-volumes stacked along Z, each occupying `( nz + 2 )` slices: one padding slice (a copy of the nearest edge slice) at each end to prevent color bleeding when the hardware trilinear filter reads across a sub-volume boundary.

**atlas**

The atlas texture node.

**uvw**

The probe-grid sample coordinate (texel centers).

**res**

The probe resolution.

**normal**

The world-space normal.

**Returns:** The non-negative irradiance.

### .exp( x : Node | number ) : Node

Returns the natural exponentiation of the parameter.

**x**

The parameter.

### .exp2( x : Node | number ) : Node

Returns 2 raised to the power of the parameter.

**x**

The parameter.

### .exponentialHeightFogFactor( density : Node, height : Node )

Constructs a new height fog factor node. This fog factor requires a Y-up coordinate system.

**density**

Defines the fog density.

**height**

The height threshold in world space. Everything below this y-coordinate is affected by fog.

### .expression( snippet : string, nodeType : string ) : ExpressionNode

TSL function for creating an expression node.

**snippet**

The native code snippet.

**nodeType**

The node type.

Default is `'void'`.

### .faceForward( N : Node.<(vec2|vec3|vec4)>, I : Node.<(vec2|vec3|vec4)>, Nref : Node.<(vec2|vec3|vec4)> ) : Node.<(vec2|vec3|vec4)>

Returns `N` if `dot( Nref, I ) < 0`, otherwise `-N`. With `Nref = N`, the result faces against the incident vector.

**N**

The vector to orient.

**I**

The incident vector.

**Nref**

The reference vector.

### .film( inputNode : Node.<vec4>, intensityNode : Node.<float>, uvNode : Node.<vec2> ) : FilmNode

TSL function for creating a film node for post processing.

**inputNode**

The node that represents the input of the effect.

**intensityNode**

A node that represents the effect's intensity.

Default is `null`.

**uvNode**

A node that allows to pass custom (e.g. animated) uv data.

Default is `null`.

### .floatBitsToInt( value : Node.<float> ) : BitcastNode

Bitcasts a float or a vector of floats to a corresponding integer type with the same element size.

**value**

The float or vector of floats to bitcast.

### .floatBitsToUint( value : Node.<float> ) : BitcastNode

Bitcasts a float or a vector of floats to a corresponding unsigned integer type with the same element size.

**value**

The float or vector of floats to bitcast.

### .floor( x : Node | number ) : Node

Finds the nearest integer less than or equal to the parameter.

**x**

The parameter.

### .fog( color : Node, factor : Node )

This class can be used to configure a fog for the scene. Nodes of this type are assigned to `Scene.fogNode`.

**color**

Defines the color of the fog.

**factor**

Defines how the fog is factored in the scene.

### .fract( x : Node | number ) : Node

Computes the fractional part of the parameter.

**x**

The parameter.

### .fsr1( node : Node.<vec4>, sharpness : number | Node.<float>, denoise : boolean | Node.<bool> ) : FSR1Node

TSL function for creating an FSR 1 node for post processing.

**node**

The node that represents the input of the effect.

**sharpness**

RCAS sharpening strength. 0 = maximum, 2 = none.

Default is `0.2`.

**denoise**

Whether to attenuate RCAS sharpening in noisy areas.

Default is `false`.

### .fwidth( x : Node | number ) : Node

Returns the sum of the absolute derivatives in x and y. Only available in the fragment stage.

**x**

The parameter.

### .fxaa( node : Node.<vec4> ) : FXAANode

TSL function for creating a FXAA node for anti-aliasing via post processing.

**node**

The node that represents the input of the effect.

### .gain( x : Node.<float>, k : Node.<float> ) : Node.<float>

A function that remaps the `[0,1]` interval into the `[0,1]` interval. Expands the sides and compresses the center, and keeps `0.5` mapped to `0.5`. Reference: [https://iquilezles.org/articles/functions/](https://iquilezles.org/articles/functions/).

**x**

The value to remap.

**k**

`k=1` is the identity curve,`k<1` produces the classic `gain()` shape, and `k>1` produces "s" shaped curves.

**Returns:** The remapped value.

### .gaussianBlur( node : Node.<vec4>, directionNode : Node.<(vec2|float)>, sigma : number, options : Object ) : GaussianBlurNode

TSL function for creating a gaussian blur node for post processing.

**node**

The node that represents the input of the effect.

**directionNode**

Defines the direction and radius of the blur.

**sigma**

Controls the kernel of the blur filter. Higher values mean a wider blur radius.

**options**

Additional options for the gaussian blur effect.

Default is `{}`.

**premultipliedAlpha**

Whether to use premultiplied alpha for the blur effect.

Default is `false`.

**resolutionScale**

The resolution of the effect. 0.5 means half the resolution of the texture node.

Default is `1`.

### .getNormalFromDepth( uv : Node.<vec2>, depthTexture : DepthTexture, projectionMatrixInverse : Node.<mat4> ) : Node.<vec3>

Computes a normal vector based on depth data. Can be used as a fallback when no normal render target is available or if flat surface normals are required.

**uv**

The texture coordinate.

**depthTexture**

The depth texture.

**projectionMatrixInverse**

The camera's inverse projection matrix.

**Returns:** The computed normal vector in view space.

### .getParallaxCorrectNormal( normal : Node.<vec3>, cubeSize : Node.<vec3>, cubePos : Node.<vec3> ) : Node.<vec3>

This computes a parallax corrected normal which is used for box-projected cube mapping (BPCEM).

Reference: [https://devlog-martinsh.blogspot.com/2011/09/box-projected-cube-environment-mapping.html](https://devlog-martinsh.blogspot.com/2011/09/box-projected-cube-environment-mapping.html)

```js
const uvNode = getParallaxCorrectNormal( reflectVector, vec3( 200, 100, 100 ), vec3( 0, - 50, 0 ) );
material.envNode = pmremTexture( renderTarget.texture, uvNode );
```

**normal**

The normal to correct.

**cubeSize**

The cube size should reflect the size of the environment (BPCEM is usually applied in closed environments like rooms).

**cubePos**

The cube position.

**Returns:** The parallax corrected normal.

### .getScreenPosition( viewPosition : Node.<vec3>, projectionMatrix : Node.<mat4> ) : Node.<vec2>

Computes a screen position expressed as uv coordinates based on a fragment's position in view space and the camera's projection matrix

**viewPosition**

The fragments position in view space.

**projectionMatrix**

The camera's projection matrix.

**Returns:** The fragment's screen position expressed as uv coordinates.

### .getScreenPositionAndDepth( viewPosition : Node.<vec3>, projectionMatrix : Node.<mat4> ) : Node.<vec3>

Computes a screen position expressed as uv coordinates and the depth value based on a fragment's position in view space and the camera's projection matrix. The inverse of [getViewPosition](TSL.html#getViewPosition).

**viewPosition**

The fragments position in view space.

**projectionMatrix**

The camera's projection matrix.

**Returns:** The screen position expressed as uv coordinates (xy) and the depth value (z).

### .getScreenPositionFromClip( clipPosition : Node.<vec4> ) : Node.<vec2>

Converts a clip-space position into a screen position expressed as uv coordinates.

**clipPosition**

The position in clip space.

**Returns:** The screen position expressed as uv coordinates.

### .getViewPosition( screenPosition : Node.<vec2>, depth : Node.<float>, projectionMatrixInverse : Node.<mat4> ) : Node.<vec3>

Computes a position in view space based on a fragment's screen position expressed as uv coordinates, the fragments depth value and the camera's inverse projection matrix.

**screenPosition**

The fragment's screen position expressed as uv coordinates (origin at the top-left, like [screenUV](TSL.html#screenUV)).

**depth**

The fragment's raw depth buffer value (not linearized).

**projectionMatrixInverse**

The camera's inverse projection matrix.

**Returns:** The fragments position in view space.

### .glsl( src : string, includes : Array.<Node> ) : CodeNode

TSL function for creating a GLSL code node.

**src**

The native code.

**includes**

An array of includes.

### .godrays( depthNode : TextureNode, camera : Camera, light : DirectionalLight | PointLight ) : GodraysNode

TSL function for creating a Godrays effect.

**depthNode**

A texture node that represents the scene's depth.

**camera**

The camera the scene is rendered with.

**light**

The light the godrays are rendered for.

### .grayscale( color : Node.<vec3>, luminanceCoefficients : Node.<vec3> ) : Node.<float>

Computes a grayscale value for the given RGB color value.

**color**

The color value to compute the grayscale for.

**luminanceCoefficients**

The luminance coefficients. By default predefined values of the current working color space are used.

**Returns:** The grayscale value.

### .greaterThan( a : Node, b : Node ) : OperatorNode

Checks if the first node is greater than the second.

**a**

The first input.

**b**

The second input.

### .greaterThanEqual( a : Node, b : Node ) : OperatorNode

Checks if the first node is greater than or equal to the second.

**a**

The first input.

**b**

The second input.

### .hardwareClipping() : ClippingNode

TSL function for setting up hardware-based clipping.

### .hash( seed : Node.<uint> ) : Node.<float>

Generates a hash value in the range `[0, 1]` from the given seed. The seed is converted to `uint`, so the fractional part of a float seed is discarded.

**seed**

The seed.

**Returns:** The hash value.

### .hashBlur( textureNode : Node.<vec4>, bluramount : Node.<float>, options : Object ) : Node.<vec4>

Applies a hash blur effect to the given texture node.

The approach of this blur is different compared to Gaussian and box blur since it does not rely on a kernel to apply a convolution. Instead, it reads the base texture multiple times in a random pattern and then averages the samples. A typical artifact of this technique is a slightly noisy appearance of the blur which can be mitigated by increasing the number of iterations (see `repeats` parameter). Compared to Gaussian blur, hash blur requires just a single pass.

Reference: [https://www.shadertoy.com/view/4lXXWn](https://www.shadertoy.com/view/4lXXWn).

**textureNode**

The texture node that should be blurred.

**bluramount**

This node determines the amount of blur.

Default is `float(0.1)`.

**options**

Additional options for the hash blur effect.

Default is `{}`.

**repeats**

The number of iterations for the blur effect.

Default is `float(45)`.

**premultipliedAlpha**

Whether to use premultiplied alpha for the blur effect.

Default is `false`.

**Returns:** The blurred texture node.

### .hue( color : Node.<vec3>, adjustment : Node.<float> ) : Node.<vec3>

Rotates the hue of the given RGB color around the gray axis. The perceived luminance is not preserved.

**color**

The input color.

**adjustment**

Defines the degree of hue rotation in radians. A positive value rotates the hue clockwise, while a negative value rotates it counterclockwise.

Default is `1`.

**Returns:** The updated color.

### .increment( a : Node ) : OperatorNode

Increments a node by 1 and returns the previous value.

**a**

The node to increment.

### .incrementBefore( a : Node ) : OperatorNode

Increments a node by 1.

**a**

The node to increment.

### .inspect( node : Node, name : string, callback : function | null ) : Node

Creates an inspector node to wrap around a given node for inspection purposes.

**node**

The node to inspect.

**name**

Optional name for the inspector node.

Default is `''`.

**callback**

Optional callback to modify the node presented by the inspector.

Default is `null`.

**Returns:** The inspected node.

### .instance( matrices : InstancedBufferAttribute | StorageInstancedBufferAttribute, colors : InstancedBufferAttribute | StorageInstancedBufferAttribute )

TSL function representing the standard instancing vertex shader setup. Transforms positionLocal, normalLocal and tangentLocal, and assigns varying color in-place.

**matrices**

The instanced transformation matrices.

**colors**

The optional instanced colors.

Default is `null`.

### .instancedArray( count : number | TypedArray, type : string | Struct ) : StorageBufferNode

TSL function for creating a storage buffer node with a configured `StorageInstancedBufferAttribute`.

**count**

The data count. It is also valid to pass a typed array as an argument.

**type**

The data type.

Default is `'float'`.

### .instancedBufferAttribute( array : BufferAttribute | InterleavedBuffer | TypedArray, type : string, stride : number, offset : number ) : BufferAttributeNode | Node

TSL function for creating a buffer attribute node but with enabled instancing

**array**

The attribute data.

**type**

The buffer type (e.g. `'vec3'`).

Default is `null`.

**stride**

The buffer stride.

Default is `0`.

**offset**

The buffer offset.

Default is `0`.

### .instancedDynamicBufferAttribute( array : BufferAttribute | InterleavedBuffer | TypedArray, type : string, stride : number, offset : number ) : BufferAttributeNode | Node

TSL function for creating a buffer attribute node but with dynamic draw usage and enabled instancing

**array**

The attribute data.

**type**

The buffer type (e.g. `'vec3'`).

Default is `null`.

**stride**

The buffer stride.

Default is `0`.

**offset**

The buffer offset.

Default is `0`.

### .instancedMesh( instancedMesh : InstancedMesh )

TSL wrapper for applying instanced mesh rendering setup.

The instance data of the rendered mesh are bound per object via [ReferenceAttributeNode](ReferenceAttributeNode.html), so instanced meshes share builds.

**instancedMesh**

The instanced mesh.

### .intBitsToFloat( value : Node.<int> ) : BitcastNode

Bitcasts an integer or a vector of integers to a corresponding float type with the same element size.

**value**

The integer or vector of integers to bitcast.

### .interleavedGradientNoise( position : Node.<vec2> ) : Node.<float>

Interleaved Gradient Noise (IGN) from Jimenez 2014.

IGN has "low discrepancy" resulting in evenly distributed samples. It's superior compared to default white noise, blue noise or Bayer.

References:

*   [https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/)
*   [https://blog.demofox.org/2022/01/01/interleaved-gradient-noise-a-different-kind-of-low-discrepancy-sequence/](https://blog.demofox.org/2022/01/01/interleaved-gradient-noise-a-different-kind-of-low-discrepancy-sequence/)

**position**

The input position, usually screen coordinates.

**Returns:** The noise value.

### .inverse( x : Node.<(mat2|mat3|mat4)> ) : Node.<(mat2|mat3|mat4)>

Returns the inverse of a matrix.

**x**

The parameter.

### .inverseSqrt( x : Node | number ) : Node

Returns the inverse of the square root of the parameter.

**x**

The parameter.

### .isBackgroundDepth( depth : Node.<float> ) : Node.<bool>

Returns `true` if the given depth value belongs to the background, i.e. the cleared far plane.

**depth**

The depth value.

**Returns:** Whether the depth value belongs to the background.

### .isDepthInFront( depth : Node.<float>, referenceDepth : Node.<float> ) : Node.<bool>

Returns `true` if the given depth value is in front of the reference depth value, i.e. closer to the camera.

**depth**

The depth value.

**referenceDepth**

The reference depth value.

**Returns:** Whether the depth value is in front of the reference depth value.

### .isolate( node : Node ) : IsolateNode

TSL function for building a node in isolation. Nodes built inside it are not reused by the rest of the shader, while nodes already built outside it are still shared.

**node**

The node to build in isolation.

### .js( src : string, includes : Array.<Node> ) : CodeNode

TSL function for creating a JS code node.

**src**

The native code.

**includes**

An array of includes.

### .label( node : Node, name : string ) : ContextNode

TSL function for defining a label context value for a given node.

**node**

The node whose context should be modified.

**name**

The name/label to set.

**Deprecated:** Yes

### .length( x : Node ) : Node.<float>

Calculates the length of a vector.

**x**

The parameter.

### .lengthSq( a : Node.<(vec2|vec3|vec4)> ) : Node.<float>

Calculate the squared length of a vector.

**a**

The vector.

### .lensDirt( textureNode : Node.<vec4>, dirtTextureNode : TextureNode, intensity : Node.<float> ) : Node.<vec4>

Applies a lens dirt effect. The lens dirt texture is revealed wherever the scene's luminance is bright. The input is typically a blurred luminance of the scene, e.g. the result of a bloom pass. A wider blur reveals the dirt over a larger area around bright spots.

**textureNode**

The node that represents the scene's blurred luminance.

**dirtTextureNode**

The lens dirt texture.

**intensity**

Defines the intensity of the lens dirt.

Default is `float(1)`.

**Returns:** The lens dirt.

### .lensflare( node : TextureNode, params : Object ) : LensflareNode

TSL function for creating a bloom-based lens flare effect.

**node**

The node that represents the scene's bloom.

**params**

The parameter object for configuring the effect.

**ghostTint**

Defines the tint of the flare/ghosts.

Default is `vec3(1, 1, 1)`.

**threshold**

Controls the size and strength of the effect. A higher threshold results in smaller flares.

Default is `float(0.5)`.

**ghostSamples**

Represents the number of flares/ghosts per bright spot which pivot around the center.

Default is `float(4)`.

**ghostSpacing**

Defines the spacing of the flares/ghosts.

Default is `float(0.25)`.

**ghostAttenuationFactor**

Defines the attenuation factor of flares/ghosts.

Default is `float(25)`.

**downSampleRatio**

Defines how downsampling since the effect is usually not rendered at full resolution.

Default is `4`.

### .lessThan( a : Node, b : Node ) : OperatorNode

Checks if the first node is less than the second.

**a**

The first input.

**b**

The second input.

### .lessThanEqual( a : Node, b : Node ) : OperatorNode

Checks if the first node is less than or equal to the second.

**a**

The first input.

**b**

The second input.

### .lightPosition( light : Light ) : UniformNode.<vec3>

TSL function for getting the position in world space for the given light.

**light**

The light source.

**Returns:** The light's position in world space.

### .lightProjectionUV( light : Light, position : Node.<vec3> ) : Node.<vec3>

TSL function for getting projected uv coordinates for the given light. Relevant when using maps with spot lights.

**light**

The light source.

**position**

The position to project.

Default is `positionWorld`.

**Returns:** The projected uvs.

### .lightShadowMatrix( light : Light ) : UniformNode.<mat4>

TSL function for getting a shadow matrix uniform node for the given light.

**light**

The light source.

**Returns:** The shadow matrix uniform node.

### .lightTargetDirection( light : Light ) : Node.<vec3>

TSL function for getting the normalized direction from the light's target toward the given light, in view space.

**light**

The light source.

**Returns:** The light's target direction in view space.

### .lightTargetPosition( light : Light ) : UniformNode.<vec3>

TSL function for getting the light target position in world space for the given light.

**light**

The light source.

**Returns:** The light target position in world space.

### .lightViewPosition( light : Light ) : Node.<vec3>

TSL function for getting the position in view space for the given light.

**light**

The light source.

**Returns:** The light's position in view space.

### .lights( lights : Array.<Light> ) : LightsNode

TSL function for creating an instance of `LightsNode` and configuring it with the given array of lights.

**lights**

An array of lights.

**Returns:** The created lights node.

### .linearDepth( value : Node.<float> ) : ViewportDepthNode.<float>

TSL function for converting a depth buffer value to linear depth in the `[0, 1]` range (near to far). Perspective, orthographic and logarithmic depth are handled according to the camera and renderer.

**value**

The depth buffer value. If `null` is provided, the current fragment's depth is used.

Default is `null`.

### .linearToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

Linear tone mapping, exposure only.

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .lodDither( noise : Node.<float> ) : Node.<bool>

TSL function that returns whether the current fragment of a level of detail is drawn during the transition between two levels, a screen-door mask without blending: the masks of the two levels are complementary, every pixel is drawn by one of them.

```js
material.maskNode = lodDither();
```

**noise**

The threshold of the fragment in `[0, 1)`, the same for the two levels.

Default is `interleavedGradientNoise( screenCoordinate )`.

**Returns:** Whether the fragment is drawn.

### .log( x : Node | number ) : Node

Returns the natural logarithm of the parameter.

**x**

The parameter.

### .log2( x : Node | number ) : Node

Returns the base 2 logarithm of the parameter.

**x**

The parameter.

### .logarithmicDepthToViewZ( depth : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a logarithmic depth value to a viewZ value.

**depth**

The logarithmic depth.

**near**

The camera's near value.

**far**

The camera's far value.

### .luminance( color : Node.<vec3>, luminanceCoefficients : Node.<vec3> ) : Node.<float>

Computes the luminance for the given RGB color value.

**color**

The color value to compute the luminance for.

**luminanceCoefficients**

The luminance coefficients. By default predefined values of the current working color space are used.

**Returns:** The luminance.

### .lut3D( node : Node, lut : TextureNode, size : number, intensity : Node.<float> | number ) : Lut3DNode

TSL function for creating a LUT node for color grading via post processing.

**node**

The node that represents the input of the effect.

**lut**

A texture node that represents the lookup table.

**size**

The size of the lookup table.

**intensity**

Controls the intensity of the effect.

### .materialReference( name : string, type : string, material : Material ) : MaterialReferenceNode

TSL function for creating a material reference node.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**material**

The material the property belongs to. When no material is set, the node refers to the material of the current rendered object.

Default is `null`.

### .max( …values : Node | number ) : Node

Returns the greatest of the given values.

**values**

The values to compare.

### .maxMipLevel( textureNode : TextureNode ) : MaxMipLevelNode

TSL function for creating a max mip level node.

**textureNode**

The texture node to compute the max mip level for.

### .min( …values : Node | number ) : Node

Returns the least of the given values.

**values**

The values to compare.

### .mix( a : Node | number, b : Node | number, t : Node | number ) : Node

Linearly interpolates between two values: `a * ( 1 - t ) + b * t`. When method chained, the receiver is the interpolation value: `t.mix( a, b )`.

**a**

The first parameter.

**b**

The second parameter.

**t**

The interpolation value.

### .mixElement( t : Node | number, e1 : Node | number, e2 : Node | number ) : Node

Alias for `mix()` with a different parameter order.

**t**

The interpolation value.

**e1**

The first parameter.

**e2**

The second parameter.

### .mod( a : Node, b : Node ) : OperatorNode

Computes the remainder of dividing the first node by the second one. Float operands use floored modulo (`a - b * floor( a / b )`, the result has the sign of `b`), integer operands use the `%` operator (truncated remainder with WebGPU, undefined for negative operands with WebGL).

**a**

The first input.

**b**

The second input.

### .morphColor( color : Node.<vec4> ) : Node.<vec4>

TSL function that applies the color morph targets to the given color. The result is computed in the vertex stage.

**color**

The color to morph. Must be available in the vertex stage.

**Returns:** The morphed color.

### .morphReference( mesh : Mesh )

TSL function representing the vertex shader morph targets blend setup. Dynamically computes morph targets weights and updates positionLocal and normalLocal in-place.

**mesh**

The mesh.

### .motionBlur( inputNode : Node.<vec4>, velocity : Node.<vec2>, numSamples : Node.<int> ) : Node.<vec4>

Applies a motion blur effect to the given input node.

**inputNode**

The input node to apply the motion blur for.

**velocity**

The motion vectors of the beauty pass.

**numSamples**

How many samples the effect should use. A higher value results in better quality but is also more expensive.

Default is `int(16)`.

**Returns:** The input node with the motion blur effect applied.

### .mrt( outputNodes : Object.<string, Node> ) : MRTNode

TSL function for creating a MRT node.

**outputNodes**

The MRT outputs.

### .mul( a : Node, b : Node, …params : Node ) : OperatorNode

Returns the multiplication of two or more value.

**a**

The first input.

**b**

The second input.

**params**

Additional input parameters.

### .negate( x : Node | number ) : Node

Negates the value of the parameter (-x).

**x**

The parameter.

### .negateOnBackSide( vector : Node.<vec3> ) : Node.<vec3>

Negates a vector if the rendering occurs on the back side of a face, based on the material's side configuration.

*   If the material's side is `BackSide`, the vector is inverted (negated).
*   If the material's side is `DoubleSide`, the vector is multiplied by `faceDirection` (negated only for back-facing fragments).
*   If the material's side is `FrontSide` (default), the vector remains unchanged.

**vector**

The vector to process.

**Returns:** The processed vector.

### .neutralToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

Neutral tone mapping.

Reference: [https://modelviewer.dev/examples/tone-mapping](https://modelviewer.dev/examples/tone-mapping)

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .normalMap( node : Node.<vec3>, scaleNode : Node.<vec2> ) : NormalMapNode

TSL function for creating a normal map node.

**node**

Represents the normal map data.

**scaleNode**

Controls the intensity of the effect. Only affects tangent space normal maps.

Default is `null`.

### .normalize( x : Node ) : Node

Calculates the unit vector in the same direction as the original vector.

**x**

The input vector.

### .not( value : Node ) : OperatorNode

Performs logical NOT on a node.

**value**

The value.

### .notEqual( a : Node, b : Node ) : OperatorNode

Checks if two nodes are not equal.

**a**

The first input.

**b**

The second input.

### .objectDirection( object3d : Object3D ) : Object3DNode.<vec3>

TSL function for creating an object 3D node that represents the object's direction in world space.

**object3d**

The 3D object.

### .objectPosition( object3d : Object3D ) : Object3DNode.<vec3>

TSL function for creating an object 3D node that represents the object's position in world space.

**object3d**

The 3D object.

### .objectRadius( object3d : Object3D ) : Object3DNode.<float>

TSL function for creating an object 3D node that represents the object's radius.

**object3d**

The 3D object.

### .objectScale( object3d : Object3D ) : Object3DNode.<vec3>

TSL function for creating an object 3D node that represents the object's scale in world space.

**object3d**

The 3D object.

### .objectViewPosition( object3d : Object3D ) : Object3DNode.<vec3>

TSL function for creating an object 3D node that represents the object's position in view/camera space.

**object3d**

The 3D object.

### .objectWorldMatrix( object3d : Object3D ) : Object3DNode.<mat4>

TSL function for creating an object 3D node that represents the object's world matrix.

**object3d**

The 3D object.

### .oitPass( scene : Scene, camera : Camera, options : Object ) : OITPassNode

TSL function for creating an OIT pass node.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

**options**

Options for the internal render target.

Default is `{}`.

### .oneMinus( x : Node | number ) : Node

Return `1` minus the parameter.

**x**

The parameter.

### .or( …nodes : Node ) : OperatorNode

Performs a logical OR operation on multiple nodes.

**nodes**

The input nodes to be combined using OR.

### .orthographicDepthToViewZ( depth : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting an orthographic depth value to a viewZ value.

**depth**

The orthographic depth.

**near**

The camera's near value.

**far**

The camera's far value.

### .orthonormalBasis( normal : Node.<vec3> ) : Node.<mat3>

Returns a right-handed orthonormal basis around the normal.

**normal**

The unit vector.

**Returns:** The tangent, the bitangent and the normal as columns.

### .oscSawtooth( t : Node.<float> ) : Node.<float>

Generates a sawtooth wave oscillation based on a timer.

**t**

The timer to generate the oscillation with.

Default is `time`.

**Returns:** The oscillation node.

### .oscSine( t : Node.<float> ) : Node.<float>

Generates a sine wave oscillation based on a timer.

**t**

The timer to generate the oscillation with.

Default is `time`.

**Returns:** The oscillation node.

### .oscSquare( t : Node.<float> ) : Node.<float>

Generates a square wave oscillation based on a timer.

**t**

The timer to generate the oscillation with.

Default is `time`.

**Returns:** The oscillation node.

### .oscTriangle( t : Node.<float> ) : Node.<float>

Generates a triangle wave oscillation based on a timer.

**t**

The timer to generate the oscillation with.

Default is `time`.

**Returns:** The oscillation node.

### .outline( scene : Scene, camera : Camera, params : Object ) : OutlineNode

TSL function for creating an outline effect around selected objects.

**scene**

A reference to the scene.

**camera**

The camera the scene is rendered with.

**params**

The configuration parameters.

**selectedObjects**

An array of selected objects.

**edgeThickness**

The thickness of the edges.

Default is `float(1)`.

**edgeGlow**

Can be used for animated glow/pulse effects.

Default is `float(0)`.

**downSampleRatio**

The downsample ratio.

Default is `2`.

### .outputStruct( …members : Node ) : OutputStructNode

TSL function for creating an output struct node.

**members**

A parameter list of nodes.

### .overloadingFn( functionNodes : Array.<function()> ) : FunctionOverloadingNode

TSL function for creating a function overloading node.

**functionNodes**

Array of `Fn` function definitions.

### .overrideNode( targetNode : Node, callback : function | Node | null, flowNode : Node | null ) : OverrideContextNode

TSL function for creating an `OverrideContextNode` to override a single target node.

```js
material.contextNode = overrideNode( positionLocal, ( builder ) => positionLocal.add( vec3( 1, 0, 0 ) ) );
```

**targetNode**

The target node that should be overridden.

**callback**

A callback function returning the overriding node (which receives the builder as its argument), or the overriding node itself.

Default is `null`.

**flowNode**

The node whose context should be modified.

Default is `null`.

**Returns:** The created override context node.

### .overrideNodes( overrides : Map.<Node, (function()|Node)> | Array.<Array.<(Node|function()|Node)>>, flowNode : Node | null, shaderStage : string ) : OverrideContextNode

TSL function for creating an `OverrideContextNode` to override multiple target nodes.

```js
material.contextNode = overrideNodes( [
	[ positionView, customPositionView ],
	[ positionViewDirection, ( builder ) => customPositionViewDirection ]
] );
```

**overrides**

The overrides mapping target nodes to callback functions or overriding nodes.

**flowNode**

The node whose context should be modified.

Default is `null`.

**shaderStage**

The shader stage the overrides apply to, all stages by default. With fragment overrides, all varyings of the context are evaluated in the fragment stage, e.g. if the surface is reconstructed per fragment.

Default is `null`.

**Returns:** The created override context node.

### .pack4xI8( value : Node.<ivec4> ) : Node.<uint>

Packs the least significant 8 bits of four signed integers into a `uint`.

**value**

The signed integer vector to pack.

**Returns:** The packed value.

### .pack4xI8Clamp( value : Node.<ivec4> ) : Node.<uint>

Clamps four signed integers to the signed 8-bit range and packs them into a `uint`.

**value**

The signed integer vector to clamp and pack.

**Returns:** The packed value.

### .pack4xU8( value : Node.<uvec4> ) : Node.<uint>

Packs the least significant 8 bits of four unsigned integers into a `uint`.

**value**

The unsigned integer vector to pack.

**Returns:** The packed value.

### .pack4xU8Clamp( value : Node.<uvec4> ) : Node.<uint>

Clamps four unsigned integers to the unsigned 8-bit range and packs them into a `uint`.

**value**

The unsigned integer vector to clamp and pack.

**Returns:** The packed value.

### .packHalf2x16( value : Node.<vec2> ) : Node

Converts each component of the vec2 to 16-bit floating-point values. The results are packed into a single unsigned integer.

**value**

The 2-component vector to be packed

### .packNormalToOctahedral( normal : Node.<vec3> ) : Node.<vec2>

Encodes a nonzero direction as signed octahedral coordinates in `[-1, 1]` (Cigolle et al., [A Survey of Efficient Representations for Independent Unit Vectors](https://jcgt.org/published/0003/02/01/), 2014). Store the result in a signed two-channel format such as RG16F or RG16 snorm. The input does not need to be normalized.

**normal**

The nonzero direction to encode.

**Returns:** The signed octahedral coordinates.

### .packNormalToRGB( node : Node.<vec3> ) : Node.<vec3>

Packs a normal vector into a color value.

**node**

The direction to pack.

**Returns:** The color.

### .packSnorm2x16( value : Node.<vec2> ) : Node

Converts each component of the normalized float to 16-bit integer values. The results are packed into a single unsigned integer. round(clamp(c, -1, +1) \* 32767.0)

**value**

The 2-component vector to be packed

### .packSnorm4x8( value : Node.<vec4> ) : Node

Converts each component of the normalized float to 8-bit integer values. The results are packed into a single unsigned integer.

**value**

The 4-component vector to be packed

### .packUnorm2x16( value : Node.<vec2> ) : Node

Converts each component of the normalized float to 16-bit integer values. The results are packed into a single unsigned integer. round(clamp(c, 0, +1) \* 65535.0)

**value**

The 2-component vector to be packed

### .packUnorm4x8( value : Node.<vec4> ) : Node

Converts each component of the normalized float to 8-bit integer values. The results are packed into a single unsigned integer.

**value**

The 4-component vector to be packed

### .parabola( x : Node.<float>, k : Node.<float> ) : Node.<float>

A function that remaps the `[0,1]` interval into the `[0,1]` interval. The corners are mapped to `0` and the center to `1`. Reference: [https://iquilezles.org/articles/functions/](https://iquilezles.org/articles/functions/).

**x**

The value to remap.

**k**

Allows to control the remapping functions shape by rising the parabola to a power `k`.

**Returns:** The remapped value.

### .parallaxBarrierPass( scene : Scene, camera : Camera ) : ParallaxBarrierPassNode

TSL function for creating an parallax barrier pass node.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

### .parallaxUV( uv : Node.<vec2>, scale : Node.<vec2> ) : Node.<vec2>

TSL function for computing parallax uv coordinates.

**uv**

A uv node.

**scale**

A scale node.

**Returns:** Parallax uv coordinates.

### .parameter( type : string, name : string ) : ParameterNode

TSL function for creating a parameter node.

**type**

The type of the node.

**name**

The name of the parameter in the shader.

### .pass( scene : Scene, camera : Camera, options : Object ) : PassNode

TSL function for creating a pass node.

**scene**

A reference to the scene.

**camera**

A reference to the camera.

**options**

Options for the internal render target.

### .passTexture( pass : PassNode, texture : Texture ) : PassTextureNode

TSL function for creating a pass texture node.

**pass**

The pass node.

**texture**

The output texture.

### .pcurve( x : Node.<float>, a : Node.<float>, b : Node.<float> ) : Node.<float>

A function that remaps the `[0,1]` interval into the `[0,1]` interval. A generalization of the `parabola()`. Keeps the corners mapped to 0 but allows the control of the shape one either side of the curve. Reference: [https://iquilezles.org/articles/functions/](https://iquilezles.org/articles/functions/).

**x**

The value to remap.

**a**

First control parameter.

**b**

Second control parameter.

**Returns:** The remapped value.

### .permute( x : Node.<vec4> ) : Node.<vec4>

Permutation polynomial for noise generation.

**x**

Input vector.

**Returns:** Permuted vector.

### .perspectiveDepthToViewZ( depth : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a perspective depth value to a viewZ value.

**depth**

The perspective depth.

**near**

The camera's near value.

**far**

The camera's far value.

### .pixelationPass( scene : Scene, camera : Camera, pixelSize : number, normalEdgeStrength : Node.<float> | number, depthEdgeStrength : Node.<float> | number ) : PixelationPassNode

TSL function for creating a pixelation render pass node for post processing.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

**pixelSize**

The pixel size.

Default is `6`.

**normalEdgeStrength**

The normal edge strength.

Default is `0.3`.

**depthEdgeStrength**

The depth edge strength.

Default is `0.4`.

### .pmremTexture( value : Texture, uvNode : Node.<vec3>, levelNode : Node.<float> ) : PMREMNode

TSL function for creating a PMREM node.

**value**

The input texture.

**uvNode**

The world space sampling direction.

Default is `null`.

**levelNode**

The roughness in the `[0, 1]` range, converted to a mip level internally.

Default is `null`.

### .pointShadow( light : PointLight, shadow : PointLightShadow ) : PointShadowNode

TSL function for creating an instance of `PointShadowNode`.

**light**

The shadow casting point light.

**shadow**

An optional point light shadow.

Default is `null`.

**Returns:** The created point shadow node.

### .posterize( sourceNode : Node, stepsNode : Node ) : Node

TSL function for creating a posterize effect which reduces the number of colors in an image, resulting in a more blocky and stylized appearance.

**sourceNode**

The input color.

**stepsNode**

Controls the intensity of the posterization effect. A lower number results in a more blocky appearance.

**Returns:** The posterized color.

### .pow( x : Node | number, y : Node | number ) : Node

Return the value of the first parameter raised to the power of the second one.

**x**

The first parameter.

**y**

The second parameter.

### .pow2( x : Node | number ) : Node

Returns the square of the parameter.

**x**

The first parameter.

### .pow3( x : Node | number ) : Node

Returns the cube of the parameter.

**x**

The first parameter.

### .pow4( x : Node | number ) : Node

Returns the fourth power of the parameter.

**x**

The first parameter.

### .premultipliedGaussianBlur( node : Node.<vec4>, directionNode : Node.<(vec2|float)>, sigma : number ) : GaussianBlurNode

TSL function for creating a gaussian blur node for post processing with enabled premultiplied alpha.

**node**

The node that represents the input of the effect.

**directionNode**

Defines the direction and radius of the blur.

**sigma**

Controls the kernel of the blur filter. Higher values mean a wider blur radius.

**Deprecated:** since r180. Use \`gaussianBlur()\` with \`premultipliedAlpha: true\` option instead.

### .premultiplyAlpha( color : Node.<vec4> ) : Node.<vec4>

Premultiplies the RGB channels of a color by its alpha channel.

This function is useful for converting a non-premultiplied alpha color into a premultiplied alpha format, where the RGB values are scaled by the alpha value. Premultiplied alpha is often used in graphics rendering for certain operations, such as compositing and image processing.

**color**

The input color with non-premultiplied alpha.

**Returns:** The color with premultiplied alpha.

### .projectionDepth( depth : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for retrieving the depth value as produced by the camera's projection matrix.

**depth**

The depth value.

**near**

The camera's near value.

**far**

The camera's far value.

### .property( type : string, name : string, placeholderNode : Node ) : PropertyNode

TSL function for creating a property node.

**type**

The type of the node.

**name**

The name of the property in the shader.

Default is `null`.

**placeholderNode**

The placeholder node if not assigned.

Default is `null`.

### .quadBroadcast( e : Node | number, id : Node.<(uint|int)> | number ) : Node

Broadcasts e from the quad invocation with id equal to id.

**e**

The value to broadcast.

**id**

The quad invocation id to broadcast from.

**Returns:** The broadcast value.

### .quadSwapDiagonal( e : Node | number ) : Node

Swaps e between invocations in the quad diagonally.

**e**

The value to swap from the current invocation.

**Returns:** The value received from the swap operation.

### .quadSwapX( e : Node | number ) : Node

Swaps e between invocations in the quad in the X direction.

**e**

The value to swap from the current invocation.

**Returns:** The value received from the swap operation.

### .quadSwapY( e : Node | number ) : Node

Swaps e between invocations in the quad in the Y direction.

**e**

The value to swap from the current invocation.

**Returns:** The value received from the swap operation.

### .radialBlur( textureNode : Node.<vec4>, options : Object ) : Node.<vec4>

This TSL function blurs an image in a circular pattern, radiating from a configurable center point in screen space.

Radial blurs can be used for different kind of effects like producing simple faked lighting effects also known as "light shafts". The major limitation of this specific usage is the center point can only be defined in 2D so the effect does not honor the depth of 3D objects. Consequently, it is not intended for physically correct lit scenes.

**textureNode**

The texture node that should be blurred.

**options**

Additional options for the radial blur effect.

Default is `{}`.

**center**

The center of the light in screen uvs.

Default is `vec2(0.5, 0.5)`.

**weight**

Base weight factor for each sample in the range `[0,1]`.

Default is `float(0.9)`.

**decay**

Decreases the weight factor so each iteration adds less to the sum. Must be in the range `[0,1]`. If you increase the sample count, you have to increase this option as well to avoid a darking effect.

Default is `float(0.95)`.

**count**

The number if iterations. Should be in the range `[16,64]`.

Default is `int(32)`.

**exposure**

Exposure control of the blur.

Default is `float(5)`.

**Returns:** The blurred texture node.

### .radians( x : Node | number ) : Node

Converts a quantity in degrees to radians.

**x**

The input in degrees.

### .rand( uv : Node.<vec2> ) : Node.<float>

Returns a random value for the given uv.

**uv**

The uv node.

### .range( minNode : number | Color | Vector2 | Vector3 | Vector4, maxNode : number | Color | Vector2 | Vector3 | Vector4 ) : RangeNode

TSL function for creating a range node. The bounds must be constant values, uniforms or other dynamic nodes are not supported.

**minNode**

The lower bound of the range.

**maxNode**

The upper bound of the range.

### .rangeFogFactor( near : Node, far : Node )

Constructs a new range factor node.

**near**

Defines the near value.

**far**

Defines the far value.

### .reciprocal( x : Node | number ) : Node

Returns the reciprocal of the parameter `(1/x)`.

**x**

The parameter.

### .reference( name : string, type : string, object : Object ) : ReferenceBaseNode

TSL function for creating a reference base node.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**object**

The object the property belongs to.

### .reference( name : string, type : string, object : Object ) : ReferenceNode

TSL function for creating a reference node.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**object**

The object the property belongs to.

### .referenceAttribute( name : string, type : string, object : Object ) : ReferenceAttributeNode

TSL function for creating a reference attribute node.

**name**

The name of the property the node refers to.

**type**

The node type. Inferred from the attribute if not set.

Default is `null`.

**object**

The object the property belongs to. The rendered object if not set.

Default is `null`.

### .referenceBuffer( name : string, type : string, count : number, object : Object ) : ReferenceBaseNode

TSL function for creating a reference base node. Use this function if you want need a reference to an array-like property that should be represented as a uniform buffer.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**count**

The number of value inside the array-like object.

**object**

An array-like object the property belongs to.

### .referenceBuffer( name : string, type : string, count : number, object : Object ) : ReferenceNode

TSL function for creating a reference node. Use this function if you want need a reference to an array-like property that should be represented as a uniform buffer.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**count**

The number of value inside the array-like object.

**object**

An array-like object the property belongs to.

### .reflect( I : Node.<(vec2|vec3|vec4)>, N : Node.<(vec2|vec3|vec4)> ) : Node.<(vec2|vec3|vec4)>

Calculates the reflection direction for an incident vector.

**I**

The incident vector.

**N**

The normal vector.

### .reflector( parameters : Object ) : ReflectorNode

TSL function for creating a reflector node.

**parameters**

An object holding configuration parameters.

Default is `{}`.

**target**

The 3D object the reflector is linked to.

Default is `new Object3D()`.

**resolutionScale**

The resolution scale.

Default is `1`.

**generateMipmaps**

Whether mipmaps should be generated or not.

Default is `false`.

**bounces**

Whether reflectors can render other reflector nodes or not.

Default is `true`.

**depth**

Whether depth data should be generated or not.

Default is `false`.

**samples**

Anti-Aliasing samples of the internal render-target.

**defaultTexture**

The default texture.

**reflector**

The reflector base node.

### .refract( I : Node.<(vec2|vec3|vec4)>, N : Node.<(vec2|vec3|vec4)>, eta : Node.<float> ) : Node.<(vec2|vec3|vec4)>

Calculates the refraction direction for an incident vector.

**I**

The incident vector.

**N**

The normal vector.

**eta**

The ratio of indices of refraction.

### .reinhardToneMapping( color : Node.<vec3>, exposure : Node.<float> ) : Node.<vec3>

Reinhard tone mapping.

Reference: [https://www.cs.utah.edu/docs/techreports/2002/pdf/UUCS-02-001.pdf](https://www.cs.utah.edu/docs/techreports/2002/pdf/UUCS-02-001.pdf)

**color**

The color that should be tone mapped.

**exposure**

The exposure.

**Returns:** The tone mapped color.

### .remap( node : Node, inLowNode : Node, inHighNode : Node, outLowNode : Node, outHighNode : Node ) : Node

This node allows to remap a node value from one range into another. E.g a value of `0.4` in the range `[ 0.3, 0.5 ]` should be remapped into the normalized range `[ 0, 1 ]`. `remap` takes care of that and converts the original value of `0.4` to `0.5`.

**node**

The node that should be remapped.

**inLowNode**

The source or current lower bound of the range.

**inHighNode**

The source or current upper bound of the range.

**outLowNode**

The target lower bound of the range.

Default is `float(0)`.

**outHighNode**

The target upper bound of the range.

Default is `float(1)`.

### .remapClamp( node : Node, inLowNode : Node, inHighNode : Node, outLowNode : Node, outHighNode : Node ) : Node

This node allows to remap a node value from one range into another but with enabled clamping. E.g a value of `0.4` in the range `[ 0.3, 0.5 ]` should be remapped into the normalized range `[ 0, 1 ]`. `remapClamp` takes care of that and converts the original value of `0.4` to `0.5`.

**node**

The node that should be remapped.

**inLowNode**

The source or current lower bound of the range.

**inHighNode**

The source or current upper bound of the range.

**outLowNode**

The target lower bound of the range.

Default is `float(0)`.

**outHighNode**

The target upper bound of the range.

Default is `float(1)`.

### .renderOutput( color : Node, toneMapping : number, outputColorSpace : string, dithering : boolean ) : RenderOutputNode

TSL function for creating a render output node.

**color**

The color node to process.

**toneMapping**

The tone mapping type.

Default is `null`.

**outputColorSpace**

The output color space.

Default is `null`.

**dithering**

Whether to apply dithering or not.

Default is `null`.

### .rendererReference( name : string, type : string, renderer : Renderer ) : RendererReferenceNode

TSL function for creating a renderer reference node.

**name**

The name of the property the node refers to.

**type**

The uniform type that should be used to represent the property value.

**renderer**

The renderer the property belongs to. When no renderer is set, the node refers to the renderer of the current state.

Default is `null`.

### .replaceDefaultUV( callback : function, node : Node ) : ContextNode

Replaces the default UV coordinates used in texture lookups.

```js
material.contextNode = replaceDefaultUV( ( textureNode ) => {
	// ...
	return customUVCoordinates;
} );
```

**callback**

A callback that receives the texture node and must return the new uv coordinates.

**node**

An optional node to which the context will be applied.

Default is `null`.

**Returns:** A context node that replaces the default UV coordinates.

### .reprojectedBeauty( beautyPass : PassNode, prePass : PassNode ) : ReprojectedBeautyNode

TSL function for creating a reprojected beauty node.

**beautyPass**

The beauty pass. It is rendered after the effect.

**prePass**

The pre-pass providing the depth and a `velocity` output with `vec3( velocity, velocityViewZ )`.

### .retroPass( scene : Scene, camera : Camera, options : Object ) : RetroPassNode

Creates a new RetroPassNode instance for PS1-style rendering.

The retro pass applies vertex snapping, affine texture mapping, and low-resolution rendering to achieve an authentic PlayStation 1 aesthetic. Combine with other post-processing effects like dithering, posterization, and scanlines for full retro look.

```js
// Combined with other effects
let pipeline = retroPass( scene, camera );
pipeline = bayerDither( pipeline, 32 );
pipeline = posterize( pipeline, 32 );
renderPipeline.outputNode = pipeline;
```

**scene**

The scene to render.

**camera**

The camera to render from.

**options**

Additional options for the retro pass.

Default is `{}`.

**affineDistortion**

An optional node to apply affine distortion to UVs.

Default is `null`.

**Returns:** A new RetroPassNode instance.

### .rgbShift( node : Node.<vec4>, amount : number | Node.<float>, angle : number | Node.<float> ) : RGBShiftNode

TSL function for creating a RGB shift or split effect for post processing.

**node**

The node that represents the input of the effect.

**amount**

The amount of the RGB shift.

Default is `0.005`.

**angle**

Defines in which direction colors are shifted.

Default is `0`.

### .rotate( positionNode : Node, rotationNode : Node, order : string ) : RotateNode

TSL function for creating a rotate node.

**positionNode**

The position node.

**rotationNode**

Represents the rotation that is applied to the position node. Depending on whether the position data are 2D or 3D, the rotation is expressed a single float value or an Euler value.

**order**

The Euler rotation order. Only used for 3D rotation.

Default is `'XYZ'`.

### .rotateUV( uv : Node.<vec2>, rotation : Node.<float>, center : Node.<vec2> ) : Node.<vec2>

Rotates the given uv coordinates around a center point

**uv**

The uv coordinates.

**rotation**

The rotation defined in radians.

**center**

The center of rotation

Default is `vec2(0.5)`.

**Returns:** The rotated uv coordinates.

### .roughnessToMip( roughness : Node.<float>, maxLod : Node.<float> ) : Node.<float>

Returns the mip level of a PMREM that has been prefiltered for the given roughness. Uses the inverse of `PMREMGenerator.lodToRoughness()`.

**roughness**

The roughness.

**maxLod**

The last mip level of the PMREM.

See:

*   [Filament: perceptualRoughnessToLod()](https://github.com/google/filament/blob/main/shaders/src/surface_light_indirect.fs)

**Returns:** The mip level.

### .round( x : Node | number ) : Node

Rounds the parameter to the nearest integer.

**x**

The parameter.

### .rtt( node : Node, width : number, height : number, options : Object ) : RTTNode

TSL function for creating a RTT node.

**node**

The node to render a texture with.

**width**

The width of the internal render target. If no width is applied, the render target is automatically resized.

Default is `null`.

**height**

The height of the internal render target.

Default is `null`.

**options**

The options for the internal render target.

Default is `{}`.

**type**

The texture type.

Default is `HalfFloatType`.

**autoUpdate**

Whether the texture should automatically be updated or not.

Default is `true`.

**resolutionScale**

The resolution scale.

Default is `1`.

### .sRGBTransferEOTF( color : Node.<vec3> ) : Node.<vec3>

Converts the given color value from sRGB to linear-sRGB color space.

**color**

The sRGB color.

**Returns:** The linear-sRGB color.

### .sRGBTransferOETF( color : Node.<vec3> ) : Node.<vec3>

Converts the given color value from linear-sRGB to sRGB color space.

**color**

The linear-sRGB color.

**Returns:** The sRGB color.

### .safeHalfFloat( color : Node.<vec4> ) : Node.<vec4>

Sanitizes the given color so it is safe for half float render targets. NaN and negative values become `0`, values above the half float range, including infinity, become `65504`.

**color**

The color to sanitize.

**Returns:** The sanitized color.

### .sampler( value : TextureNode | Texture ) : Node

Converts a texture or texture node to a sampler.

**value**

The texture or texture node to convert.

### .samplerComparison( value : TextureNode | Texture ) : Node

Converts a texture or texture node to a sampler comparison.

**value**

The texture or texture node to convert.

### .saturate( value : Node | number ) : Node

Constrains a value between `0` and `1`.

**value**

The value to constrain.

### .saturation( color : Node.<vec3>, adjustment : Node.<float>, luminanceCoefficients : Node.<vec3> ) : Node.<vec3>

Super-saturates or desaturates the given RGB color.

**color**

The input color.

**adjustment**

Specifies the amount of the conversion. A value under `1` desaturates the color, a value over `1` super-saturates it.

Default is `1`.

**luminanceCoefficients**

The luminance coefficients. By default predefined values of the current working color space are used.

**Returns:** The saturated color.

### .scanlines( color : Node.<vec3>, intensity : Node.<float>, count : Node.<float>, speed : Node.<float>, coord : Node.<vec2> ) : Node.<vec3>

Applies scanline effect to simulate CRT monitor horizontal lines with animation.

**color**

The input color.

**intensity**

The intensity of the scanlines (0-1).

Default is `0.3`.

**count**

The number of scanlines (typically matches vertical resolution).

Default is `240`.

**speed**

The scroll speed of scanlines (0 = static, 1 = normal CRT roll).

Default is `0.0`.

**coord**

The UV coordinates to use for scanlines.

Default is `uv()`.

**Returns:** The color with scanlines applied.

### .select( condNode : Node, ifNode : Node, elseNode : Node ) : ConditionalNode

TSL function for creating a conditional node.

**condNode**

The node that defines the condition.

**ifNode**

The node that is evaluate when the condition ends up `true`.

**elseNode**

The node that is evaluate when the condition ends up `false`.

Default is `null`.

### .sepia( color : Node.<vec4> ) : Node.<vec4>

Applies a sepia effect to the given color node.

**color**

The color node to apply the sepia for.

**Returns:** The updated color node.

### .setName( node : Node, name : string ) : ContextNode

TSL function for defining a name for the context value for a given node.

**node**

The node whose context should be modified.

**name**

The name to set.

### .shadow( light : Light, shadow : LightShadow ) : ShadowNode

TSL function for creating an instance of `ShadowNode`.

**light**

The shadow casting light.

**shadow**

The light shadow.

**Returns:** The created shadow node.

### .shapeCircle( coord : Node.<vec2> ) : Node.<float>

Generates a circle based on the uv coordinates.

**coord**

The uv to generate the circle.

Default is `uv()`.

**Returns:** The circle shape.

### .sharedUniformGroup( name : string, order : number, updateType : string | null ) : UniformGroupNode

TSL function for creating a shared uniform group node with the given name and order.

**name**

The name of the uniform group node.

**order**

Influences the internal sorting.

Default is `0`.

**updateType**

The update type of the uniform group node.

Default is `null`.

### .sharpen( node : Node.<vec4>, sharpness : number | Node.<float>, denoise : boolean | Node.<bool> ) : SharpenNode

TSL function for creating a sharpen node for post processing.

**node**

The node that represents the input of the effect.

**sharpness**

Sharpening strength. 0 = maximum, 2 = none.

Default is `0.2`.

**denoise**

Whether to attenuate sharpening in noisy areas.

Default is `false`.

### .shiftLeft( a : Node, b : Node ) : OperatorNode

Shifts a node to the left.

**a**

The node to shift.

**b**

The value to shift.

### .shiftRight( a : Node, b : Node ) : OperatorNode

Shifts a node to the right.

**a**

The node to shift.

**b**

The value to shift.

### .sign( x : Node | number ) : Node

Extracts the sign of the parameter.

**x**

The parameter.

### .sin( x : Node | number ) : Node

Returns the sine of the parameter.

**x**

The parameter.

### .sinc( x : Node.<float>, k : Node.<float> ) : Node.<float>

A phase shifted sinus curve that starts at zero and ends at zero, with bouncing behavior. Reference: [https://iquilezles.org/articles/functions/](https://iquilezles.org/articles/functions/).

**x**

The value to compute the sin for.

**k**

Controls the amount of bounces.

**Returns:** The result value.

### .sinh( x : Node | number ) : Node

Returns the hyperbolic sine of the parameter.

**x**

The parameter.

### .skinning( skinnedMesh : SkinnedMesh )

TSL function representing the standard skeletal animation vertex shader setup. Transforms positionLocal, normalLocal, and tangentLocal in-place.

**skinnedMesh**

The skinned mesh.

### .sky( directionNode : Node.<vec3> ) : SkyNode

TSL function that creates a sky node, sampling the sky in the given direction.

**directionNode**

The direction to sample the sky in.

### .smaa( node : Node.<vec4> ) : SMAANode

TSL function for creating a SMAA node for anti-aliasing via post processing.

**node**

The node that represents the input of the effect.

### .smoothstep( low : Node | number, high : Node | number, x : Node | number ) : Node

Performs a Hermite interpolation between two values.

**low**

The value of the lower edge of the Hermite function.

**high**

The value of the upper edge of the Hermite function.

**x**

The source value for interpolation.

### .smoothstepElement( x : Node | number, low : Node | number, high : Node | number ) : Node

Alias for `smoothstep()` with a different parameter order.

**x**

The source value for interpolation.

**low**

The value of the lower edge of the Hermite function.

**high**

The value of the upper edge of the Hermite function.

### .snoise( v : Node.<vec3> ) : Node.<float>

3D Simplex noise implementation in TSL.

**v**

Input coordinate vector.

**Returns:** Simplex noise value.

### .snoiseVec3( x : Node.<vec3> ) : Node.<vec3>

3D Simplex noise vector. Returns a vec3 containing three independent noise samples.

**x**

Input coordinate vector.

**Returns:** Vector of three noise values.

### .sobel( node : Node.<vec4> ) : SobelOperatorNode

TSL function for creating a sobel operator node which performs edge detection with a sobel filter.

**node**

The node that represents the input of the effect.

### .spherizeUV( uv : Node.<vec2>, strength : Node.<float>, center : Node.<vec2> ) : Node.<vec2>

Applies a spherical warping effect to the given uv coordinates.

**uv**

The uv coordinates.

**strength**

The strength of the effect.

**center**

The center point

Default is `vec2(0.5)`.

**Returns:** The updated uv coordinates.

### .spritesheetUV( countNode : Node.<vec2>, uvNode : Node.<vec2>, frameNode : Node.<float> ) : Node.<vec2>

TSL function for computing texture coordinates for animated sprite sheets.

```js
const uvNode = spritesheetUV( vec2( 6, 6 ), uv(), time.mul( animationSpeed ) );
material.colorNode = texture( spriteSheet, uvNode );
```

**countNode**

The node that defines the number of sprites in the x and y direction (e.g 6x6).

**uvNode**

The uv node.

Default is `uv()`.

**frameNode**

The node that defines the current frame/sprite.

Default is `float(0)`.

### .sqrt( x : Node | number ) : Node

Returns the square root of the parameter.

**x**

The parameter.

### .ssaaPass( scene : Scene, camera : Camera ) : SSAAPassNode

TSL function for creating a SSAA pass node for Supersampling Anti-Aliasing.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

### .ssao( depthNode : Node.<float>, normalNode : Node.<vec3>, camera : Camera ) : SSAONode

TSL function for creating a fast screen-space ambient occlusion (SSAO) effect.

**depthNode**

A node that represents the scene's depth.

**normalNode**

A node that represents the scene's normals.

**camera**

The camera the scene is rendered with.

### .ssgi( beautyNode : TextureNode, depthNode : TextureNode, normalNode : TextureNode, camera : Camera ) : SSGINode

TSL function for creating a SSGI effect.

**beautyNode**

The texture node that represents the input of the effect.

**depthNode**

A texture node that represents the scene's depth.

**normalNode**

A texture node that represents the scene's normals.

**camera**

The camera the scene is rendered with.

### .ssr( colorNode : Node.<vec4>, depthNode : Node.<float>, normalNode : Node.<vec3>, options : SSRNodeOptions ) : SSRNode

TSL function for creating screen space reflections (SSR).

**colorNode**

The node that represents the beauty pass.

**depthNode**

A node that represents the beauty pass's depth.

**normalNode**

A node that represents the beauty pass's unit view-space normals.

**options**

Optional inputs for material data.

### .sss( depthNode : TextureNode, camera : Camera, mainLight : DirectionalLight ) : SSSNode

TSL function for creating a SSS effect.

**depthNode**

A texture node that represents the scene's depth.

**camera**

The camera the scene is rendered with.

**mainLight**

The main directional light of the scene.

### .stack( parent : StackNode ) : StackNode

TSL function for creating a stack node.

**parent**

The parent stack node.

Default is `null`.

### .step( edge : Node | number, x : Node | number ) : Node

Generate a step function by comparing two values. Returns `0` if `x < edge`, otherwise `1`. When method chained, the receiver is `x`: `x.step( edge )`.

**edge**

The edge value.

**x**

The value to compare.

### .stepElement( x : Node | number, edge : Node | number ) : Node

Alias for `step()` with a different parameter order.

**x**

The source value for interpolation.

**edge**

The edge value.

### .stereoPass( scene : Scene, camera : Camera ) : StereoPassNode

TSL function for creating a stereo pass node for stereoscopic rendering.

**scene**

The scene to render.

**camera**

The camera to render the scene with.

### .storage( value : StorageBufferAttribute | StorageInstancedBufferAttribute | BufferAttribute, type : string | Struct ) : StorageBufferNode

TSL function for creating a storage buffer node.

**value**

The buffer data.

**type**

The buffer type (e.g. `'vec3'`).

Default is `null`.

### .storageBarrier() : BarrierNode

TSL function for creating a storage barrier. All invocations must wait for each access to variables within the 'storage' address space to complete before the barrier can be passed.

### .storageStruct( value : StorageBufferAttribute, structType : Struct ) : StorageStructNode

TSL function for creating a storage struct node.

**value**

The buffer data.

**structType**

The struct type of the buffer.

### .storageTexture( value : StorageTexture, uvNode : Node.<(uvec2|uvec3)>, storeNode : Node ) : StorageTextureNode

TSL function for creating a storage texture node.

**value**

The storage texture.

**uvNode**

The integer texel coordinates (not normalized uvs).

Default is `null`.

**storeNode**

The value node that should be stored in the texture.

Default is `null`.

### .storageTexture3D( value : Storage3DTexture, uvNode : Node.<uvec3>, storeNode : Node ) : StorageTexture3DNode

TSL function for creating a 3D storage texture node.

**value**

The 3D storage texture.

**uvNode**

The integer texel coordinates (not normalized uvs).

Default is `null`.

**storeNode**

The value node that should be stored in the texture.

Default is `null`.

### .struct( membersLayout : Object, name : string ) : function

TSL function for creating a struct node.

**membersLayout**

The layout of the struct members.

**name**

The name of the struct.

Default is `null`.

**Returns:** The struct function.

### .sub( a : Node, b : Node, …params : Node ) : OperatorNode

Returns the subtraction of two or more value.

**a**

The first input.

**b**

The second input.

**params**

Additional input parameters.

### .subBuild( node : Node, name : string, type : string ) : Node

Creates a new sub-build node.

**node**

The node to be built in the sub-build.

**name**

The name of the sub-build.

**type**

The type of the node, if known.

Default is `null`.

**Returns:** A node object wrapping the SubBuildNode instance.

### .subgroupAdd( e : Node | number ) : Node

A reduction that adds e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The accumulated result of the reduction operation.

### .subgroupAll( e : Node.<bool> ) : Node.<bool>

Returns true if e is true for all active invocations in the subgroup.

**e**

The predicate provided by the current invocation.

**Returns:** The result of the computation.

### .subgroupAnd( e : Node | number ) : Node

A reduction that performs a bitwise and of e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The result of the reduction operation.

### .subgroupAny( e : Node.<bool> ) : Node.<bool>

Returns true if e is true for any active invocation in the subgroup

**e**

The predicate provided by the current invocation.

**Returns:** The result of the computation.

### .subgroupBallot( pred : Node.<bool> ) : Node.<uvec4>

Returns a set of bitfields where the bit corresponding to subgroup\_invocation\_id is 1 if pred is true for that active invocation and 0 otherwise.

**pred**

A boolean that sets the bit corresponding to the invocations subgroup invocation id.

**Returns:**

*   A bitfield corresponding to the pred value of each subgroup invocation.

### .subgroupBroadcast( e : Node | number, id : Node.<(uint|int)> | number ) : Node

Broadcasts e from the invocation whose subgroup\_invocation\_id matches id, to all active invocations.

**e**

The value to broadcast from subgroup invocation 'id'.

**id**

The subgroup invocation to broadcast from.

**Returns:** The broadcast value.

### .subgroupBroadcastFirst( e : Node | number ) : Node

Broadcasts e from the active invocation with the lowest subgroup\_invocation\_id in the subgroup to all other active invocations.

**e**

The value to broadcast from the lowest subgroup invocation.

**Returns:** The broadcast value.

### .subgroupElect() : Node.<bool>

Returns true if this invocation has the lowest subgroup\_invocation\_id among active invocations in the subgroup.

**Returns:** The result of the computation.

### .subgroupExclusiveAdd( e : Node | number ) : Node

An exclusive scan that returns the sum of e for all active invocations with subgroup\_invocation\_id less than this invocation.

**e**

The value provided to the exclusive scan by the current invocation.

**Returns:** The accumulated result of the exclusive scan operation.

### .subgroupExclusiveMul( e : Node | number ) : Node

An exclusive scan that returns the product of e for all active invocations with subgroup\_invocation\_id less than this invocation.

**e**

The value provided to the exclusive scan by the current invocation.

**Returns:** The accumulated result of the exclusive scan operation.

### .subgroupInclusiveAdd( e : Node | number ) : Node

An inclusive scan returning the sum of e for all active invocations with subgroup\_invocation\_id less than or equal to this invocation.

**e**

The value provided to the inclusive scan by the current invocation.

**Returns:** The accumulated result of the inclusive scan operation.

### .subgroupInclusiveMul( e : Node | number ) : Node

An inclusive scan returning the product of e for all active invocations with subgroup\_invocation\_id less than or equal to this invocation.

**e**

The value provided to the inclusive scan by the current invocation.

**Returns:** The accumulated result of the inclusive scan operation.

### .subgroupMax( e : Node | number ) : Node

A reduction that performs a max of e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The result of the reduction operation.

### .subgroupMin( e : Node | number ) : Node

A reduction that performs a min of e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The result of the reduction operation.

### .subgroupMul( e : Node | number ) : Node

A reduction that multiplies e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The accumulated result of the reduction operation.

### .subgroupOr( e : Node | number ) : Node

A reduction that performs a bitwise or of e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The result of the reduction operation.

### .subgroupShuffle( v : Node | number, id : Node.<(uint|int)> | number ) : Node

Returns v from the active invocation whose subgroup\_invocation\_id matches id

**v**

The value to return from subgroup invocation id.

**id**

The subgroup invocation which returns the value v.

**Returns:** The broadcast value.

### .subgroupShuffleDown( v : Node | number, delta : Node.<uint> | number ) : Node

Returns v from the active invocation whose subgroup\_invocation\_id matches subgroup\_invocation\_id + delta

**v**

The value to return from subgroup invocation subgroup\_invocation\_id + delta.

**delta**

A value that offsets the current subgroup invocation.

**Returns:** The broadcast value.

### .subgroupShuffleUp( v : Node | number, delta : Node.<uint> | number ) : Node

Returns v from the active invocation whose subgroup\_invocation\_id matches subgroup\_invocation\_id - delta

**v**

The value to return from subgroup invocation subgroup\_invocation\_id - delta.

**delta**

A value that offsets the current subgroup invocation.

**Returns:** The broadcast value.

### .subgroupShuffleXor( v : Node | number, mask : Node.<uint> | number ) : Node

Returns v from the active invocation whose subgroup\_invocation\_id matches subgroup\_invocation\_id ^ mask.

**v**

The value to return from subgroup invocation id^mask.

**mask**

A bitmask that determines the target invocation via a XOR operation.

**Returns:** The broadcast value.

### .subgroupXor( e : Node | number ) : Node

A reduction that performs a bitwise xor of e among all active invocations and returns that result.

**e**

The value provided to the reduction by the current invocation.

**Returns:** The result of the reduction operation.

### .sunShadow( light : SunLight, shadow : SunLightShadow ) : SunShadowNode

TSL function for creating an instance of `SunShadowNode`.

**light**

The shadow casting sun light.

**shadow**

An optional sun light shadow.

Default is `null`.

**Returns:** The created sun shadow node.

### .taau( beautyNode : TextureNode, depthNode : TextureNode, velocityNode : TextureNode, camera : Camera ) : TAAUNode

TSL function for creating a TAAU node for Temporal Anti-Aliasing Upscaling.

**beautyNode**

The texture node that represents the input of the effect.

**depthNode**

A node that represents the scene's depth.

**velocityNode**

A node that represents the scene's velocity.

**camera**

The camera the scene is rendered with.

### .tan( x : Node | number ) : Node

Returns the tangent of the parameter.

**x**

The parameter.

### .tanh( x : Node | number ) : Node

Returns the hyperbolic tangent of the parameter.

**x**

The parameter.

### .temporalDenoise( node : Node, options : Object ) : DenoiseNode

TSL function for creating a denoise node that accumulates a noisy screen-space effect in time before filtering it, see [DenoiseNode](DenoiseNode.html). It needs `velocity`.

**node**

The noisy input.

**options**

The guides and options, see [DenoiseNode](DenoiseNode.html).

Default is `{}`.

### .texture( value : Texture | TextureNode, uvNode : Node.<(vec2|vec3)>, levelNode : Node.<int>, biasNode : Node.<float> ) : TextureNode

TSL function for creating a texture node or sample a texture node already existing.

**value**

The texture.

Default is `EmptyTexture`.

**uvNode**

The uv node.

Default is `null`.

**levelNode**

The level node.

Default is `null`.

**biasNode**

The bias node.

Default is `null`.

### .texture3D( value : Data3DTexture, uvNode : Node.<vec3>, levelNode : Node.<int> ) : Texture3DNode

TSL function for creating a 3D texture node.

**value**

The 3D texture.

**uvNode**

The uv node.

Default is `null`.

**levelNode**

The level node.

Default is `null`.

### .texture3DLevel( value : Data3DTexture, uvNode : Node.<vec3>, levelNode : Node.<int> ) : Texture3DNode

TSL function for creating a 3D texture node that samples a specific mip level.

**value**

The 3D texture.

**uvNode**

The uv node.

**levelNode**

The level node.

### .texture3DLoad( value : Data3DTexture, uvNode : Node.<(ivec3|uvec3)>, levelNode : Node.<int> ) : Texture3DNode

TSL function for creating a texture node that fetches/loads texels without interpolation.

**value**

The 3D texture.

**uvNode**

The integer texel coordinates (not normalized uvs).

Default is `null`.

**levelNode**

The level node.

Default is `null`.

### .textureBarrier() : BarrierNode

TSL function for creating a texture barrier. All invocations must wait for each access to variables within the 'texture' address space to complete before the barrier can be passed.

### .textureBase( value : Texture, uvNode : Node.<(vec2|vec3)>, levelNode : Node.<int>, biasNode : Node.<float> ) : TextureNode

TSL function for creating a texture node.

**value**

The texture.

**uvNode**

The uv node.

Default is `null`.

**levelNode**

The level node.

Default is `null`.

**biasNode**

The bias node.

Default is `null`.

### .textureBicubic( textureNode : TextureNode, strength : Node.<float> ) : Node

Applies mipped bicubic texture filtering to the given texture node.

**textureNode**

The texture node that should be filtered. It must define an explicit uv node, e.g. `texture( map, uv() )`.

**strength**

The LOD to sample from, as a fraction in the range `[0, 1]` of the texture's max mip level (`0` samples the base level).

**Returns:** The filtered texture sample.

### .textureBicubicLevel( textureNode : TextureNode, lodNode : Node.<float> ) : Node

Applies mipped bicubic texture filtering to the given texture node.

**textureNode**

The texture node that should be filtered. It must define an explicit uv node, e.g. `texture( map, uv() )`.

**lodNode**

Defines the LOD to sample from.

**Returns:** The filtered texture sample.

### .textureLoad( value : Texture | TextureNode, uvNode : Node.<(ivec2|uvec2)>, levelNode : Node.<int> ) : TextureNode

TSL function for creating a texture node that fetches/loads texels without interpolation.

**value**

The texture.

Default is `EmptyTexture`.

**uvNode**

The integer texel coordinates (not normalized uvs).

Default is `null`.

**levelNode**

The level node.

Default is `null`.

### .textureMatrix( value : Texture | TextureNode ) : UniformNode.<mat3>

Returns a uniform node for the texture's UV transformation matrix.

If a texture node is given, the matrix follows the node's current texture, e.g. when a material reference swaps the map without rebuilding the shader.

**value**

The texture or texture node that provides the matrix.

**Returns:** The texture's UV transformation matrix.

### .textureSize( textureNode : TextureNode, levelNode : Node.<int> ) : TextureSizeNode

TSL function for creating a texture size node.

**textureNode**

A texture node which size should be retrieved.

**levelNode**

A level node which defines the requested mip.

Default is `null`.

### .textureStore( value : StorageTexture | StorageTextureNode, uvNode : Node.<(uvec2|uvec3)>, storeNode : Node ) : StorageTextureNode

TSL function for storing a value in a storage texture.

Unlike [storageTexture](TSL.html#storageTexture), this function also accepts an existing storage texture node and is intended for performing the store operation itself.

**value**

The storage texture or storage texture node.

**uvNode**

The integer texel coordinates (not normalized uvs).

**storeNode**

The value node that should be stored in the texture.

Default is `null`.

### .toneMapping( mapping : number, exposure : Node.<float> | number, color : Node.<vec3> | Color ) : ToneMappingNode.<vec3>

TSL function for creating a tone mapping node.

**mapping**

The tone mapping type.

**exposure**

The tone mapping exposure.

Default is `toneMappingExposure`.

**color**

The color node to process. Defaults to the current context color.

### .toonOutlinePass( scene : Scene, camera : Camera, color : Color, thickness : number, alpha : number ) : ToonOutlinePassNode

TSL function for creating a toon outline pass node.

**scene**

A reference to the scene.

**camera**

A reference to the camera.

**color**

Defines the outline's color.

Default is `new Color( 0, 0, 0 )`.

**thickness**

Defines the outline's thickness.

Default is `0.003`.

**alpha**

Defines the outline's alpha. Enables alpha blending when set.

Default is `null`.

### .traa( beautyNode : TextureNode, depthNode : TextureNode, velocityNode : TextureNode, camera : Camera ) : TRAANode

TSL function for creating a TRAA node for Temporal Reprojection Anti-Aliasing.

**beautyNode**

The texture node that represents the input of the effect.

**depthNode**

A node that represents the scene's depth.

**velocityNode**

A node that represents the scene's velocity.

**camera**

The camera the scene is rendered with.

### .transformDirection( direction : Node.<(vec2|vec3|vec4)>, matrix : Node.<(mat2|mat3|mat4)> ) : Node

Transforms the direction of a vector by a matrix and then normalizes the result.

**direction**

The direction vector.

**matrix**

The transformation matrix.

### .transformNormal( normal : Node.<vec3>, matrix : Node.<(mat3|mat4)> ) : Node.<vec3>

Transforms the normal by the normal matrix of the given matrix and then normalizes the result.

**normal**

The normal.

**matrix**

The matrix.

Default is `modelWorldMatrix`.

**Returns:** The transformed normal.

### .transformNormalByInverseViewMatrix( normal : Node.<vec3>, viewMatrix : Node.<(mat3|mat4)> ) : Node.<vec3>

Transforms a normal vector by the inverse of the view matrix and then normalizes the result.

The upper-left 3x3 of the view matrix is assumed to be orthonormal, so post-multiplying by the view matrix is equivalent to pre-multiplying by its inverse.

**normal**

The normal vector, given in view space.

**viewMatrix**

The view matrix.

**Returns:** The normal vector in world space.

### .transformNormalByViewMatrix( normal : Node.<vec3>, viewMatrix : Node.<(mat3|mat4)> ) : Node.<vec3>

Transforms a normal vector by the view matrix and then normalizes the result.

The upper-left 3x3 of the view matrix is assumed to be orthonormal, so the normal can be transformed directly without involving the normal matrix.

**normal**

The normal vector, given in world space.

**viewMatrix**

The view matrix.

**Returns:** The normal vector in view space.

### .transformNormalToView( normal : Node.<vec3> ) : Node.<vec3>

Transforms the given normal from local to view space.

**normal**

The normal.

**Returns:** The transformed normal.

### .transition( nodeA : Node.<vec4>, nodeB : Node.<vec4>, mixTextureNode : Node.<vec4>, mixRatio : Node.<float> | number, threshold : Node.<float> | number, useTexture : Node.<float> | number ) : TransitionNode

TSL function for creating a transition node for post processing.

**nodeA**

A texture node that represents the beauty pass of the first scene.

**nodeB**

A texture node that represents the beauty pass of the second scene.

**mixTextureNode**

A texture that defines how the transition effect should look like.

**mixRatio**

The interpolation factor that controls the mix.

**threshold**

Can be used to tweak the linear interpolation.

**useTexture**

Whether `mixTextureNode` should influence the transition or not.

### .transpose( x : Node.<(mat2|mat3|mat4)> ) : Node

Returns the transpose of a matrix.

**x**

The parameter.

### .triNoise3D( position : Node.<vec3>, speed : Node.<float>, time : Node.<float> ) : Node.<float>

Generates a noise value from the given position, speed and time parameters.

**position**

The position.

**speed**

The speed.

**time**

The time.

**Returns:** The generated noise.

### .triplanarTexture( textureXNode : Node, textureYNode : Node, textureZNode : Node, scaleNode : Node.<float>, positionNode : Node.<vec3>, normalNode : Node.<vec3> ) : Node.<vec4>

TSL function for creating a triplanar textures node.

**textureXNode**

First texture node.

**textureYNode**

Second texture node. When not set, the shader will sample from `textureXNode` instead.

Default is `null`.

**textureZNode**

Third texture node. When not set, the shader will sample from `textureXNode` instead.

Default is `null`.

**scaleNode**

The scale node.

Default is `float(1)`.

**positionNode**

Vertex positions in local space.

Default is `positionLocal`.

**normalNode**

Normals in local space.

Default is `normalLocal`.

### .triplanarTextures( textureXNode : Node, textureYNode : Node, textureZNode : Node, scaleNode : Node.<float>, positionNode : Node.<vec3>, normalNode : Node.<vec3> ) : Node.<vec4>

TSL function for creating a triplanar textures node.

Can be used for triplanar texture mapping.

```js
material.colorNode = triplanarTexture( texture( diffuseMap ) );
```

**textureXNode**

First texture node.

**textureYNode**

Second texture node. When not set, the shader will sample from `textureXNode` instead.

Default is `null`.

**textureZNode**

Third texture node. When not set, the shader will sample from `textureXNode` instead.

Default is `null`.

**scaleNode**

The scale node.

Default is `float(1)`.

**positionNode**

Vertex positions in local space.

Default is `positionLocal`.

**normalNode**

Normals in local space.

Default is `normalLocal`.

### .trunc( x : Node | number ) : Node

Truncates the parameter, removing the fractional part.

**x**

The parameter.

### .uintBitsToFloat( value : Node.<uint> ) : BitcastNode

Bitcast an unsigned integer or a vector of unsigned integers to a corresponding float type with the same element size.

**value**

The unsigned integer or vector of unsigned integers to bitcast.

### .uniform( value : any | string, type : string ) : UniformNode

TSL function for creating a uniform node.

**value**

The value of this uniform or your type. Usually a JS primitive or three.js object (vector, matrix, color, texture).

**type**

The node type. If no explicit type is defined, the node tries to derive the type from its value.

### .uniformArray( values : Array.<any>, nodeType : string ) : UniformArrayNode

TSL function for creating an uniform array node.

**values**

Array-like data.

**nodeType**

The data type of the array elements.

### .uniformCubeTexture( value : CubeTexture ) : CubeTextureNode

TSL function for creating a non-mergeable uniform cube texture node.

**value**

The cube texture.

Default is `EmptyTexture`.

### .uniformFlow( node : Node ) : ContextNode

TSL function for defining a uniformFlow context value for a given node.

**node**

The node whose dependencies should all execute within a uniform control-flow path.

### .uniformGroup( name : string, order : number, updateType : string | null ) : UniformGroupNode

TSL function for creating a uniform group node with the given name.

**name**

The name of the uniform group node.

**order**

Influences the internal sorting.

Default is `1`.

**updateType**

The update type of the uniform group node.

Default is `null`.

### .uniformTexture( value : Texture ) : TextureNode

TSL function for creating a non-mergeable uniform texture node.

**value**

The texture.

Default is `EmptyTexture`.

### .unpack4xI8( value : Node.<uint> ) : Node.<ivec4>

Unpacks a `uint` into four sign-extended signed 8-bit integer components.

**value**

The packed value.

**Returns:** The unpacked signed integer vector.

### .unpack4xU8( value : Node.<uint> ) : Node.<uvec4>

Unpacks a `uint` into four zero-extended unsigned 8-bit integer components.

**value**

The packed value.

**Returns:** The unpacked unsigned integer vector.

### .unpackHalf2x16( value : Node.<uint> ) : Node

Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as 16-bit floating-point numbers. Returns a vec2 with both values.

**value**

The unsigned integer to be unpacked

### .unpackNormal( xy : Node.<vec2> ) : Node.<vec3>

Unpacks a tangent space normal, reconstructing the Z component by projecting the X,Y coordinates onto the hemisphere. The X,Y coordinates are expected to be in the \[-1, 1\] range.

**xy**

The X,Y coordinates of the normal.

**Returns:** The resulting normal.

### .unpackOctahedralToNormal( encoded : Node.<vec2> ) : Node.<vec3>

Decodes signed octahedral coordinates into a unit direction.

**encoded**

The signed octahedral coordinates in `[-1, 1]`.

**Returns:** The normalized direction.

### .unpackRGBToNormal( node : Node.<vec3> ) : Node.<vec3>

Unpacks a color value into a normal vector.

**node**

The color to unpack.

**Returns:** The direction.

### .unpackSnorm2x16( value : Node.<uint> ) : Node

Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as normalized signed integers. Returns a vec2 with both values.

**value**

The unsigned integer to be unpacked

### .unpackSnorm4x8( value : Node.<uint> ) : Node

Unpacks a 32-bit unsigned integer into four 8-bit values, interpreted as normalized signed integers. Returns a vec4 with all values.

**value**

The unsigned integer to be unpacked

### .unpackUnorm2x16( value : Node.<uint> ) : Node

Unpacks a 32-bit unsigned integer into two 16-bit values, interpreted as normalized unsigned integers. Returns a vec2 with both values.

**value**

The unsigned integer to be unpacked

### .unpackUnorm4x8( value : Node.<uint> ) : Node

Unpacks a 32-bit unsigned integer into four 8-bit values, interpreted as normalized unsigned integers. Returns a vec4 with all values.

**value**

The unsigned integer to be unpacked

### .unpremultiplyAlpha( color : Node.<vec4> ) : Node.<vec4>

Unpremultiplies the RGB channels of a color by its alpha channel.

This function is useful for converting a premultiplied alpha color back into a non-premultiplied alpha format, where the RGB values are divided by the alpha value. Unpremultiplied alpha is often used in graphics rendering for certain operations, such as compositing and image processing.

**color**

The input color with premultiplied alpha.

**Returns:** The color with non-premultiplied alpha.

### .userData( name : string, inputType : string, userData : Object ) : UserDataNode

TSL function for creating a user data node.

**name**

The property name that should be referenced by the node.

**inputType**

The node data type of the reference.

**userData**

A reference to the `userData` object. If not provided, the `userData` property of the 3D object that uses the node material is evaluated.

### .uv( index : number ) : AttributeNode.<vec2>

TSL function for creating an uv attribute node with the given index.

**index**

The uv index.

Default is `0`.

**Returns:** The uv attribute node.

### .varying( node : Node, name : string ) : VaryingNode

TSL function for creating a varying node.

**node**

The node for which a varying should be created.

**name**

The name of the varying in the shader.

Default is `null`.

### .varyingProperty( type : string, name : string, placeholderNode : Node ) : PropertyNode

TSL function for creating a varying property node.

**type**

The type of the node.

**name**

The name of the varying in the shader.

Default is `null`.

**placeholderNode**

The placeholder node if not assigned.

Default is `null`.

### .vertexColor( index : number ) : VertexColorNode

TSL function for creating a vertex color node. If the geometry has no matching color attribute, the node returns white.

**index**

The attribute index.

Default is `0`.

### .vertexStage( node : Node ) : VaryingNode

Computes a node in the vertex stage.

**node**

The node which should be executed in the vertex stage.

### .vibrance( color : Node.<vec3>, adjustment : Node.<float> ) : Node.<vec3>

Selectively enhance the intensity of less saturated RGB colors. Can result in a more natural and visually appealing image with enhanced color depth compared to [saturation](TSL.html#saturation).

**color**

The input color.

**adjustment**

Controls the intensity of the vibrance effect.

Default is `0`.

**Returns:** The updated color.

### .viewZToLogarithmicDepth( viewZ : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a viewZ value to a logarithmic depth value.

**viewZ**

The viewZ node.

**near**

The camera's near value.

**far**

The camera's far value.

### .viewZToOrthographicDepth( viewZ : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a viewZ value to an orthographic depth value.

**viewZ**

The viewZ node.

**near**

The camera's near value.

**far**

The camera's far value.

### .viewZToPerspectiveDepth( viewZ : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a viewZ value to a perspective depth value.

Note: {link https://twitter.com/gonnavis/status/1377183786949959682}.

**viewZ**

The viewZ node.

**near**

The camera's near value.

**far**

The camera's far value.

### .viewZToReversedOrthographicDepth( viewZ : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a viewZ value to a reversed orthographic depth value.

**viewZ**

The viewZ node.

**near**

The camera's near value.

**far**

The camera's far value.

### .viewZToReversedPerspectiveDepth( viewZ : Node.<float>, near : Node.<float>, far : Node.<float> ) : Node.<float>

TSL function for converting a viewZ value to a reversed perspective depth value.

**viewZ**

The viewZ node.

**near**

The camera's near value.

**far**

The camera's far value.

### .viewportDepthTexture( uvNode : Node, levelNode : Node, depthTexture : DepthTexture ) : ViewportDepthTextureNode

TSL function for a viewport depth texture node.

**uvNode**

The uv node.

Default is `screenUV`.

**levelNode**

The level node.

Default is `null`.

**depthTexture**

A depth texture. If not provided, a depth texture is created automatically.

Default is `null`.

### .viewportMipTexture( uvNode : Node, levelNode : Node, framebufferTexture : Texture ) : ViewportTextureNode

TSL function for creating a viewport texture node with enabled mipmap generation.

**uvNode**

The uv node.

Default is `screenUV`.

**levelNode**

The level node.

Default is `null`.

**framebufferTexture**

A framebuffer texture holding the viewport data. If not provided, a framebuffer texture is created automatically.

Default is `null`.

### .viewportOpaqueMipTexture( uv : Node, level : Node ) : ViewportTextureNode

TSL function for creating a viewport texture node with enabled mipmap generation. The texture should only contain the opaque rendering objects.

This should be used just in transparent or transmissive materials.

**uv**

The uv node.

Default is `screenUV`.

**level**

The level node.

Default is `null`.

### .viewportSafeUV( uv : Node.<vec2> ) : Node.<vec2>

A special version of a screen uv function that involves a depth comparison when computing the final uvs. The function mitigates visual errors when using viewport texture nodes for refraction purposes. Without this function objects in front of a refractive surface might appear on the refractive surface which is incorrect.

**uv**

Optional uv coordinates. By default `screenUV` is used.

**Returns:** The update uv coordinates.

### .viewportSharedTexture( uvNode : Node, levelNode : Node ) : ViewportSharedTextureNode

TSL function for creating a shared viewport texture node.

**uvNode**

The uv node.

Default is `screenUV`.

**levelNode**

The level node.

Default is `null`.

### .viewportTexture( uvNode : Node, levelNode : Node, framebufferTexture : Texture ) : ViewportTextureNode

TSL function for creating a viewport texture node.

**uvNode**

The uv node.

Default is `screenUV`.

**levelNode**

The level node.

Default is `null`.

**framebufferTexture**

A framebuffer texture holding the viewport data. If not provided, a framebuffer texture is created automatically.

Default is `null`.

### .vignette( color : Node.<vec3>, intensity : Node.<float>, smoothness : Node.<float>, coord : Node.<vec2> ) : Node.<vec3>

Applies vignette effect to darken the edges of the screen.

**color**

The input color.

**intensity**

The intensity of the vignette (0-1).

Default is `0.4`.

**smoothness**

The smoothness of the vignette falloff.

Default is `0.5`.

**coord**

The UV coordinates to use for vignette calculation.

Default is `uv()`.

**Returns:** The color with vignette applied.

### .vogelDiskSample( sampleIndex : Node.<int>, samplesCount : Node.<int>, phi : Node.<float> ) : Node.<vec2>

Vogel disk sampling for uniform circular distribution.

This function generates sample points distributed uniformly on a disk using the golden angle, resulting in an efficient low-discrepancy sequence for sampling. The rotation parameter (phi) allows randomizing the pattern per-pixel when combined with IGN.

**sampleIndex**

The index of the current sample (0-based).

**samplesCount**

The total number of samples.

**phi**

Rotation angle in radians (typically from IGN \* 2π).

**Returns:** A 2D point on the unit disk.

### .vxgi( depthNode : TextureNode, normalNode : TextureNode, scene : Scene, camera : Camera, resolution : number ) : VXGINode

TSL function for creating a voxel GI effect.

**depthNode**

A texture node that represents the scene's depth.

**normalNode**

A texture node that represents the scene's view space normals.

**scene**

The scene to voxelize.

**camera**

The camera the scene is rendered with.

**resolution**

Number of voxels along the longest axis of the volume. Should not exceed `256`, higher values exceed the maximum storage buffer size of the voxelizer.

Default is `128`.

### .wgsl( src : string, includes : Array.<Node> ) : CodeNode

TSL function for creating a WGSL code node.

**src**

The native code.

**includes**

An array of includes.

### .workgroupArray( type : string, count : number ) : WorkgroupInfoNode

TSL function for creating a workgroup info node. Creates a new 'workgroup' scoped array buffer.

**type**

The data type of a 'workgroup' scoped buffer element.

**count**

The number of elements in the buffer.

Default is `0`.

### .workgroupBarrier() : BarrierNode

TSL function for creating a workgroup barrier. All compute shader invocations must wait for each invocation within a workgroup to complete before the barrier can be surpassed.

### .workingToColorSpace( node : Node, targetColorSpace : string ) : ColorSpaceNode

TSL function for converting a given color node from the current working color space to the given color space.

**node**

Represents the node to convert.

**targetColorSpace**

The target color space.

### .xor( a : Node, b : Node ) : OperatorNode

Performs logical XOR on two nodes.

**a**

The first input.

**b**

The second input.

## Type Definitions

### .ConstantsInterpolationSamplingMode

Represents the different interpolation sampling modes.

**NORMAL**  
string

Normal sampling mode.

**CENTROID**  
string

Centroid sampling mode.

**SAMPLE**  
string

Sample-specific sampling mode.

**FIRST**  
string

Flat interpolation using the first vertex.

**EITHER**  
string

Flat interpolation using either vertex.

### .ConstantsInterpolationSamplingType

Represents the different interpolation sampling types.

**PERSPECTIVE**  
string

Perspective-correct interpolation.

**LINEAR**  
string

Linear interpolation.

**FLAT**  
string

Flat interpolation.

### .ConstantsMouse

This type represents mouse buttons and interaction types in context of controls.

**LEFT**  
number

The left mouse button.

**MIDDLE**  
number

The middle mouse button.

**RIGHT**  
number

The right mouse button.

**ROTATE**  
number

A rotate interaction.

**DOLLY**  
number

A dolly interaction.

**PAN**  
number

A pan interaction.

### .ConstantsRenderObjectRefreshType

Represents the refresh types of render objects.

**NONE**  
number

No refresh required.

**SHARED**  
number

Only shared uniform buffers require an update.

**FULL**  
number

The render object requires a full refresh.

### .ConstantsTimestampQuery

This type represents the different timestamp query types.

**COMPUTE**  
string

A `compute` timestamp query.

**RENDER**  
string

A `render` timestamp query.

### .ConstantsTouch

This type represents touch interaction types in context of controls.

**ROTATE**  
number

A rotate interaction.

**PAN**  
number

A pan interaction.

**DOLLY\_PAN**  
number

The dolly-pan interaction.

**DOLLY\_ROTATE**  
number

A dolly-rotate interaction.

### .DebugConfig

Debug configuration.

**checkShaderErrors**  
boolean

Whether shader errors should be checked or not.

**diagnostics**  
Object

Diagnostics configuration for the shader generation.

###### Properties

**keywords**  
boolean

Whether declaration names that collide with reserved keywords should be renamed or not.

**onNodeBuilderCreated**  
function

A callback function that is executed after a node builder has been created and before it is built.

**onShaderError**  
function

A callback function that is executed when a shader error happens. Only supported with WebGL 2 right now.

**getShaderAsync**  
function

Allows the get the raw shader code for the given scene, camera and 3D object.

### .DenoiseAlphaSource

### .DenoiseMode

### .RecurrentDenoiseNodeOptions

**depth**  
[Node](Node.html).<float>

Scene depth buffer for view-space edge stopping.

Default is `null`.

**normal**  
[Node](Node.html).<vec3>

A sampleable node that returns unit view-space normals for geometric edge stopping.

Default is `null`.

**metalRoughness**  
[Node](Node.html).<vec4>

Roughness/metalness G-buffer for specular edge stopping.

Default is `null`.

**diffuse**  
[Node](Node.html).<vec4>

Scene base color (albedo) G-buffer for chromatic edge stopping.

Default is `null`.

**raw**  
[Node](Node.html).<vec4>

Unfiltered input (e.g. raw SSR/SSGI) for secondary sampling and temporal blend.

Default is `null`.

**hitDistance**  
[Node](Node.html).<float>

Hit distance of the raw input for ray-length edge stopping, a node with `sample( uv )`, e.g. [SSRNode#getHitDistanceNode](SSRNode.html#getHitDistanceNode).

Default is `null`.

**mode**  
[DenoiseMode](global.html#DenoiseMode)

Denoising kernel type.

Default is `'diffuse'`.

**accumulate**  
boolean

When `true`, temporally blend the spatially-denoised result (Karis-style) and write the frame weight for feedback loops. When `false`, only spatial filtering is applied.

Default is `true`.

### .SSRNodeOptions

**stochastic**  
boolean

When `false`, traces a single mirror reflection and softens roughness with a blur pass (first-generation SSR). When `true`, varies the reflection direction per pixel with stochastic GGX rays (second-generation SSR); higher quality on rough/glossy surfaces but noisier, so it expects a temporal/spatial denoiser downstream.

Default is `false`.

**metalnessNode**  
[Node](Node.html).<float>

Per-pixel metalness. Only used when `stochastic=false` with `reflectNonMetals=false` for the non-metal early-out.

Default is `null`.

**roughnessNode**  
[Node](Node.html).<float>

Per-pixel roughness. Drives GGX sampling and the blur mip selection.

Default is `null`.

**reflectNonMetals**  
boolean

Only used when `stochastic=false`. When `false`, non-metallic surfaces are discarded for a noticeable performance gain; set `true` to also reflect dielectrics (e.g. marble, polished wood, plastic).

Default is `false`.

**binaryRefine**  
boolean

Sub-step binary-search refinement of detected hits. Compile-time constant (baked into the shader at construction).

Default is `false`.

**camera**  
[Camera](Camera.html)

Camera the scene is rendered with. Inferred from the color pass when omitted.

Default is `null`.

### .ShadowMapConfig

Shadow map configuration

**enabled**  
boolean

Whether to globally enable shadows or not.

**transmitted**  
boolean

Whether to enable light transmission through non-opaque materials.

**type**  
number

The shadow map type.

### .TemporalReprojectMode

### .TemporalReprojectNodeOptions

**mode**  
[TemporalReprojectMode](global.html#TemporalReprojectMode)

`diffuse` for SSGI/scene colour; `specular` for SSR reflections.

Default is `'diffuse'`.

**hitPointReprojection**  
boolean

Parallax hit-point reprojection (specular mode only). Defaults to `true` in specular mode.

**accumulate**  
boolean

When `true`, history is stored in this pass (classic temporal resolve). When `false`, use [TemporalReprojectNode#setHistoryTexture](TemporalReprojectNode.html#setHistoryTexture) to read history from another pass (e.g. denoise output).

Default is `false`.

**normalDecode**  
function

Decodes a sample of the normal texture into a unit view-space normal. Defaults to [unpackRGBToNormal](TSL.html#unpackRGBToNormal).

**hitDistance**  
[TextureNode](TextureNode.html)

Hit distance of the input at its resolution for the hit-point reprojection (specular mode only), e.g. [SSRNode#getHitDistanceNode](SSRNode.html#getHitDistanceNode).

Default is `null`.

### .XRConfig

XR configuration.

**enabled**  
boolean

Whether to globally enable XR or not.

### .loopBodyCallback( inputs : Object.<string, Node> )

The loop body.

**inputs**

The loop variables of the current `Loop()` call, keyed by their name.

### .onAnimationCallback( time : DOMHighResTimeStamp, frame : XRFrame )

Animation loop parameter of `renderer.setAnimationLoop()`.

**time**

A timestamp indicating the end time of the previous frame's rendering.

**frame**

A reference to the current XR frame. Only relevant when using XR rendering.

### .onErrorCallback( error : Error )

Callback for onError in loaders.

**error**

The error which occurred during the loading process.

### .onProgressCallback( event : ProgressEvent )

Callback for onProgress in loaders.

**event**

An instance of `ProgressEvent` that represents the current loading status.

### .renderObjectFunction( object : Object3D, scene : Scene, camera : Camera, geometry : BufferGeometry, material : Material, group : Object, lightsNode : LightsNode, clippingContext : ClippingContext, passId : string )

Callback for [Renderer#setRenderObjectFunction](Renderer.html#setRenderObjectFunction).

**object**

The 3D object.

**scene**

The scene the 3D object belongs to.

**camera**

The camera the object should be rendered with.

**geometry**

The object's geometry.

**material**

The object's material.

**group**

Only relevant for objects using multiple materials. This represents a group entry from the respective `BufferGeometry`.

**lightsNode**

The current lights node.

**clippingContext**

The clipping context.

**passId**

An optional ID for identifying the pass.

Default is `null`.

### .traverseCallback( node : Node )

Callback for [Node#traverse](Node.html#traverse).

**node**

The current node.