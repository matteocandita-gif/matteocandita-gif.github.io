/* =========================================================
   CONFIGURAZIONE DEL SITO
   È l'unico file da modificare quando:
   - si aggiunge un capitolo o un esempio
   - cambiano gli indirizzi della teoria (libro)
   Il menu in alto e l'indice della Home si costruiscono da qui.
   ========================================================= */

const SITO = {
  nome: "Il codice al rallentatore",
  // Come compare il calcolo delle espressioni:
  //   "sintetica" = fumetto di una riga sopra il pezzo valutato, i passaggi avanzano con il clic (scelta del 15/10)
  //   "fumetto"   = DI RISERVA: fumetto sotto la riga con tutti i passaggi e le note (com'era fino al 03/10)
  spiegazione: "sintetica"
};

/* Link alla teoria.
   Se "url" è vuoto, il link compare come "in arrivo" e non è cliccabile. */
const TEORIA = {
  "cap5-while":       { titolo: "Cap. 5 · Ciclo indefinito (while e do while)", url: "" },
  "cap5-for":         { titolo: "Cap. 5 · Il ciclo definito",            url: "" },
  "cap5-somma":       { titolo: "Cap. 5 · La somma",                     url: "" },
  "cap5-media":       { titolo: "Cap. 5 · La media",                     url: "" },
  "cap6-somma-media": { titolo: "Cap. 6 · Somma e media di un array",    url: "" },
  "cap6-stampa":      { titolo: "Cap. 6 · Stampa con il ciclo for",      url: "" },
  "cap6-input":       { titolo: "Cap. 6 · Array con input dall'utente",  url: "" },
  "cap6-max-min":     { titolo: "Cap. 6 · Calcolo di massimo e minimo", url: "" },
  "cap6-conteggio":   { titolo: "Cap. 6 · Conteggio di valori con un requisito", url: "" },
  "cap6-ricerca":     { titolo: "Cap. 6 · Ricerca di un elemento in un array", url: "" },
  "cap5-conteggio":   { titolo: "Cap. 5 · Il conteggio",                 url: "" },
  "cap8-funzioni":    { titolo: "Cap. 8 · Funzioni definite dall'utente", url: "" }
};

/* Capitoli ed esempi.
   Per aggiungere un capitolo: un nuovo blocco { num, titolo, breve, descrizione, esempi: [...] }
   ("breve" = nome corto nei riquadri della Home e nella testata delle pagine).
   "gruppo" (facoltativo) divide gli esempi di un capitolo in piccoli gruppi nella Home.
   Per aggiungere un esempio: una riga nell'elenco "esempi" del suo capitolo
   (e la sua pagina .html). "pronta: false" = compare grigia, "in costruzione".
   "anteprima" = le righe di codice mostrate nell'indice della Home. */
