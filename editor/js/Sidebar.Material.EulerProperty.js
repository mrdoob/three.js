import * as THREE from 'three';

import { UINumber, UIRow, UIText } from './libs/ui.js';
import { SetMaterialVectorCommand } from './commands/SetMaterialVectorCommand.js';

function SidebarMaterialEulerProperty( editor, property, name ) {

	const signals = editor.signals;

	const container = new UIRow();
	container.add( new UIText( name ).setClass( 'Label' ) );

	const rotationX = new UINumber().setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '50px' ).onChange( onChange );
	const rotationY = new UINumber().setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '50px' ).onChange( onChange );
	const rotationZ = new UINumber().setStep( 10 ).setNudge( 0.1 ).setUnit( '°' ).setWidth( '50px' ).onChange( onChange );
	container.add( rotationX, rotationY, rotationZ );

	let object = null;
	let materialSlot = null;
	let material = null;

	function onChange() {

		const x = rotationX.getValue() * THREE.MathUtils.DEG2RAD;
		const y = rotationY.getValue() * THREE.MathUtils.DEG2RAD;
		const z = rotationZ.getValue() * THREE.MathUtils.DEG2RAD;

		if ( material[ property ].x !== x || material[ property ].y !== y || material[ property ].z !== z ) {

			editor.execute( new SetMaterialVectorCommand( editor, object, property, [ x, y, z ], materialSlot ) );

		}

	}

	function update( currentObject, currentMaterialSlot = 0 ) {

		object = currentObject;
		materialSlot = currentMaterialSlot;

		if ( object === null ) return;
		if ( object.material === undefined ) return;

		material = editor.getObjectMaterial( object, materialSlot );

		if ( property in material ) {

			rotationX.setValue( material[ property ].x * THREE.MathUtils.RAD2DEG );
			rotationY.setValue( material[ property ].y * THREE.MathUtils.RAD2DEG );
			rotationZ.setValue( material[ property ].z * THREE.MathUtils.RAD2DEG );
			container.setDisplay( '' );

		} else {

			container.setDisplay( 'none' );

		}

	}

	//

	signals.objectSelected.add( update );
	signals.materialChanged.add( update );

	return container;

}

export { SidebarMaterialEulerProperty };
