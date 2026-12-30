// 180 cortes cortitos: el filtro de ffmpeg pasa de 32 767 letras, lo que Windows no admite en un comando. Desde la raíz.
import {spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
const slug = process.argv[2];
const c = JSON.parse(readFileSync(`proyectos/${slug}/cortes.json`, 'utf8'));
c.keep = Array.from({length: 180}, (_, i) => ({desde: (i * 4) / 30, hasta: (i * 4 + 3) / 30}));
const ruta = `proyectos/${slug}/muchos-cortes.json`;
writeFileSync(ruta, JSON.stringify(c));
const r = spawnSync(process.execPath, ['node_modules/tsx/dist/cli.mjs', 'herramientas/base.ts', slug, '--cortes', ruta, '--sin-encuadre', '--forzar'], {stdio: 'inherit'});
console.log('MUCHOS CORTES salida', r.status); process.exit(r.status ?? 1);
