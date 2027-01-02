export const exceptionList = [

	// Take too long
	'webgl_marchingcubes', 				// 1 min
 	'webgl_materials_cubemap_dynamic', 	// 1 min
	'webgl_materials_envmaps_hdr', 		// 1 min
	'webgpu_loader_vdb',				// streams 31 MB of frames

	// Requires HTML-in-Canvas API
	'webgl_materials_texture_html',
	'webgpu_materials_texture_html',

	// Black screen
	'webgpu_postprocessing_ao',
	'webgpu_postprocessing_ssgi',
	'webgpu_postprocessing_ssgi_ballpool',
	'webgpu_postprocessing_traa',
	'webgpu_tsl_vfx_linkedparticles',
	'webgpu_volume_lighting_traa',

	// Timming issues?
	'physics_jolt_instancing',
	'physics_rapier_instancing',
	'webgl_shadowmap',
	'webaudio_visualizer',
	'webgpu_compute_audio',
	'webgpu_compute_cloth',
	'webgpu_compute_particles_fluid',
	'webgpu_compute_sort_bitonic',
	'webgpu_meshlets_ibl', // Rasterizer discrepancies
	'webgpu_storage_buffer',
	'webgpu_tsl_editor',
	'webgpu_tsl_graph',
	'webgpu_tsl_noise_smoothing',
	'webgpu_tsl_test',
	'webxr_vr_video',
	'webgpu_rendertarget_2d-array_3d',
	'webgpu_volume_fire',

	// Need more time to render
	'css3d_mixed',
	'webgl_loader_3dtiles',
	'webgpu_baking_lightmap',
	'webgpu_baking_shadowmap',
	'webgpu_baking_vertex',
	'webgpu_materials_matcap',
	'webgpu_meshlets_city',
	'webgpu_meshlets_impostors',
	'webgpu_meshlets_materials',
	'webgpu_postprocessing_ssr_animation',
	'webgpu_postprocessing_ssr_mirror',
	'webgpu_postprocessing_ssr_stochastic',
	'webgpu_radiance_cascades',
	'webgpu_renderer_pathtracer',
	'webgpu_vxgi_sponza',

	// Incremental light probe baking
	'webgl_lightprobes_sponza',
	'webgpu_baking_lightprobes',
	'webgpu_generator_city', // Sub-pixel coverage of thin high-contrast geometry edges differs across rasterizers #33817
	'webgpu_lightprobes_sponza',
	'webgpu_demo_hall',

	// Video hangs the CI?
	'css3d_youtube',
	'webgl_video_kinect',
	'webgl_video_panorama_equirectangular',

	// Timeout
	'webgl_test_memory2',

	// Webcam
	'webgl_materials_video_webcam'

];

// Wait for two extra seconds without network requests before rendering these examples; they are still tested.
export const slowList = [
	'misc_exporter_gltf', // KTX2 textures are transcoded in workers.
	'misc_exporter_usdz', // Async model decoding.
	'physics_rapier_basic', // Real-time physics and body creation.
	'webgl_buffergeometry_glbufferattribute', // Swaps buffers every two seconds.
	'webgl_loader_gltf_progressive_lod', // Progressive loading.
	'webgl_loader_imagebitmap', // Schedules loading up to 1.9 seconds after startup.
	'webgl_morphtargets_face', // Async model and texture decoding.
	'webgl_performance', // Async shader compilation before the model is added.
	'webgpu_compute_reduce', // The first GPU timing starts after one second and is read back in the rendered frame.
	'webgpu_loader_gltf_compressed', // KTX2 textures are transcoded in workers.
	'webgpu_loader_materialx', // Loads its materials one by one.
	'webgpu_meshlets_instanced', // Async preparation and shader compilation.
	'webgpu_performance' // Async model decoding.
];

// Wait for five extra seconds without network requests: shaders compile asynchronously before the animation loop starts.
export const verySlowList = [
	'webgpu_meshlets_meshes',
	'webgpu_particles_volumetric',
	'webgpu_test_particles_volumetric'
];
