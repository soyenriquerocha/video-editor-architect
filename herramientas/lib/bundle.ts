// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/**
 * El `public/` del bundle de Remotion apunta a tus proyectos: aquí se enlaza y, sobre todo, se borra sin
 * tocar jamás lo que hay del otro lado. En Windows los accesos son junctions (cualquier usuario puede crearlas; un symlink
 * pide administrador o modo de desarrollador).
 */
import {lstatSync, readdirSync, realpathSync, mkdirSync, rmSync, symlinkSync, unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve, sep} from 'node:path';

const esEnlace = (ruta: string): boolean => {
	try {
		return lstatSync(ruta).isSymbolicLink();
	} catch {
		return false;
	}
};

const hijos = (dir: string): string[] => {
	try {
		return readdirSync(dir).map((n) => join(dir, n));
	} catch {
		return [];
	}
};

/** false solo si la carpeta existe y no se dejó leer. */
const sePuedeListar = (dir: string): boolean => {
	try {
		readdirSync(dir);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'ENOENT';
	}
};

/** Pone en `destino` un acceso por cada cosa que hay en `publico` (que son accesos a tus carpetas). */
export function enlazarPublico(publico: string, destino: string): void {
	mkdirSync(destino, {recursive: true});
	for (const ruta of hijos(publico)) symlinkSync(realpathSync(ruta), join(destino, ruta.slice(publico.length + 1)), 'junction');
}

/** Borra una carpeta temporal. Si Windows aún la tiene ocupada, reintenta y, si no se puede, solo avisa: no tira el trabajo. */
export function borrarTemporal(dir: string): void {
	try {
		rmSync(dir, {recursive: true, force: true, maxRetries: 8, retryDelay: 200});
	} catch {
		console.error(`Aviso: no pude borrar la carpeta temporal ${dir} (otro programa la tiene abierta). No afecta tu video.`);
	}
}

/** Quita los accesos de `<dir>/public` (o public mismo, si es un enlace). false = quedó alguno puesto. */
export function desenlazarPublico(dir: string, quitar: (ruta: string) => void = unlinkSync): boolean {
	const publico = join(dir, 'public');
	if (!esEnlace(publico) && !sePuedeListar(publico)) return false; // no se sabe qué hay: mejor no borrar
	const accesos = esEnlace(publico) ? [publico] : hijos(publico).filter(esEnlace);
	for (const ruta of accesos) {
		try {
			quitar(ruta);
		} catch {
			// se revisa abajo: si quedó puesto, la carpeta no se borra
		}
	}
	return !accesos.some(esEnlace);
}

/** Borra la carpeta temporal del bundle. Si no pudo quitar todos sus accesos, la deja: adentro se ven tus proyectos. */
export function borrarBundle(dir: string, quitar?: (ruta: string) => void): void {
	const real = resolve(dir);
	if (!real.startsWith(resolve(tmpdir()) + sep) || !real.includes('remotion-webpack-bundle-')) return;
	if (desenlazarPublico(real, quitar)) borrarTemporal(real);
	else console.error(`Aviso: dejé la carpeta temporal ${real} sin borrar porque todavía apunta a tus proyectos. No afecta tu video.`);
}
