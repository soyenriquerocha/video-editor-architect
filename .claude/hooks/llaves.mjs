// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/**
 * Llaves: nadie lee ~/.config/claude-editor/.env (ni otro .env) ni imprime las llaves del entorno.
 * Keys: nothing reads the keys file (or any other .env) or prints the keys found in environment variables.
 *
 * Lo usa vigilar-bash.mjs para los comandos de Bash y de PowerShell. Es un filtro de texto, no una barrera: en macOS,
 * Linux y WSL2 la barrera es el sandbox. En Windows nativo no hay sandbox y esto es lo único que hay: frena lo directo y
 * lo que pasa por descuido, no un comando escrito a propósito para esquivarlo.
 */
import {dividirSegmentos, quitarHeredocsInofensivos, tokenizar} from './vigilar-bash.mjs';

/** Un archivo .env de verdad (no .env.example ni .env.remotion, que sí van en el repo; tampoco `process.env`). */
const RE_ENV = /(?:^|[\s/"'=:(,@<>])\.env(?:rc)?(?!\.(?:example|sample|template|remotion)\b)(?![\w-])/i;
/** La carpeta de las llaves, o un comodín que la alcanza. */
const RE_CARPETA = /\.config\/+(?:claude-editor|[^\s/;|&]*[*?[{])|claude-editor\/+(?:\.env|\*)/i;
/** `.en?`, `.e*`, `.[e]nv`: el nombre escrito con comodines. */
const RE_ENV_COMODIN = /(?:^|[\s/"'=(,])\.(?:e[*?[]|en[*?[]|\[e\]|\?nv|\{e)/i;
const NOMBRE_LLAVE = String.raw`\w*(?:API_?KEY|TOKEN|SECRET|PASSWORD)\w*`;
/** Solo preguntan por el archivo o escriben texto: pasan sin tubería, subcomando ni redirección hacia las llaves. */
const VERBOS_TRANQUILOS = new Set([
	'ls', 'dir', 'gci', 'get-childitem', 'test', '[', 'test-path', 'stat', 'mkdir', 'echo', 'printf', 'write-host', 'write-output',
]);
/** Leer lo de adentro de muchos archivos a la vez… */
const RE_LEE_TODO = /\b(?:grep|egrep|rg|findstr|select-string|sls|get-content|gc|cat|type|xargs|readalltext)\b|-exec\b/i;
const RE_RECURSIVO = /(?:^|\s)(?:-[a-z]*r[a-z]*|--recursive|\/s)(?=\s|$)|\*\*|\b(?:rg|find)\b/i;
/** …desde tu carpeta de usuario entera (o su .config), no desde una carpeta de adentro. */
const RE_CASA =
	/(?:^|[\s"'(=])(?:~|\$\{?home\}?|\$env:userprofile|%userprofile%|(?:[a-z]:|\/[a-z])?\/users(?:\/[^/\s]+)?)(?:\/\.config)?\/*(?=$|[\s"');|&*])/i;

const AVISO = 'las llaves no son para Claude; para saber si hay una, corre npx tsx herramientas/doctor.ts';

/** Un comando de PowerShell escrito como lo leen las reglas de Bash: `\` separa carpetas y la comilla invertida solo escapa. */
export function comoBash(comando) {
	return comando
		.replace(/`\r?\n/g, ' ')
		.replace(/`/g, '')
		.replace(/\\/g, '/')
		.replace(/(^|[;|\n({])\s*&\s+/g, '$1 ')
		.replace(/\b(npx|node|playwright-cli|powershell|pwsh|cmd)(?:\.(?:cmd|exe|ps1))?\b/gi, (_, n) => n.toLowerCase());
}

/** El texto sin comillas, en las dos lecturas de `\`: la de Windows (separa carpetas) y la de Bash (escapa). */
export function lecturas(texto) {
	const s = texto.replace(/["'][ \t]*\+[ \t]*["']/g, '').replace(/["']/g, '');
	return [...new Set([s.replace(/\\/g, '/'), s.replace(/\\/g, '')])];
}

export const esRutaDeLlaves = (ruta) => lecturas(ruta).some((r) => RE_ENV.test(r) || RE_CARPETA.test(r) || RE_ENV_COMODIN.test(r));

const con = (patron, banderas = '') => new RegExp(patron.replaceAll('LLAVE', NOMBRE_LLAVE), banderas);
const RE_PS_LLAVE = con(String.raw`\$\{?env:LLAVE`, 'i');
const RE_PS_ASIGNA = /(^|[;\n{}(&|])\s*\$\{?env:\w+\}?\s*=(?!=)/gi;
/** La unidad `env:` completa (sin `$`), o una llave por su nombre. */
const RE_PS_UNIDAD = con(String.raw`(?:^|[\s"'(,=/])(?:env:[/*]*(?=$|[\s"');|&])|env:/*LLAVE|environment::)`, 'i');
const RE_PS_UNIDAD_OK = /\b(?:test-path|remove-item|set-item)\s+(?:-\w+\s+)*\S+/gi;
const RE_NET_ENTORNO = con(String.raw`getenvironmentvariable(?:s\s*\(|\s*\(\s*["']?LLAVE)`, 'i');
/** Lo que fija `setx` queda en el registro. */
const RE_REGISTRO = /\b(?:hkcu|hklm|hkey_\w+)\b[^;|\n]*\benvironment\b/i;
const RE_CMD_SET = /\bcmd(?:\.exe)?(?:\s+\/{1,2}\w\S*)*\s+\/{1,2}[ck]\s*["']?\s*set\b/i;
const RE_BASH_ENTORNO = /(?:^|[;&|\n(])\s*(?:printenv\b|(?:env|set|export|export\s+-p|declare\s+-[a-z]*[px][a-z]*|typeset)\s*(?=$|[;&|\n)>]))/i;
const RE_BASH_IMPRIME = con(String.raw`(?:^|[;&|\n(])\s*(?:echo|printf|cat)\b[^;&|\n]*\$\{?!?LLAVE`);
const RE_CODIGO_EN_LINEA = /(?:^|[\s;&|(/])(?:node|python3?|ruby|perl|deno|bun|tsx)\s(?:.*\s)?-{1,2}(?:[a-z]*[ecp]|eval|print)\s/i;
const RE_CODIGO_ENTORNO = con(String.raw`(?:process\.env|os\.environ)(?!\w|\.[A-Za-z]|\[|\?)|(?:process\.env|environ|getenv|\bENV)\W{1,4}LLAVE`);

/** ¿Imprime las llaves que haya en las variables de entorno? (asignar una no la imprime). */
function muestraEntorno(c) {
	return (
		RE_PS_LLAVE.test(c.replace(RE_PS_ASIGNA, '$1 ')) ||
		RE_PS_UNIDAD.test(c.replace(RE_PS_UNIDAD_OK, ' ')) ||
		[RE_NET_ENTORNO, RE_REGISTRO, RE_CMD_SET, RE_BASH_ENTORNO, RE_BASH_IMPRIME, /\/proc\/[^\s/]+\/environ/].some((re) => re.test(c)) ||
		(RE_CODIGO_EN_LINEA.test(c) && RE_CODIGO_ENTORNO.test(c))
	);
}

/** ¿Este comando leería las llaves? Devuelve el motivo o null. */
export function revisarLlaves(comandoOriginal, {powershell = false} = {}) {
	if (typeof comandoOriginal !== 'string' || !comandoOriginal) return null;
	const comando = powershell ? comoBash(comandoOriginal) : quitarHeredocsInofensivos(comandoOriginal);
	if (/(?:^|[\s;|&({"'])(?:invoke-expression|iex)(?![\w-])/i.test(comando) || /\b(?:powershell|pwsh)(?:\.exe)?\b[^;|\n]*\s-e(?:c|nc?\w*)?\s/i.test(comando)) {
		return 'no se ejecuta código indirecto (Invoke-Expression, -EncodedCommand), porque no se puede revisar';
	}
	if (muestraEntorno(comando)) return `eso enseña las variables de entorno: ${AVISO}`;
	if (lecturas(comando).some((c) => RE_CASA.test(c) && RE_LEE_TODO.test(c) && RE_RECURSIVO.test(c))) {
		return `buscar dentro de toda tu carpeta de usuario también abre el archivo de llaves (busca en una carpeta concreta): ${AVISO}`;
	}
	const conTuberia = /(^|[^|])\|(?!\|)/.test(comando.replace(/"[^"]*"|'[^']*'/g, ''));
	for (const segmento of dividirSegmentos(comando)) {
		if (!esRutaDeLlaves(segmento)) continue;
		// El mensaje de un commit puede nombrar el archivo.
		if (/^\s*git\s+commit\s+(?:-\w+\s+)*-\w*m\s/.test(segmento) && !/\$\(|`/.test(segmento)) continue;
		const verbo = (tokenizar(segmento.trim())[0] ?? '').toLowerCase().split('/').pop();
		const redirige = lecturas(segmento).some((c) => /[<>]\s*\S*(?:claude-editor|\.env)/i.test(c));
		if (VERBOS_TRANQUILOS.has(verbo) && !conTuberia && !redirige && !/[({`]/.test(segmento)) continue;
		return AVISO;
	}
	return null;
}
