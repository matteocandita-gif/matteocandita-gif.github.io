/* =========================================================
   FUNZIONI COMUNI A TUTTE LE PAGINE
   1. Menu del percorso (in alto) e link "Prossima tappa"
   2. Link alla teoria
   3. Popup di approfondimento (i pulsanti "i")
   4. Centratura verticale del contenuto quando c'è spazio
   5. Tappe già visitate (per la Home)
   ========================================================= */

document.addEventListener("DOMContentLoaded", function () {
  costruisciPercorso();
  impostaLinkPagine();
  impostaLinkTeoria();
  attivaPopup();
  centraContenuto();
});

/* ---------- 1. Menu del percorso ---------- */
function costruisciPercorso() {
  const paginaAttuale = location.pathname.split("/").pop() || "index.html";
  const indiceAttuale = PERCORSO.findIndex(t => t.file === paginaAttuale);

  // Menu a tendina in alto: "Tappa 1 di 8 · La pagina statica ▾"
  const menu = document.getElementById("percorso");
  if (menu) {
    const tendina = document.createElement("details");
    tendina.className = "menu-tappe";

    const titolo = document.createElement("summary");
    if (indiceAttuale >= 0) {
      titolo.innerHTML = '<span class="menu-num">Tappa ' + (indiceAttuale + 1) + " di " + PERCORSO.length +
                         "</span> <strong>" + PERCORSO[indiceAttuale].titolo + "</strong>";
    } else {
      titolo.innerHTML = "<strong>Le tappe del percorso</strong>";
    }
    tendina.appendChild(titolo);

    // Prima voce: la Home con la mappa del percorso
    const home = document.createElement("a");
    home.className = "menu-home";
    home.href = "index.html";
    home.innerHTML = "<b>⌂</b> Mappa del percorso";
    if (paginaAttuale === "index.html") home.setAttribute("aria-current", "page");

    const elenco = document.createElement("ol");
    PERCORSO.forEach(function (tappa, i) {
      const voce = document.createElement("li");
      const link = document.createElement(tappa.pronta ? "a" : "span");
      if (tappa.pronta) link.href = tappa.file;
      else link.className = "non-pronta";
      link.innerHTML = "<b>" + (i + 1) + "</b> " + tappa.titolo + (tappa.pronta ? "" : " <em>in costruzione</em>");
      if (i === indiceAttuale) link.setAttribute("aria-current", "page");
      voce.appendChild(link);
      elenco.appendChild(voce);
    });
    const pannello = document.createElement("div");   // il riquadro che si apre
    pannello.className = "menu-pannello";
    pannello.appendChild(home);
    pannello.appendChild(elenco);
    tendina.appendChild(pannello);

    // Secondo gruppo: schede di riferimento (fuori dal percorso)
    if (typeof SCHEDE !== "undefined" && SCHEDE.length) {
      const titoloSchede = document.createElement("p");
      titoloSchede.className = "menu-gruppo";
      titoloSchede.textContent = "Schede di riferimento";
      pannello.appendChild(titoloSchede);
      const elencoSchede = document.createElement("ul");
      SCHEDE.forEach(function (scheda) {
        const voce = document.createElement("li");
        const link = document.createElement(scheda.pronta ? "a" : "span");
        if (scheda.pronta) link.href = scheda.file;
        else link.className = "non-pronta";
        link.innerHTML = "<b>≡</b> " + scheda.titolo + (scheda.pronta ? "" : " <em>in costruzione</em>");
        if (scheda.file === paginaAttuale) link.setAttribute("aria-current", "page");
        voce.appendChild(link);
        elencoSchede.appendChild(voce);
      });
      pannello.appendChild(elencoSchede);
    }
    menu.appendChild(tendina);

    // si chiude cliccando altrove o con Esc
    document.addEventListener("click", function (e) {
      if (!tendina.contains(e.target)) tendina.open = false;
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") tendina.open = false;
    });
  }

  // Link "Prossima tappa"
  const prossima = document.getElementById("prossima");

  // Pagine fuori dal percorso (schede, approfondimenti): il pulsante riporta
  // alla tappa indicata in data-torna, es. <a id="prossima" data-torna="3-get.html">
  if (prossima && indiceAttuale < 0) {
    const i = PERCORSO.findIndex(t => t.file === prossima.dataset.torna);
    if (i >= 0) {
      prossima.querySelector("small").textContent = "Torna alla tappa";
      prossima.querySelector(".titolo-tappa").textContent = (i + 1) + " · " + PERCORSO[i].titolo;
      prossima.href = PERCORSO[i].file;
    } else {
      prossima.hidden = true;
    }
    return;
  }

  const tappa = PERCORSO[indiceAttuale + 1];
  if (prossima && tappa) {
    prossima.querySelector(".titolo-tappa").textContent = (indiceAttuale + 2) + " · " + tappa.titolo;
    if (tappa.pronta) {
      prossima.href = tappa.file;
    } else {
      prossima.removeAttribute("href");
      prossima.classList.add("in-arrivo");
      prossima.title = "Pagina in costruzione";
    }
  } else if (prossima) {
    // ultima tappa: il pulsante riporta alla mappa del percorso
    prossima.querySelector("small").textContent = "Fine del percorso";
    prossima.querySelector(".titolo-tappa").textContent = "Torna alla mappa";
    prossima.href = "index.html";
  }
}

