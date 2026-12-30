// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/**
 * Lo que Windows hace distinto, probado en cualquier sistema (con el sistema inyectado). La guardia de llaves con
 * PowerShell se prueba en hook-llaves.test.ts.
 */
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {afterAll, describe, expect, it} from 'vitest';
import {opcionFiltroEnArchivo} from '../../herramientas/base.ts';
import {borrarBundle, enlazarPublico} from '../../herramientas/lib/bundle.ts';
import {expandirRuta} from '../../herramientas/lib/creador.ts';
import {carpetasWinget, entornoWindows, whisperBajado} from '../../herramientas/lib/entorno-windows.ts';
import {FalloEditor, pasoPara} from '../../herramientas/lib/fallo.ts';
import {FAMILIAS_OFL, instanciaIdentica} from '../../herramientas/lib/fuentes-ofl.ts';
import {WHISPER_PROBADO} from '../../herramientas/instalar.ts';
import {comandoTsx, modeloParaWhisper, promptParaWhisper} from '../../herramientas/lib/plataforma.ts';
import {topeWhisperMs} from '../../herramientas/transcribir.ts';
import {renombrar} from '../../herramientas/lib/renombrar.ts';

const casa = mkdtempSync(join(tmpdir(), 'vea-windows-'));
afterAll(() => rmSync(casa, {recursive: true, force: true}));

function archivo(...partes: string[]): string {
	const ruta = join(casa, ...partes);
	mkdirSync(dirname(ruta), {recursive: true});
	writeFileSync(ruta, '');
	return ruta;
}

