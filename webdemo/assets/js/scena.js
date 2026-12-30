/* =========================================================
   MOTORE DELLE SCENE A PASSI
   Ogni pagina descrive i suoi passi e chiama Scena.avvia(...).

   Come funziona:
   - ogni passo ha una didascalia e (facoltativo) uno "stato",
     cioè un insieme di coppie chiave: valore;
   - gli stati si sommano: il passo 3 eredita quello che hanno
     impostato i passi 0, 1 e 2;
   - nell'HTML, gli elementi dicono quando devono comparire:
       data-se="browser=pagina"          → visibile solo se browser vale "pagina"
       data-se="file=trovato|mancante"   → visibile se vale l'uno o l'altro
       data-evidenzia-se="file=trovato"  → riceve la classe "evidenziato"
       data-spento-se="cond=falso"       → riceve la classe "spento" (es. ramo di un if non eseguito)
   - i testi che cambiano da scenario a scenario si scrivono così:
       <pre data-testo="corpo"></pre>    → riempito con scenario.testi.corpo
   - il "pacchetto" è l'etichetta che viaggia sulle corsie della rete
     (con "corpo" mostra anche il corpo della richiesta, come una busta;
     con "titolo" la riga piccola in alto sostituisce il tipo della corsia);
     le corsie possono essere più di due (es. PHP ⇄ DBMS nella tappa 6):
     il colore del pacchetto dipende dal data-tipo della corsia;
   - data-dopo-la-fine: elemento nascosto finché la simulazione
     non arriva all'ultimo passo per la prima volta (poi resta visibile);
   - alPasso (facoltativo, in Scena.avvia): funzione della pagina chiamata
     a ogni cambio di passo con (numero, stato), per aggiornamenti particolari;
   - sequenza (facoltativa, in un passo): piccola animazione rapida
     all'ingresso nel passo, fatta di "fotogrammi"
     { stato, pacchetto, attivo, durata }; alla fine si arriva allo stato
     normale del passo (es. il riassunto "chiedo form.html → arriva");
   - "attivo" indica il protagonista del passo (es. "server"):
     gli altri attori si attenuano. Con "rete" si attenuano tutti.

   MENU DI FINE SIMULAZIONE (facoltativo)
   - se la pagina contiene un elemento #fine, circa 1 secondo dopo l'ultimo
     passo compare in sovrimpressione un riquadro con l'esito, il "Da ricordare"
     del caso appena eseguito e le schede per provare un caso diverso;
   - parti del riquadro: [data-chiudi-fine] chiude il menu (si chiude anche
     con Esc o cliccando fuori); [data-solo-fine] compare solo a fine
     simulazione, non quando il menu viene riaperto con #btn-altri-casi
     ("Prova con casi diversi…"); [data-solo-riapertura] compare solo alla
     riapertura; [data-torna-partenza] compare solo se il caso in scena non è
     quello di partenza (lo scenario può dichiarare "chiave" e "caso");
   - il "Da ricordare" (.da-ricordare) viene "congelato": dopo il primo
     completamento resta in pagina con il testo dell'ultimo caso COMPLETATO,
     anche se nel frattempo si prepara un altro caso; mentre il menu è aperto
     si sposta dentro il menu, poi torna al suo posto;
   - il menu compare da solo una volta per ogni nuova richiesta (chiamata a
     mostra con uno scenario); "Ricomincia" e i passi avanti/indietro non lo
     fanno ricomparire: si riapre con il pulsante #btn-altri-casi;
   - con il menu aperto frecce e Spazio non fanno avanzare la simulazione
     e la riproduzione automatica è in pausa;
   - le pagine senza #fine funzionano come prima.

   RIPRODUZIONE AUTOMATICA
   - Play/Pausa fa avanzare i passi da solo; la durata di ogni passo
     dipende dalla lunghezza della didascalia (o da "durata" in ms);
   - i comandi manuali (‹ ›, segmenti, frecce) funzionano sempre:
     se la riproduzione è attiva, riparte dal passo scelto;
   - si mette in pausa da sola quando si apre un popup, si cambia
     indirizzo o si passa a un'altra scheda del browser.
   ========================================================= */

