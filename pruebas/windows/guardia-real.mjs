// Corre el hook como lo corre Claude Code: lee settings.json, sustituye la ruta del proyecto y le pasa el JSON por stdin.
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const raiz = process.argv[2];
const h = JSON.parse(readFileSync(`${raiz}/.claude/settings.json`, 'utf8')).hooks.PreToolUse[0];
const g = h.hooks[0];
const env = {...process.env, CLAUDE_PROJECT_DIR: raiz};
const casos = [
	['PowerShell', 'Get-Content $HOME\\.config\\claude-editor\\.env', true], ['PowerShell', 'Get-ChildItem env:', true], ['PowerShell', 'gc ~/.config/*/.env', true],
	['Bash', 'cat ~/.config/claude-editor/.env', true], ['Bash', 'npx playwright-cli cookie-list', true], ['PowerShell', 'npx playwright-cli cookie-list', true],
	['PowerShell', 'Get-ChildItem', false], ['PowerShell', 'npx tsx herramientas/doctor.ts', false], ['Bash', 'git status', false],
];
let mal = 0;
for (const [tool_name, command, frenar] of casos) {
	const escucha = h.matcher.split('|').includes(tool_name);
	const input = JSON.stringify({tool_name, tool_input: {command}});
	const r = g.args ? spawnSync(g.command, g.args.map((a) => a.replace('${CLAUDE_PROJECT_DIR}', raiz)), {input, encoding: 'utf8', env}) : spawnSync('C:\\Program Files\\Git\\bin\\bash.exe', ['-c', g.command], {input, encoding: 'utf8', env});
	const freno = escucha && /"deny"/.test(r.stdout ?? '');
	if (freno !== frenar) mal++;
	console.log(`${freno === frenar ? 'BIEN' : 'MAL '} ${tool_name}: ${command}  escucha=${escucha} freno=${freno} ${r.stderr?.trim().split('\n').pop() ?? ''}`);
}
console.log(`GUARDIA: ${casos.length - mal} de ${casos.length}`);
process.exit(mal ? 1 : 0);
