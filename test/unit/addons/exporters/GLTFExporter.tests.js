import { assert, describe, test } from 'vitest';

import { AnimationClip, Mesh, NumberKeyframeTrack } from 'three';
import { GLTFExporter } from '../../../../examples/jsm/exporters/GLTFExporter.js';

describe( 'Addons', () => {

	describe( 'Exporters', () => {

		describe( 'GLTFExporter', () => {

			test( 'mergeMorphTargetTracks resolves both names and indices', () => {

				const mesh = new Mesh();
				mesh.morphTargetDictionary = { Blink: 0, Smile: 1, '0': 2 };
				mesh.morphTargetInfluences = [ 0, 0, 0 ];

				const clip = new AnimationClip( 'expression', - 1, [
					new NumberKeyframeTrack( '.morphTargetInfluences[1]', [ 0, 1 ], [ 0, 1 ] ),
					new NumberKeyframeTrack( '.morphTargetInfluences[Blink]', [ 0, 1 ], [ 1, 0 ] ),
					new NumberKeyframeTrack( '.morphTargetInfluences[0]', [ 0, 1 ], [ 0.5, 0.25 ] )
				] );

				GLTFExporter.Utils.mergeMorphTargetTracks( clip, mesh );

				assert.strictEqual( clip.tracks.length, 1 );
				assert.deepEqual( Array.from( clip.tracks[ 0 ].values ), [ 1, 0, 0.5, 0, 1, 0.25 ] );

			} );

			test( 'mergeMorphTargetTracks rejects invalid indices', () => {

				const mesh = new Mesh();
				mesh.morphTargetDictionary = { Smile: 0 };
				mesh.morphTargetInfluences = [ 0 ];

				for ( const index of [ '1', '-1', '00', 'missing' ] ) {

					const track = new NumberKeyframeTrack( '.morphTargetInfluences[' + index + ']', [ 0, 1 ], [ 0, 1 ] );
					const clip = new AnimationClip( 'expression', - 1, [ track ] );

					assert.throws( () => GLTFExporter.Utils.mergeMorphTargetTracks( clip, mesh ), /Morph target name not found/ );

				}

			} );

		} );

	} );

} );
