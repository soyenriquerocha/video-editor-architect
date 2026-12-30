# Corre como la persona: usuario comun, sin administrador ni modo de desarrollador. Solo ASCII (PowerShell 5.1).
param([string]$Node, [string]$Rev)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'Continue'
$env:Path = "$Node;$env:Path"
$casa = [Environment]::GetFolderPath('UserProfile'); $env:USERPROFILE = $casa; $env:HOME = $casa
$env:LOCALAPPDATA = [Environment]::GetFolderPath('LocalApplicationData'); $env:APPDATA = [Environment]::GetFolderPath('ApplicationData')
$env:TEMP = "$env:LOCALAPPDATA\Temp"; $env:TMP = $env:TEMP; New-Item -ItemType Directory -Force $env:TEMP | Out-Null
$adm = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
"QUIEN: $env:USERNAME  CASA: $env:USERPROFILE  ADMINISTRADOR: $adm  VERSION: $Rev"
$sinBarra = { "$_" -notmatch '\u2588|\u2592|\u2591|\u25A0|MB de|% of ' }
$dir = "$casa\mi proyecto $([char]0xF1)"; New-Item -ItemType Directory -Force $dir, "$casa\Videos" | Out-Null
$toma = "$casa\Videos\Toma n$([char]0xFA)mero 1.mov"; Copy-Item C:\Prueba\muestra.mov $toma
Set-Location $dir
"### clonar"; git clone -q --branch $Rev https://github.com/soyenriquerocha/video-editor-architect.git; Set-Location video-editor-architect; git log --oneline -1
"### npm ci"; npm.cmd ci --no-audit --no-fund 2>&1 | Select-Object -Last 8; "SALIDA npm $LASTEXITCODE"
"### enlaces"; node C:\Prueba\enlaces.mjs
# winget no existe en esta cuenta de prueba: sus paquetes se dejan donde los deja winget.
$dest = "$env:LOCALAPPDATA\Microsoft\WinGet\Packages"; New-Item -ItemType Directory -Force $dest | Out-Null; Copy-Item -Recurse C:\Prueba\paquetes\* $dest
"### instalar"; npm.cmd run instalar -- --si 2>&1 | ForEach-Object { "$_" } | Where-Object $sinBarra; "SALIDA instalar $LASTEXITCODE"
"### doctor en la misma sesion"; npx.cmd tsx herramientas/doctor.ts 2>&1; "SALIDA doctor $LASTEXITCODE"
if ($Rev -eq 'main') {
  "### ANTES: se arma a mano una terminal nueva para ver las fallas que siguen"
  $bins = Get-ChildItem $dest -Recurse -Include ffmpeg.exe,uv.exe | ForEach-Object { $_.DirectoryName }; $env:Path = "$env:Path;" + ($bins -join ';')
  npm.cmd run instalar -- --si 2>&1 | ForEach-Object { "$_" } | Where-Object $sinBarra; "SALIDA instalar2 $LASTEXITCODE"
  foreach ($n in 'EDITOR_WHISPER_CLI','EDITOR_VAD_CLI') { Set-Item "env:$n" ([Environment]::GetEnvironmentVariable($n,'User')) }
  if (-not $env:EDITOR_WHISPER_CLI) { $w = "$casa\w"; Expand-Archive C:\Prueba\whisper-bin-x64.zip $w; $env:EDITOR_WHISPER_CLI = "$w\Release\whisper-cli.exe"; $env:EDITOR_VAD_CLI = "$w\Release\whisper-vad-speech-segments.exe" }
  npx.cmd tsx herramientas/doctor.ts 2>&1; "SALIDA doctor2 $LASTEXITCODE"
}
"### editar"; $t0 = Get-Date; npx.cmd tsx herramientas/editar.ts "$toma" --todo --slug 2026-12-29-prueba 2>&1 | ForEach-Object { "$_" }; "SALIDA editar $LASTEXITCODE en $([int]((Get-Date)-$t0).TotalSeconds) s"
if ($Rev -eq 'main') {
  "### ANTES: transcribir directo"; npx.cmd tsx herramientas/transcribir.ts 2026-12-29-prueba 2>&1 | ForEach-Object { "$_" }; "SALIDA transcribir $LASTEXITCODE"
  Get-ChildItem proyectos\2026-12-29-prueba\tramos -Filter *.log -ErrorAction SilentlyContinue | Select-Object -First 1 | Get-Content | Select-Object -Last 8
}
"### lo de la persona sigue igual"; "toma original intacta: $((Get-FileHash $toma).Hash -eq (Get-FileHash C:\Prueba\muestra.mov).Hash); biblioteca: $((Get-ChildItem -Recurse -File biblioteca).Count) archivos; git: $((git status --short | Measure-Object).Count) cambios"
git status --short; "### temporales que quedaron"; Get-ChildItem $env:TEMP -Directory | Where-Object Name -match 'remotion-webpack|vea-public|editor-' | Select-Object -ExpandProperty Name
$p = 'proyectos\2026-12-29-prueba'; New-Item -ItemType Directory -Force C:\Prueba\ev | Out-Null
Copy-Item "$p\salida\*.mp4","$p\*.json","$p\*.md","$p\salida\*.md" C:\Prueba\ev -ErrorAction SilentlyContinue; Copy-Item -Recurse "$p\qa" C:\Prueba\ev\qa -ErrorAction SilentlyContinue
$fp = (Get-ChildItem $dest -Recurse -Filter ffprobe.exe | Select-Object -First 1).FullName
if (Test-Path "$p\salida\final-v1.mp4") { & $fp -v error -show_entries "stream=codec_name,width,height,pix_fmt,color_range,duration" -of compact "$p\salida\final-v1.mp4"; "VIDEO FINAL: SI" } else { "VIDEO FINAL: NO" }
