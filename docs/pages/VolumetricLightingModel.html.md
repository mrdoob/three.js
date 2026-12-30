*Inheritance: LightingModel →*

# VolumetricLightingModel

VolumetricLightingModel class extends the LightingModel to implement volumetric lighting effects. This model calculates the scattering and transmittance of light through a volumetric medium. The rays are marched from the camera to the back of the volume. The model supports custom scattering and depth nodes to enhance the lighting effects.

## Constructor

### new VolumetricLightingModel()

## Methods

### .isRequired( lightsNode : LightsNode ) : boolean

Volumes also emit and absorb light when there are no lights.

**lightsNode**

The lights node.

**Overrides:** [LightingModel#isRequired](LightingModel.html#isRequired)

**Returns:** Whether the lighting model is required or not.

## Source

[src/nodes/functions/VolumetricLightingModel.js](https://github.com/mrdoob/three.js/blob/master/src/nodes/functions/VolumetricLightingModel.js)