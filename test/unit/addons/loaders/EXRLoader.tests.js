import { EXRLoader } from '../../../../examples/jsm/loaders/EXRLoader.js';

import { FloatType, HalfFloatType } from '../../../../src/constants.js';
import { DataUtils } from '../../../../src/extras/DataUtils.js';

// Small images written with OpenEXR. R, G and B are HALF, A and Z are FLOAT, ID is UINT.
// R = 0.5 + x / 16, G = 0.5 + y / 16, B = 0.75, A = 0.5
const MIXED_TYPES = {
	ZIP: 'di8xAQIAAABjaGFubmVscwBjaGxpc3QAbgAAAEEAAgAAAAAAAAABAAAAAQAAAEIAAQAAAAAAAAABAAAAAQAAAEcAAQAAAAAAAAABAAAAAQAAAElEAAAAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAABaAAIAAAAAAAAAAQAAAAEAAAAAY29tcHJlc3Npb24AY29tcHJlc3Npb24AAQAAAANkYXRhV2luZG93AGJveDJpABAAAAAAAAAAAAAAAAcAAAAHAAAAZGlzcGxheVdpbmRvdwBib3gyaQAQAAAAAAAAAAAAAAAHAAAABwAAAGxpbmVPcmRlcgBsaW5lT3JkZXIAAQAAAABwaXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/c2NyZWVuV2luZG93Q2VudGVyAHYyZgAIAAAAAAAAAAAAAABzY3JlZW5XaW5kb3dXaWR0aABmbG9hdAAEAAAAAACAP3R5cGUAc3RyaW5nAA0AAABzY2FubGluZWltYWdlAJUBAAAAAAAAAAAAAGEAAAB4XmNoIBEwwIHAB4UHBhccDgRsSFhQMAGL0oaGhgYGNBoOSDQHJyDRnFH34DeHZPfsd0SB1VDldVC6xWUPCtzR0AiGrmj60CG1zamH0s2DxBwYaBok5jTCaDqbAwAfohPe',
	PIZ: 'di8xAQIAAABjaGFubmVscwBjaGxpc3QAbgAAAEEAAgAAAAAAAAABAAAAAQAAAEIAAQAAAAAAAAABAAAAAQAAAEcAAQAAAAAAAAABAAAAAQAAAElEAAAAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAABaAAIAAAAAAAAAAQAAAAEAAAAAY29tcHJlc3Npb24AY29tcHJlc3Npb24AAQAAAARkYXRhV2luZG93AGJveDJpABAAAAAAAAAAAAAAAAcAAAAHAAAAZGlzcGxheVdpbmRvdwBib3gyaQAQAAAAAAAAAAAAAAAHAAAABwAAAGxpbmVPcmRlcgBsaW5lT3JkZXIAAQAAAABwaXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/c2NyZWVuV2luZG93Q2VudGVyAHYyZgAIAAAAAAAAAAAAAABzY3JlZW5XaW5kb3dXaWR0aABmbG9hdAAEAAAAAACAP3R5cGUAc3RyaW5nAA0AAABzY2FubGluZWltYWdlAJUBAAAAAAAAAAAAABIDAAAAB/4HAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAQABAAEAAQABAAEAAQABCwIAAAAAAAAAAAEAxAEAAJcBAAAAAAAAB8GG8GG8G//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////8AFADCGCHFfQYp8B/bbPPbbH/bbPPbbCivwCUaX/tt/6Wl/7bf+JZsdmxRJ73sUSZvZsUSe97//4=',
	PXR24: 'di8xAQIAAABjaGFubmVscwBjaGxpc3QAbgAAAEEAAgAAAAAAAAABAAAAAQAAAEIAAQAAAAAAAAABAAAAAQAAAEcAAQAAAAAAAAABAAAAAQAAAElEAAAAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAABaAAIAAAAAAAAAAQAAAAEAAAAAY29tcHJlc3Npb24AY29tcHJlc3Npb24AAQAAAAVkYXRhV2luZG93AGJveDJpABAAAAAAAAAAAAAAAAcAAAAHAAAAZGlzcGxheVdpbmRvdwBib3gyaQAQAAAAAAAAAAAAAAAHAAAABwAAAGxpbmVPcmRlcgBsaW5lT3JkZXIAAQAAAABwaXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/c2NyZWVuV2luZG93Q2VudGVyAHYyZgAIAAAAAAAAAAAAAABzY3JlZW5XaW5kb3dXaWR0aABmbG9hdAAEAAAAAACAP3R5cGUAc3RyaW5nAA0AAABzY2FubGluZWltYWdlAJUBAAAAAAAAAAAAAE8AAAB4XsWPsQ3AIBDEMsKNkwQkVrvRqZ7Cgg4ed36QrGvPnB/+wkmFj/+2bbuFSpKkeI47WfWNe3C6/8FJVv/WfjrJ6t/aX+Akq797fwf7NTCt',
	B44A: 'di8xAQIAAABjaGFubmVscwBjaGxpc3QAbgAAAEEAAgAAAAAAAAABAAAAAQAAAEIAAQAAAAAAAAABAAAAAQAAAEcAAQAAAAAAAAABAAAAAQAAAElEAAAAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAABaAAIAAAAAAAAAAQAAAAEAAAAAY29tcHJlc3Npb24AY29tcHJlc3Npb24AAQAAAAdkYXRhV2luZG93AGJveDJpABAAAAAAAAAAAAAAAAMAAAADAAAAZGlzcGxheVdpbmRvdwBib3gyaQAQAAAAAAAAAAAAAAADAAAAAwAAAGxpbmVPcmRlcgBsaW5lT3JkZXIAAQAAAABwaXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/c2NyZWVuV2luZG93Q2VudGVyAHYyZgAIAAAAAAAAAAAAAABzY3JlZW5XaW5kb3dXaWR0aABmbG9hdAAEAAAAAACAP3R5cGUAc3RyaW5nAA0AAABzY2FubGluZWltYWdlAJUBAAAAAAAAAAAAAN8AAAAAAAA/AAAAPwAAAD8AAAA/AAAAPwAAAD8AAAA/AAAAPwAAAD8AAAA/AAAAPwAAAD8AAAA/AAAAPwAAAD8AAAA/ugD8uAAPDDCCCCCCCCCCCCAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAADwAAAA8AAAAPAAAuAAOCCDDDDDDDDDDDDAAAIA/AACQPwAAoD8AALA/AACAPwAAkD8AAKA/AACwPwAAgD8AAJA/AACgPwAAsD8AAIA/AACQPwAAoD8AALA/',
	DWAA: 'di8xAQIAAABjaGFubmVscwBjaGxpc3QAbgAAAEEAAgAAAAAAAAABAAAAAQAAAEIAAQAAAAAAAAABAAAAAQAAAEcAAQAAAAAAAAABAAAAAQAAAElEAAAAAAAAAAAAAQAAAAEAAABSAAEAAAAAAAAAAQAAAAEAAABaAAIAAAAAAAAAAQAAAAEAAAAAY29tcHJlc3Npb24AY29tcHJlc3Npb24AAQAAAAhkYXRhV2luZG93AGJveDJpABAAAAAAAAAAAAAAAAcAAAAHAAAAZGlzcGxheVdpbmRvdwBib3gyaQAQAAAAAAAAAAAAAAAHAAAABwAAAGxpbmVPcmRlcgBsaW5lT3JkZXIAAQAAAABwaXhlbEFzcGVjdFJhdGlvAGZsb2F0AAQAAAAAAIA/c2NyZWVuV2luZG93Q2VudGVyAHYyZgAIAAAAAAAAAAAAAABzY3JlZW5XaW5kb3dXaWR0aABmbG9hdAAEAAAAAACAP3R5cGUAc3RyaW5nAA0AAABzY2FubGluZWltYWdlAJUBAAAAAAAAAAAAAM4CAAACAAAAAAAAAAACAAAAAAAAMQAAAAAAAAARAgAAAAAAABEAAAAAAAAAEQAAAAAAAAAGAAAAAAAAAAABAAAAAAAALgAAAAAAAAADAAAAAAAAAAAAAAAAAAAAEgBSABQBRwAkAUIANAFBAAgCeNrlyUERABAABMANZuaqiSCCCCKIIIIIIujBY1+r4GdqaKGHEWZYYYeT1/8CEFtMwQAAAAAP/wAA4AEAAOYAAAAAAAAAE////////////////////////////////////rhf/////////////////////8wb////////////+AT///9Bv/kb///////9qG///3Qb//////////dRv////////////////0b/NG////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+wF/////////////////9YX////////qG/+Rv/kb/////+8b///9Bv3kb95G///zQb/////+8X///1Bf/////////////wBf/////////+lF/////8XF////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////3MQAQQTsUAX0UUa8+ijNYTySPOkrBRgaAvQ0RvHDhUavREcov7gnB4XgEGAPn/3QsYxmfzCd4DIXjaAQYA+f9/AD8APz8EuQE9'
};

