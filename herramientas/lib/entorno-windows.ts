// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/**
 * Lo que se acaba de instalar en Windows, visible sin abrir otra terminal ni reiniciar Claude Code.
 *
 * winget y `setx` cambian el registro, pero un programa ya abierto (Claude Code) sigue con su PATH de antes: justo después de
 * instalar, el editor diría que faltan ffmpeg, uv o whisper.cpp. Aquí se miran las carpetas donde de verdad quedan:
 *   - %LOCALAPPDATA%\Microsoft\WinGet\Links (los accesos que crea winget);
 *   - %LOCALAPPDATA%\Microsoft\WinGet\Packages\<paquete>\… (si Windows no lo dejó crear accesos: pide modo de
 *     desarrollador o administrador, y entonces winget solo toca el PATH);
 *   - ~/.cache/video-editor/whisper/<release>/… (lo que baja instalar.ts).
 *
 * Lo aplica `correr()` (lib/fallo.ts) al arrancar cada herramienta. Solo usa módulos de Node.
 */
import {existsSync, readdirSync, statSync} from 'node:fs';
import {homedir} from 'node:os';
import {dirname, join} from 'node:path';

type Entorno = Record<string, string | undefined>;

/** Paquetes de winget del editor y el programa que se busca en cada uno. */
const PAQUETES: ReadonlyArray<[prefijo: string, programa: string]> = [
	['Gyan.FFmpeg', 'ffmpeg.exe'],
	['astral-sh.uv', 'uv.exe'],
	['yt-dlp.yt-dlp', 'yt-dlp.exe'],
];

function entradas(dir: string): Array<{nombre: string; carpeta: boolean}> {
	try {
		return readdirSync(dir, {withFileTypes: true}).map((e) => ({nombre: e.name, carpeta: e.isDirectory()}));
	} catch {
		return [];
	}
}

/** Carpeta que trae `programa` dentro de `dir` (hasta `hondo` niveles). */
function carpetaCon(dir: string, programa: string, hondo = 3): string | null {
	const hay = entradas(dir);
	if (hay.some((e) => !e.carpeta && e.nombre.toLowerCase() === programa)) return dir;
	if (hondo <= 0) return null;
	for (const e of hay) {
		const r = e.carpeta ? carpetaCon(join(dir, e.nombre), programa, hondo - 1) : null;
		if (r) return r;
	}
	return null;
}

/** Carpetas de winget que hay que sumar al PATH, en orden: los accesos y después cada paquete. */
export function carpetasWinget(env: Entorno, home: string, existe: (r: string) => boolean = existsSync): string[] {
	const suyo = join(home, 'AppData', 'Local');
	const bases = [...new Set([env.LOCALAPPDATA ?? suyo, suyo])].map((b) => join(b, 'Microsoft', 'WinGet'));
	if (env.ProgramFiles) bases.push(join(env.ProgramFiles, 'WinGet')); // instalado para toda la computadora
	const carpetas: string[] = [];
	for (const base of bases) {
		const links = join(base, 'Links');
		if (existe(links)) carpetas.push(links);
		const instalados = entradas(join(base, 'Packages')).filter((e) => e.carpeta);
		for (const [prefijo, programa] of PAQUETES) {
			for (const p of instalados.filter((e) => e.nombre.startsWith(prefijo))) {
				const c = carpetaCon(join(base, 'Packages', p.nombre), programa);
				if (c) carpetas.push(c);
			}
		}
	}
	return carpetas;
}

/** whisper-cli.exe que bajó instalar.ts (el más nuevo si hay varios), o null. */
export function whisperBajado(env: Entorno, home: string): string | null {
	const modelos = env.EDITOR_MODELOS?.trim() || join(home, '.cache', 'video-editor', 'modelos');
	const raiz = join(dirname(modelos), 'whisper');
	const hallados = entradas(raiz)
		.filter((e) => e.carpeta)
		.map((e) => carpetaCon(join(raiz, e.nombre), 'whisper-cli.exe'))
		.filter((c): c is string => c !== null)
		.map((c) => join(c, 'whisper-cli.exe'));
	return hallados.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0] ?? null;
}

/** El entorno con lo recién instalado. Lo que ya estaba en el PATH o en las variables manda. */
export function entornoWindows(env: Entorno, home: string): Entorno {
	const clave = Object.keys(env).find((k) => k.toLowerCase() === 'path') ?? 'PATH';
	const partes = (env[clave] ?? '').split(';').filter(Boolean);
	for (const c of carpetasWinget(env, home)) if (!partes.some((p) => p.toLowerCase() === c.toLowerCase())) partes.push(c);
	const nuevo: Entorno = {...env, [clave]: partes.join(';')};
	const puesta = env.EDITOR_WHISPER_CLI?.trim();
	const cli = puesta && existsSync(puesta) ? null : whisperBajado(env, home);
	if (cli) {
		nuevo.EDITOR_WHISPER_CLI = cli;
		nuevo.EDITOR_VAD_CLI = join(dirname(cli), 'whisper-vad-speech-segments.exe');
	}
	return nuevo;
}

/** En Windows, deja en `process.env` lo recién instalado; en los demás sistemas no hace nada. */
export function verRecienInstalado(plataforma: string = process.platform): void {
	if (plataforma === 'win32') Object.assign(process.env, entornoWindows({...process.env}, homedir()));
}
