// ¿Puede esta cuenta armar el bundle como lo hacía el render (symlinkPublicDir)? Corre desde la raíz del proyecto.
import {createRequire} from 'node:module';
import {mkdtempSync, mkdirSync, symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const raiz = process.cwd();
const d = mkdtempSync(join(tmpdir(), 'enl-')); mkdirSync(join(d, 'a'));
for (const t of ['dir', 'junction']) try { symlinkSync(join(d, 'a'), join(d, t), t); console.log('ENLACE', t, 'si'); } catch (e) { console.log('ENLACE', t, 'no', e.code); }
const {bundle} = createRequire(join(raiz, 'package.json'))('@remotion/bundler');
try { await bundle({entryPoint: join(raiz, 'src', 'index.ts'), rootDir: raiz, publicDir: join(raiz, 'public'), symlinkPublicDir: true, enableCaching: false, onProgress: () => {}}); console.log('BUNDLE COMO ANTES: bien'); }
catch (e) { console.log('BUNDLE COMO ANTES: falla', e.code ?? '', String(e.message).split('\n')[0]); }
