# ¿Las letras hechas en Windows son las de la Mac? Anchos, caracteres y contornos de cada fuente.
import sys
from pathlib import Path
from fontTools.pens.boundsPen import BoundsPen
from fontTools.ttLib import TTFont
mac, win = Path(sys.argv[1]), Path(sys.argv[2])
mal = 0
for a in sorted(mac.rglob('*.ttf')):
	b = win / a.relative_to(mac)
	if not b.exists():
		print('FALTA', b.name); mal += 1; continue
	fa, fb = TTFont(a), TTFont(b)
	anchos = fa['hmtx'].metrics == fb['hmtx'].metrics or max(abs(fa['hmtx'][g][0] - fb['hmtx'][g][0]) for g in fa.getGlyphOrder()) == 0
	ga, gb = fa.getGlyphSet(), fb.getGlyphSet()
	delta = 0
	for g in fa.getGlyphOrder():
		pa, pb = BoundsPen(ga), BoundsPen(gb); ga[g].draw(pa); gb[g].draw(pb)
		if pa.bounds and pb.bounds: delta = max(delta, *(abs(x - y) for x, y in zip(pa.bounds, pb.bounds)))
		elif pa.bounds != pb.bounds: delta = 9999
	ok = fa.getBestCmap() == fb.getBestCmap() and anchos and delta <= 2
	mal += not ok
	print('BIEN' if ok else 'MAL', b.name, 'bytes iguales' if a.read_bytes() == b.read_bytes() else 'bytes distintos', 'anchos iguales' if anchos else 'ANCHOS DISTINTOS', 'contorno max', round(delta, 2), 'de', fa['head'].unitsPerEm)
print('FUENTES mal:', mal); sys.exit(1 if mal else 0)