describe('lo recién instalado se ve sin reiniciar Claude', () => {
	const local = join(casa, 'Local');
	const paquetes = join(local, 'Microsoft', 'WinGet', 'Packages');

	it('sin nada instalado no agrega nada', () => {
		expect(carpetasWinget({LOCALAPPDATA: local}, casa)).toEqual([]);
		expect(whisperBajado({}, casa)).toBeNull();
	});

	it('encuentra los paquetes aunque winget no haya podido crear sus accesos (usuario sin permisos)', () => {
		const ff = archivo('Local', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_x', 'ffmpeg-8-full_build', 'bin', 'ffmpeg.exe');
		const uv = archivo('Local', 'Microsoft', 'WinGet', 'Packages', 'astral-sh.uv_x', 'uv.exe');
		archivo('Local', 'Microsoft', 'WinGet', 'Packages', 'Otro.Cosa_x', 'otro.exe');
		expect(existsSync(paquetes)).toBe(true);
		expect(carpetasWinget({LOCALAPPDATA: local}, casa)).toEqual([dirname(ff), dirname(uv)]);
	});

	it('whisper: el más nuevo; una variable que ya sirve manda y una rota no', () => {
		const viejo = archivo('.cache', 'video-editor', 'whisper', 'b1', 'Release', 'whisper-cli.exe');
		const nuevo = archivo('.cache', 'video-editor', 'whisper', 'b2', 'Release', 'whisper-cli.exe');
		utimesSync(viejo, 1000, 1000);
		expect(whisperBajado({}, casa)).toBe(nuevo);
		const e = entornoWindows({Path: 'C:\\Windows', LOCALAPPDATA: local, EDITOR_WHISPER_CLI: join(casa, 'no-existe.exe')}, casa);
		expect(e.EDITOR_WHISPER_CLI).toBe(nuevo);
		expect(e.EDITOR_VAD_CLI).toBe(join(dirname(nuevo), 'whisper-vad-speech-segments.exe'));
		expect(e.Path!.split(';')[0]).toBe('C:\\Windows');
		expect(e.Path!.split(';')).toHaveLength(3);
		expect(e.PATH).toBeUndefined();
		expect(entornoWindows({PATH: '', EDITOR_WHISPER_CLI: viejo}, casa).EDITOR_WHISPER_CLI).toBe(viejo);
	});
});

describe('whisper con acentos en la ruta', () => {
	it('el respaldo es de las releases oficiales y trae su huella', () => {
		for (const [nombre, a] of Object.entries(WHISPER_PROBADO)) {
			expect(a.url).toBe(`https://github.com/ggml-org/whisper.cpp/releases/download/${a.tag}/${nombre}`);
			expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
		}
	});

	it('en Windows corre desde la carpeta del modelo; en Mac, igual que siempre', () => {
		const ruta = 'C:\\Users\\José Peña\\.cache\\video-editor\\modelos\\ggml-large-v3.bin';
		expect(modeloParaWhisper(ruta, 'windows')).toEqual({arg: 'ggml-large-v3.bin', cwd: 'C:\\Users\\José Peña\\.cache\\video-editor\\modelos'});
		expect(modeloParaWhisper('/m/x.bin', 'mac')).toEqual({arg: '/m/x.bin'});
		expect(promptParaWhisper('México, año', 'windows')).toBe('Mexico, ano');
		expect(promptParaWhisper('México, año', 'mac')).toBe('México, año');
	});
});

describe('guardar un archivo que otro programa tiene abierto', () => {
	const ocupado = () => Object.assign(new Error('EPERM'), {code: 'EPERM'});

	it('reintenta y, si se suelta, sigue', () => {
		let veces = 0;
		renombrar('a', 'b', {plataforma: 'win32', esperar: () => {}, mover: () => { if (++veces < 3) throw ocupado(); }});
		expect(veces).toBe(3);
	});

	it('si no se suelta, dice qué cerrar; otros errores y otros sistemas no reintentan', () => {
		const op = {plataforma: 'win32', esperar: () => {}, mover: () => { throw ocupado(); }};
		expect(() => renombrar('a', '/x/final-v1.mp4', op)).toThrow(/cierra final-v1\.mp4/);
		let veces = 0;
		expect(() => renombrar('a', 'b', {...op, plataforma: 'darwin', mover: () => { veces++; throw ocupado(); }})).toThrow('EPERM');
		expect(veces).toBe(1);
		expect(() => renombrar('a', 'b', {...op, mover: () => { throw Object.assign(new Error('nada'), {code: 'ENOENT'}); }})).toThrow('nada');
	});
});

describe('borrar lo temporal nunca toca los proyectos', () => {
	function bundle() {
		const carpetas = mkdtempSync(join(casa, 'proyecto-'));
		for (const d of ['proyectos', 'biblioteca']) {
			mkdirSync(join(carpetas, d));
			writeFileSync(join(carpetas, d, 'mio.txt'), 'x');
		}
		const publico = join(mkdtempSync(join(casa, 'motor-')), 'public');
		mkdirSync(publico);
		symlinkSync(join(carpetas, 'proyectos'), join(publico, 'p'), 'junction');
		symlinkSync(join(carpetas, 'biblioteca'), join(publico, 'biblioteca'), 'junction');
		const dir = mkdtempSync(join(tmpdir(), 'remotion-webpack-bundle-vea-'));
		enlazarPublico(publico, join(dir, 'public'));
		const intacto = () => ['proyectos', 'biblioteca'].every((d) => readFileSync(join(carpetas, d, 'mio.txt'), 'utf8') === 'x');
		return {dir, intacto};
	}

	it('borra el bundle y deja tus carpetas igual', () => {
		const {dir, intacto} = bundle();
		expect(readFileSync(join(dir, 'public', 'p', 'mio.txt'), 'utf8')).toBe('x');
		borrarBundle(dir);
		expect(existsSync(dir)).toBe(false);
		expect(intacto()).toBe(true);
	});

	it('si un acceso no se deja quitar, no borra la carpeta', () => {
		const {dir, intacto} = bundle();
		borrarBundle(dir, () => { throw new Error('EBUSY'); });
		expect(readdirSync(join(dir, 'public')).sort()).toEqual(['biblioteca', 'p']);
		expect(intacto()).toBe(true);
		borrarBundle(dir);
		expect(existsSync(dir)).toBe(false);
		expect(intacto()).toBe(true);
	});

	it('solo borra bundles de Remotion', () => {
		borrarBundle(casa);
		expect(existsSync(casa)).toBe(true);
	});
});

describe('fuentes', () => {
	it('la original siempre se revisa; la instancia, byte por byte, solo en Mac', () => {
		for (const f of FAMILIAS_OFL) expect(f.sha256Fuente, f.carpeta).toMatch(/^[0-9a-f]{64}$/);
		expect(instanciaIdentica('darwin')).toBe(true);
		expect(instanciaIdentica('win32')).toBe(false);
	});
});

describe('whisper en una computadora lenta', () => {
	it('espera más cuanto más largo es el tramo', () => {
		expect(topeWhisperMs(16)).toBe(15 * 60_000);
		expect(topeWhisperMs(180)).toBe(60 * 60_000);
	});
});

describe('filtro de ffmpeg en un archivo', () => {
	it('usa la opción de cada versión', () => {
		expect(opcionFiltroEnArchivo('ffmpeg version 6.1.1-full_build')).toBe('-filter_complex_script');
		expect(opcionFiltroEnArchivo('ffmpeg version 9.1-full_build-www.gyan.dev')).toBe('-/filter_complex');
		expect(opcionFiltroEnArchivo('ffmpeg version N-129398-gbfce5ca571')).toBe('-/filter_complex');
	});
});

describe('correr otra herramienta del editor', () => {
	it('usa node y el tsx del proyecto, no npx (en Windows es npx.cmd y no arranca sin shell)', () => {
		const c = comandoTsx('herramientas/cortes.ts', ['x', '--velocidad', '1']);
		expect(c.programa).toBe(process.execPath);
		expect(existsSync(c.args[0])).toBe(true);
		expect(c.args.slice(1)).toEqual(['herramientas/cortes.ts', 'x', '--velocidad', '1']);
	});
});

describe('mensajes y rutas', () => {
	it('no manda a usar Homebrew en Windows', () => {
		expect(pasoPara('instala ffmpeg (brew install ffmpeg, lo corres tú)', 'win32')).toBe('instala ffmpeg (winget install Gyan.FFmpeg, lo corres tú)');
		expect(pasoPara('instala ffmpeg (brew install ffmpeg)', 'darwin')).toContain('brew');
		expect(new FalloEditor('x', 'y', 'z', 2).siguientePaso).toBe('z');
	});

	it('entiende ~\\Videos', () => {
		expect(expandirRuta('~\\Videos')).toBe(expandirRuta('~/Videos'));
	});
});
