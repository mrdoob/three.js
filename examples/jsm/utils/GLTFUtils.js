// Source metadata shared by GLTFLoader and GLTFExporter.
const gltfMeshGroups = new WeakMap();
const gltfNodes = new WeakMap();

function setGLTFMetadata( object, metadata, value ) {

	const hasMetadata = gltfMeshGroups.has( object ) || gltfNodes.has( object );
	metadata.set( object, value );
	if ( hasMetadata ) return;

	// Keep the metadata out of userData while carrying it through recursive clones.
	const clone = object.clone;
	Object.defineProperty( object, 'clone', {
		configurable: true,
		writable: true,
		value( ...args ) {

			const result = clone.apply( this, args );
			const mesh = gltfMeshGroups.get( this );
			const node = gltfNodes.get( this );

			if ( mesh !== undefined ) setGLTFMetadata( result, gltfMeshGroups, mesh );
			if ( node !== undefined ) setGLTFMetadata( result, gltfNodes, node );

			return result;

		}
	} );

}

export { gltfMeshGroups, gltfNodes, setGLTFMetadata };
