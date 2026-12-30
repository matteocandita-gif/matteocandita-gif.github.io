"""Riunisce i siti dimostrativi in questa cartella, pronta da pubblicare.

    python3 strumenti/unisci.py webdemo=CARTELLA jsdemo=CARTELLA sqldemo=CARTELLA

Ogni CARTELLA e' la cartella "sito" del progetto originale, che non viene modificata.
Si puo' indicare anche un solo sito: gli altri restano come sono.
Nella copia si aggiunge a ogni pagina il link alla home comune.
"""
import re, shutil, sys
from pathlib import Path

RADICE = Path(__file__).resolve().parent.parent
CASA = ('<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" '
        'stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg>')
STILE = """
/* ---------- Link alla home comune (aggiunto da strumenti/unisci.py) ---------- */
.marchi { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tutti-siti { display: inline-flex; align-items: center; gap: 6px; padding: 5px 7px; margin-left: -7px; border-radius: 8px; color: var(--tenue); font-weight: 600; font-size: .85rem; text-decoration: none; white-space: nowrap; }
.tutti-siti:hover { background: var(--sfondo); color: var(--testo); }
.tutti-siti + .marchio { padding-left: 12px; border-left: 1px solid var(--bordo-forte); }
"""

def unisci(nome, origine):
    dest = RADICE / nome
    if dest.exists():
        shutil.rmtree(dest)
    shutil.copytree(origine, dest, ignore=shutil.ignore_patterns("*-old.*", "*.old", "desktop.ini", "_to_delete"))
    pagine = sorted(dest.glob("*.html"))
    # l'intestazione sta nella pagina o, nel sito SQL, nel motore che la disegna
    fatte = 0
    for p in pagine + sorted(dest.glob("assets/js/*.js")):
        t = p.read_text(encoding="utf-8")
        testo = "Tutti i siti" if p.name == "index.html" else ""
        link = f'<a class="tutti-siti" href="../index.html" title="Tutti i siti" aria-label="Tutti i siti">{CASA}{testo}</a>'
        t, n = re.subn(r'(<a [^>]*class="marchio"[^>]*>[^<]*</a>)', lambda m: f'<div class="marchi">{link}{m.group(1)}</div>', t, count=1)
        if n:
            p.write_text(t, encoding="utf-8")
            fatte += 1
        elif p.suffix == ".html" and "Esempio.pagina(" not in t and "Esempio.prova(" not in t:
            raise SystemExit(f"{p}: non trovo il nome del sito nell'intestazione")
    if not fatte:
        raise SystemExit(f"{nome}: link alla home comune non inserito")
    css = dest / "assets/css/stile.css"
    css.write_text(css.read_text(encoding="utf-8") + STILE, encoding="utf-8")
    conf = dest / "assets/js/config.js"      # le note di lavoro non si pubblicano
    conf.write_text(re.sub(r" *// nome provvisorio.*", "", conf.read_text(encoding="utf-8")), encoding="utf-8")
    print(f"{nome}: {len(pagine)} pagine")

for voce in sys.argv[1:]:
    nome, origine = voce.split("=", 1)
    unisci(nome, Path(origine))
