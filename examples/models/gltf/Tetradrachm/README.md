# Siculo-Punic tetradrachm

- Title: Tetradrachm: Head of Tanit-Persephone (obverse); Horse (reverse)
- Collection: Cleveland Museum of Art, accession 1917.980
- Date: c. 350-320 BCE
- Material: Silver
- Catalogue diameter: 25 mm
- Source: https://www.clevelandart.org/art/1917.980
- Original download: https://3d.clevelandart.org/1917.980/mobile/1917.980.glb
- License: [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- Museum policy, including 3D models: https://www.clevelandart.org/open-access

The supplied GLB is an optimized derivative of the museum's scan. The base
colour uses WebP quality 90; the roughness/occlusion texture uses lossless WebP.
Texture dimensions and the original JPEG normal map are retained. Geometry
uses Draco with 16-bit position, normal and texture-coordinate quantization.

Reproduction with glTF Transform 4.5.1:

```sh
gltf-transform webp tetradrachm-original.glb color.glb --quality 90 --effort 80 --slots baseColorTexture
gltf-transform webp color.glb textures.glb --lossless true --effort 80 --slots '{occlusionTexture,metallicRoughnessTexture}'
gltf-transform draco textures.glb tetradrachm.glb --quantize-position 16 --quantize-normal 16 --quantize-texcoord 16 --encode-speed 0
```

Original: 6,990,600 bytes, SHA-256
`659123ad0d49750d061a210b94af9b94a2e71f0bd79c2b1cdc946e76afdadf40`.
This checksum matches the museum's
[API record](https://openaccess-api.clevelandart.org/api/artworks/?accession_number=1917.980&limit=1).

Derivative: 2,052,172 bytes, SHA-256
`6b4b1e6a6451be870268da04e2bccfa2d25788ae1c69f0ee0312091a86b375cb`.

The example uniformly normalizes the scan to its catalogue diameter,
preserving its thickness and relief. The three procedural animals are
original example geometry, with a 1.2 mm rest height.