const Scena = (function () {
  let scenari = {};
  let scenarioAttivo = "";
  let passo = 0;
  let finitaUnaVolta = false;   // diventa vero al primo arrivo all'ultimo passo
  let alPasso = null;           // funzione facoltativa della pagina
  let timerSequenza = [];       // timer della sequenza rapida in corso

  // Menu di fine simulazione
  let fineEl = null;            // l'elemento #fine (se la pagina lo ha)
  let btnAltriCasi = null;      // pulsante "Prova con casi diversi…"
  let fineAperto = false;
  let timerFine = null;
  let fineMostrataPer = [];     // casi (chiavi) per cui il menu è già comparso da solo
  let chiavePartenza = null;    // caso di partenza della pagina
  let segnaposto = null;        // tiene il posto del "Da ricordare" mentre sta nel menu
  let attesaFine = false;       // vero nel secondo tra l'ultimo passo e la comparsa del menu
  let rivelati = false;         // le parti data-dopo-la-fine sono già comparse
  const RITARDO_FINE = 1000;    // ms tra l'ultimo passo e la comparsa del menu
  const el = {};

  // Riproduzione automatica
  let inRiproduzione = false;
  let trascorso = 0;            // ms passati nel passo attuale
  let durata = 3000;            // ms previsti per il passo attuale
  let ultimoIstante = 0;
  const VELOCITA = [
    { nome: "lenta", fattore: 1 },
    { nome: "normale", fattore: 1.7 },
    { nome: "veloce", fattore: 2.8 }
  ];
  let velocita = 1;             // indice in VELOCITA

  /* ---------- Avvio ---------- */
  function avvia(opzioni) {
    scenari = opzioni.scenari;
    alPasso = opzioni.alPasso || null;

    el.scena      = document.querySelector(".scena");
    el.pacchetto  = document.querySelector(".pacchetto");
    el.didascalia = document.getElementById("didascalia");
    el.contatore  = document.getElementById("contatore");
    el.modo       = document.getElementById("modo");
    el.puntini    = document.getElementById("puntini");
    el.indietro   = document.getElementById("btn-indietro");
    el.avanti     = document.getElementById("btn-avanti");
    el.play       = document.getElementById("btn-play");
    el.velocita   = document.getElementById("btn-velocita");
    fineEl        = document.getElementById("fine");
    btnAltriCasi  = document.getElementById("btn-altri-casi");

    el.indietro.addEventListener("click", () => vaiA(passo - 1));
    el.avanti.addEventListener("click", () => vaiA(passo + 1, true));
    el.play.addEventListener("click", alternaRiproduzione);
    if (el.velocita) el.velocita.addEventListener("click", cambiaVelocita);

    // Pulsanti che cambiano scenario (es. "E se il file non esiste?")
    document.querySelectorAll("[data-vai-scenario]").forEach(function (b) {
      b.addEventListener("click", function () {
        mostra(b.dataset.vaiScenario, null, true);
        el.scena.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });

    // Tastiera: frecce = un passo, Spazio = play/pausa
    document.addEventListener("keyup", function (e) {
      if (fineAperto) return;          // nel menu Spazio attiva il pulsante, come al solito
      if (e.key === " " && e.target.tagName === "BUTTON") e.preventDefault();
    });
    document.addEventListener("keydown", function (e) {
      if (document.querySelector("dialog[open]")) return;
      if (fineAperto) {                // con il menu aperto: solo Esc, niente avanzamento
        if (e.key === "Escape") chiudiFine(true);
        return;
      }
      if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if (e.key === "ArrowRight") vaiA(passo + 1, true);
      if (e.key === "ArrowLeft") vaiA(passo - 1);
      // Spazio vale play/pausa anche se il cursore è su un pulsante
      // (impedisce che "premi" il pulsante selezionato)
      if (e.key === " " && !["SUMMARY", "A"].includes(e.target.tagName)) {
        e.preventDefault();
        if (!e.repeat) alternaRiproduzione();
      }
    });

    // Pausa automatica: popup aperto o scheda del browser nascosta
    document.querySelectorAll("[data-popup], [data-file]").forEach(b => b.addEventListener("click", pausa));
    document.addEventListener("visibilitychange", () => { if (document.hidden) pausa(); });

    // Se la finestra cambia dimensione, il pacchetto va riposizionato
    window.addEventListener("resize", () => posizionaPacchetto(passi()[passo].pacchetto, false));

    preparaFine();

    mostra(opzioni.iniziale || Object.keys(scenari)[0]);
    // il caso di partenza è quello con cui la pagina si apre (salvo diversa indicazione)
    chiavePartenza = opzioni.partenza || chiaveAttuale();
    requestAnimationFrame(ciclo);
  }

  /* ---------- Attiva uno scenario (ed eventualmente lo crea) ----------
     nome:     il nome dello scenario
     scenario: (facoltativo) i dati di un nuovo scenario, creato al momento
     parti:    se vero, passa al passo 1 e avvia la riproduzione automatica
               (se è un numero, parte da quel passo); se falso, resta al passo 0 in pausa */
  function mostra(nome, scenario, parti) {
    chiudiFine(false);
    if (scenario) {
      // una nuova richiesta (scheda del menu, Invio, Invia…) riabilita la comparsa automatica
      // del menu per quel caso; "Ricomincia" e i passi avanti/indietro invece no
      const nuova = scenario.chiave || nome;
      fineMostrataPer = fineMostrataPer.filter(c => c !== nuova);
      scenari[nome] = scenario;
    }
    scenarioAttivo = nome;

    const testi = scenari[nome].testi || {};
    document.querySelectorAll("[data-testo]").forEach(function (e) {
      if (e.closest("[data-congelato]")) return;   // il "Da ricordare" dell'ultimo caso completato non cambia
      if (e.dataset.testo in testi) e.textContent = testi[e.dataset.testo];
    });

    costruisciPuntini();
    inRiproduzione = false;
    vaiA(0);
    if (parti) {
      vaiA(typeof parti === "number" ? parti : 1, true);
      riproduci();
    }
  }

  function passi() {
    return scenari[scenarioAttivo].passi;
  }

  /* ---------- Stato: somma dei passi da 0 a n ---------- */
  function statoAl(n) {
    const stato = Object.assign({ scenario: scenarioAttivo }, scenari[scenarioAttivo].statoIniziale);
    for (let i = 0; i <= n; i++) Object.assign(stato, passi()[i].stato || {});
    return stato;
  }

  // "chiave=v1|v2 altra=v3" → vero se tutte le condizioni sono soddisfatte
  function verifica(condizioni, stato) {
    return condizioni.trim().split(/\s+/).every(function (c) {
      const [chiave, valori] = c.split("=");
      return valori.split("|").includes(stato[chiave] ?? "");
    });
  }

  function applicaStato(stato) {
    document.querySelectorAll("[data-se]").forEach(function (e) {
      if (e.closest("[data-congelato]")) return;   // "Da ricordare" congelato
      e.hidden = !verifica(e.dataset.se, stato);
    });
    document.querySelectorAll("[data-evidenzia-se]").forEach(function (e) {
      e.classList.toggle("evidenziato", verifica(e.dataset.evidenziaSe, stato));
    });
    document.querySelectorAll("[data-spento-se]").forEach(function (e) {
      e.classList.toggle("spento", verifica(e.dataset.spentoSe, stato));
    });
  }

  /* ---------- Cambio di passo ---------- */
  function vaiA(n, animato) {
    const elenco = passi();
    if (n < 0 || n >= elenco.length) return;
    passo = n;
    const p = elenco[n];

    const stato = statoAl(n);
    timerSequenza.forEach(clearTimeout);   // una sequenza rapida precedente si interrompe
    timerSequenza = [];
    if (n === elenco.length - 1) scongelaRicorda();   // all'ultimo passo il "Da ricordare" si aggiorna
    applicaStato(p.sequenza ? Object.assign({}, stato, p.sequenza[0].stato) : stato);
    el.didascalia.innerHTML = p.didascalia;
    el.contatore.textContent = "Passo " + (n + 1) + " di " + elenco.length;

    // tempo di lettura: più testo = più tempo; +1,3 s se il pacchetto viaggia
    const lettere = el.didascalia.textContent.length;
    durata = p.durata || Math.max(2800, 1600 + lettere * 42) + (p.pacchetto && p.pacchetto.da ? 1300 : 0);
    trascorso = 0;

    // Contenuti che compaiono solo dopo aver completato la prima simulazione;
    // arrivati alla fine, la tappa conta come "vista" nella mappa del percorso (comune.js)
    if (n === elenco.length - 1) {
      finitaUnaVolta = true;
      if (typeof segnaVisita === "function") segnaVisita();
      congelaRicorda();
      programmaFine();
    } else {
      annullaFine();
    }
    aggiornaDopoLaFine();

    if (p.sequenza) {
      avviaSequenza(p, stato);
    } else {
      riflettore(p.attivo);
      posizionaPacchetto(p.pacchetto, animato);
    }

    // all'ultimo passo la riproduzione si ferma
    if (n === elenco.length - 1) inRiproduzione = false;
    aggiornaComandi();
    if (alPasso) alPasso(n, stato);
  }

  // Riflettore sul protagonista del passo (la scena sa chi è attivo)
  function riflettore(attivo) {
    el.scena.dataset.attivo = attivo || "";
    document.querySelectorAll("[data-attore]").forEach(function (a) {
      a.classList.toggle("attenuato", Boolean(attivo) && attivo !== a.dataset.attore);
    });
  }

  // Sequenza rapida: fotogramma dopo fotogramma, poi lo stato normale del passo
  function avviaSequenza(p, stato) {
    let ritardo = 0;
    p.sequenza.forEach(function (f, i) {
      const mostraFotogramma = function () {
        applicaStato(Object.assign({}, stato, f.stato));
        riflettore(f.attivo);
        posizionaPacchetto(f.pacchetto, true, true);
      };
      if (i === 0) mostraFotogramma();
      else timerSequenza.push(setTimeout(mostraFotogramma, ritardo));
      ritardo += f.durata;
    });
    timerSequenza.push(setTimeout(function () {
      applicaStato(stato);
      riflettore(p.attivo);
      posizionaPacchetto(p.pacchetto, false);
    }, ritardo));
  }

  function costruisciPuntini() {
    el.puntini.innerHTML = "";
    passi().forEach(function (p, i) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("aria-label", "Vai al passo " + (i + 1));
      b.appendChild(document.createElement("span"));   // il riempimento
      b.addEventListener("click", () => vaiA(i, i === passo + 1));
      el.puntini.appendChild(b);
    });
  }

  /* ---------- "Da ricordare": resta quello dell'ultimo caso completato ---------- */
  function scongelaRicorda() {
    if (!fineEl) return;               // senza menu di fine il "Da ricordare" si comporta come prima
    const box = document.querySelector(".da-ricordare");
    if (box) delete box.dataset.congelato;
  }

  function congelaRicorda() {
    if (!fineEl) return;
    const box = document.querySelector(".da-ricordare");
    if (!box) return;
    box.dataset.congelato = "1";
    const s = scenari[scenarioAttivo] || {};
    box.querySelectorAll("[data-caso]").forEach(function (e) {
      e.textContent = s.caso ? "· caso: " + s.caso : "";
    });
  }

  /* ---------- Menu di fine simulazione ---------- */
  function chiaveAttuale() {
    const s = scenari[scenarioAttivo];
    return (s && s.chiave) || scenarioAttivo;
  }

  function preparaFine() {
    if (!fineEl) return;
    fineEl.querySelectorAll("[data-chiudi-fine]").forEach(function (b) {
      b.addEventListener("click", () => chiudiFine(true));
    });
    // clic sul velo, fuori dalla scheda bianca
    fineEl.addEventListener("click", function (e) {
      if (e.target === fineEl) chiudiFine(true);
    });
    // il focus resta dentro il menu
    fineEl.addEventListener("keydown", function (e) {
      if (e.key !== "Tab") return;
      const vivi = Array.from(fineEl.querySelectorAll("button, a[href], input, select, textarea, [tabindex]"))
        .filter(x => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length > 0);
      if (!vivi.length) return;
      const primo = vivi[0], ultimo = vivi[vivi.length - 1];
      if (e.shiftKey && document.activeElement === primo) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primo.focus(); }
    });
    if (btnAltriCasi) btnAltriCasi.addEventListener("click", () => apriFine(true));
  }

  // Un secondo dopo l'ultimo passo (si vede lo stato finale), una sola volta per caso
  function programmaFine() {
    clearTimeout(timerFine);
    ricordaInAttesa(false);
    if (!fineEl || fineAperto) return;
    const chiave = chiaveAttuale();
    if (fineMostrataPer.includes(chiave)) return;
    // nel secondo di attesa il "Da ricordare" non compare in pagina:
    // comparirà direttamente dentro il menu (niente "lampeggio")
    ricordaInAttesa(true);
    timerFine = setTimeout(function () {
      if (passo !== passi().length - 1 || fineAperto) { ricordaInAttesa(false); aggiornaDopoLaFine(); return; }
      fineMostrataPer.push(chiave);
      apriFine(false);
    }, RITARDO_FINE);
  }

  function annullaFine() {
    clearTimeout(timerFine);
    ricordaInAttesa(false);
    aggiornaDopoLaFine();
  }

  // Le parti data-dopo-la-fine compaiono alla prima fine della simulazione; se sta per
  // comparire il menu, compaiono insieme al menu (non nel secondo di attesa). Poi restano.
  function aggiornaDopoLaFine() {
    if (finitaUnaVolta && !attesaFine) rivelati = true;
    document.querySelectorAll("[data-dopo-la-fine]").forEach(function (e) {
      e.hidden = !rivelati;
    });
  }

  function ricordaInAttesa(si) {
    attesaFine = si;
    const box = document.querySelector(".da-ricordare");
    if (box) box.classList.toggle("in-attesa-fine", si);
  }

  // riapertura = true: solo le scelte ("Prova con casi diversi"), senza esito né "Da ricordare"
  function apriFine(riapertura) {
    if (!fineEl || fineAperto) return;
    fineAperto = true;
    clearTimeout(timerFine);
    pausa();
    fineEl.querySelectorAll("[data-solo-fine]").forEach(e => { e.hidden = riapertura; });
    fineEl.querySelectorAll("[data-solo-riapertura]").forEach(e => { e.hidden = !riapertura; });
    fineEl.querySelectorAll("[data-torna-partenza]").forEach(e => { e.hidden = (chiaveAttuale() === chiavePartenza); });

    // il "Da ricordare" si sposta nel menu; al suo posto resta uno spazio vuoto,
    // così la pagina dietro il velo non si muove
    const box = document.querySelector(".da-ricordare");
    const posto = fineEl.querySelector(".fine-ricorda");
    if (!riapertura && box && posto && !box.hidden) {
      segnaposto = document.createElement("div");
      segnaposto.className = "fine-segnaposto";
      segnaposto.style.height = box.offsetHeight + "px";
      segnaposto.style.margin = box.classList.contains("in-attesa-fine") ? "0" : getComputedStyle(box).margin;
      box.before(segnaposto);
      posto.appendChild(box);
    }
    ricordaInAttesa(false);
    aggiornaDopoLaFine();

    interiPagina(true);
    document.body.classList.add("fine-aperta");
    fineEl.hidden = false;
    fineEl.scrollTop = 0;
    const chiudi = fineEl.querySelector("[data-chiudi-fine]");
    if (chiudi) chiudi.focus({ preventScroll: true });
  }

  // daUtente: chiusura con pulsante, Esc o clic fuori (il focus torna ai comandi)
  function chiudiFine(daUtente) {
    if (!fineAperto) return;
    fineAperto = false;
    const box = document.querySelector(".da-ricordare");
    if (segnaposto && box) segnaposto.replaceWith(box);
    segnaposto = null;
    fineEl.hidden = true;
    interiPagina(false);
    document.body.classList.remove("fine-aperta");
    if (btnAltriCasi) btnAltriCasi.hidden = false;
    if (daUtente && el.play) el.play.focus({ preventScroll: true });
  }

  // Con il menu aperto il resto della pagina non riceve né clic né focus
  function interiPagina(si) {
    Array.from(document.body.children).forEach(function (e) {
      if (e === fineEl || ["SCRIPT", "DIALOG", "STYLE", "LINK"].includes(e.tagName)) return;
      if (si) e.setAttribute("inert", ""); else e.removeAttribute("inert");
    });
  }

  /* ---------- Riproduzione automatica ---------- */
  function riproduci() {
    if (passo === passi().length - 1) vaiA(0);   // alla fine: si rivede dall'inizio
    if (passo === 0) vaiA(1, true);              // il passo 0 è solo l'attesa: si parte subito
    inRiproduzione = true;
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

  // Ciclo continuo: fa avanzare il tempo e riempie il segmento del passo attuale
  function ciclo(adesso) {
    if (inRiproduzione) {
      trascorso += (adesso - ultimoIstante) * VELOCITA[velocita].fattore;
      if (trascorso >= durata) {
        if (passo < passi().length - 1) vaiA(passo + 1, true);
        else { inRiproduzione = false; aggiornaComandi(); }
      }
    }
    ultimoIstante = adesso;
    aggiornaRiempimento();
    requestAnimationFrame(ciclo);
  }

  function aggiornaRiempimento() {
    el.puntini.querySelectorAll("button").forEach(function (b, i) {
      let quota = 0;
      if (i < passo) quota = 1;
      else if (i === passo) quota = (inRiproduzione || trascorso > 0) ? Math.min(1, trascorso / durata) : 1;
      b.firstChild.style.width = (quota * 100) + "%";
    });
  }

  function aggiornaComandi() {
    const ultimo = passi().length - 1;
    el.indietro.disabled = (passo === 0);
    el.avanti.disabled = (passo === ultimo);

    let etichetta;
    if (inRiproduzione) etichetta = "❚❚ Pausa";
    else if (passo === ultimo) etichetta = "↺ Ricomincia";
    else if (passo === 0 && trascorso === 0) etichetta = "▶ Riproduci";
    else etichetta = "▶ Continua";
    el.play.textContent = etichetta;
    el.play.setAttribute("aria-pressed", inRiproduzione ? "true" : "false");

    const comandi = el.play.closest(".comandi");
    if (comandi) comandi.classList.toggle("in-riproduzione", inRiproduzione);
    if (el.modo) el.modo.textContent = inRiproduzione ? "riproduzione automatica"
                                     : (trascorso > 0 ? "in pausa" : "passo per passo");
    if (el.velocita) el.velocita.textContent = "Velocità: " + VELOCITA[velocita].nome;
    aggiornaRiempimento();
  }

  /* ---------- Il pacchetto che viaggia ---------- */
  // Punto della corsia più vicino a un attore (funziona sia in orizzontale sia in verticale)
  function puntoSullaCorsia(corsia, nomeAttore) {
    const s = el.scena.getBoundingClientRect();
    const c = corsia.getBoundingClientRect();
    const a = document.querySelector('[data-attore="' + nomeAttore + '"]').getBoundingClientRect();
    const centroA = { x: a.left + a.width / 2, y: a.top + a.height / 2 };

    // il pacchetto si ferma dentro la corsia, senza coprire gli attori
    const mezzaL = el.pacchetto.offsetWidth / 2 + 4;
    const mezzaA = el.pacchetto.offsetHeight / 2 + 4;

    if (c.width >= c.height) {   // corsia orizzontale
      const x = (centroA.x < c.left + c.width / 2) ? c.left + mezzaL : c.right - mezzaL;
      return { x: x - s.left, y: c.top + c.height / 2 - s.top };
    } else {                     // corsia verticale (schermi stretti)
      const y = (centroA.y < c.top + c.height / 2) ? c.top + mezzaA : c.bottom - mezzaA;
      return { x: c.left + c.width / 2 - s.left, y: y - s.top };
    }
  }

  function sposta(punto) {
    const w = el.pacchetto.offsetWidth, h = el.pacchetto.offsetHeight;
    el.pacchetto.style.transform = "translate(" + (punto.x - w / 2) + "px," + (punto.y - h / 2) + "px)";
  }

  // rapido = viaggio accelerato (usato nelle sequenze rapide)
  function posizionaPacchetto(pacchetto, animato, rapido) {
    document.querySelectorAll(".corsia").forEach(c => c.classList.remove("attiva"));
    el.pacchetto.classList.toggle("rapido", Boolean(rapido));

    if (!pacchetto) {
      el.pacchetto.classList.remove("visibile");
      el.scena.dataset.inViaggio = "";
      return;
    }

    const corsia = document.querySelector('.corsia[data-corsia="' + pacchetto.corsia + '"]');
    corsia.classList.add("attiva");
    // due righe: il tipo (richiesta/risposta) e il contenuto
    const tipo = document.createElement("small");
    tipo.textContent = pacchetto.titolo || corsia.dataset.tipo;   // es. "connessione" sulla corsia delle query
    const testo = document.createElement("span");
    testo.textContent = pacchetto.etichetta;
    el.pacchetto.replaceChildren(tipo, testo);
    // facoltativo: il corpo della richiesta (es. i dati di un form inviato con POST)
    if (pacchetto.corpo) {
      const corpo = document.createElement("div");
      corpo.className = "pacchetto-corpo";
      corpo.textContent = pacchetto.corpo;
      el.pacchetto.appendChild(corpo);
    }
    el.pacchetto.dataset.tipo = corsia.dataset.tipo;
    el.scena.dataset.inViaggio = corsia.dataset.tipo;   // richiesta | risposta
    el.pacchetto.classList.add("visibile");

    const arrivo = puntoSullaCorsia(corsia, pacchetto.a || pacchetto.su);

    if (animato && pacchetto.da) {
      // parte dal mittente senza animazione, poi scorre fino al destinatario
      el.pacchetto.classList.add("senza-transizione");
      sposta(puntoSullaCorsia(corsia, pacchetto.da));
      void el.pacchetto.offsetWidth;   // forza il browser ad applicare la posizione di partenza
      el.pacchetto.classList.remove("senza-transizione");
      sposta(arrivo);
    } else {
      el.pacchetto.classList.add("senza-transizione");
      sposta(arrivo);
      void el.pacchetto.offsetWidth;
      el.pacchetto.classList.remove("senza-transizione");
    }
  }

  return {
    avvia: avvia, mostra: mostra, pausa: pausa, vai: n => vaiA(n), passo: () => passo,
    apriFine: apriFine, chiudiFine: chiudiFine
  };
})();
