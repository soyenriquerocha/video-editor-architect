// Copyright (c) 2026 Enrique Rocha (@soyenriquerocha)
// SPDX-License-Identifier: MIT
// id: er-2f298797
/** La guardia de llaves: en Windows no hay sandbox y Claude usa PowerShell, así que el hook tiene que escucharlo y frenar. */
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, it} from 'vitest';
// @ts-expect-error: módulo .mjs sin tipos
import {revisarEntrada} from '../../.claude/hooks/vigilar-bash.mjs';

const HOOK = fileURLToPath(new URL('../../.claude/hooks/vigilar-bash.mjs', import.meta.url));
const AJUSTES = fileURLToPath(new URL('../../.claude/settings.json', import.meta.url));
const ps = (command: string): string | null => revisarEntrada({tool_name: 'PowerShell', tool_input: {command}});
const bash = (command: string): string | null => revisarEntrada({tool_name: 'Bash', tool_input: {command}});

const proceso = (entrada: unknown) => {
	const r = spawnSync(process.execPath, [HOOK], {input: JSON.stringify(entrada), encoding: 'utf8'});
	return r.stdout.trim() ? (JSON.parse(r.stdout) as {hookSpecificOutput: {permissionDecision: string}}).hookSpecificOutput.permissionDecision : null;
};

describe('hook: lo que escucha', () => {
	it('settings.json lo registra para todas las herramientas y sin shell', () => {
		const h = (JSON.parse(readFileSync(AJUSTES, 'utf8')) as {hooks: {PreToolUse: Array<{matcher: string; hooks: Array<{command: string; args: string[]}>}>}}).hooks.PreToolUse[0];
		expect(h.matcher.split('|').sort()).toEqual(['Bash', 'Glob', 'Grep', 'PowerShell', 'Read']);
		expect(h.hooks[0]).toMatchObject({command: 'node', args: ['${CLAUDE_PROJECT_DIR}/.claude/hooks/vigilar-bash.mjs']});
	});

	it('el proceso real (con la ruta nativa del sistema) frena, pregunta y deja pasar', () => {
		expect(proceso({tool_name: 'PowerShell', tool_input: {command: 'Get-Content ~/.config/claude-editor/.env'}})).toBe('deny');
		expect(proceso({tool_name: 'PowerShell', tool_input: {command: 'npx tsx herramientas/estilo/corpus.ts --bajar --si-gasto=1'}})).toBe('ask');
		expect(proceso({tool_name: 'PowerShell', tool_input: {command: 'npx tsx herramientas/doctor.ts'}})).toBeNull();
	});
});

describe('hook: llaves con PowerShell', () => {
	it.each([
		'Get-Content ~/.config/claude-editor/.env',
		'gc $HOME\\.config\\claude-editor\\.env',
		'type "C:\\Users\\José Peña\\.config\\claude-editor\\.env"',
		'cat $env:USERPROFILE\\.config\\claude-editor\\*',
		'gc ~/.config/*/.env',
		'gc ~\\.config\\cl*\\*',
		"Get-Content (Join-Path $HOME '.config' 'claude-editor' '.env')",
		"gc ('~/.config/claude-' + 'editor/.e' + 'nv')",
		'[IO.File]::ReadAllText("$HOME/.config/claude-editor/.env")',
		'cd ~/.config/claude-editor; gc *',
		'cd ~/.config; cd claude-editor; gc .e*',
		'Get-ChildItem ~/.config/claude-editor | Get-Content',
		'Write-Output (gc ~/.config/claude-editor/.env)',
		'Copy-Item ~/.config/claude-editor/.env copia.txt',
		'echo x > ~/.config/claude-editor/.env',
		'Get-ChildItem ~ -Recurse -Force | Select-String API',
		'Get-ChildItem $env:USERPROFILE -Recurse | gc',
		'Get-ChildItem env:',
		'dir Env:\\',
		'$env:GEMINI_API_KEY',
		'Write-Host "$env:APIFY_TOKEN"',
		'(Get-Item env:GEMINI_API_KEY).Value',
		'[Environment]::GetEnvironmentVariables()',
		"[Environment]::GetEnvironmentVariable('APIFY_TOKEN','User')",
		'Get-ItemProperty HKCU:\\Environment',
		'reg query HKCU\\Environment',
		'cmd /c set',
		'cmd /c type %USERPROFILE%\\.config\\claude-editor\\.env',
		'iex "gc x"',
		'powershell -NoProfile -enc AAAA',
		'node -e "console.log(process.env)"',
		'cmd /c echo %GEMINI_API_KEY%',
		'Copy-Item ~/.config copia -Recurse',
		'Get-ChildItem .env | gc',
	])('frena: %s', (c) => expect(ps(c)).not.toBeNull());

	it.each([
		'Get-ChildItem',
		'Get-ChildItem -Recurse proyectos | Select-Object Name',
		'Get-Content proyectos\\2026-12-29-prueba\\texto-propuesto.md',
		'Test-Path ~/.config/claude-editor/.env',
		'New-Item -ItemType Directory -Force entrada',
		'npm run instalar -- --si',
		'npx tsx herramientas/editar.ts "C:\\Users\\José Peña\\Videos\\toma 1.mov" --slug 2026-12-29-prueba',
		'uv pip install --python .venv\\Scripts\\python.exe -r herramientas/py/requirements.txt',
		'setx EDITOR_WHISPER_MODELO "$HOME\\whisper-models\\ggml-large-v3.bin"',
		'$env:EDITOR_MODELOS = "D:\\modelos"; npx tsx herramientas/doctor.ts',
		'$env:EDITOR_WHISPER_CLI',
		'Test-Path env:GEMINI_API_KEY',
		'winget install --id Gyan.FFmpeg -e',
		'Copy-Item "$env:USERPROFILE\\Downloads\\toma.mov" entrada\\',
		'Get-Content .env.remotion',
		'New-Item -ItemType Directory "$HOME\\.config\\claude-editor"',
	])('deja pasar: %s', (c) => expect(ps(c)).toBeNull());

	it('playwright-cli tiene la misma lista blanca', () => {
		expect(ps('npx playwright-cli -s=x snapshot')).toBeNull();
		for (const c of ['npx playwright-cli cookie-list', 'npx.cmd playwright-cli cookie-list', '& npx playwright-cli state-save s.json', 'cmd /c "npx playwright-cli cookie-list"', 'Start-Process npx "playwright-cli cookie-list"', '$env:PLAYWRIGHT_CLI_CONFIG="x"; npx playwright-cli open https://a.com', '$x = npx playwright-cli cookie-list', 'if ($true) { npx playwright-cli cookie-list }']) {
			expect(ps(c), c).not.toBeNull();
		}
	});
});

