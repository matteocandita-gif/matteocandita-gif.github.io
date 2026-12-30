/* =========================================================
   MOTORE DEGLI ESEMPI A PASSI
   Ogni pagina descrive un "programma" e chiama Esempio.carica(...).

   programma = {
     nome:   "normale",               // nome della variante (per i testi data-variante)
     righe:  [ "let somma = 0;", ... ],   // il codice, una stringa per riga
     passi:  [ { ... }, { ... } ]         // i passi dell'esecuzione
   }

   NEL CODICE un pezzo di riga si può marcare come "frammento"
   (per evidenziarlo o valutarlo) così:  «nome:testo»
     "for («init:let i = 0»; «cond:i < voti.length»; «inc:i++») {"

   OGNI PASSO descrive lo stato COMPLETO in quel momento
   (per questo "Indietro" è sempre sicuro):
     didascalia: "testo del passo (può contenere <code>)",
     riga:       4,                    // riga in esecuzione (da 1); assente = nessuna
     frammento:  "cond",               // parte della riga in esecuzione (facoltativo)
     valuta:     { su: "corpo", righe: [                // il calcolo, una riga alla volta,
                     { testo: "somma + voti[i]", nota: "…" },  // sotto il frammento "su"
                     { testo: "«6» + voti[«1»]", nota: "somma vale 6, i vale 1" },
                     { testo: "«12.5»", nota: "→ va in somma" } ],
                   esito: true },     // (facoltativo) true/false colora l'ultima riga;
                                      // «…» = parte appena sostituita (in giallo).
                                      // Variabili e console si aggiornano DOPO l'ultima riga
     memoria:    [ { nome: "somma", valore: 6 }, ... ],
                                       // le variabili che esistono in quel momento
     cambiate:   ["somma"],            // variabili appena create o modificate (in giallo,
                                       // con "prima c'era …")
     letta:      { array: "voti", indice: 0 },   // cella dell'array che si sta leggendo
     lunghezza:  "voti",               // mostra la graffa "voti.length = 5" sotto l'array
     segnata:    { array: "voti", indice: 2, etichetta: "max" },  // cella con un'etichetta (anche un elenco di celle)
                                       // (es. da dove viene il valore che c'è in max)
     console:    [ "riga 1", { errore: "Uncaught ReferenceError: …" } ],
                                       // tutto ciò che è stato stampato finora (gli errori in rosso)

   FUNZIONI
     righe:      [1, 2, 3, 4],         // più righe evidenziate insieme (es. la definizione)
     attesa:     6,                    // riga della chiamata che aspetta il risultato
     spente:     [5, 6],               // righe che non vengono eseguite (attenuate)
     chiamata:   {                     // esecuzione di una funzione, nella FINESTRA DELLA FUNZIONE
                   titolo: "perimetroRettangolo(4, 5)",   // (sopra la colonna delle variabili)
                   righe: [ "function …(«params:base, altezza») {", ... ],  // il codice della funzione
                   riga: 2, frammento: "calc",            // riga e frammento attivi nella finestra
                   variabili: [ { nome: "base", valore: 4, parametro: true }, ... ],  // locali
                   cambiate: ["perimetro"],
                   restituisce: 18,                       // al return (anche undefined: usare la chiave)
                   ritorno: 6,                            // riga del programma a cui si torna
                   definizione: [1, 2, 3, 4],             // righe della funzione nel codice principale
                   spente: [4, 5] }                       // righe della funzione non eseguite (attenuate)
                                       // La finestra si apre alla chiamata e si chiude al ritorno:
                                       // le variabili locali esistono solo lì dentro. Il calcolo
                                       // (fumetto) va in fondo al riquadro del codice principale.
     memoria:    [ { nome: "perimetroRettangolo", valore: { funzione: ["base", "altezza"] } } ]
                                       // una funzione definita, nel programma principale
     valuta.elenco: true               // righe del fumetto senza "=" (es. base = 4, altezza = 5)
     durata:     4000                  // (facoltativo) ms in riproduzione automatica

   PROMPT (finestra che chiede un valore all'utente)
     prompt: { messaggio: "Inserisci un numero", suggerito: "7", risposta: "7" | null | undefined }
       in un passo: compare la finestrella del browser. Il programma ha tutti i passi (il numero
       è giusto da subito), ma con programma.attesa = indice del primo prompt senza risposta:
       lì la simulazione si ferma ad aspettare e i passi dopo non si possono raggiungere;
       la risposta (testo, oppure null con Annulla) va a opzioni.alPrompt(risposta), che
       costruisce il programma più lungo e lo passa a Esempio.estendi(...).
       Con "Rispondi in automatico" la finestra si compila da sola con il valore suggerito.

   OPZIONI della pagina (Esempio.avvia):
     puntatori: { voti: "i" }          // sotto l'array voti la freccia "i = …" (scorre da una cella all'altra)
     alCampo:   function (nome, testo) // campi modificabili nel codice (vedi più sotto)
     alPrompt:  function (risposta)    // risposta data nella finestra del prompt

   NELL'HTML
     data-variante="normale errore"    → visibile solo con quelle varianti (programma.nome può
                                         contenere più etichette separate da spazi: basta che una coincida)
                                         (dentro .da-ricordare: aggiornato a fine esecuzione,
                                         così non anticipa che cosa succederà)
     data-dopo-la-fine                 → visibile dopo la prima esecuzione completa
                                         (quando si chiude il menu di fine)

   MENU DI FINE ESECUZIONE (facoltativo: se nella pagina c'è #fine)
     Arrivati all'ultimo passo, dopo un attimo compare sopra la scena con:
     #fine-console (le righe stampate), #fine-ricorda (copia del "Da ricordare"),
     le scelte della pagina. [data-chiudi-fine] lo chiude; #btn-altri-casi lo riapre
     (in quel caso [data-solo-fine] resta nascosto).
   ========================================================= */

