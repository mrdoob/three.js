# Chameleon on a branch

- Creator: Innerscene
- Source: https://www.innerscene.com/tools/library/3d-parts/chameleon-on-a-branch-f4b6a09f
- Original download: https://www.innerscene.com/api/library/chameleon-on-a-branch-f4b6a09f/download
- License: [CC0-1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- Publisher terms: https://www.innerscene.com/tools/library/terms

The supplied GLB is a derivative of the publisher's static model. Its base
colour textures were converted to WebP at quality 90, retaining their original
dimensions. Geometry was not simplified.

Reproduction with glTF Transform 4.5.1:

```sh
gltf-transform webp chameleon-original.glb chameleon.glb --quality 90 --effort 80
```

Original: 18,755,208 bytes, SHA-256
`fe343ebbe17d50415a03fb54c89b0dcc484a3dbe0425a5b79974d75c2a3c6656`.

Derivative: 2,420,728 bytes, SHA-256
`ad569dce5770175440b2525b4dc7f7170c71c22ae891da10f56591ca12e9bf73`.

The example adds granular skin relief and independent eye tracking at runtime.
The skin treatment is an artistic approximation, informed by descriptions of
[granular scales and enlarged tubercles](https://www.sanbi.org/animal-of-the-week/little-karoo-dwarf-chameleon/).
Its scale dimensions are rendering choices, not species measurements.

The model's metre-based geometry establishes the scene's common unit conversion.
The coin's catalogue diameter and the procedural performers use that same
conversion. The macro camera does not enlarge them.

See [source.json](source.json) for both asset records.
