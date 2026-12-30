/* =========================================================
   MOTORE DEGLI ESEMPI: la scena, i comandi, il menu di fine
   Le query le esegue interprete.js, che descrive ogni passo;
   qui si disegna. Una pagina d'esempio è quasi solo dati:

   Esempio.pagina({
     db: "libreria",                              // da dati.js
     tabelle: { ... },                            // (facoltativo) sostituisce le righe di una tabella
     concetti: [ { popup: "pop-x", testo: "…" } ],// etichette sopra il titolo (i <dialog> stanno nella pagina)
     teoria: ["select"], vedi: ["null.html"],     // piè di pagina
     casi: [                                      // il primo è l'esempio di partenza
       { id: "base", sql: "SELECT …\nFROM …;",    // una clausola per riga; «@nome:2000» = valore modificabile
         nome: "…", nota: "…",                    // il pulsante nel menu di fine
         frase: "…",                              // la didascalia del passo 0
         ricorda: "<p>…</p>",                     // il "Da ricordare" di fine esecuzione
         db: "corsi", solo: ["Studenti"],         // (facoltativi) un altro database, o solo alcune tabelle
         guarda: ["Mr Gwyn"],                     // (facoltativo) righe da mostrare da sole anche dopo le prime 3
         vincoli: { "Progetti.studente_id": { suElimina: "CASCADE" } } }
     ]
   });

   pagina.html#caso=id apre direttamente un caso (utile da Moodle o dal libro).
   La prova libera (prova.html) usa Esempio.prova(...).
   ========================================================= */