const Esempio = (function () {
  let programma = null;
  let passo = 0;
  let fineVista = false;        // vero dopo la prima esecuzione completa (menu chiuso)
  let timerFine = null;         // attesa prima di mostrare il menu di fine
  let opzioni = {};
  let timerValuta = [];
  let calcoloInCorso = false;   // vero mentre le righe del calcolo compaiono una alla volta
  let calcoloManuale = false;   // variante "una riga sola", passo per passo: i passaggi aspettano →
  let rigaCalcolo = 0;          // ultimo passaggio del calcolo mostrato
  let fineDopoCalcolo = false;  // il menu di fine aspetta la fine del calcolo
  let fineCalcolo = null;       // cosa fare quando il calcolo è finito (aggiornare variabili e console)
  let puntatoriPrima = {};      // dove stava la freccia di ogni array (per farla scorrere)
  let altezzaMemoria = 0;       // altezza massima raggiunta dall'area delle variabili
  let rispostaAutomatica = false; // il prompt si compila da solo (per la LIM)
  let timerPrompt = [];         // digitazione automatica in corso
  const el = {};

  // Riproduzione automatica
  let inRiproduzione = false;
  let trascorso = 0;
  let durata = 3000;
  let ultimoIstante = 0;
  const VELOCITA = [
    { nome: "lenta", fattore: 1 },
    { nome: "normale", fattore: 1.7 },
    { nome: "veloce", fattore: 2.8 }
  ];
  let velocita = 1;
  const PAUSA_RIGA = 2000;  // ms tra una riga e l'altra del calcolo a velocità lenta (normale ≈ 1,2 s)

  /* ---------- Avvio (una volta per pagina) ---------- */
  function avvia(o) {
    opzioni = o || {};
    el.codice     = document.getElementById("codice");
    el.valuta     = document.getElementById("valuta");
    el.memoria    = document.getElementById("memoria");
    el.console    = document.getElementById("console");
    el.didascalia = document.getElementById("didascalia");
    el.contatore  = document.getElementById("contatore");
    el.modo       = document.getElementById("modo");
    el.puntini    = document.getElementById("puntini");
    el.indietro   = document.getElementById("btn-indietro");
    el.avanti     = document.getElementById("btn-avanti");
    el.play       = document.getElementById("btn-play");
    el.velocita   = document.getElementById("btn-velocita");
    el.fine       = document.getElementById("fine");
    const scena = el.memoria.closest(".scena");
    if (scena) scena.dataset.spiegazione = modoSpiegazione();   // le regole CSS del calcolo dipendono da questo

    el.indietro.addEventListener("click", () => vaiA(passo - 1));
    el.avanti.addEventListener("click", avanti);
    el.play.addEventListener("click", alternaRiproduzione);
    el.velocita.addEventListener("click", cambiaVelocita);
    if (el.fine) {
      el.fine.querySelectorAll("[data-chiudi-fine]").forEach(b => b.addEventListener("click", chiudiFine));
      el.fine.addEventListener("click", function (e) { if (e.target === el.fine) chiudiFine(); });
      const altri = document.getElementById("btn-altri-casi");
      if (altri) altri.addEventListener("click", () => mostraFine(false));
    }

    document.addEventListener("keyup", function (e) {
      if (e.key === " " && e.target.tagName === "BUTTON") e.preventDefault();
    });
    document.addEventListener("keydown", function (e) {
      if (document.querySelector("dialog[open]")) return;
      if (el.fine && !el.fine.hidden) {          // menu di fine aperto: solo Esc
        if (e.key === "Escape") chiudiFine();
        return;
      }
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") avanti();
      if (e.key === "ArrowLeft") vaiA(passo - 1);
      if (e.key === " " && !["SUMMARY", "A"].includes(e.target.tagName)) {
        e.preventDefault();
        if (!e.repeat) alternaRiproduzione();
      }
    });

    document.querySelectorAll("[data-popup]").forEach(b => b.addEventListener("click", pausa));
    document.addEventListener("visibilitychange", () => { if (document.hidden) pausa(); });
    window.addEventListener("resize", function () { posizionaValuta(); sistemaArray(false); });

    requestAnimationFrame(ciclo);
  }

  // un elemento data-variante è visibile se una delle sue etichette è tra quelle del programma
  function variante(e) {
    const etichette = String(programma.nome).split(/\s+/);
    return e.dataset.variante.split(/\s+/).some(v => etichette.includes(v));
  }

  /* ---------- Carica un programma (all'inizio o da "Sperimenta") ----------
     parti: se vero, parte subito la riproduzione automatica */
  function carica(nuovo, parti) {
    programma = nuovo;
    fermaPrompt();
    altezzaMemoria = 0;
    el.memoria.style.minHeight = "";
    disegnaCodice(programma.righe);
    document.querySelectorAll("[data-variante]").forEach(function (e) {
      if (e.closest(".da-ricordare")) return;   // questo si aggiorna a fine esecuzione
      e.hidden = !variante(e);
    });
    mostraDopoLaFine();
    costruisciPuntini();
    inRiproduzione = false;
    vaiA(0);
    if (parti) riproduci();
  }

  /* ---------- Il codice ---------- */
  const PAROLE_CHIAVE = ["let", "const", "var", "for", "while", "do", "if", "else",
                         "function", "return", "true", "false", "null", "undefined", "new"];

  function escapa(t) {
    return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // Colori sobri: parole chiave in grassetto, stringhe, commenti
  function colora(testo) {
    const regola = /(\/\/.*$)|("(?:[^"\\]|\\.)*"|")|\b([A-Za-z_]\w*)\b|([^"\/A-Za-z_]+|\/)/g;   // un " da solo: accanto a un campo
    let html = "", m;
    while ((m = regola.exec(testo)) !== null) {
      if (m[1]) html += '<span class="c-commento">' + escapa(m[1]) + "</span>";
      else if (m[2]) html += '<span class="c-stringa">' + escapa(m[2]) + "</span>";
      else if (m[3]) html += PAROLE_CHIAVE.includes(m[3]) ? '<span class="c-chiave">' + m[3] + "</span>" : m[3];
      else html += escapa(m[4]);
    }
    return html;
  }

  // «nome:testo» → <span class="frammento" data-f="nome">testo</span>
  // «nome:testo»  → frammento evidenziabile (può contenere un campo: «se:x == «@valore:3»»)
  // «@nome:testo» → campo modificabile dallo studente (es. i valori di un array)
  function rigaHTML(riga) {
    let html = "", ultimo = 0, m;
    const regola = /«(@?)(\w+):((?:[^«»]|«[^»]*»)*)»/g;   // un frammento può contenere un campo
    while ((m = regola.exec(riga)) !== null) {
      html += colora(riga.slice(ultimo, m.index));
      if (m[1]) {
        const valore = m[3].replace(/&/g, "&amp;").replace(/"/g, "&quot;");
        html += '<input class="campo-codice" type="text" spellcheck="false" autocomplete="off" data-campo="' + m[2] +
                '" value="' + valore + '" style="width: calc(' + Math.max(3, m[3].length) + 'ch + 12px)"' +
                ' title="Puoi cambiare questi valori: poi premi Invio" aria-label="Valori modificabili: ' + m[2] + '">';
      } else {
        html += '<span class="frammento" data-f="' + m[2] + '">' + rigaHTML(m[3]) + "</span>";
      }
      ultimo = regola.lastIndex;
    }
    return html + colora(riga.slice(ultimo));
  }

  function disegnaCodice(righe) {
    // programmi lunghi: meno spazio vuoto sotto l'ultima riga (il fumetto va sopra, se serve)
    el.codice.classList.toggle("lungo", righe.length > 11);
    el.codice.innerHTML = righe.map(function (r, i) {
      return '<li data-riga="' + (i + 1) + '"><span class="num">' + (i + 1) +
             '</span><span class="testo">' + (rigaHTML(r) || " ") + "</span></li>";
    }).join("");
    mostraErroreCampo("");
    el.codice.querySelectorAll(".campo-codice").forEach(attivaCampo);
  }

  /* ---------- Campi modificabili nel codice ----------
     La pagina passa in Esempio.avvia({ alCampo: function (nome, testo) { ... } }):
     controlla il testo scritto e, se va bene, carica il nuovo programma (e restituisce null);
     se è sbagliato restituisce il messaggio d'errore e il programma resta quello di prima. */
  function attivaCampo(campo) {
    const originale = campo.value;
    campo.addEventListener("focus", pausa);
    campo.addEventListener("input", function () {
      campo.style.width = "calc(" + Math.max(3, campo.value.length) + "ch + 12px)";
      campo.classList.remove("errato");
    });
    function applica() {
      if (!campo.isConnected) return;     // il codice è già stato ridisegnato
      if (campo.value === originale || !opzioni.alCampo) { campo.classList.remove("errato"); mostraErroreCampo(""); return; }
      const errore = opzioni.alCampo(campo.dataset.campo, campo.value.replace(/[«»]/g, ""));
      if (errore) {
        campo.classList.add("errato");
        mostraErroreCampo(errore);
      }
    }
    campo.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); applica(); }
      if (e.key === "Escape") {               // annulla: torna il valore di prima
        campo.value = originale;
        campo.style.width = "calc(" + Math.max(3, originale.length) + "ch + 12px)";
        campo.classList.remove("errato");
        mostraErroreCampo("");
        campo.blur();
      }
    });
    campo.addEventListener("change", applica);   // uscendo dal campo
  }

  function mostraErroreCampo(testo) {
    let box = document.getElementById("errore-codice");
    if (!box) {
      box = document.createElement("p");
      box.id = "errore-codice";
      box.className = "errore-codice";
      box.setAttribute("aria-live", "polite");
      el.codice.parentElement.appendChild(box);
    }
    box.textContent = testo;
    box.hidden = !testo;
  }

  // Porta il cursore nel campo (es. dalla scelta "Cambia i nomi" del menu di fine)
  function vaiAlCampo(nome) {
    chiudiFine();
    const campo = el.codice.querySelector('.campo-codice[data-campo="' + nome + '"]');
    if (!campo) return;
    el.codice.closest(".palco").scrollIntoView({ behavior: "smooth", block: "start" });
    setTimeout(function () { campo.focus(); campo.select(); }, 350);
  }

  /* ---------- Cambio di passo ---------- */
  function vaiA(n, animato) {
    const elenco = programma.passi;
    if (n < 0 || n >= elenco.length) return;
    if (programma.attesa !== undefined && n > programma.attesa) return;   // prima serve la risposta al prompt
    const precedente = passo;
    passo = n;
    const p = elenco[n];
    const prima = n > 0 ? elenco[n - 1] : null;
    const avanti = Boolean(animato) && n === precedente + 1;

    // riga e frammento in esecuzione
    el.codice.querySelectorAll("li").forEach(function (li) {
      const r = Number(li.dataset.riga);
      li.classList.toggle("attiva", r === p.riga || (p.righe || []).includes(r));
      li.classList.toggle("in-attesa", r === p.attesa);
      li.classList.toggle("spenta", (p.spente || []).includes(r));
      li.classList.toggle("in-finestra", Boolean(p.chiamata) && (p.chiamata.definizione || []).includes(r));
    });
    el.codice.querySelectorAll(".frammento").forEach(function (f) {
      f.classList.toggle("attivo", Boolean(p.frammento) && f.dataset.f === p.frammento &&
                                   Number(f.closest("li").dataset.riga) === p.riga);
    });

    fermaCalcolo();
    if (p.valuta && avanti) {
      // Durante il calcolo variabili e console mostrano ancora lo stato di prima
      // (con la cella letta evidenziata): il risultato arriva dopo l'ultima riga
      const attesa = Object.assign({}, prima, { letta: p.letta, lunghezza: p.lunghezza, cambiate: [] });
      disegnaMemoria(attesa, null, true);
      disegnaConsole(prima, false);
      if (p.chiamata) {
        // anche nella finestra della funzione le variabili cambiano solo a calcolo finito
        const c = Object.assign({}, p.chiamata, { cambiate: [],
          variabili: prima && prima.chiamata ? prima.chiamata.variabili : [] });
        if (!(prima && prima.chiamata && "restituisce" in prima.chiamata)) delete c.restituisce;
        disegnaFinestra(Object.assign({}, p, { chiamata: c }), prima, true);
      } else {
        disegnaFinestra(p, prima, true);
      }
      mostraValuta(p, true, function () {
        disegnaMemoria(p, prima, true);
        disegnaConsole(p, true);
        if (p.chiamata) disegnaFinestra(p, prima, false);
      });
    } else {
      disegnaFinestra(p, prima, avanti);
      disegnaMemoria(p, prima, avanti);
      disegnaConsole(p, avanti);
      mostraValuta(p, false);
    }

    el.didascalia.innerHTML = p.didascalia;
    el.contatore.textContent = "Passo " + (n + 1) + " di " + elenco.length;

    // tempo del passo in riproduzione automatica: lettura della didascalia + righe del calcolo
    const lettere = el.didascalia.textContent.length;
    const extra = p.valuta ? (p.valuta.righe.length - 1) * pausaRiga() + 900 : 0;
    durata = p.durata || Math.max(2600, 1400 + lettere * 40) + extra;
    trascorso = 0;

    // Ultimo passo: la riproduzione si ferma e, dopo un attimo, compare il menu di fine
    // (se c'è un calcolo in corso, dopo la fine del calcolo)
    clearTimeout(timerFine);
    mostraPrompt(p, n === programma.attesa);
    if (n === elenco.length - 1 && programma.attesa === undefined) {
      inRiproduzione = false;
      if (n !== precedente) {
        const attesa = (p.valuta && avanti ? (p.valuta.righe.length - 1) * pausaRiga() / VELOCITA[velocita].fattore + 450 : 0) + 1200;
        fineDopoCalcolo = true;                         // il menu di fine arriva dopo il calcolo
        timerFine = setTimeout(function () {
          if (calcoloInCorso) return;                   // calcolo ancora in corso (passaggi a mano): aspetta
          fineDopoCalcolo = false;
          mostraFine(true);
        }, attesa);
      }
    }
    aggiornaComandi();
  }

  /* ---------- Menu di fine esecuzione ----------
     finale = true: esecuzione appena finita (esito, Da ricordare, scelte);
     finale = false: riaperto con "Prova con casi diversi" (solo le scelte) */
  function mostraFine(finale) {
    if (!el.fine) {                       // pagina senza menu: si mostrano subito i contenuti finali
      fineVista = true;
      mostraDopoLaFine();
      return;
    }
    pausa();
    const titolo = document.getElementById("fine-titolo");
    if (titolo) titolo.textContent = finale ? "Esecuzione finita" : "Prova con casi diversi";
    el.fine.querySelectorAll("[data-solo-fine]").forEach(e => e.hidden = !finale);

    if (finale) {
      // il "Da ricordare" della pagina passa al caso appena eseguito, e se ne mostra una copia
      document.querySelectorAll(".da-ricordare [data-variante]").forEach(function (e) {
        e.hidden = !variante(e);
      });
      const ricorda = document.getElementById("fine-ricorda");
      const blocchi = document.querySelectorAll(".da-ricordare [data-variante]:not([hidden])");
      if (ricorda) {
        ricorda.innerHTML = blocchi.length
          ? "<h3>Da ricordare</h3>" + Array.from(blocchi).map(b => b.innerHTML).join("") : "";
        ricorda.hidden = !blocchi.length;
      }
      const uscita = document.getElementById("fine-console");
      if (uscita) {
        const righe = programma.passi[programma.passi.length - 1].console || [];
        uscita.innerHTML = "";
        righe.forEach(function (r) {
          const div = document.createElement("div");
          const errore = r && typeof r === "object";
          div.className = "console-riga" + (errore ? " errore" : "");
          div.textContent = errore ? r.errore : r;
          uscita.appendChild(div);
        });
        if (righe.length === 0) uscita.innerHTML = '<span class="vuoto">niente</span>';
      }
    }
    el.fine.classList.toggle("finita", finale);
    el.fine.hidden = false;
    if (!finale) el.fine.closest(".palco").scrollIntoView({ behavior: "smooth", block: "start" });
    const primo = el.fine.querySelector(".scelta-codice, .scelta");
    if (primo) primo.focus({ preventScroll: true });
  }

  function chiudiFine() {
    clearTimeout(timerFine);
    if (!el.fine || el.fine.hidden) return;
    el.fine.hidden = true;
    fineVista = true;
    mostraDopoLaFine();
  }

  function mostraDopoLaFine() {
    document.querySelectorAll("[data-dopo-la-fine]").forEach(e => e.hidden = !fineVista);
  }

  // Pulsante › e freccia →: se un calcolo è in corso lo completa subito, altrimenti passo successivo
  function avanti() {
    if (calcoloInCorso && calcoloManuale) {
      const n = el.valuta.querySelectorAll(".calc-riga").length;
      if (rigaCalcolo + 1 >= n - 1) completaCalcolo();
      else mostraRigaCalcolo(rigaCalcolo + 1);
    }
    else if (calcoloInCorso) completaCalcolo();
    else if (inAttesa()) richiamaPrompt();
    else vaiA(passo + 1, true);
  }

  // vero se la simulazione è ferma ad aspettare la risposta a un prompt
  function inAttesa() {
    return Boolean(programma && programma.attesa !== undefined && passo === programma.attesa);
  }

  /* ---------- Il prompt: la finestrella che chiede un valore ---------- */
  function creaPrompt() {
    if (el.prompt) return;
    const palco = el.codice.closest(".palco") || document.body;
    palco.insertAdjacentHTML("beforeend",
      '<div class="prompt" id="prompt" hidden role="dialog" aria-label="Finestra del prompt">' +
      '  <div class="prompt-scheda">' +
      '    <p class="prompt-titolo">Questa pagina dice</p>' +
      '    <p class="prompt-messaggio"></p>' +
      '    <input class="prompt-campo" type="text" autocomplete="off" spellcheck="false">' +
      '    <p class="prompt-esito"></p>' +
      '    <div class="prompt-pulsanti">' +
      '      <button class="prompt-annulla" type="button">Annulla</button>' +
      '      <button class="prompt-ok" type="button">OK</button>' +
      '    </div>' +
      '    <label class="prompt-auto"><input type="checkbox"> rispondi in automatico (per la LIM)</label>' +
      '  </div>' +
      '</div>');
    el.prompt = document.getElementById("prompt");
    el.promptCampo = el.prompt.querySelector(".prompt-campo");
    el.promptAuto = el.prompt.querySelector(".prompt-auto input");
    el.prompt.querySelector(".prompt-ok").addEventListener("click", () => rispondi(el.promptCampo.value));
    el.prompt.querySelector(".prompt-annulla").addEventListener("click", () => rispondi(null));
    el.promptCampo.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); rispondi(el.promptCampo.value); }
      if (e.key === "Escape") { e.preventDefault(); rispondi(null); }
    });
    el.promptAuto.addEventListener("change", function () {
      rispostaAutomatica = el.promptAuto.checked;
      if (rispostaAutomatica && inAttesa()) rispostaAutomaticaTra(400);
    });
  }

  function fermaPrompt() {
    timerPrompt.forEach(clearTimeout);
    timerPrompt = [];
    if (el.prompt) el.prompt.hidden = true;
  }

  // attesa = true: si aspetta la risposta; false: si mostra la risposta già data (rivedendo i passi)
  function mostraPrompt(p, attesa) {
    fermaPrompt();
    if (!p.prompt) return;
    creaPrompt();
    const pr = p.prompt;
    el.prompt.querySelector(".prompt-messaggio").textContent = pr.messaggio;
    el.prompt.classList.toggle("attesa", attesa);
    el.promptAuto.checked = rispostaAutomatica;
    const esito = el.prompt.querySelector(".prompt-esito");
    if (attesa) {
      el.promptCampo.disabled = false;
      el.promptCampo.value = "";
      esito.textContent = "";
      el.prompt.hidden = false;
      if (rispostaAutomatica) rispostaAutomaticaTra(700);
      else el.promptCampo.focus({ preventScroll: true });
    } else {
      el.promptCampo.disabled = true;
      el.promptCampo.value = pr.risposta === null || pr.risposta === undefined ? "" : pr.risposta;
      esito.textContent = pr.risposta === null ? "è stato premuto Annulla" : "è stato premuto OK";
      el.prompt.hidden = false;
    }
  }

  // la finestra si compila da sola, una lettera alla volta, poi "preme" OK
  function rispostaAutomaticaTra(ritardo) {
    const pr = programma.passi[passo].prompt;
    const testo = String(pr.suggerito ?? "");
    timerPrompt.forEach(clearTimeout);
    timerPrompt = [];
    el.promptCampo.value = "";
    for (let k = 1; k <= testo.length; k++) {
      timerPrompt.push(setTimeout(() => { el.promptCampo.value = testo.slice(0, k); }, ritardo + k * 160));
    }
    timerPrompt.push(setTimeout(() => rispondi(testo), ritardo + testo.length * 160 + 600));
  }

  function richiamaPrompt() {
    if (!el.prompt || el.prompt.hidden) return;
    el.prompt.classList.remove("scuoti");
    void el.prompt.offsetWidth;
    el.prompt.classList.add("scuoti");
    if (!rispostaAutomatica) el.promptCampo.focus({ preventScroll: true });
  }

  function rispondi(risposta) {
    if (!inAttesa() || !opzioni.alPrompt) return;
    fermaPrompt();
    opzioni.alPrompt(risposta);          // la pagina allunga il programma con Esempio.estendi
    if (passo < programma.passi.length - 1) vaiA(passo + 1, true);
  }

  // Sostituisce il programma con uno più lungo (stesso codice), senza tornare all'inizio
  function estendi(nuovo) {
    programma = nuovo;
    costruisciPuntini();
    aggiornaComandi();
  }

  /* ---------- Le variabili ---------- */
  function formatta(valore) {
    if (valore === undefined) return '<span class="v-undefined">undefined</span>';
    if (valore === null) return '<span class="v-undefined">null</span>';
    if (valore && valore.funzione) return '<span class="v-funzione">funzione(' + valore.funzione.join(", ") + ")</span>";
    if (typeof valore === "string") return '<span class="v-stringa">"' + escapa(valore) + '"</span>';
    if (typeof valore === "boolean") return '<span class="v-' + valore + '">' + valore + "</span>";
    if (typeof valore === "number" && isNaN(valore)) return '<span class="v-nan">NaN</span>';
    return '<span class="v-numero">' + String(valore) + "</span>";
  }

  // p = stato da disegnare; prima = passo precedente (per "prima c'era …"); animato = frecce che scorrono
  function disegnaMemoria(p, prima, animato) {
    const memoria = (p && p.memoria) || [];
    if (memoria.length === 0) {
      el.memoria.innerHTML = '<p class="vuoto">Ancora nessuna variabile: il programma non ha dichiarato niente.</p>';
      puntatoriPrima = {};
      return;
    }
    el.memoria.style.minHeight = altezzaMemoria ? altezzaMemoria + "px" : "";
    const cambiate = p.cambiate || [];
    el.memoria.innerHTML = "";
    // con le funzioni le variabili si dividono: programma principale e variabili locali
    const conFunzioni = programma.passi.some(x => x.chiamata);
    if (conFunzioni) {
      const t = document.createElement("p");
      t.className = "ambito-titolo";
      t.textContent = "Programma principale";
      el.memoria.appendChild(t);
    }
    memoria.forEach(v => el.memoria.appendChild(rigaVariabile(v, memoria, p, prima && prima.memoria, cambiate)));

    sistemaArray(animato);
    // l'area delle variabili non si restringe da un passo all'altro: la scena non "salta"
    altezzaMemoria = Math.max(altezzaMemoria, el.memoria.offsetHeight);
    el.memoria.style.minHeight = altezzaMemoria ? altezzaMemoria + "px" : "";
  }

  // Una variabile: nome + contenitore (o array, o funzione)
  function rigaVariabile(v, memoria, p, memoriaPrima, cambiate) {
    const eArray = Array.isArray(v.valore);
    const eFunzione = Boolean(v.valore && v.valore.funzione);
    const riga = document.createElement("div");
    riga.className = "variabile" + (cambiate.includes(v.nome) ? " cambiata" : "") +
                     (eArray ? " con-array" : "") + (eFunzione ? " con-funzione" : "");
    riga.dataset.nome = v.nome;
    // la colonna dei nomi si allarga per il nome più lungo del gruppo (es. haBiglietto)
    const lunghezza = Math.max.apply(null, memoria.filter(x => !Array.isArray(x.valore) && !(x.valore && x.valore.funzione))
                                                  .map(x => x.nome.length).concat([0]));
    if (lunghezza > 9) riga.style.setProperty("--col-nome", (lunghezza * 0.56).toFixed(2) + "rem");

    const nome = document.createElement("span");
    nome.className = "var-nome";
    nome.textContent = v.nome;
    riga.appendChild(nome);

    if (eArray) {
      riga.appendChild(disegnaArray(v, memoria, p));
      return riga;
    }
    // la variabile come contenitore: una scatola con il valore dentro
    const scatola = document.createElement("span");
    scatola.className = "contenitore";
    scatola.innerHTML = formatta(v.valore);
    riga.appendChild(scatola);
    const nota = document.createElement("span");
    nota.className = "var-prima";
    const vecchia = memoriaPrima && memoriaPrima.find(m => m.nome === v.nome);
    if (cambiate.includes(v.nome) && vecchia && !Object.is(vecchia.valore, v.valore)) {
      nota.innerHTML = "prima c'era <s>" + formatta(vecchia.valore) + "</s>";
    } else if (v.parametro) {
      nota.textContent = "parametro";
      nota.classList.add("parametro");
    } else if (v.nota) {
      nota.textContent = v.nota;
    }
    riga.appendChild(nota);
    return riga;
  }

  /* ---------- La finestra della funzione ----------
     Si apre sopra la colonna delle variabili quando la funzione viene chiamata
     e si chiude quando si torna al programma: le variabili locali vivono solo qui. */
  function disegnaFinestra(p, prima, animato) {
    const c = p.chiamata;
    const cPrima = prima && prima.chiamata;
    if (!c) {
      if (!el.finestra || el.finestra.hidden) return;
      if (animato && cPrima) {                       // si chiude: le variabili locali spariscono
        el.finestra.classList.remove("apre");
        el.finestra.classList.add("chiude");
        clearTimeout(el.timerFinestra);
        el.timerFinestra = setTimeout(() => { el.finestra.hidden = true; el.finestra.classList.remove("chiude"); }, 900);
      } else {
        el.finestra.hidden = true;
      }
      return;
    }
    if (!el.finestra) {
      // la finestra si apre al centro della scena, sopra al codice e alle variabili
      // (codice della funzione a sinistra, variabili locali a destra)
      const posto = el.memoria.closest(".scena");
      posto.insertAdjacentHTML("beforeend",
        '<section class="finestra-funzione" hidden aria-label="Esecuzione della funzione">' +
        '  <div class="ff-testa"><span class="ff-etichetta">Esecuzione di</span> <code class="ff-titolo"></code></div>' +
        '  <div class="ff-corpo">' +
        '    <ol class="codice ff-codice"></ol>' +
        '    <div class="ff-locali">' +
        '      <p class="ambito-titolo ff-sottotitolo">Variabili locali <span>· esistono solo dentro questa finestra</span></p>' +
        '      <div class="ff-variabili"></div>' +
        '    </div>' +
        '  </div>' +
        '  <div class="ff-ritorno"></div>' +
        '</section>');
      el.finestra = posto.querySelector(".finestra-funzione");
      el.finestra.addEventListener("animationend", posizionaValuta);   // a finestra ferma il fumetto si riallinea
    }
    clearTimeout(el.timerFinestra);
    el.finestra.classList.remove("chiude");
    const f = el.finestra;
    f.querySelector(".ff-titolo").textContent = c.titolo;
    const ol = f.querySelector(".ff-codice");
    const firma = JSON.stringify(c.righe);
    if (ol.dataset.firma !== firma) {
      ol.innerHTML = c.righe.map(function (r, i) {
        return '<li data-riga="' + (i + 1) + '"><span class="num">' + (i + 1) +
               '</span><span class="testo">' + (rigaHTML(r) || " ") + "</span></li>";
      }).join("");
      ol.dataset.firma = firma;
    }
    ol.querySelectorAll("li").forEach(function (li) {
      const r = Number(li.dataset.riga);
      li.classList.toggle("attiva", r === c.riga);
      li.classList.toggle("spenta", (c.spente || []).includes(r));   // righe saltate (es. dopo un return)
    });
    ol.querySelectorAll(".frammento").forEach(fr => fr.classList.toggle("attivo",
      Boolean(c.frammento) && fr.dataset.f === c.frammento && Number(fr.closest("li").dataset.riga) === c.riga));

    const box = f.querySelector(".ff-variabili");
    box.innerHTML = "";
    const vars = c.variabili || [];
    if (vars.length === 0) box.innerHTML = '<p class="vuoto">Ancora nessuna variabile locale.</p>';
    vars.forEach(v => box.appendChild(rigaVariabile(v, vars, p, cPrima && cPrima.variabili, c.cambiate || [])));

    const ritorno = f.querySelector(".ff-ritorno");
    if ("restituisce" in c) {
      ritorno.innerHTML = "restituisce <span class=\"contenitore\">" + formatta(c.restituisce) +
                          "</span> <small>→ si torna alla riga " + c.ritorno + "</small>";
      ritorno.hidden = false;
    } else {
      ritorno.hidden = true;
    }
    if (f.hidden) {
      f.hidden = false;
      f.classList.toggle("apre", Boolean(animato));
    }
  }

  /* Array: una striscia di celle con l'indice sopra;
     sotto, la freccia della variabile indice (es. "i = 1");
     nella condizione, una graffa con "voti.length = 5" */
  function disegnaArray(v, memoria, p) {
    const box = document.createElement("div");
    box.className = "array";
    box.dataset.array = v.nome;
    const n = v.valore.length;

    let posizione = null;
    const nomeIndice = opzioni.puntatori && opzioni.puntatori[v.nome];
    const varIndice = nomeIndice && memoria.find(m => m.nome === nomeIndice);
    if (varIndice && typeof varIndice.valore === "number") posizione = varIndice.valore;
    const letta = p.letta && p.letta.array === v.nome ? p.letta.indice : null;
    // segnata: una cella con etichetta, oppure un elenco (es. le celle già contate)
    const segnate = [].concat(p.segnata || []).filter(x => x.array === v.nome);
    const fuori = Math.max(posizione ?? -1, letta ?? -1) >= n;

    const striscia = document.createElement("div");
    striscia.className = "striscia";
    const celle = document.createElement("div");
    celle.className = "celle";
    if (n === 0) celle.innerHTML = '<div class="colonna vuota" data-k="0"><div class="indice">&nbsp;</div>' +
                                   '<span class="array-vuoto">array vuoto: nessuna cella</span></div>';
    for (let k = 0; k < n; k++) {
      const col = document.createElement("div");
      col.className = "colonna";
      col.dataset.k = k;
      const segno = segnate.find(x => x.indice === k);
      col.innerHTML = '<div class="indice">' + k + '</div><div class="cella' + (letta === k ? " letta" : "") +
                      (segno ? " segnata" : "") + '">' + formatta(v.valore[k]) +
                      (segno ? '<span class="segno">' + escapa(segno.etichetta) + "</span>" : "") + "</div>";
      celle.appendChild(col);
    }
    striscia.appendChild(celle);
    if (fuori && n > 0) {
      const col = document.createElement("div");
      col.className = "colonna fantasma";
      col.dataset.k = n;
      col.innerHTML = '<div class="indice">' + (letta === n ? n : "&nbsp;") + '</div><div class="cella' +
                      (letta === n ? ' letta-fuori">' + formatta(undefined) : '">nessuna<br>cella') + "</div>";
      striscia.appendChild(col);
    }
    // prima dell'inizio (es. i = -1 quando si scorre al contrario)
    if (posizione !== null && posizione < 0 && n > 0) {
      const col = document.createElement("div");
      col.className = "colonna fantasma prima";
      col.dataset.k = posizione;
      col.innerHTML = '<div class="indice">&nbsp;</div><div class="cella">nessuna<br>cella</div>';
      striscia.insertBefore(col, celle);
    }
    box.appendChild(striscia);

    if (nomeIndice) {
      const riga = document.createElement("div");
      riga.className = "riga-puntatore";
      if (posizione !== null) {
        riga.innerHTML = '<div class="puntatore" data-k="' + posizione + '"><b>▲</b><span>' +
                         nomeIndice + " = " + posizione + "</span></div>";
      }
      box.appendChild(riga);
    }
    if (p.lunghezza === v.nome) {
      const graffa = document.createElement("div");
      graffa.className = "graffa";
      graffa.innerHTML = "<span>" + v.nome + ".length = " + n + "</span>";
      box.appendChild(graffa);
    }
    return box;
  }

  // Dopo il disegno: la graffa larga quanto le celle, la freccia sotto la sua cella (e che scorre)
  function sistemaArray(animato) {
    el.memoria.querySelectorAll(".array").forEach(function (box) {
      // se le celle non entrano nella larghezza disponibile, l'array si rimpicciolisce
      const striscia = box.querySelector(".striscia");
      let scala = 1;
      box.style.fontSize = "";
      while (striscia.scrollWidth > box.clientWidth + 1 && scala > 0.6) {
        scala -= 0.05;
        box.style.fontSize = scala + "rem";
      }
      const celle = box.querySelector(".celle");
      const graffa = box.querySelector(".graffa");
      if (graffa) graffa.style.width = Math.max(celle.offsetWidth, 140) + "px";

      const freccia = box.querySelector(".puntatore");
      const nome = box.dataset.array;
      if (!freccia) { delete puntatoriPrima[nome]; return; }
      const col = box.querySelector('.colonna[data-k="' + freccia.dataset.k + '"]');
      if (!col) return;
      const b = box.getBoundingClientRect(), c = col.getBoundingClientRect();
      const x = c.left - b.left + c.width / 2;
      const partenza = puntatoriPrima[nome];
      freccia.style.left = (animato && partenza !== undefined ? partenza : x) + "px";
      if (animato && partenza !== undefined && partenza !== x) {
        void freccia.offsetWidth;                  // applica la posizione di partenza
        freccia.classList.add("scorre");
        freccia.style.left = x + "px";
      }
      puntatoriPrima[nome] = x;
    });
  }

  /* ---------- La console ---------- */
  function disegnaConsole(p, animato) {
    const righe = (p && p.console) || [];
    const prima = passo > 0 ? (programma.passi[passo - 1].console || []).length : 0;
    if (righe.length === 0) {
      el.console.innerHTML = '<p class="vuoto">Nessun output: niente è stato ancora stampato.</p>';
      return;
    }
    el.console.innerHTML = "";
    righe.forEach(function (r, i) {
      const div = document.createElement("div");
      const errore = r && typeof r === "object";
      div.className = "console-riga" + (animato && i >= prima ? " nuova" : "") + (errore ? " errore" : "");
      div.textContent = errore ? r.errore : r;
      el.console.appendChild(div);
    });
    el.console.scrollTop = el.console.scrollHeight;
  }

  /* ---------- Il calcolo, riga per riga (come alla lavagna) ----------
     valuta.righe = [ { testo: "«6» + voti[«1»]", nota: "somma vale 6, i vale 1" }, ... ]
     «…» = la parte appena sostituita (in giallo) */
  function evidenzia(t) {
    return escapa(t).replace(/«([^»]*)»/g, "<mark>$1</mark>");
  }

  function fermaCalcolo() {
    timerValuta.forEach(clearTimeout);
    timerValuta = [];
    calcoloInCorso = false;
    calcoloManuale = false;
    fineDopoCalcolo = false;
    fineCalcolo = null;
  }

  // rende visibile la riga i del calcolo; le righe prima diventano "passate"
  // (nella variante "una riga sola" si vede solo l'ultima comparsa)
  function mostraRigaCalcolo(i) {
    const elementi = el.valuta.querySelectorAll(".calc-riga");
    elementi.forEach((e, k) => {
      if (k <= i) e.classList.remove("nascosta");
      e.classList.toggle("passata", k < i);
    });
    rigaCalcolo = i;
  }

  function completaCalcolo() {
    timerValuta.forEach(clearTimeout);
    timerValuta = [];
    mostraRigaCalcolo(el.valuta.querySelectorAll(".calc-riga").length - 1);
    const f = fineCalcolo;
    fineCalcolo = null;
    calcoloInCorso = false;
    calcoloManuale = false;
    if (f) f();
    if (fineDopoCalcolo) {
      fineDopoCalcolo = false;
      clearTimeout(timerFine);
      timerFine = setTimeout(() => mostraFine(true), 1200);
    }
  }

  function mostraValuta(p, animato, allaFine) {
    if (!p.valuta) {
      el.valuta.hidden = true;
      return;
    }
    const tutte = p.valuta.righe;
    const modo = modoSpiegazione();
    // "sintetica": niente prima riga (è il codice stesso), l'ultima è "passaggio di prima ➔ risultato"
    const minimo = modo === "sintetica" && !p.valuta.elenco && tutte.length > 1;
    const righe = minimo ? tutte.slice(1) : tutte;
    el.valuta.innerHTML = righe.map(function (r, i) {
      const ultima = i === righe.length - 1;
      const esito = ultima && p.valuta.esito === true ? " vero" : ultima && p.valuta.esito === false ? " falso" : "";
      // le righe dopo la prima nascono già nascoste (se si nascondessero dopo, lampeggerebbero)
      const nascosta = animato && i > 0 ? " nascosta" : "";
      const elenco = Boolean(p.valuta.elenco);   // righe indipendenti (es. base = 4, altezza = 5)
      const passata = !animato && !ultima ? " passata" : "";
      return '<div class="calc-riga' + (ultima && !elenco ? " ultima" : "") + esito + nascosta + passata + '">' +
             '<span class="calc-uguale">' + (i > 0 && !elenco ? "=" : "") + "</span>" +
             '<span class="calc-corpo"><span class="calc-testo">' +
             // variante "una riga sola": l'ultima riga è "passaggio di prima ➔ risultato" (come nel vecchio sito)
             (minimo && ultima ? '<span class="calc-prima">' + escapa(tutte[tutte.length - 2].testo.replace(/[«»]/g, "")) + '</span> <span class="calc-freccia">➔</span> <span class="calc-risultato">' + evidenzia(r.testo) + "</span>"
                               : evidenzia(r.testo)) + "</span>" +
             '<span class="calc-nota">' + (r.nota ? escapa(r.nota) : "") + "</span></span></div>";
    }).join("");
    el.valuta.classList.toggle("elenco", Boolean(p.valuta.elenco));
    el.valuta.hidden = false;
    posizionaValuta();   // le righe nascoste occupano già il loro posto: il fumetto non si sposta

    if (!animato) {
      if (allaFine) allaFine();
      return;
    }
    calcoloInCorso = true;
    fineCalcolo = allaFine || null;
    rigaCalcolo = 0;
    // variante "una riga sola", passo per passo: ogni passaggio aspetta il clic (→)
    calcoloManuale = minimo && righe.length > 1 && !inRiproduzione;
    if (!calcoloManuale) avviaTimerCalcolo();
  }

  // le righe del calcolo che restano compaiono da sole, una ogni "pausa"
  function avviaTimerCalcolo() {
    timerValuta.forEach(clearTimeout);
    timerValuta = [];
    calcoloManuale = false;
    const n = el.valuta.querySelectorAll(".calc-riga").length;
    const pausa = pausaRiga() / VELOCITA[velocita].fattore;
    for (let i = rigaCalcolo + 1; i < n; i++) {
      timerValuta.push(setTimeout(() => mostraRigaCalcolo(i), pausa * (i - rigaCalcolo)));
    }
    timerValuta.push(setTimeout(completaCalcolo, pausa * (n - 1 - rigaCalcolo) + 450));
  }

  // pausa tra un passaggio e l'altro del calcolo (più lunga nella versione "sintetica")
  function pausaRiga() {
    return modoSpiegazione() === "sintetica" ? PAUSA_RIGA * 1.5 : PAUSA_RIGA;
  }

  /* Come compare il calcolo (config.js, SITO.spiegazione):
       "sintetica" (scelta del 15/10) = fumetto di una riga sopra il pezzo valutato, come nel vecchio sito:
                   si parte dai valori, niente note, ogni passaggio prende il posto del precedente
                   e, passo per passo, aspetta → (in riproduzione automatica vanno da soli)
       "fumetto"   (DI RISERVA) = fumetto sotto la riga, con tutti i passaggi uno sotto l'altro e le note
     Per tornare al fumetto basta cambiare SITO.spiegazione in config.js. */
  function modoSpiegazione() {
    return (typeof SITO !== "undefined" && SITO.spiegazione) || "sintetica";
  }

  // Dove si mette il fumetto: sotto la riga (così resta visibile il codice già eseguito)
  // e sopra se sotto non c'è spazio; nella versione "sintetica" sopra il pezzo valutato
  function posizionaValuta() {
    if (!programma || el.valuta.hidden) return;
    const p = programma.passi[passo];
    if (!p.valuta) return;
    const modo = modoSpiegazione();
    if (p.chiamata && el.finestra && !el.finestra.hidden) {
      // la finestra della funzione è aperta: il calcolo si appoggia alla sua riga attiva
      const li = el.finestra.querySelector(".ff-codice li.attiva");
      if (li) {
        const bersaglio = li.querySelector(".frammento.attivo") || li.querySelector(".testo");
        const cont = el.valuta.offsetParent.getBoundingClientRect();
        const r = bersaglio.getBoundingClientRect();
        const w = el.valuta.offsetWidth, h = el.valuta.offsetHeight;
        let x = r.left - cont.left + Math.min(r.width / 2, 60) - 34;
        x = Math.max(6, Math.min(x, cont.width - w - 6));
        let y = r.bottom - cont.top + 10;
        // sopra la riga se sotto non c'è posto, o se il fumetto coprirebbe "restituisce …"
        const rit = el.finestra.querySelector(".ff-ritorno");
        const copreRitorno = "restituisce" in p.chiamata && cont.top + y + h > rit.getBoundingClientRect().top;
        let sotto = true;
        const ySopra = r.top - cont.top - h - 10;
        // "sintetica": sopra la riga, se resta dentro il codice della funzione
        const sopraDentro = ySopra >= el.finestra.querySelector(".ff-codice").getBoundingClientRect().top - cont.top;
        if (((modo === "sintetica" && sopraDentro) || y + h > cont.height - 4 || copreRitorno) && ySopra >= 0) { sotto = false; y = ySopra; }
        el.valuta.classList.remove("staccato");
        el.valuta.classList.toggle("sotto", sotto);
        el.valuta.style.left = x + "px";
        el.valuta.style.top = y + "px";
        el.valuta.style.setProperty("--punta", (r.left - cont.left + Math.min(r.width / 2, 60) - x) + "px");
        return;
      }
    }
    if (p.chiamata) {
      // (riserva) riga attiva non trovata nella finestra: il calcolo va nello spazio libero
      // in fondo al riquadro del codice, senza punta
      const cont = el.valuta.offsetParent.getBoundingClientRect();
      const ultima = el.codice.querySelector("li:last-child").getBoundingClientRect();
      el.valuta.classList.add("staccato");
      el.valuta.classList.remove("sotto");
      el.valuta.style.left = "12px";
      el.valuta.style.top = Math.min(ultima.bottom - cont.top + 16, Math.max(0, cont.height - el.valuta.offsetHeight - 8)) + "px";
      return;
    }
    const li = el.codice.querySelector('li[data-riga="' + p.riga + '"]');
    if (!li) return;
    const bersaglio = (p.valuta.su && li.querySelector('.frammento[data-f="' + p.valuta.su + '"]')) || li.querySelector(".testo");
    const contenitore = el.valuta.offsetParent.getBoundingClientRect();
    const r = bersaglio.getBoundingClientRect();
    const w = el.valuta.offsetWidth, h = el.valuta.offsetHeight;
    let x = r.left - contenitore.left + Math.min(r.width / 2, 60) - 34;
    x = Math.max(6, Math.min(x, contenitore.width - w - 6));
    let y = r.bottom - contenitore.top + 10;
    // se c'è una riga in attesa del risultato più in basso, il fumetto va sotto quella riga (per non coprirla)
    let staccato = false;
    if (p.attesa && p.attesa > p.riga) {
      const rigaAttesa = el.codice.querySelector('li[data-riga="' + p.attesa + '"]');
      const sottoAttesa = rigaAttesa.getBoundingClientRect().bottom - contenitore.top + 10;
      if (sottoAttesa + h <= contenitore.height - 4) { y = sottoAttesa; staccato = true; }
    }
    el.valuta.classList.toggle("staccato", staccato);
    let sotto = y + h <= contenitore.height - 4;
    const ySopra = r.top - contenitore.top - h - 10;
    // "sintetica": il fumetto sta sopra il pezzo valutato (come nel vecchio sito)
    if (modo === "sintetica" && ySopra >= 0 && !staccato) sotto = false;
    if (!sotto && ySopra >= 0) y = ySopra;   // se non c'è posto né sotto né sopra, resta sotto
    else sotto = true;
    el.valuta.classList.toggle("sotto", sotto);
    el.valuta.style.left = x + "px";
    el.valuta.style.top = y + "px";
    el.valuta.style.setProperty("--punta", (r.left - contenitore.left + Math.min(r.width / 2, 60) - x) + "px");
  }

  /* ---------- Barra di avanzamento ---------- */
  function costruisciPuntini() {
    el.puntini.innerHTML = "";
    programma.passi.forEach(function (p, i) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Vai al passo " + (i + 1));
      b.appendChild(document.createElement("span"));
      b.addEventListener("click", () => vaiA(i, i === passo + 1));
      if (programma.attesa !== undefined && i > programma.attesa) {
        b.disabled = true;
        b.classList.add("bloccato");
        b.title = "Prima rispondi al prompt";
      }
      el.puntini.appendChild(b);
    });
  }

  /* ---------- Riproduzione automatica ---------- */
  function riproduci() {
    if (passo === programma.passi.length - 1 && !inAttesa()) vaiA(0);
    if (passo === 0) vaiA(1, true);
    inRiproduzione = true;
    if (calcoloInCorso && calcoloManuale) avviaTimerCalcolo();
    ultimoIstante = performance.now();
    aggiornaComandi();
  }
  function pausa() {
    if (!inRiproduzione) return;
    inRiproduzione = false;
    aggiornaComandi();
  }
  function alternaRiproduzione() {
    if (inRiproduzione) pausa(); else riproduci();
  }
  function cambiaVelocita() {
    velocita = (velocita + 1) % VELOCITA.length;
    aggiornaComandi();
  }

  function ciclo(adesso) {
    if (inRiproduzione && programma) {
      trascorso += (adesso - ultimoIstante) * VELOCITA[velocita].fattore;
      if (trascorso >= durata && !inAttesa()) {
        if (passo < programma.passi.length - 1) vaiA(passo + 1, true);
        else { inRiproduzione = false; aggiornaComandi(); }
      }
    }
    ultimoIstante = adesso;
    aggiornaRiempimento();
    requestAnimationFrame(ciclo);
  }

  function aggiornaRiempimento() {
    if (!programma) return;
    el.puntini.querySelectorAll("button").forEach(function (b, i) {
      let quota = 0;
      if (i < passo) quota = 1;
      else if (i === passo) quota = (inRiproduzione || trascorso > 0) ? Math.min(1, trascorso / durata) : 1;
      b.firstChild.style.width = (quota * 100) + "%";
    });
  }

  function aggiornaComandi() {
    const ultimo = programma.passi.length - 1;
    el.indietro.disabled = (passo === 0);
    el.avanti.disabled = (passo === ultimo) && !inAttesa();
    let etichetta;
    if (inRiproduzione) etichetta = "❚❚ Pausa";
    else if (passo === ultimo && !inAttesa()) etichetta = "↺ Rivedi";
    else if (passo === 0 && trascorso === 0) etichetta = "▶ Riproduci";
    else etichetta = "▶ Continua";
    el.play.textContent = etichetta;
    el.play.setAttribute("aria-pressed", inRiproduzione ? "true" : "false");
    el.play.closest(".comandi").classList.toggle("in-riproduzione", inRiproduzione);
    el.modo.textContent = inAttesa() ? "in attesa della risposta"
                        : inRiproduzione ? "riproduzione automatica" : (trascorso > 0 ? "in pausa" : "passo per passo");
    el.velocita.textContent = "Velocità: " + VELOCITA[velocita].nome;
    aggiornaRiempimento();
  }

  return { avvia: avvia, carica: carica, pausa: pausa, vai: n => vaiA(n), passo: () => passo,
           apriMenu: () => mostraFine(false), chiudiMenu: chiudiFine, vaiAlCampo: vaiAlCampo,
           estendi: estendi, rispostaAutomatica: v => { rispostaAutomatica = Boolean(v); } };
})();
