# Fuentes / Fonts

Los `.ttf` no vienen en el repo. Se bajan de Google Fonts (licencia OFL-1.1) con `npx tsx herramientas/instalar.ts --solo fuentes --si` (en Mac también con `sh biblioteca/fuentes/preparar.sh`), que revisa el sha256 de cada fuente original. En Mac exige además que cada archivo generado sea idéntico byte por byte; en Windows y Linux las de Inter salen con otros bytes y el mismo dibujo. Si agregas otra familia, anota cada archivo en `biblioteca/LICENCIAS.md`.

The `.ttf` files are not in the repo. Download them from Google Fonts (OFL-1.1) with `npx tsx herramientas/instalar.ts --solo fuentes --si` (on a Mac also with `sh biblioteca/fuentes/preparar.sh`), which checks the sha256 of each original font. On a Mac every generated file must also match byte for byte; on Windows and Linux the Inter files come out with different bytes and the same shapes. If you add another family, register each file in `biblioteca/LICENCIAS.md`.
