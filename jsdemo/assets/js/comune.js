/* =========================================================
   FUNZIONI COMUNI A TUTTE LE PAGINE
   1. Nome del sito e menu degli esempi (in alto)
   2. Link alla teoria e "Vedi anche" (piè di pagina)
   3. Popup di approfondimento (i pulsanti "i")
   4. Centratura verticale del contenuto quando c'è spazio
   5. Popup comuni a tutti gli esempi (come si legge il codice, la console):
      si aggiungono da soli se la pagina ha un pulsante data-popup che li chiama
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
  aggiungiPopupComuni();
  impostaNome();
  costruisciMenu();
  impostaLinkTeoria();
  impostaVediAnche();
  attivaPopup();
  centraContenuto();
});

// Pagine in una sottocartella (es. le prove): <html data-base="../"> fa puntare i link alle pagine giuste
const BASE = document.documentElement.dataset.base || "";

function paginaAttuale() {
  return location.pathname.split("/").pop() || "index.html";
}

// Cerca un esempio in tutti i capitoli: { capitolo, esempio } oppure null
function trovaEsempio(file) {
  for (const capitolo of CAPITOLI) {
    const esempio = capitolo.esempi.find(e => e.file === file);
    if (esempio) return { capitolo: capitolo, esempio: esempio };
  }
  return null;
}

/* ---------- 1. Nome del sito e menu ---------- */
function impostaNome() {
  document.querySelectorAll("[data-nome-sito]").forEach(e => e.textContent = SITO.nome);
  const titolo = document.querySelector("title");
  if (titolo && !titolo.textContent.includes(SITO.nome)) {
    titolo.textContent = titolo.textContent ? titolo.textContent + " — " + SITO.nome : SITO.nome;
  }
}

function costruisciMenu() {
  const posto = document.getElementById("menu");
  if (!posto) return;
  const attuale = paginaAttuale();
  const trovato = trovaEsempio(attuale);
  if (!trovato) return;
  const capitolo = trovato.capitolo;
  const nomeCap = "Cap. " + capitolo.num + " · " + (capitolo.breve || capitolo.titolo);

  // "← Cap. 6 · Gli array": torna alla Home, già aperta su questo capitolo
  const indietro = document.createElement("a");
  indietro.className = "torna-capitolo";
  indietro.href = BASE + "index.html#cap" + capitolo.num;
  indietro.innerHTML = '<span aria-hidden="true">←</span> ';
  indietro.appendChild(document.createTextNode(nomeCap));
  indietro.title = "Tutti gli esempi del capitolo " + capitolo.num;
  posto.appendChild(indietro);

  // la tendina con gli altri esempi dello stesso capitolo
  const tendina = document.createElement("details");
  tendina.className = "menu-esempi";
  const titolo = document.createElement("summary");
  titolo.innerHTML = "<strong></strong>";
  titolo.querySelector("strong").textContent = trovato.esempio.titolo;
  titolo.title = "Gli altri esempi del capitolo " + capitolo.num;
  tendina.appendChild(titolo);

  const pannello = document.createElement("div");
  pannello.className = "menu-pannello";
  let gruppoPrima = null;
  let elenco = null;
  capitolo.esempi.forEach(function (esempio) {
    const gruppo = esempio.gruppo || "";
    if (!elenco || gruppo !== gruppoPrima) {
      if (gruppo) {
        const g = document.createElement("p");
        g.className = "menu-gruppo";
        g.textContent = gruppo;
        pannello.appendChild(g);
      }
      elenco = document.createElement("ul");
      pannello.appendChild(elenco);
      gruppoPrima = gruppo;
    }
    const voce = document.createElement("li");
    const link = document.createElement(esempio.pronta ? "a" : "span");
    if (esempio.pronta) link.href = BASE + esempio.file;
    else link.className = "non-pronta";
    link.innerHTML = esempio.titolo + (esempio.pronta ? "" : " <em>in costruzione</em>");
    if (esempio.file === attuale) link.setAttribute("aria-current", "page");
    voce.appendChild(link);
    elenco.appendChild(voce);
  });
  const home = document.createElement("a");
  home.className = "menu-home";
  home.href = BASE + "index.html";
  home.innerHTML = "<b>⌂</b> Tutti i capitoli";
  pannello.appendChild(home);

  tendina.appendChild(pannello);
  posto.appendChild(tendina);

  // si chiude cliccando altrove o con Esc
  document.addEventListener("click", function (e) {
    if (!tendina.contains(e.target)) tendina.open = false;
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") tendina.open = false;
  });
}

/* ---------- 2. Teoria e "Vedi anche" ---------- */
// <a data-teoria="cap6-somma-media"><span class="titolo-teoria"></span></a>
function impostaLinkTeoria() {
  document.querySelectorAll("[data-teoria]").forEach(function (link) {
    const voce = TEORIA[link.dataset.teoria];
    if (!voce) return;
    const posto = link.querySelector(".titolo-teoria") || link;
    posto.textContent = voce.titolo;
    if (voce.url) {
      link.href = voce.url;
      link.target = "_blank";
      link.rel = "noopener";
    } else {
      link.removeAttribute("href");
      link.classList.add("in-arrivo");
      link.title = "Link non ancora impostato (assets/js/config.js)";
    }
  });
}

// <a data-esempio="cap6-stampa.html"></a> → titolo preso da config.js;
// se l'esempio non è pronto il link resta grigio
function impostaVediAnche() {
  document.querySelectorAll("[data-esempio]").forEach(function (link) {
    const trovato = trovaEsempio(link.dataset.esempio);
    if (!trovato) { link.hidden = true; return; }
    if (!link.textContent.trim()) link.textContent = trovato.esempio.titolo;
    if (trovato.esempio.pronta) {
      link.href = BASE + trovato.esempio.file;
    } else {
      link.removeAttribute("href");
      link.classList.add("in-arrivo");
      link.title = "Esempio in costruzione";
    }
  });
}

