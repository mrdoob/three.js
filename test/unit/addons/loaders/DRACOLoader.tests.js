import { DRACOLoader } from '../../../../examples/jsm/loaders/DRACOLoader.js';

// DRACOLoader copies the decoder library into the source of its workers. This stub takes the place of
// the library and counts the geometries that were created but not destroyed. A geometry lives in the
// heap of the WebAssembly module and is only released by draco.destroy().
//
// The first byte of the data selects the behavior of the stub:
//
// 1 - a mesh whose decoding fails
// 2 - a point cloud whose decoding fails
// 0 - fails with a message that reports the number of geometries that are still alive

const STUB_LIBRARY = `
let alive = 0;

function DracoDecoderModule( config ) {

	const failure = { ok: () => false, error_msg: () => 'stub' };

	const draco = {

		TRIANGULAR_MESH: 1,
		POINT_CLOUD: 2,

		Decoder: function () {

			this.GetEncodedGeometryType = ( array ) => {

				if ( array[ 0 ] === 0 ) throw new Error( 'alive:' + alive );

				return array[ 0 ];

			};

			this.DecodeArrayToMesh = () => failure;
			this.DecodeArrayToPointCloud = () => failure;

		},

		Mesh: function () {

			alive ++;
			this.ptr = 1;

		},

		PointCloud: function () {

			alive ++;
			this.ptr = 1;

		},

		destroy: ( object ) => {

			if ( object instanceof draco.Mesh || object instanceof draco.PointCloud ) alive --;

		}

	};

	config.onModuleLoaded( draco );

}
`;

const MESH = 1;
const POINT_CLOUD = 2;
const REPORT = 0;

// Returns the message of the error that the decoding of the data ends with.

function decode( loader, type ) {

	return new Promise( ( resolve ) => {

		const buffer = new Uint8Array( [ type ] ).buffer;

		loader.parse( buffer, () => resolve( null ), ( error ) => resolve( error.error || error.message ) );

	} );

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'DRACOLoader', () => {

			QUnit.test( 'destroys the geometry of a decoding that fails', async ( assert ) => {

				assert.timeout( 10000 );

				const urls = [
					URL.createObjectURL( new Blob( [ STUB_LIBRARY ] ) ),
					URL.createObjectURL( new Blob( [ new Uint8Array( 8 ) ] ) )
				];

				// a single worker, which holds the count of the stub, decodes all the data

				const loader = new DRACOLoader().setDecoderPath( { js: urls[ 0 ], wasm: urls[ 1 ] } ).setWorkerLimit( 1 );

				try {

					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'No geometry exists at the start.' );

					assert.strictEqual( await decode( loader, MESH ), 'THREE.DRACOLoader: Decoding failed: stub', 'The decoding of the mesh fails.' );
					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The mesh of the failed decoding is destroyed.' );

					assert.strictEqual( await decode( loader, POINT_CLOUD ), 'THREE.DRACOLoader: Decoding failed: stub', 'The decoding of the point cloud fails.' );
					assert.strictEqual( await decode( loader, REPORT ), 'alive:0', 'The point cloud of the failed decoding is destroyed.' );

				} finally {

					loader.dispose();

					urls.forEach( ( url ) => URL.revokeObjectURL( url ) );

				}

			} );

		} );

	} );

} );
