// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/**
 * Poner un archivo terminado en su lugar. En Windows el cambio de nombre falla si alguien tiene abierto el destino: el
 * antivirus un instante (se reintenta hasta ~3 s) o un reproductor con el video puesto (se dice cuál cerrar).
 */
import {renameSync} from 'node:fs';
import {basename} from 'node:path';
import {fallo} from './fallo.ts';

const OCUPADO = new Set(['EPERM', 'EACCES', 'EBUSY']);
const esperar = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

export function renombrar(
	origen: string,
	destino: string,
	op: {plataforma?: string; mover?: (a: string, b: string) => void; esperar?: (ms: number) => void} = {},
): void {
	const mover = op.mover ?? renameSync;
	if ((op.plataforma ?? process.platform) !== 'win32') return mover(origen, destino);
	for (let intento = 1; ; intento++) {
		try {
			return mover(origen, destino);
		} catch (error) {
			if (!OCUPADO.has((error as NodeJS.ErrnoException).code ?? '')) throw error;
			if (intento === 8) throw fallo(`guardar ${basename(destino)}`, 'Windows dice que otro programa lo tiene abierto', `cierra ${basename(destino)} si lo estás viendo y vuelve a correr este paso`, 2, error);
			(op.esperar ?? esperar)(100 * intento);
		}
	}
}
