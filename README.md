# Informatica animata

Siti dimostrativi di informatica per la scuola superiore: simulazioni e animazioni passo per passo, tutte in HTML, CSS e JavaScript.

| Cartella | Sito |
|---|---|
| `pcbuilder/` | PC Builder: scegliere i componenti, montare un PC in 3D e accenderlo |
| `jsdemo/` | Il codice al rallentatore: cicli, array e funzioni in JavaScript |
| `webdemo/` | Il web dietro le quinte: browser, server, PHP, database |
| `sqldemo/` | SQL dietro le quinte: le query eseguite una clausola alla volta |

Le pagine funzionano anche senza server e senza Internet: basta aprire `index.html`.

## Come si aggiorna

- `webdemo/`, `jsdemo/` e `sqldemo/` sono copie: le modifiche si fanno nei progetti originali e si riportano qui con `strumenti/unisci.py`.
- `pcbuilder/index.html` si genera con `strumenti/pcbuilder.py` da `sorgenti/pcbuilder.html`, che è il file da modificare.

PC Builder contiene [three.js](https://threejs.org) (licenza MIT) e i caratteri Barlow e Barlow Condensed (SIL Open Font License).