const CAPITOLI = [
  {
    num: 5,
    titolo: "Iterazione (i cicli)",
    breve: "I cicli",
    descrizione: "Ripetere istruzioni con while, do while e for; contare, sommare, fare la media.",
    esempi: [
      {
        file: "cap5-while.html",
        titolo: "While e do while",
        domanda: "Come si ripete una richiesta finché il valore non va bene?",
        anteprima: "let lato = Number(prompt(\"Inserisci il lato\"));\nwhile (lato < 0) {\n  lato = Number(prompt(\"Inserisci il lato\"));\n}",
        pronta: true
      },
      {
        file: "cap5-for.html",
        titolo: "Il ciclo for",
        domanda: "Come si stampano tutti i numeri da un valore a un altro?",
        anteprima: "for (let i = 5; i <= 10; i++) {\n  console.log(i);\n}",
        pronta: true
      },
      {
        file: "cap5-sentinella.html",
        titolo: "Contare, sommare, fare la media",
        domanda: "Come si elaborano numeri inseriti finché l'utente non scrive -100?",
        anteprima: "while (num != -100) {\n  conta++;\n  somma = somma + num;\n  num = Number(prompt(\"…\"));\n}",
        pronta: true
      }
    ]
  },
  {
    num: 6,
    titolo: "Le strutture dati (array)",
    breve: "Gli array",
    descrizione: "Liste di valori: scorrerle, calcolare somma e massimo, cercare, riempirle.",
    esempi: [
      {
        file: "cap6-stampa.html",
        gruppo: "Scorrere e calcolare",
        titolo: "Stampa di un array",
        domanda: "Come si scorrono tutti gli elementi di un array?",
        anteprima: "for (let i = 0; i < nomi.length; i++) {\n  console.log(nomi[i]);\n}",
        pronta: true
      },
      {
        file: "cap6-somma.html",
        gruppo: "Scorrere e calcolare",
        titolo: "Somma con accumulatore",
        domanda: "Come si sommano tutti i valori di un array?",
        anteprima: "let somma = 0;\nfor (let i = 0; i < voti.length; i++) {\n  somma += voti[i];\n}",
        pronta: true
      },
      {
        file: "cap6-massimo.html",
        gruppo: "Scorrere e calcolare",
        titolo: "Massimo e minimo",
        domanda: "Come si trova il valore più grande (o più piccolo) di un array?",
        anteprima: "let max = voti[0];\nfor (let i = 0; i < voti.length; i++) {\n  if (voti[i] > max) {\n    max = voti[i];\n  }\n}",
        pronta: true
      },
      {
        file: "cap6-conteggio.html",
        gruppo: "Scorrere e calcolare",
        titolo: "Conteggio con condizione",
        domanda: "Come si conta quanti elementi di un array rispettano una condizione?",
        anteprima: "let conta = 0;\nfor (let i = 0; i < voti.length; i++) {\n  if (voti[i] < 6) {\n    conta++;\n  }\n}",
        pronta: true
      },
      {
        file: "cap6-ricerca.html",
        gruppo: "Cercare",
        titolo: "Ricerca di un elemento",
        domanda: "Come si scopre se un valore è presente in un array?",
        anteprima: "let trovato = false;\nfor (let i = 0; i < numeriFortunati.length; i++) {\n  if (numeriFortunati[i] == cercato) {\n    trovato = true;\n  }\n}",
        pronta: true
      },
      {
        file: "cap6-posizione.html",
        gruppo: "Cercare",
        titolo: "Ricerca della posizione",
        domanda: "Come si scopre in quale posizione si trova un valore?",
        anteprima: "let pos = -1;\nfor (let i = 0; i < nomi.length; i++) {\n  if (nomi[i] == \"Giovanni\") {\n    pos = i;\n  }\n}",
        pronta: true
      },
      {
        file: "cap6-popolamento.html",
        gruppo: "Riempire un array",
        titolo: "Popolamento con prompt",
        domanda: "Come si riempie un array con i dati scritti dall'utente?",
        anteprima: "for (let i = 0; i < N; i++) {\n  let n = Number(prompt(\"Inserisci un numero\"));\n  lista.push(n);\n}",
        pronta: true
      },
      {
        file: "cap6-while-stop.html",
        gruppo: "Riempire un array",
        titolo: "Array con while e STOP",
        domanda: "Come si riempie un array quando non si sa quanti valori arriveranno?",
        anteprima: "while (nome != \"STOP\") {\n  lista.push(nome);\n  nome = prompt(\"…\");\n}",
        pronta: true
      }
    ]
  },
  {
    num: 8,
    titolo: "Le funzioni",
    breve: "Le funzioni",
    descrizione: "Definire e chiamare funzioni: parametri, return, variabili locali.",
    esempi: [
      {
        file: "cap8-return.html",
        titolo: "Funzione con return",
        domanda: "Come fa una funzione a restituire un risultato?",
        anteprima: "function perimetroRettangolo(base, altezza) {\n  let perimetro = (base + altezza) * 2;\n  return perimetro;\n}",
        pronta: true
      },
      {
        file: "cap8-senza-return.html",
        titolo: "Funzione senza return",
        domanda: "Che cosa restituisce una funzione che non ha return?",
        anteprima: "function generaSaluto(nome) {\n  console.log(\"Benvenuto, \" + nome + \"!\");\n}",
        pronta: true
      },
      {
        file: "cap8-guardia.html",
        titolo: "Condizioni di guardia",
        domanda: "Come si esce subito da una funzione se i dati non vanno bene?",
        anteprima: "if (eta < 18) {\n  return \"Negato: minorenne\";\n}",
        pronta: true
      }
    ]
  }
];