/* ---------- Link a schede e approfondimenti ----------
   <a data-pagina="scheda-form.html">…</a> diventa un link vero
   se la pagina è pronta, altrimenti resta "in arrivo". */
function impostaLinkPagine() {
  const extra = [].concat(typeof SCHEDE !== "undefined" ? SCHEDE : [],
                          typeof APPROFONDIMENTI !== "undefined" ? APPROFONDIMENTI : []);
  document.querySelectorAll("[data-pagina]").forEach(function (link) {
    const voce = extra.find(p => p.file === link.dataset.pagina);
    if (voce && voce.pronta) {
      link.href = voce.file;
    } else {
      link.removeAttribute("href");
      link.classList.add("in-arrivo");
      link.title = "Pagina in costruzione";
    }
  });
}

/* ---------- 2. Link alla teoria ---------- */
function impostaLinkTeoria() {
  document.querySelectorAll("[data-teoria]").forEach(function (link) {
    const voce = TEORIA[link.dataset.teoria];
    if (!voce) return;
    link.querySelector(".titolo-teoria").textContent = voce.titolo;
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

/* ---------- 3. Popup ---------- */
function attivaPopup() {
  // Apertura: ogni pulsante con data-popup="id" apre il <dialog> con quell'id
  document.querySelectorAll("[data-popup]").forEach(function (pulsante) {
    pulsante.addEventListener("click", function () {
      const finestra = document.getElementById(pulsante.dataset.popup);
      if (finestra) finestra.showModal();
    });
  });

  document.querySelectorAll("dialog.popup").forEach(function (finestra) {
    // Chiusura con il pulsante ×
    finestra.querySelectorAll("[data-chiudi]").forEach(function (x) {
      x.addEventListener("click", () => finestra.close());
    });
    // Chiusura cliccando fuori dal riquadro
    finestra.addEventListener("click", function (evento) {
      if (evento.target === finestra) finestra.close();
    });
  });
}

/* ---------- 4. Centratura verticale ----------
   Se lo schermo è più alto del contenuto, aggiunge spazio sopra
   in modo che il contenuto stia al centro. Quando il contenuto
   cresce (es. compare "Da ricordare"), lo spazio si riduce con
   una transizione morbida invece di un salto. */
function centraContenuto() {
  const main = document.querySelector("main.pagina");
  if (!main) return;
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
  // la transizione si attiva solo dopo la prima sistemazione (niente scivolata al caricamento)
  requestAnimationFrame(() => main.classList.add("centratura-attiva"));

  // ricalcolo quando cambiano le dimensioni della finestra o del contenuto
  window.addEventListener("resize", centra);
  if ("ResizeObserver" in window) {
    const osservatore = new ResizeObserver(centra);
    Array.from(main.children).forEach(e => osservatore.observe(e));
  }
  new MutationObserver(centra).observe(main, { attributes: true, subtree: true, attributeFilter: ["hidden", "open"] });
}

/* ---------- 5. Tappe già visitate ----------
   Una tappa conta come vista quando la simulazione arriva all'ultimo
   passo (lo chiama scena.js); nella tappa 5, che non ha simulazione,
   quando si è risposto a tutto il quiz. Viene ricordata nel browser (localStorage).
   Vale solo per quel browser su quel computer; se il browser non lo
   permette, semplicemente non si ricorda nulla. */
const CHIAVE_VISITE = "web-dietro-le-quinte:tappe-viste";

function tappeViste() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE_VISITE)) || [];
  } catch (e) {
    return [];
  }
}

function segnaVisita() {
  const pagina = location.pathname.split("/").pop() || "index.html";
  if (!PERCORSO.some(t => t.file === pagina)) return;
  const viste = tappeViste();
  if (viste.includes(pagina)) return;
  viste.push(pagina);
  try { localStorage.setItem(CHIAVE_VISITE, JSON.stringify(viste)); } catch (e) { /* niente memoria: pazienza */ }
}

function azzeraVisite() {
  try { localStorage.removeItem(CHIAVE_VISITE); } catch (e) { /* niente da fare */ }
}