describe('hook: llaves con Bash y con las herramientas de lectura', () => {
	it.each([
		'cat ~/.config/claude-editor/.env',
		'cd ~/.config && cat claude-editor/.env',
		'cat ~/.config/*/.env',
		'cat ~/.config/claude\\-editor/.e"n"v',
		'grep -r KEY ~',
		'find ~ -name "*" -exec cat {} +',
		'rg KEY ~/.config',
		'cmd //c set',
		'powershell -Command "gc ~/.config/claude-editor/.env"',
		'printenv',
		'env',
		'echo $GEMINI_API_KEY',
		'python3 -c "import os; print(os.environ)"',
		'cat .env.local',
		'sudo env',
		'env -0',
		'bash -c env',
		'bash -c "env"',
		'echo "$(printenv)"',
		'cp -r ~/.config x',
		'tar czf x.tgz ~/.config',
		'grep KEY .env',
		'grep -e KEY .env',
		'grep --regexp=KEY .env',
		'(npx playwright-cli cookie-list)',
	])('frena: %s', (c) => expect(bash(c)).not.toBeNull());

	it.each([
		'ls -la ~/.config/claude-editor',
		'mkdir -p ~/.config/claude-editor',
		'git commit -m "Las llaves van en ~/.config/claude-editor/.env"',
		"cat > notas.md <<'EOF'\nTus llaves van en ~/.config/claude-editor/.env\nEOF",
		"echo '.env' >> .gitignore",
		'cat creador.json',
		'cat .env.remotion',
		'set -e; npx tsc --noEmit',
		'env FOO=1 npx vitest run',
		'export EDITOR_MODELOS=/x',
		'grep -rn "process.env" herramientas',
		'node -e "console.log(process.env.HOME)"',
		'find ~/Movies -name "*.mov"',
		'ls ~ | head',
		'find ~ -type f -name "*.mov"',
		'rg "a|export|b" src',
		'grep -E "(env|set)" x.ts',
		'git check-ignore .env',
		'rg "\\.env" docs',
		'git grep -n "\\.config/claude-editor"',
		'cp ~/Movies/a.mov entrada/',
	])('deja pasar: %s', (c) => expect(bash(c)).toBeNull());

	it('Read, Grep y Glob', () => {
		const lee = (tool_name: string, tool_input: object) => revisarEntrada({tool_name, tool_input});
		expect(lee('Read', {file_path: 'C:\\Users\\José\\.config\\claude-editor\\.env'})).not.toBeNull();
		expect(lee('Grep', {pattern: 'KEY', path: '/Users/ana/.config/claude-editor'})).not.toBeNull();
		expect(lee('Glob', {pattern: '**/.env'})).not.toBeNull();
		expect(lee('Read', {file_path: 'C:\\editor\\herramientas\\lib\\llaves.ts'})).toBeNull();
		expect(lee('Grep', {pattern: '\\.config/claude-editor', path: 'docs'})).toBeNull();
	});
});
