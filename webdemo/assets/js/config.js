/* =========================================================
   CONFIGURAZIONE DEL SITO
   È l'unico file da modificare quando cambiano:
   - gli indirizzi della teoria (libro)
   - l'elenco delle tappe del percorso
   ========================================================= */

/* Link alla teoria.
   Se "url" è vuoto, il link compare come "in arrivo" e non è cliccabile. */
const TEORIA = {
  "client-server": {
    titolo: "Il modello client-server e il protocollo HTTP",
    url: ""
  },
  "pagine-dinamiche": {
    titolo: "Pagine dinamiche e programmazione lato server",
    url: ""
  },
  "form-php": {
    titolo: "Input in PHP: il form e la ricezione dei dati",
    url: ""
  },
  "http-metodi": {
    titolo: "I metodi HTTP: GET e POST",
    url: ""
  },
  "tre-livelli": {
    titolo: "I database in rete: l'architettura a tre livelli",
    url: ""
  },
  "mysqli": {
    titolo: "PHP e MySQL: le funzioni mysqli",
    url: ""
  }
};

/* Le tappe del percorso, in ordine.
   "pronta: false" = pagina non ancora realizzata (compare grigia nel menu). */
const PERCORSO = [
  { file: "1-statica.html",       titolo: "La pagina statica",     pronta: true  },
  { file: "2-dinamica.html",      titolo: "La pagina dinamica",    pronta: true  },
  { file: "3-get.html",           titolo: "Dal form a PHP: GET",   pronta: true  },
  { file: "4-post.html",          titolo: "Dal form a PHP: POST",  pronta: true  },
  { file: "5-get-o-post.html",    titolo: "GET o POST?",           pronta: true  },
  { file: "6-database.html",      titolo: "PHP e database",        pronta: true  },
  { file: "7-mysqli.html",        titolo: "Il codice mysqli",      pronta: true  },
  { file: "8-tutto-insieme.html", titolo: "Tutto insieme",         pronta: true  }
];

/* Pagine fuori dal percorso numerato.
   SCHEDE = pagine di riferimento da consultare (compaiono nel menu in alto);
   APPROFONDIMENTI = pagine facoltative collegate a una tappa. */
const SCHEDE = [
  { file: "scheda-form.html",     titolo: "Il form in HTML",       pronta: true  }
];
const APPROFONDIMENTI = [
  { file: "3b-campi-vuoti.html",  titolo: "Campi vuoti e isset",   pronta: true  }
];
