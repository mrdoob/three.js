import { BundleGroup, InstancedMesh, MeshStandardMaterial, MeshStandardNodeMaterial, PerspectiveCamera, TorusKnotGeometry } from 'three/webgpu';
import { MeshletDrawingPipeline } from '../../../../examples/jsm/pipelines/MeshletDrawingPipeline.js';

function createRenderer() {

	return {
		_callDepth: 0,
		_compilationPromises: [],
		backend: { isWebGPUBackend: true },
		library: { getMaterialNodeClass: () => MeshStandardNodeMaterial },
		shadowMap: { type: 0 },
		getRenderTarget: () => null,
		getDrawingBufferSize: ( target ) => target.set( 800, 600 ),
		getRenderObjectFunction: () => null,
		contextNode: { getFlowContextData: () => ( {} ) }
	};

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Pipelines', () => {

		QUnit.module( 'Static meshlet bundles', () => {

			QUnit.test( 'static bundles keep their geometry slots until recaptured or relocated', async ( assert ) => {

				const pipeline = new MeshletDrawingPipeline( { lodTransition: 0.15, occlusionCulling: false } );
				const group = new BundleGroup();
				const camera = new PerspectiveCamera();
				const geometry = new TorusKnotGeometry( 1, 0.3, 32, 8 );
				const other = new TorusKnotGeometry( 1, 0.3, 64, 8 );
				const material = new MeshStandardMaterial();
				const first = new InstancedMesh( geometry, material, 2 );

				group.add( first, new InstancedMesh( geometry, material, 2 ), new InstancedMesh( other, material, 2 ) );

				const renderer = createRenderer();
				const bundleList = { begin() {}, push() {}, finish() {} };
				const renderList = { begin() {}, push() {}, pushBundle() {}, finish() {} };
				const clippingContext = { unionPlanes: [], intersectionPlanes: [] };
				let version = - 1;

				renderer._bundleNeedsUpdate = object => object.version !== version;
				renderer._renderLists = { get: () => bundleList };
				renderer._bundles = { get: () => ( {} ) };
				renderer.backend.get = () => ( {} );
				renderer.backend.beginBundle = () => {};

				pipeline.renderer = renderer;

				await pipeline.prepareAsync( group, camera );

				const project = () => {

					pipeline.begin( camera, { frustumArray: null } );
					pipeline.beginRenderList( renderList );
					pipeline.project( group, camera, 0, renderList, clippingContext );
					pipeline.finishRenderList( renderList );
					version = group.version;

				};

				project();

				const record = pipeline._renderListBatches.get( renderList );
				const entry = record.staticGroups.get( group ).entries[ 0 ];
				const culling = record.culling;
				const getGeometry = culling.getGeometry.bind( culling );
				let lookups = 0;

				culling.getGeometry = clusters => {

					lookups ++;
					return getGeometry( clusters );

				};

				project();
				assert.strictEqual( lookups, 0, 'an unchanged capture reuses the geometry table' );
				assert.strictEqual( entry.batch.count, 6, 'the count includes all instances' );
				assert.ok( entry.maxPairChunks > entry.maxChunks, 'transitions reserve the adjacent level' );

				pipeline.lodTransition = 0;
				project();
				assert.strictEqual( entry.maxPairChunks, entry.maxChunks, 'transition changes still update the budget' );

				first.geometry = other;
				first.count = 1;
				group.needsUpdate = true;
				project();
				assert.strictEqual( entry.batch.count, 5, 'recapture updates the number of instances' );
				assert.deepEqual( entry.geometryIndices, [ 1, 0, 1 ], 'recapture updates slots in the existing table' );
				assert.strictEqual( entry.batch.geometryStates[ 1 ].slot, 1, 'subsequent objects shift after the instance count changes' );

				record.needsResize = true;
				project();
				assert.deepEqual( entry.geometryIndices, [ 0, 1, 0 ], 'relocated slots use the rebuilt table' );

				lookups = 0;
				project();
				assert.strictEqual( lookups, 0, 'the relocated capture is reused' );

				pipeline.dispose();
				geometry.dispose();
				other.dispose();
				material.dispose();

			} );

		} );

	} );

} );