function toArrayBuffer( base64 ) {

	return Uint8Array.from( atob( base64 ), c => c.charCodeAt( 0 ) ).buffer;

}

export default QUnit.module( 'Addons', () => {

	QUnit.module( 'Loaders', () => {

		QUnit.module( 'EXRLoader', () => {

			QUnit.test( 'Instancing', ( assert ) => {

				assert.ok( new EXRLoader() instanceof EXRLoader, 'Can instantiate an EXRLoader.' );

			} );

			QUnit.test( 'parses channels of different types', ( assert ) => {

				for ( const compression in MIXED_TYPES ) {

					for ( const type of [ HalfFloatType, FloatType ] ) {

						const loader = new EXRLoader().setDataType( type );
						const { data, width, height } = loader.parse( toArrayBuffer( MIXED_TYPES[ compression ] ) );

						let maxError = 0;

						for ( let i = 0; i < data.length; i ++ ) {

							const x = ( i >> 2 ) % width;
							const y = height - 1 - Math.floor( ( i >> 2 ) / width ); // bottom row first

							const expected = [ 0.5 + x / 16, 0.5 + y / 16, 0.75, 0.5 ][ i % 4 ];
							const actual = ( type === HalfFloatType ) ? DataUtils.fromHalfFloat( data[ i ] ) : data[ i ];

							maxError = Math.max( maxError, Math.abs( actual - expected ) );

						}

						assert.ok( maxError < 0.01, `${ compression }, ${ type === HalfFloatType ? 'HalfFloatType' : 'FloatType' }` );

					}

				}

			} );

			QUnit.test( 'throws if a PIZ block has more data than expected', ( assert ) => {

				const buffer = toArrayBuffer( MIXED_TYPES.PIZ );
				const bytes = new Uint8Array( buffer );
				bytes[ bytes.indexOf( 90 ) + 2 ] = 1; // channel Z: HALF instead of FLOAT

				assert.throws( () => new EXRLoader().parse( buffer ), /hufDecode issues/ );

			} );

		} );

	} );

} );