/* ---------- 3. Popup ---------- */
function attivaPopup() {
  document.querySelectorAll("[data-popup]").forEach(function (pulsante) {
    pulsante.addEventListener("click", function () {
      const finestra = document.getElementById(pulsante.dataset.popup);
      if (finestra) finestra.showModal();
    });
  });
  document.querySelectorAll("dialog.popup").forEach(function (finestra) {
    finestra.querySelectorAll("[data-chiudi]").forEach(function (x) {
      x.addEventListener("click", () => finestra.close());
    });
    finestra.addEventListener("click", function (evento) {
      if (evento.target === finestra) finestra.close();   // clic fuori dal riquadro
    });
  });
}

/* ---------- 4. Centratura verticale ----------
   Se lo schermo è più alto del contenuto, aggiunge spazio sopra
   così il contenuto sta al centro; quando il contenuto cresce
   lo spazio si riduce con una transizione morbida. */
function centraContenuto() {
  const main = document.querySelector("main.pagina");
  if (!main || document.body.classList.contains("home")) return;
  const paddingBase = parseFloat(getComputedStyle(main).paddingTop);

  function altezzaContenuto() {
    const visibili = Array.from(main.children).filter(e => e.offsetParent !== null);
    if (visibili.length === 0) return 0;
    const primo = visibili[0].getBoundingClientRect();
    const ultimo = visibili[visibili.length - 1].getBoundingClientRect();
    return ultimo.bottom - primo.top;
  }

  function centra() {
    const testata = document.querySelector(".testata");
    const piede = document.querySelector(".piede");
    const disponibile = window.innerHeight
      - (testata ? testata.offsetHeight : 0)
      - (piede ? piede.offsetHeight : 0);
    const paddingSotto = parseFloat(getComputedStyle(main).paddingBottom);
    const avanzo = disponibile - altezzaContenuto() - paddingBase - paddingSotto;
    main.style.paddingTop = (paddingBase + Math.max(0, avanzo / 2)) + "px";
  }

  centra();
  requestAnimationFrame(() => main.classList.add("centratura-attiva"));
  window.addEventListener("resize", centra);
  if ("ResizeObserver" in window) {
    const osservatore = new ResizeObserver(centra);
    Array.from(main.children).forEach(e => osservatore.observe(e));
  }
  new MutationObserver(centra).observe(main, { attributes: true, subtree: true, attributeFilter: ["hidden", "open"] });
}

/* ---------- 5. Popup comuni ---------- */
const POPUP_COMUNI = {
  "pop-codice": [
    '<dialog class="popup" id="pop-codice">',
    '  <div class="popup-corpo">',
    '    <div class="popup-testa"><h2>Come si legge il codice</h2><button class="chiudi" data-chiudi aria-label="Chiudi">×</button></div>',
    '    <ul>',
    '      <li>La <strong>riga azzurra</strong> è l\'istruzione in esecuzione.</li>',
    '      <li>Il <strong>riquadro</strong> dentro la riga indica quale parte si sta eseguendo (per esempio solo la condizione del <code>for</code>).</li>',
    (typeof SITO !== "undefined" && SITO.spiegazione === "fumetto"
      // DI RISERVA: testo per il fumetto con tutti i passaggi e le note
      ? '      <li>Il <strong>fumetto scuro</strong> mostra come JavaScript calcola l\'espressione, <strong>una riga alla volta</strong>, come si fa in matematica: in <mark>giallo</mark> la parte appena sostituita con il suo valore, a destra il perché. Il risultato <span style="color:var(--vero);font-weight:700">true</span> è verde, <span style="color:var(--falso);font-weight:700">false</span> è rosso.</li>' +
        '      <li>Il risultato entra nella variabile solo quando il calcolo è finito. Con <kbd>→</kbd> puoi saltare subito alla fine del calcolo.</li>'
      : '      <li>Il <strong>fumetto scuro</strong>, sopra la parte in esecuzione, mostra come JavaScript calcola l\'espressione, <strong>un passaggio alla volta</strong>: in <mark>giallo</mark> la parte appena sostituita con il suo valore; dopo <strong>➔</strong> c\'è il risultato (<span style="color:var(--vero);font-weight:700">true</span> verde, <span style="color:var(--falso);font-weight:700">false</span> rosso).</li>' +
        '      <li>Passo per passo, ogni passaggio del calcolo aspetta <kbd>→</kbd>. Il risultato entra nella variabile all\'ultimo passaggio.</li>'),
    '    </ul>',
    '  </div>',
    '</dialog>',
  ].join("\n"),
  "pop-console": [
    '<dialog class="popup" id="pop-console">',
    '  <div class="popup-corpo">',
    '    <div class="popup-testa"><h2>La console</h2><button class="chiudi" data-chiudi aria-label="Chiudi">×</button></div>',
    '    <p><code>console.log(...)</code> scrive una riga nella <strong>console</strong>. Nel browser vero la trovi con <kbd>F12</kbd> → scheda <strong>Console</strong>.</p>',
    '    <p>Qui la console mostra tutto quello che il programma ha stampato fino al passo in cui ti trovi.</p>',
    '  </div>',
    '</dialog>',
  ].join("\n")
};

function aggiungiPopupComuni() {
  Object.keys(POPUP_COMUNI).forEach(function (id) {
    if (document.getElementById(id)) return;                       // la pagina ha il suo
    if (!document.querySelector('[data-popup="' + id + '"]')) return; // la pagina non lo usa
    document.body.insertAdjacentHTML("beforeend", POPUP_COMUNI[id]);
  });
}
