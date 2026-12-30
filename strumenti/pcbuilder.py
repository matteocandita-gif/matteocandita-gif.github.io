"""Prepara pcbuilder/index.html da sorgenti/pcbuilder.html: un file solo, che funziona anche senza Internet.

    npm install --prefix strumenti three@0.187.0 esbuild @fontsource/barlow @fontsource/barlow-condensed
    python3 strumenti/pcbuilder.py

Il gioco si modifica in sorgenti/pcbuilder.html (i prezzi sono nel CATALOGO, campo p).
Qui si aggiungono la libreria three.js, i caratteri e il link alla home comune.
"""
import base64, re, subprocess
from pathlib import Path

QUI = Path(__file__).resolve().parent
RADICE = QUI.parent
MODULI = QUI / "node_modules"
t = (RADICE / "sorgenti/pcbuilder.html").read_text(encoding="utf-8")

m = re.search(r'<script type="module">\n(.*?)</script>', t, re.S)
js = QUI / "_gioco.js"
js.write_text(m.group(1), encoding="utf-8")
out = subprocess.run([str(MODULI / ".bin/esbuild"), str(js), "--bundle", "--format=esm", "--minify", "--target=es2022",
                      "--legal-comments=inline", "--charset=utf8"],
                     check=True, capture_output=True, text=True, encoding="utf-8").stdout
js.unlink()
out = out.replace("</script", "<\\/script")
t = t[:m.start()] + '<script type="module">\n' + out + "</script>" + t[m.end():]
t = re.sub(r'<script type="importmap">.*?</script>\n', "", t, flags=re.S)

css = ""
for fam, pacchetto, pesi in (("Barlow", "barlow", (500, 600)), ("Barlow Condensed", "barlow-condensed", (600, 700))):
    for p in pesi:
        f = base64.b64encode((MODULI / f"@fontsource/{pacchetto}/files/{pacchetto}-latin-{p}-normal.woff2").read_bytes()).decode()
        css += f'@font-face{{font-family:"{fam}";font-weight:{p};font-display:swap;src:url(data:font/woff2;base64,{f}) format("woff2")}}\n'
t = re.sub(r'<link[^>]*fonts\.g[^>]*>\n?', "", t)
t = t.replace("<style>\n", "<style>\n" + css + "#casa{justify-self:start;color:var(--soft);font-weight:600;text-underline-offset:3px}\n", 1)

casa = '<a id="casa" href="../index.html">Tutti i siti</a>'
a = '<section id="intro" class="sheet">\n'
assert t.count(a) == 1
t = t.replace(a, a + "  " + casa + "\n")
assert not re.search(r"cdn\.jsdelivr|fonts\.g(oogleapis|static)", t), "resta un indirizzo esterno"
d = RADICE / "pcbuilder"
d.mkdir(exist_ok=True)
(d / "index.html").write_text(t, encoding="utf-8")
print("pcbuilder:", round(len(t.encode()) / 1024), "KB")