const Esempio = (function () {
  const $ = id => document.getElementById(id);
  const esc = SQL.esc;
  let opz = {};
  let prog = null;              // il programma in scena (quello che restituisce SQL.esegui)
  let campi = [];               // valori modificabili: { nome, i, f }
  let caso = null;
  let scritti = {};             // valori cambiati dallo studente
  let passo = 0;
  let fineVista = false;
  let timerFine = null;
  let timer = [];
  let sospeso = null;           // calcolo o spostamento in corso: { righe, k, manuale, fine }
  let dbVivo = null;            // prova libera: i dati, che restano modificati
  const el = {};

  let inRiproduzione = false, trascorso = 0, durata = 3000, ultimoIstante = 0;
  const VELOCITA = [{ nome: "lenta", fattore: 1 }, { nome: "normale", fattore: 1.7 }, { nome: "veloce", fattore: 3 }];
  let velocita = 1;
  const PAUSA_CALCOLO = 2400;   // ms tra un passaggio e l'altro del calcolo a velocità lenta
  const PAUSA_MOSSA = 1500;     // ms prima che le righe si spostino o spariscano

  /* =========================================================
     LO SCHELETRO DELLA PAGINA
     ========================================================= */
  const COMANDI = `
    <div class="comandi" id="comandi">
      <div class="didascalia-box">
        <p class="contatore"><span id="contatore"></span> · <span class="modo" id="modo"></span></p>
        <p class="didascalia" id="didascalia" aria-live="polite"></p>
      </div>
      <div class="pulsanti">
        <div class="trasporto">
          <button class="bottone icona" id="btn-indietro" type="button" aria-label="Passo precedente" title="Passo precedente (←)">‹</button>
          <button class="bottone primario" id="btn-play" type="button">▶ Riproduci</button>
          <button class="bottone icona" id="btn-avanti" type="button" aria-label="Passo successivo" title="Passo successivo (→)">›</button>
        </div>
        <p class="tasti"><button class="velocita" id="btn-velocita" type="button"></button>
          · <kbd>Spazio</kbd> play/pausa · <kbd>←</kbd> <kbd>→</kbd> un passo</p>
      </div>
      <div class="puntini" id="puntini" aria-label="Avanzamento, clausola per clausola"></div>
    </div>`;

  const POPUP = `
    <dialog class="popup" id="pop-scena"><div class="popup-corpo">
      <div class="popup-testa"><h2>Come si legge la scena</h2><button class="chiudi" data-chiudi aria-label="Chiudi">×</button></div>
      <ul>
        <li>Il <strong>numero nel pallino</strong>, a sinistra di ogni clausola, dice in che <strong>ordine</strong> viene eseguita. Non è l'ordine in cui è scritta: il <code>SELECT</code> si scrive per primo, ma si esegue quasi alla fine.</li>
        <li>Pallino <strong>blu</strong>: clausola in esecuzione; <strong>scuro</strong>: già eseguita, con accanto quante righe o colonne restano. Con un clic sul pallino si salta a quella clausola.</li>
        <li>Nella tabella la <strong>riga azzurra</strong> è quella in esame; in <mark style="background:var(--cambiato)">giallo</mark> i valori usati nel calcolo. <span style="color:var(--vero);font-weight:700">✓</span> la riga resta, <span style="color:var(--falso);font-weight:700">✗</span> la riga viene scartata.</li>
        <li>Il <strong>fumetto scuro</strong> mostra il calcolo un passaggio alla volta. Passo per passo, ogni passaggio aspetta <kbd>→</kbd>.</li>
        <li>Nella query si possono cambiare i valori nel <strong>riquadro tratteggiato</strong>: poi si preme Invio.</li>
      </ul>
      <p>È l'ordine <strong>logico</strong>: il DBMS può organizzare il lavoro in un altro modo per fare prima, ma il risultato è lo stesso.</p>
    </div></dialog>
    <dialog class="popup largo" id="pop-tabelle"><div class="popup-corpo">
      <div class="popup-testa"><h2>Le tabelle del database</h2><button class="chiudi" data-chiudi aria-label="Chiudi">×</button></div>
      <div id="elenco-tabelle"></div>
    </div></dialog>`;

  function riquadroCodice(dentro) {
    return `
      <div class="riquadro riquadro-codice" id="riquadro-codice">
        <div class="riquadro-titolo"><span class="file">Query</span>
          <button class="tabelle-link" type="button" data-popup="pop-tabelle">Vedi le tabelle</button>
          <button class="info" data-popup="pop-scena" aria-label="Come si legge la scena">i</button>
        </div>
        ${dentro || ""}
        <span class="ordine-titolo" aria-hidden="true">ordine</span>
        <ol class="codice" id="codice"></ol>
        <div class="valuta" id="valuta" hidden></div>
        <div class="schema-tabelle" id="schema"></div>
      </div>`;
  }

  function costruisci(principale) {
    const info = trovaEsempio(paginaAttuale());
    const titolo = opz.titolo || (info ? info.esempio.titolo : ""), domanda = opz.domanda || (info ? info.esempio.domanda : "");
    document.title = titolo;
    document.body.insertAdjacentHTML("afterbegin", `
      <header class="testata"><div class="testata-interno">
        <div class="marchi"><a class="tutti-siti" href="../index.html" title="Tutti i siti" aria-label="Tutti i siti"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/></svg></a><a class="marchio" href="index.html" data-nome-sito></a></div><nav id="menu" aria-label="Esempi"></nav>
      </div></header>
      <main class="pagina">
        <div class="titolo-riga"><h1>${esc(titolo)}</h1><p class="domanda">${esc(domanda)}</p>
        <p class="occhiello">${(opz.concetti || []).map(c => `<button class="etichetta" data-popup="${c.popup}">${c.testo} <span class="info" aria-hidden="true">i</span></button>`).join("")}</p></div>
        ${principale}
      </main>
      <footer class="piede"><div class="testata-interno">
        <div class="piede-teorie">${(opz.teoria || []).map(t => `<a class="piede-teoria" data-teoria="${t}"><small>Teoria</small> <span class="titolo-teoria"></span></a>`).join("")}</div>
        ${(opz.vedi || []).length ? `<p class="vedi-anche"><small>Vedi anche</small> ${opz.vedi.map(v => `<a data-esempio="${v}"></a>`).join(" ")}</p>` : ""}
      </div></footer>`);
    document.body.insertAdjacentHTML("beforeend", POPUP);
  }

  function prendiElementi() {
    ["codice", "valuta", "viste", "didascalia", "contatore", "modo", "puntini", "comandi", "fine", "schema"].forEach(x => { el[x] = $(x); });
    el.indietro = $("btn-indietro"); el.avanti = $("btn-avanti"); el.play = $("btn-play"); el.velocita = $("btn-velocita");
    el.indietro.addEventListener("click", () => vaiA(passo - 1));
    el.avanti.addEventListener("click", avanti);
    el.play.addEventListener("click", () => inRiproduzione ? pausa() : riproduci());
    el.velocita.addEventListener("click", function () { velocita = (velocita + 1) % VELOCITA.length; aggiornaComandi(); });

    document.addEventListener("keyup", e => { if (e.key === " " && e.target.tagName === "BUTTON") e.preventDefault(); });
    document.addEventListener("keydown", function (e) {
      if (document.querySelector("dialog[open]")) return;
      if (el.fine && !el.fine.hidden) { if (e.key === "Escape") chiudiFine(); return; }
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || !prog) return;
      if (e.key === "ArrowRight") avanti();
      if (e.key === "ArrowLeft") vaiA(passo - 1);
      if (e.key === " " && !["SUMMARY", "A"].includes(e.target.tagName)) {
        e.preventDefault();
        if (!e.repeat) { if (inRiproduzione) pausa(); else riproduci(); }
      }
    });
    document.addEventListener("click", e => { if (e.target.closest && e.target.closest("[data-popup]")) pausa(); });
    document.addEventListener("visibilitychange", () => { if (document.hidden) pausa(); });
    window.addEventListener("resize", function () { if (!prog) return; misura(); vaiA(passo); });
    requestAnimationFrame(ciclo);
  }

  /* =========================================================
     LE PAGINE DEGLI ESEMPI
     ========================================================= */
  function pagina(o) {
    opz = o;
    opz.dati = datiDi(o.casi[0]);
    costruisci(`
      <div class="palco">
        <section class="scena" aria-label="Esecuzione della query, un passo alla volta">
          ${riquadroCodice()}
          <div class="viste" id="viste"></div>
        </section>
        ${COMANDI}
        <div class="fine" id="fine" hidden role="dialog" aria-modal="true" aria-labelledby="fine-titolo"><div class="fine-scheda">
          <div class="fine-testa"><h2 id="fine-titolo"></h2>
            <button class="bottone primario scelta-codice" type="button" data-chiudi-fine title="Chiudi: rivedi i passi con ‹ › o riparti con ↺ Rivedi">← Torna alla query</button></div>
          <div class="fine-ricorda" id="fine-ricorda" data-solo-fine></div>
          <h3 class="fine-domanda" data-solo-fine>Oppure prova con un caso diverso:</h3>
          <div class="fine-scelte" id="fine-scelte"></div>
        </div></div>
      </div>
      <aside class="da-ricordare" id="da-ricordare" data-dopo-la-fine hidden><h2>Da ricordare</h2><div id="ricorda"></div></aside>
      <p class="sotto-scena" data-dopo-la-fine hidden>
        <button class="bottone" type="button" id="btn-altri-casi">Prova con casi diversi…</button>
        <a class="bottone" id="link-prova">Scrivi tu una query su queste tabelle</a>
      </p>`);
    prendiElementi();
    el.fine.querySelector("[data-chiudi-fine]").addEventListener("click", chiudiFine);
    el.fine.addEventListener("click", e => { if (e.target === el.fine) chiudiFine(); });
    $("btn-altri-casi").addEventListener("click", () => mostraFine(false));
    const daIndirizzo = () => { const m = location.hash.match(/caso=([\w-]+)/); return m && opz.casi.find(c => c.id === m[1]); };
    window.addEventListener("hashchange", function () { const c = daIndirizzo(); if (c && c !== caso) apriCaso(c.id); });
    apriCaso((daIndirizzo() || opz.casi[0]).id, true);
  }

  // le tabelle di un caso: quelle della pagina, o altre se il caso ha "db", "tabelle" o "vincoli"
  function datiDi(c) {
    const db0 = DATABASE[c.db || opz.db], nuove = c.tabelle || (c.db ? null : opz.tabelle) || {}, vincoli = c.vincoli || {};
    const solo = c.solo;                         // solo alcune tabelle del database
    return { titolo: db0.titolo, tabelle: Object.fromEntries(Object.entries(db0.tabelle).filter(([n]) => !solo || solo.includes(n)).map(([n, t]) => [n, Object.assign({}, t, {
      righe: nuove[n] || t.righe,
      colonne: t.colonne.map(x => vincoli[n + "." + x.nome] ? Object.assign({}, x, vincoli[n + "." + x.nome]) : x)
    })])) };
  }

  // «@nome:testo» → testo, ricordando dove sta
  function leggiModello(modello) {
    const trovati = [];
    let testo = "", ultimo = 0, m;
    const regola = /«@(\w+):([^«»]*)»/g;
    while ((m = regola.exec(modello)) !== null) {
      testo += modello.slice(ultimo, m.index);
      const v = scritti[m[1]] !== undefined ? scritti[m[1]] : m[2];
      trovati.push({ nome: m[1], i: testo.length, f: testo.length + v.length });
      testo += v;
      ultimo = regola.lastIndex;
    }
    return { testo: testo + modello.slice(ultimo), campi: trovati };
  }

  function apriCaso(id, primo) {
    caso = opz.casi.find(c => c.id === id);
    scritti = {};
    opz.dati = datiDi(caso);
    elencoTabelle(opz.dati);
    const m = leggiModello(caso.sql);
    campi = m.campi;
    carica(SQL.esegui(m.testo, SQL.copia(opz.dati), caso.frase, caso.guarda));
    if (!primo) {
      history.replaceState(null, "", caso === opz.casi[0] ? location.pathname + location.search : "#caso=" + caso.id);
      document.querySelector(".palco").scrollIntoView({ behavior: "smooth", block: "start" });
    }
    chiudiFine();
  }

  // un valore cambiato nella query: se la query funziona si riparte, altrimenti si spiega l'errore
  function alCampo(nome, valore) {
    if (/[«»;]/.test(valore)) return "Qui ci va solo il valore, senza altri simboli.";
    if (valore.trim() === "") return "Manca il valore.";
    const prima = scritti;
    scritti = Object.assign({}, scritti, { [nome]: valore });
    const m = leggiModello(caso.sql);
    const nuovo = SQL.esegui(m.testo, SQL.copia(opz.dati), "Hai cambiato la query. Prima di partire: quante righe ti aspetti? Premi <strong>▶</strong> e controlla.", caso.guarda);
    const atteso = SQL.esegui(leggiModelloBase(), SQL.copia(opz.dati)).errore;
    if (nuovo.errore && !(atteso && atteso.codice === nuovo.errore.codice) && ![1452, 1451, 1062].includes(nuovo.errore.codice)) {
      scritti = prima;
      return nuovo.errore.codice === 1054 ? "«" + valore + "» non è un valore: i numeri si scrivono in cifre, i testi tra apici."
                                          : nuovo.errore.spiega.replace(/<[^>]+>/g, "");
    }
    campi = m.campi;
    carica(nuovo);
    return null;
  }
  function leggiModelloBase() { return caso.sql.replace(/«@\w+:([^«»]*)»/g, "$1"); }

  /* ---------- Carica un programma ---------- */
  function carica(nuovo) {
    prog = nuovo;
    inRiproduzione = false;
    el.viste.classList.remove("libere");
    misura();
    mostraErroreCampo("");
    disegnaSchema(opz.dati);
    costruisciPuntini();
    document.querySelectorAll("[data-dopo-la-fine]").forEach(e => { e.hidden = !fineVista; });
    const link = $("link-prova");
    if (link) link.href = indirizzoProva();
    vaiA(0);
  }
  const indirizzoProva = () => PROVA + "#db=" + (caso.db || opz.db) + "&sql=" + encodeURIComponent(prog.testo);

  /* =========================================================
     LA QUERY (a sinistra)
     ========================================================= */
  function colora(t) {
    const regola = /(--.*$)|('(?:[^'\\]|\\.|'')*'?|"(?:[^"\\]|\\.)*"?)|([A-Za-z_À-ÿ][\wÀ-ÿ]*)|([^'"A-Za-z_À-ÿ-]+|-)/g;
    let html = "", m;
    while ((m = regola.exec(t)) !== null) {
      if (m[1]) html += '<span class="c-commento">' + esc(m[1]) + "</span>";
      else if (m[2]) html += '<span class="c-stringa">' + esc(m[2]) + "</span>";
      else if (m[3]) html += SQL.RISERVATE.has(m[3].toUpperCase()) || prog && prog.tipo === "create" && SQL.CHIAVI_CREATE.has(m[3].toUpperCase()) ? '<span class="c-chiave">' + m[3] + "</span>" : esc(m[3]);
      else html += esc(m[4]);
    }
    return html;
  }

  // un pezzo di testo [a, b) con dentro i campi modificabili
  function trattoHTML(a, b) {
    let html = "", p = a;
    campi.filter(c => c.i >= a && c.f <= b).forEach(function (c) {
      html += colora(prog.testo.slice(p, c.i));
      const v = prog.testo.slice(c.i, c.f);
      html += '<input class="campo-codice" type="text" spellcheck="false" autocomplete="off" data-campo="' + c.nome + '" value="' + esc(v).replace(/"/g, "&quot;") +
              '" style="width:calc(' + Math.max(2, v.length) + 'ch + 10px)" title="Puoi cambiare questo valore: poi premi Invio" aria-label="Valore modificabile">';
      p = c.f;
    });
    return html + colora(prog.testo.slice(p, b));
  }

  function disegnaCodice(p) {
    const righe = [];
    let inizio = 0;
    prog.testo.split("\n").forEach(function (r) { righe.push([inizio, inizio + r.length]); inizio += r.length + 1; });
    const fatte = p.fatte || {};
    el.codice.innerHTML = righe.map(function ([a, b]) {
      const c = prog.clausole.find(x => x.i >= a && x.i <= b && prog.testo.slice(a, x.i).trim() === "");
      const attiva = c ? c.id === p.clausola : prog.clausole.some(x => x.id === p.clausola && a > x.i && a < x.f);
      let html;
      if (p.fuoco && p.fuoco[0] < b && p.fuoco[1] > a) {
        const f0 = Math.max(a, p.fuoco[0]), f1 = Math.min(b, p.fuoco[1]);
        html = trattoHTML(a, f0) + '<span class="frammento attivo">' + trattoHTML(f0, f1) + "</span>" + trattoHTML(f1, b);
      } else html = trattoHTML(a, b);
      const sbagliata = p.errore && p.fuoco && p.fuoco[0] <= b && p.fuoco[1] >= a;
      let pallino = "", resto = "";
      if (c) {
        const n = c.ordine;
        if (n) pallino = '<button type="button" class="ordine' + (attiva ? " attiva" : fatte[c.id] !== undefined ? " fatta" : "") + '" data-vai="' + c.id + '" title="' + esc(c.chiave) + ": si esegue per " + NUMERI[n - 1] + '. Clic: vai a questa clausola" aria-label="' + esc(c.chiave) + ", eseguita per " + NUMERI[n - 1] + '">' + n + "</button>";
        if (fatte[c.id] !== undefined) resto = '<span class="resto">' + esc(fatte[c.id]) + "</span>";
      }
      return "<li" + (sbagliata ? ' class="sbagliata"' : attiva ? ' class="attiva"' : "") + ">" + pallino + '<span class="testo">' + (html || " ") + "</span>" + resto + "</li>";
    }).join("");
    $("riquadro-codice").classList.toggle("con-ordine", prog.clausole.some(c => c.ordine));
    el.codice.classList.toggle("senza-resto", prog.tipo === "create");
    el.codice.querySelectorAll(".campo-codice").forEach(attivaCampo);
    el.codice.querySelectorAll("[data-vai]").forEach(b => b.addEventListener("click", function () {
      const k = prog.passi.findIndex(x => x.clausola === b.dataset.vai);
      if (k >= 0) { pausa(); vaiA(k); }
    }));
  }
  const NUMERI = ["prima", "seconda", "terza", "quarta", "quinta", "sesta", "settima", "ottava", "nona", "decima"];

  function attivaCampo(campo) {
    const originale = campo.value;
    const larga = () => { campo.style.width = "calc(" + Math.max(2, campo.value.length) + "ch + 10px)"; };
    campo.addEventListener("focus", pausa);
    campo.addEventListener("input", function () { larga(); campo.classList.remove("errato"); });
    function applica() {
      if (!campo.isConnected) return;
      if (campo.value === originale) { campo.classList.remove("errato"); mostraErroreCampo(""); return; }
      const errore = alCampo(campo.dataset.campo, campo.value);
      if (errore) { campo.classList.add("errato"); mostraErroreCampo(errore); }
    }
    campo.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); applica(); }
      if (e.key === "Escape") { campo.value = originale; larga(); campo.classList.remove("errato"); mostraErroreCampo(""); campo.blur(); }
    });
    campo.addEventListener("change", applica);
  }
  function mostraErroreCampo(t) {
    let box = $("errore-codice");
    if (!box) {
      box = document.createElement("p");
      box.id = "errore-codice"; box.className = "errore-codice"; box.setAttribute("aria-live", "polite");
      $("riquadro-codice").appendChild(box);
    }
    box.textContent = t; box.hidden = !t;
  }

  // Libri(ISBN, Titolo, …, ID_Autore*): chiave primaria sottolineata, chiave esterna con l'asterisco
  function schemaDi(nome, t) {
    return "<b>" + esc(nome) + "</b>(" + t.colonne.map(c => (c.pk ? "<u>" + esc(c.nome) + "</u>" : esc(c.nome)) + (c.fk ? "*" : "")).join(", ") + ")";
  }
  const regoleDi = t => t.colonne.filter(c => c.fk && (c.suElimina || c.suModifica)).map(c => "<br><code>" + esc(c.nome) + "</code>: " +
    [c.suElimina && "ON DELETE " + c.suElimina, c.suModifica && "ON UPDATE " + c.suModifica].filter(Boolean).join(", ")).join("");
  function disegnaSchema(db) {
    // quelle nominate nella query; per INSERT, UPDATE e DELETE anche quelle collegate
    const nominata = n => !prog || new RegExp("\\b" + n + "\\b", "i").test(prog.testo);
    const usate = Object.keys(db.tabelle).filter(n => nominata(n) || prog.tipo !== "select" && prog.tipo !== "create" && prog.tipo && Object.keys(db.tabelle).length > 1);
    el.schema.innerHTML = (usate.length || prog && prog.tipo === "create" ? usate : Object.keys(db.tabelle)).map(n => "<p>" + schemaDi(n, db.tabelle[n]) + regoleDi(db.tabelle[n]) + "</p>").join("");
    el.schema.hidden = !el.schema.innerHTML;
  }

  /* =========================================================
     LE TABELLE (a destra)
     ========================================================= */
  const SEGNI = { esame: "▸", "gruppo-attivo": "▸", tenuta: "✓", scartata: "✗" };

  function tabellaHTML(v) {
    if (v.vuota) return '<div class="vista-scorri"><table class="tab"><tbody><tr><td class="nessuna">' + v.vuota + "</td></tr></tbody></table></div>";
    const conSegni = v.righe.some(r => SEGNI[r.stato]) || v.segni;
    const piu = v.colonne.some(c => c.tab);
    const confine = i => piu && i > 0 && v.colonne[i].tab !== v.colonne[i - 1].tab ? " confine" : "";
    let html = '<div class="vista-scorri"><table class="tab"><thead>';
    if (piu) {                                  // sopra le colonne, il nome della tabella da cui vengono
      html += '<tr class="da-tabella">' + (conSegni ? '<th class="segno-riga"></th>' : "");
      for (let i = 0; i < v.colonne.length;) {
        let j = i; while (j < v.colonne.length && v.colonne[j].tab === v.colonne[i].tab) j++;
        html += '<th colspan="' + (j - i) + '" class="' + confine(i) + '">' + esc(v.colonne[i].tab) + "</th>";
        i = j;
      }
      html += "</tr>";
    }
    html += "<tr>" + (conSegni ? '<th class="segno-riga"></th>' : "") +
      v.colonne.map((c, i) => '<th class="' + [c.stato && "col-" + c.stato, c.pk ? "pk" : "", c.num ? "num" : "", confine(i)].join(" ") + '">' + "<span>" + esc(c.nome) + "</span>" + (c.fk ? "*" : "") + "</th>").join("") + "</tr></thead><tbody>";
    const n = v.colonne.length + (conSegni ? 1 : 0);
    if (!v.righe.length) html += '<tr><td class="nessuna" colspan="' + Math.max(1, n) + '">nessuna riga</td></tr>';
    let prima = null;
    v.righe.forEach(function (r, k) {
      if (v.tipo === "gruppi" && k > 0 && r.gruppo !== prima) html += '<tr class="stacco"><td colspan="' + n + '"></td></tr>';
      prima = r.gruppo;
      html += '<tr data-id="' + esc(r.id) + '" class="' + [r.stato, r.gruppo !== null ? "g" + r.gruppo % 6 : "", r.usate.length && r.stato && r.stato !== "gruppo-attivo" ? "attuale" : ""].join(" ") + '">' +
        (conSegni ? '<td class="segno-riga">' + (SEGNI[r.stato] || "") + "</td>" : "") +
        r.celle.map((c, i) => '<td class="' + [v.colonne[i].stato && "col-" + v.colonne[i].stato, v.colonne[i].num ? "num" : "", r.usate.includes(i) ? "usata" : "", confine(i)].join(" ") + '">' + (c.nullo ? '<i class="nullo">NULL</i>' : esc(c.t)) + "</td>").join("") + "</tr>";
    });
    return html + "</tbody></table></div>";
  }
  const vistaHTML = v => '<section class="vista ' + (v.tipo || "") + '" data-vista="' + v.id + '"><h2>' + esc(v.titolo) + (v.vuota ? "" : " <small>" + (v.conto || (v.righe.length === 1 ? "1 riga" : v.righe.length + " righe")) + "</small>") + "</h2>" + tabellaHTML(v) + "</section>";

  let legamiOra = [];
  function disegnaViste(p, quali, animato) {
    // dove sono adesso le righe (per farle scorrere fino al posto nuovo)
    const prima = {};
    if (animato) el.viste.querySelectorAll("tr[data-id]").forEach(function (tr) {
      const r = tr.getBoundingClientRect(), v = tr.closest(".vista").dataset.vista;
      prima[v + "/" + tr.dataset.id] = r;
      if (!prima["*/" + tr.dataset.id]) prima["*/" + tr.dataset.id] = r;
    });
    let html = "";
    if (p.errore) html += '<p class="errore-mysql" role="alert"><strong>' + (p.errore.codice ? "MySQL risponde con un errore" : "Non si può eseguire qui") + "</strong>" + (p.errore.codice ? "<code>#" + p.errore.codice + " - " + esc(p.errore.messaggio) + "</code>" : "") + "</p>";
    if (p.vuota) html += '<p class="scena-vuota">Qui compariranno le tabelle:<br>prima quelle di partenza, alla fine il risultato.</p>';
    if (p.vuotoDb) html += '<p class="scena-vuota">Questo database è vuoto.<br>Crea una tabella con <code>CREATE TABLE</code>.</p>';
    html += (quali || []).map(vistaHTML).join("") + '<svg class="legami" aria-hidden="true"></svg>';
    el.viste.innerHTML = html;
    adatta();
    // la riga in esame resta visibile anche se la tabella scorre
    el.viste.querySelectorAll(".vista-scorri").forEach(function (box) {
      if (box.scrollHeight <= box.clientHeight + 2) return;
      const tr = box.querySelector("tr.attuale, tr.esame, tr.nuova");
      if (tr) box.scrollTop = Math.max(0, tr.offsetTop - box.clientHeight / 2);
    });
    if (animato && !matchMedia("(prefers-reduced-motion: reduce)").matches) el.viste.querySelectorAll("tr[data-id]").forEach(function (tr) {
      const id = tr.dataset.id, v = tr.closest(".vista").dataset.vista;
      const da = prima[v + "/" + id] || (v === "risultato" || v === "unione" ? prima["*/" + id] : null);
      if (!da) return;
      const a = tr.getBoundingClientRect();
      const dy = da.top - a.top, dx = prima[v + "/" + id] ? 0 : da.left - a.left;
      if (Math.abs(dy) < 2 && Math.abs(dx) < 2) return;
      tr.animate([{ transform: "translate(" + dx + "px," + dy + "px)" }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.3,.1,.2,1)" });
    });
  }

  /* La misura del carattere: se le tabelle sono troppo larghe, o la scena non sta in uno schermo,
     si rimpicciolisce un poco. Si decide una volta per clausola, guardando tutti i suoi passi,
     così il carattere e l'altezza della scena non cambiano da un passo all'altro. */
  const SCALE = [1, .93, .86, .8];
  let scale = {};
  function scalaGiusta() {
    const largo = el.viste.clientWidth > 620;
    const massimo = largo ? Math.max(386, innerHeight - 314) : Infinity;
    const libere = el.viste.classList.contains("libere");
    let k = 0;
    for (; k < SCALE.length - 1; k++) {
      el.viste.style.setProperty("--scala", SCALE[k]);
      const stretto = Array.from(el.viste.querySelectorAll(".vista-scorri")).some(b => b.scrollWidth > b.clientWidth + 1);
      const due = el.viste.querySelectorAll(".vista:not(.sotto)");
      const aCapo = !libere && largo && due.length > 1 && due[1].offsetTop > due[0].offsetTop + 5;
      if (!stretto && !aCapo && el.viste.scrollHeight <= massimo) break;
    }
    return SCALE[k];
  }
  function adatta() {
    const p = prog && prog.passi[passo];
    el.viste.style.setProperty("--scala", p && scale[p.clausola] || (prog ? 1 : scalaGiusta()));
  }
  // prova tutti i passi, senza mostrarli, per trovare le misure
  function misura() {
    scale = {};
    el.viste.style.minHeight = "0";
    const disegna = q => { el.viste.innerHTML = (q || []).map(vistaHTML).join(""); };
    prog.passi.forEach(function (p) {
      if (!p.viste || !p.viste.length) return;
      disegna(p.viste);
      scale[p.clausola] = Math.min(scale[p.clausola] || 1, scalaGiusta());
    });
    let alta = 0;
    prog.passi.forEach(function (p) {
      if (!p.viste || !p.viste.length) return;
      disegna(p.viste);
      el.viste.style.setProperty("--scala", scale[p.clausola]);
      alta = Math.max(alta, el.viste.scrollHeight);
    });
    el.viste.innerHTML = "";
    el.viste.style.minHeight = el.viste.clientWidth > 620 ? Math.max(386, alta) + "px" : "";
  }

  // le linee tra la chiave esterna e la chiave primaria
  function disegnaLegami(legami) {
    if (legami) legamiOra = legami;
    const svg = el.viste.querySelector(".legami");
    if (!svg) return;
    const base = el.viste.getBoundingClientRect();
    const cella = function ([v, riga, col]) {
      const vista = el.viste.querySelector('.vista[data-vista="' + v + '"]');
      const tr = vista && Array.from(vista.querySelectorAll("tr[data-id]")).find(x => x.dataset.id === riga);
      if (!tr) return null;
      const celle = tr.querySelectorAll("td:not(.segno-riga)");
      return (col < 0 ? tr : celle[col]).getBoundingClientRect();
    };
    svg.innerHTML = legamiOra.map(function (l) {
      const a = cella(l.da), b = cella(l.a);
      if (!a || !b) return "";
      let x1, y1, x2, y2, d;
      if (b.left >= a.right - 4 || a.left >= b.right - 4) {      // affiancate
        const destra = b.left >= a.right - 4;
        x1 = destra ? a.right : a.left; x2 = destra ? b.left : b.right;
        y1 = a.top + a.height / 2; y2 = b.top + b.height / 2;
        const m = (x2 - x1) * .5;
        d = [x1 + m, y1, x2 - m, y2];
      } else {                                                    // una sopra l'altra
        const giu = b.top > a.top;
        x1 = a.left + a.width / 2; x2 = b.left + b.width / 2;
        y1 = giu ? a.bottom : a.top; y2 = giu ? b.top : b.bottom;
        const m = (y2 - y1) * .5;
        d = [x1, y1 + m, x2, y2 - m];
      }
      const X = x => (x - base.left).toFixed(1), Y = y => (y - base.top).toFixed(1);
      return '<g class="' + (l.rotto ? "rotto" : "") + '"><path d="M' + X(x1) + " " + Y(y1) + " C" + X(d[0]) + " " + Y(d[1]) + " " + X(d[2]) + " " + Y(d[3]) + " " + X(x2) + " " + Y(y2) + '"/><circle r="4.5" cx="' + X(x1) + '" cy="' + Y(y1) + '"/><circle r="4.5" cx="' + X(x2) + '" cy="' + Y(y2) + '"/></g>';
    }).join("");
  }

  function elencoTabelle(db) {
    $("elenco-tabelle").innerHTML = '<p>Nello schema la <u>chiave primaria</u> è sottolineata e la chiave esterna ha l\'asterisco*.</p>' + (Object.keys(db.tabelle).length ? "" : "<p>In questo database non c'è ancora nessuna tabella.</p>") + Object.keys(db.tabelle).map(function (n) {
      const t = db.tabelle[n];
      return '<section class="vista"><h3>' + schemaDi(n, t) + "</h3>" + tabellaHTML(vistaDi(n, t)) + "</section>";
    }).join("");
  }
  const vistaDi = (n, t) => ({ id: "db-" + n, titolo: n, tipo: "", colonne: t.colonne.map(c => ({ nome: c.nome, tab: "", pk: c.pk, fk: Boolean(c.fk), num: c.tipo === "int" || c.tipo === "dec", stato: "" })),
    righe: t.righe.map((r, i) => ({ id: n + ":" + i, celle: r.map((v, j) => ({ t: SQL.mostra(v, t.colonne[j]), nullo: v === null })), stato: "", gruppo: null, usate: [] })) });

  /* =========================================================
     IL FUMETTO DEL CALCOLO
     ========================================================= */
  const evidenzia = t => esc(t).replace(/«([^»]*)»/g, "<mark>$1</mark>");
  const nudo = t => esc(t.replace(/[«»]/g, ""));

  function righeCalcolo(v) {
    if (v.elenco) return v.elenco.map(r => ({ html: nudo(r.testo) + ' <span class="calc-freccia">➔</span> <span class="calc-risultato">' + esc(r.ris) + "</span>" }));
    const n = v.passaggi.length;
    return v.passaggi.map((t, i) => ({
      html: i < n - 1 ? evidenzia(t) : (n === 1 ? evidenzia(t) : nudo(t)) + ' <span class="calc-freccia">➔</span> <span class="calc-risultato">' + esc(v.ris) + "</span>",
      classe: i === n - 1 ? (v.esito === true ? "vero" : v.esito === false ? "falso" : "") : ""
    }));
  }

  // fino: ultimo passaggio visibile (gli altri aspettano)
  function disegnaValuta(p, fino) {
    if (!p.valuta) { el.valuta.hidden = true; return; }
    const elenco = Boolean(p.valuta.elenco);
    el.valuta.classList.toggle("elenco", elenco);
    el.valuta.innerHTML = righeCalcolo(p.valuta).map((r, i) => '<div class="calc-riga ' + (r.classe || "") + (i > fino ? " nascosta" : i < fino && !elenco ? " passata" : "") + '">' + r.html + "</div>").join("");
    el.valuta.hidden = false;
    posizionaValuta();
  }
  function mostraRiga(k) {
    el.valuta.querySelectorAll(".calc-riga").forEach(function (r, i) {
      if (i <= k) r.classList.remove("nascosta");
      if (!el.valuta.classList.contains("elenco")) r.classList.toggle("passata", i < k);
    });
  }
  function posizionaValuta() {
    if (el.valuta.hidden) return;
    const f = el.codice.querySelector(".frammento.attivo") || el.codice.querySelector("li.attiva .testo");
    if (!f) return;
    el.valuta.style.left = "0";                     // la larghezza si misura senza vincoli a destra
    const c = el.valuta.offsetParent.getBoundingClientRect();
    const r = f.getClientRects()[0] || f.getBoundingClientRect(), u = f.getBoundingClientRect();
    const w = el.valuta.offsetWidth, h = el.valuta.offsetHeight;
    const punta = r.left - c.left + Math.min(r.width / 2, 60);
    const x = Math.max(6, Math.min(punta - 34, c.width - w - 6));
    const sopra = r.top - c.top - h - 9;
    const suaRiga = r.top - f.closest("li").getBoundingClientRect().top > 18;
    const sotto = sopra < 34 || suaRiga;            // sopra non c'è posto, o coprirebbe la sua stessa clausola
    el.valuta.classList.toggle("sotto", sotto);
    el.valuta.style.left = x + "px";
    el.valuta.style.top = (sotto ? u.bottom - c.top + 9 : sopra) + "px";
    el.valuta.style.setProperty("--punta", Math.max(14, Math.min(punta - x, w - 14)) + "px");
  }

  /* =========================================================
     I PASSI
     ========================================================= */
  function ferma() { timer.forEach(clearTimeout); timer = []; sospeso = null; }
  const dopo = (ms, f) => { timer.push(setTimeout(f, ms / VELOCITA[velocita].fattore)); };

  function vaiA(n, animato) {
    if (!prog || n < 0 || n >= prog.passi.length) return;
    const precedente = passo;
    passo = n;
    const p = prog.passi[n];
    const inAvanti = Boolean(animato) && n === precedente + 1;
    ferma();
    clearTimeout(timerFine);
    disegnaCodice(p);
    el.didascalia.innerHTML = p.didascalia;
    el.contatore.textContent = "Passo " + (n + 1) + " di " + prog.passi.length;
    el.comandi.classList.toggle("avviso", Boolean(p.avviso));
    el.comandi.classList.toggle("sbagliato", Boolean(p.errore));
    const nCalc = p.valuta ? righeCalcolo(p.valuta).length : 0;

    const concludi = function (muovi) {
      ferma();
      disegnaViste(p, p.viste, muovi);
      disegnaLegami(p.legami || []);
      if (p.valuta) mostraRiga(nCalc - 1);
      if (n === prog.passi.length - 1) finePasso(p);
    };

    if (inAvanti && (p.valuta || p.durante)) {
      disegnaViste(p, p.durante || p.viste, true);
      disegnaLegami([]);
      disegnaValuta(p, 0);
      // il calcolo avanza un passaggio alla volta: con → a mano, da solo in riproduzione automatica
      sospeso = { k: 0, n: nCalc, concludi: concludi };
      if (nCalc > 1 && !inRiproduzione) sospeso.manuale = true;
      else programma();
    } else {
      disegnaViste(p, p.viste, inAvanti);
      disegnaLegami(p.legami || []);
      disegnaValuta(p, nCalc - 1);
      if (n === prog.passi.length - 1 && n !== precedente) finePasso(p);
    }

    const lettere = el.didascalia.textContent.length;
    durata = Math.max(2600, 1300 + lettere * 42) + Math.max(0, nCalc - 1) * PAUSA_CALCOLO + (p.durante ? 900 : 0);
    if (p.vuota) durata = 1200;
    trascorso = 0;
    if (n === prog.passi.length - 1) inRiproduzione = false;
    aggiornaComandi();
  }

  // i passaggi rimasti compaiono da soli, poi la scena prende la forma finale
  function programma() {
    const s = sospeso;
    if (!s) return;
    s.manuale = false;
    let t = 0;
    for (let i = s.k + 1; i < s.n; i++) { t += PAUSA_CALCOLO; dopo(t, () => { s.k = i; mostraRiga(i); }); }
    dopo(t + (s.n ? 1100 : PAUSA_MOSSA), () => s.concludi(true));
  }

  function avanti() {
    if (!prog) return;
    if (sospeso && sospeso.manuale && sospeso.k + 1 < sospeso.n) {
      sospeso.k++;
      mostraRiga(sospeso.k);
      if (sospeso.k === sospeso.n - 1) { sospeso.manuale = false; const s = sospeso; dopo(700, () => s.concludi(true)); }
    } else if (sospeso) sospeso.concludi(true);
    else vaiA(passo + 1, true);
  }

  /* ---------- Fine esecuzione ---------- */
  function finePasso(p) {
    if (!el.fine) return;
    clearTimeout(timerFine);
    timerFine = setTimeout(() => mostraFine(true), p.errore ? 3200 : 1700);
  }

  function mostraFine(finale) {
    pausa();
    const errore = Boolean(prog.errore);
    $("fine-titolo").textContent = !finale ? "Prova con casi diversi" : errore ? "La query dà errore" : prog.tipo === "select" ? "Query eseguita: " + (n => n === 0 ? "nessuna riga" : n === 1 ? "1 riga" : n + " righe")(prog.risultato.righe.length) : "Istruzione eseguita";
    el.fine.querySelectorAll("[data-solo-fine]").forEach(e => { e.hidden = !finale; });
    el.fine.classList.toggle("finita", finale && !errore);
    el.fine.classList.toggle("errore", finale && errore);
    if (finale) {
      $("ricorda").innerHTML = caso.ricorda || "";
      $("fine-ricorda").innerHTML = caso.ricorda ? "<h3>Da ricordare</h3>" + caso.ricorda : "";
      $("fine-ricorda").hidden = !caso.ricorda;
    }
    // le scelte: gli altri casi, i valori da cambiare, la prova libera
    const scelte = $("fine-scelte");
    scelte.innerHTML = "";
    const aggiungi = function (titolo, nota, fa) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "scelta";
      b.innerHTML = "<strong>" + titolo + "</strong><small>" + (nota || "") + "</small>";
      b.addEventListener("click", fa);
      scelte.appendChild(b);
    };
    const cambiato = caso !== opz.casi[0] || Object.keys(scritti).length > 0;
    opz.casi.slice(1).filter(c => c !== caso).forEach(c => aggiungi(c.nome, c.nota, () => apriCaso(c.id)));
    if (campi.length) aggiungi("Cambia i valori", "scrivili direttamente nella query, poi premi Invio", vaiAlCampo);
    if (cambiato) aggiungi("Torna all'esempio di partenza", "la query iniziale", () => apriCaso(opz.casi[0].id));
    scelte.insertAdjacentHTML("beforeend", '<a class="scelta" href="' + esc(indirizzoProva()) + '"><strong>Scrivi tu una query</strong><small>sulle stesse tabelle, nella pagina Prova tu</small></a>');
    el.fine.hidden = false;
    if (!finale) el.fine.closest(".palco").scrollIntoView({ behavior: "smooth", block: "start" });
    el.fine.querySelector(".scelta-codice").focus({ preventScroll: true });
  }
  function chiudiFine() {
    clearTimeout(timerFine);
    if (!el.fine || el.fine.hidden) return;
    el.fine.hidden = true;
    fineVista = true;
    document.querySelectorAll("[data-dopo-la-fine]").forEach(e => { e.hidden = false; });
  }
  function vaiAlCampo() {
    chiudiFine();
    vaiA(0);
    document.querySelector(".palco").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { const c = el.codice.querySelector(".campo-codice"); if (c) { c.focus(); c.select(); } }, 350);
  }

  /* ---------- La barra: un tratto per ogni clausola ---------- */
  function costruisciPuntini() {
    el.puntini.innerHTML = "";
    let tratto = null, chiave;
    prog.passi.forEach(function (p, i) {
      const k = p.clausola || (i === 0 ? "" : "fine");
      if (!tratto || k !== chiave) {
        chiave = k;
        tratto = document.createElement("div");
        tratto.className = "tratto";
        tratto.dataset.n = 0;
        const c = prog.clausole.find(x => x.id === p.clausola);
        tratto.innerHTML = "<div></div><small>" + (c ? c.chiave : p.errore ? "errore" : i === 0 ? "" : "fine") + "</small>";
        el.puntini.appendChild(tratto);
      }
      tratto.dataset.n = Number(tratto.dataset.n) + 1;
      tratto.style.setProperty("--n", i === 0 ? .7 : Math.max(1.5, Number(tratto.dataset.n)));
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Vai al passo " + (i + 1));
      b.appendChild(document.createElement("span"));
      b.addEventListener("click", () => { pausa(); vaiA(i, i === passo + 1); });
      tratto.firstChild.appendChild(b);
    });
  }

  /* ---------- Riproduzione automatica ---------- */
  function riproduci() {
    if (!prog) return;
    if (passo === prog.passi.length - 1) vaiA(0);
    inRiproduzione = true;
    if (passo === 0) vaiA(1, true);
    else if (sospeso && sospeso.manuale) programma();
    if (passo === prog.passi.length - 1) inRiproduzione = false;
    ultimoIstante = performance.now();
    aggiornaComandi();
  }
  function pausa() { if (inRiproduzione) { inRiproduzione = false; aggiornaComandi(); } }
  function ciclo(adesso) {
    if (inRiproduzione && prog) {
      trascorso += (adesso - ultimoIstante) * VELOCITA[velocita].fattore;
      if (trascorso >= durata && !sospeso) {
        if (passo < prog.passi.length - 1) vaiA(passo + 1, true);
        else { inRiproduzione = false; aggiornaComandi(); }
      }
    }
    ultimoIstante = adesso;
    riempi();
    requestAnimationFrame(ciclo);
  }
  function riempi() {
    if (!prog) return;
    el.puntini.querySelectorAll("button").forEach(function (b, i) {
      const q = i < passo ? 1 : i === passo ? (inRiproduzione || trascorso > 0 ? Math.min(1, trascorso / durata) : 1) : 0;
      b.firstChild.style.width = q * 100 + "%";
      if (i === passo) { const t = b.closest(".tratto"); if (!t.classList.contains("attivo")) { el.puntini.querySelectorAll(".tratto.attivo").forEach(x => x.classList.remove("attivo")); t.classList.add("attivo"); } }
    });
  }
  function aggiornaComandi() {
    if (!prog) return;
    const ultimo = prog.passi.length - 1;
    el.indietro.disabled = passo === 0;
    el.avanti.disabled = passo === ultimo && !sospeso;
    el.play.textContent = inRiproduzione ? "❚❚ Pausa" : passo === ultimo ? "↺ Rivedi" : passo === 0 && trascorso === 0 ? "▶ Riproduci" : "▶ Continua";
    el.play.setAttribute("aria-pressed", inRiproduzione ? "true" : "false");
    el.comandi.classList.toggle("in-riproduzione", inRiproduzione);
    el.modo.textContent = inRiproduzione ? "riproduzione automatica" : trascorso > 0 ? "in pausa" : "passo per passo";
    el.velocita.textContent = "Velocità: " + VELOCITA[velocita].nome;
    riempi();
  }

  /* =========================================================
     PROVA TU: la query si scrive nello stesso riquadro
     ========================================================= */
  function prova(o) {
    opz = o;
    costruisci(`
      <div class="palco">
        <section class="scena" aria-label="Scrivi una query e guardala eseguire">
          ${riquadroCodice(`
          <div class="scrivi" id="scrivi">
            <label>Database <select id="scelta-db">${Object.keys(DATABASE).map(k => `<option value="${k}">${esc(DATABASE[k].titolo)}${Object.keys(DATABASE[k].tabelle).length ? ": " : ""}${Object.keys(DATABASE[k].tabelle).join(", ")}</option>`).join("")}</select></label>
            <label>Query <textarea id="testo-query" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea></label>
            <div class="azioni">
              <button class="bottone primario" type="button" id="btn-lento">▶ Esegui al rallentatore</button>
              <button class="bottone" type="button" id="btn-subito" title="Ctrl + Invio">Solo il risultato</button>
            </div>
            <p class="nota-dati" id="nota-dati" hidden>I dati sono stati modificati. <button class="velocita" type="button" id="btn-ripristina">Rimetti quelli iniziali</button></p>
          </div>`)}
          <div class="viste" id="viste"></div>
        </section>
        ${COMANDI}
      </div>
      <p class="esempi-prova" id="esempi-prova"></p>`);
    prendiElementi();
    $("schema").insertAdjacentHTML("beforebegin", '<div class="modifica-riga" id="modifica-riga"><button class="bottone" type="button" id="btn-modifica">✎ Modifica la query</button></div>');
    const area = $("testo-query"), scelta = $("scelta-db");

    function scrivi() {               // si torna a scrivere: a destra le tabelle come sono adesso
      pausa(); ferma();
      prog = null;
      $("scrivi").hidden = false; el.codice.hidden = true; el.valuta.hidden = true; $("modifica-riga").hidden = true; el.comandi.hidden = true;
      $("esempi-prova").hidden = false;
      el.viste.style.minHeight = "";
      el.viste.classList.add("libere");             // le tabelle possono stare una sotto l'altra
      $("riquadro-codice").classList.remove("con-ordine");
      disegnaViste({ vuotoDb: !Object.keys(dbVivo.tabelle).length }, Object.keys(dbVivo.tabelle).map(n => vistaDi(n, dbVivo.tabelle[n])), false);
      disegnaSchema(dbVivo);
      elencoTabelle(dbVivo);
      $("nota-dati").hidden = JSON.stringify(Object.values(dbVivo.tabelle).map(t => t.righe)) === JSON.stringify(Object.values(DATABASE[opz.db].tabelle).map(t => t.righe));
    }
    function cambiaDb(k) {
      opz.db = k; scelta.value = k;
      dbVivo = SQL.copia(DATABASE[k]);
      $("esempi-prova").innerHTML = "<span>Per cominciare:</span>" + (o.esempi[k] || []).map((x, i) => '<button type="button" data-k="' + i + '">' + esc(x.nome) + "</button>").join("");
      $("esempi-prova").querySelectorAll("button").forEach(b => b.addEventListener("click", function () { area.value = o.esempi[k][b.dataset.k].sql; scrivi(); area.focus(); }));
    }
    function esegui(lento) {
      const testo = SQL.impagina(area.value);
      campi = [];
      opz.dati = dbVivo;
      const r = SQL.esegui(testo, dbVivo, "La query è pronta. Premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.");
      $("scrivi").hidden = true; el.codice.hidden = false; $("modifica-riga").hidden = false; el.comandi.hidden = false;
      carica(r);
      elencoTabelle(dbVivo);
      history.replaceState(null, "", "#db=" + opz.db + "&sql=" + encodeURIComponent(area.value));
      // errore di scrittura: si va subito al punto sbagliato
      if (!lento || r.errore && r.passi.length === 2) vaiA(r.passi.length - 1);
      else riproduci();
      document.querySelector(".palco").scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
    scelta.addEventListener("change", function () { cambiaDb(scelta.value); area.value = o.esempi[scelta.value][0].sql; scrivi(); });
    $("btn-lento").addEventListener("click", () => esegui(true));
    $("btn-subito").addEventListener("click", () => esegui(false));
    $("btn-modifica").addEventListener("click", function () { scrivi(); area.focus(); });
    $("btn-ripristina").addEventListener("click", function () { dbVivo = SQL.copia(DATABASE[opz.db]); scrivi(); });
    area.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); esegui(false); } });

    function daIndirizzo() {
      const h = new URLSearchParams(location.hash.slice(1));
      const k = DATABASE[h.get("db")] ? h.get("db") : "libreria";
      cambiaDb(k);
      area.value = h.get("sql") || o.esempi[k][0].sql;
      scrivi();
    }
    window.addEventListener("hashchange", daIndirizzo);
    daIndirizzo();
  }

  return { pagina: pagina, prova: prova, vai: n => vaiA(n), passo: () => passo, programma: () => prog, dati: () => opz.dati, caso: id => apriCaso(id), casi: () => opz.casi.map(c => c.id) };
})();
