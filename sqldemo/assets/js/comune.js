/* =========================================================
   FUNZIONI COMUNI A TUTTE LE PAGINE
   1. Nome del sito e menu degli esempi (in alto)
   2. Link alla teoria e "Vedi anche" (piè di pagina)
   3. Popup di approfondimento (i pulsanti "i")
   4. Centratura verticale del contenuto quando c'è spazio
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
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

// Cerca un esempio in tutti gli argomenti: { argomento, esempio } oppure null
function trovaEsempio(file) {
  for (const argomento of ARGOMENTI) {
    const esempio = argomento.esempi.find(e => e.file === file);
    if (esempio) return { argomento: argomento, esempio: esempio };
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
  if (!trovato) {                                  // prova libera: solo il ritorno alla Home
    if (attuale === PROVA) posto.innerHTML = '<a class="torna-capitolo" href="' + BASE + 'index.html"><span aria-hidden="true">←</span> Tutti gli esempi</a>';
    return;
  }
  const argomento = trovato.argomento;
  const nomeCap = argomento.breve || argomento.titolo;

  // "← Due tabelle": torna alla Home, già aperta su questo argomento
  const indietro = document.createElement("a");
  indietro.className = "torna-capitolo";
  indietro.href = BASE + "index.html#" + argomento.id;
  indietro.innerHTML = '<span aria-hidden="true">←</span> ';
  indietro.appendChild(document.createTextNode(nomeCap));
  indietro.title = "Tutti gli esempi: " + argomento.titolo;
  posto.appendChild(indietro);

  // la tendina con gli altri esempi dello stesso argomento
  const tendina = document.createElement("details");
  tendina.className = "menu-esempi";
  const titolo = document.createElement("summary");
  titolo.innerHTML = "<strong></strong>";
  titolo.querySelector("strong").textContent = trovato.esempio.titolo;
  titolo.title = "Gli altri esempi: " + argomento.titolo;
  tendina.appendChild(titolo);

  const pannello = document.createElement("div");
  pannello.className = "menu-pannello";
  let gruppoPrima = null;
  let elenco = null;
  argomento.esempi.forEach(function (esempio) {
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
  home.innerHTML = "<b>⌂</b> Tutti gli argomenti";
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
// <a data-teoria="join"><span class="titolo-teoria"></span></a>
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

// <a data-esempio="group-by.html"></a> → titolo preso da config.js;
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

