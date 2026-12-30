/* =========================================================
   CONFIGURAZIONE DEL SITO
   È l'unico file da modificare quando:
   - si aggiunge un argomento o un esempio
   - cambiano gli indirizzi della teoria (libro)
   Il menu in alto e la Home si costruiscono da qui.
   ========================================================= */

const SITO = {
  nome: "SQL dietro le quinte"
};

/* Link alla teoria. Se "url" è vuoto, il link compare come "in arrivo" e non è cliccabile. */
const TEORIA = {
  "dml":        { titolo: "Cap. 5 · 5.3 Inserire, eliminare, modificare", url: "" },
  "ddl":        { titolo: "Cap. 5 · 5.2 Creare le tabelle",               url: "" },
  "integrita":  { titolo: "Cap. 5 · 5.2 I vincoli di integrità referenziale", url: "" },
  "select":     { titolo: "Cap. 5 · 5.5 Le query SELECT",                 url: "" },
  "funzioni":   { titolo: "Cap. 5 · 5.6 Principali funzioni in MySQL",    url: "" },
  "join":       { titolo: "Cap. 5 · 5.7 La clausola JOIN",                url: "" },
  "aggregate":  { titolo: "Cap. 5 · 5.8 Funzioni di aggregazione",        url: "" }
};

/* Argomenti ed esempi.
   Per aggiungere un esempio: una riga nell'elenco "esempi" del suo argomento (e la sua pagina .html).
   "gruppo" (facoltativo) divide gli esempi in piccoli gruppi nella Home.
   "pronta: false" = compare grigia, "in costruzione". "anteprima" = le righe di codice mostrate nella Home. */
const ARGOMENTI = [
  {
    id: "una-tabella",
    titolo: "Query su una tabella",
    breve: "Una tabella",
    libro: "Libro 5.2, 5.3, 5.5",
    descrizione: "Creare una tabella, scegliere righe e colonne, modificare i dati.",
    esempi: [
      { file: "create-table.html", gruppo: "Creare una tabella", pronta: true, titolo: "CREATE TABLE",
        domanda: "Che cosa si decide quando si crea una tabella?",
        anteprima: "CREATE TABLE Autori (\n  ID INT AUTO_INCREMENT,\n  Nome VARCHAR(60) NOT NULL," },
      { file: "vincoli.html", gruppo: "Creare una tabella", pronta: true, titolo: "I vincoli in azione",
        domanda: "Quali righe vengono rifiutate, e perché?",
        anteprima: "Email VARCHAR(60) NOT NULL UNIQUE,\nCitta VARCHAR(40) DEFAULT 'Bologna'" },
      { file: "select.html", gruppo: "Leggere i dati", pronta: true, titolo: "SELECT, FROM, WHERE",
        domanda: "In che ordine lavora una query?",
        anteprima: "SELECT Titolo, Prezzo\nFROM Libri\nWHERE AnnoPubblicazione > 2000;" },
      { file: "and-or.html", gruppo: "Leggere i dati", pronta: true, titolo: "AND, OR e le parentesi",
        domanda: "Che cosa cambia se tolgo le parentesi?",
        anteprima: "WHERE (ID_Autore = 1 OR ID_Autore = 3)\n  AND AnnoPubblicazione > 2010;" },
      { file: "like.html", gruppo: "Leggere i dati", pronta: true, titolo: "Cercare nei testi con LIKE",
        domanda: "Come si cerca un testo di cui si conosce solo un pezzo?",
        anteprima: "SELECT Titolo\nFROM Libri\nWHERE Titolo LIKE '%nome%';" },
      { file: "in-between.html", gruppo: "Leggere i dati", pronta: true, titolo: "IN e BETWEEN",
        domanda: "Come si scrive un elenco di valori, o un intervallo?",
        anteprima: "SELECT Titolo, AnnoPubblicazione\nFROM Libri\nWHERE AnnoPubblicazione BETWEEN 2000 AND 2011;" },
      { file: "null.html", gruppo: "Leggere i dati", pronta: true, titolo: "Cercare i valori vuoti",
        domanda: "Perché = NULL non trova niente?",
        anteprima: "SELECT Titolo\nFROM Libri\nWHERE AnnoPubblicazione IS NULL;" },
      { file: "order-by.html", gruppo: "Leggere i dati", pronta: true, titolo: "ORDER BY e LIMIT",
        domanda: "Come si trovano i tre libri più recenti?",
        anteprima: "FROM Libri\nORDER BY AnnoPubblicazione DESC\nLIMIT 3;" },
      { file: "campi-calcolati.html", gruppo: "Leggere i dati", pronta: true, titolo: "I campi calcolati",
        domanda: "Dove si può usare il nome dato con AS?",
        anteprima: "SELECT Titolo,\n  Prezzo * 80 / 100 AS PrezzoScontato\nFROM Libri;" },
      { file: "update-delete.html", gruppo: "Modificare i dati", pronta: true, titolo: "UPDATE e DELETE",
        domanda: "Quali righe cambiano, e se dimentico il WHERE?",
        anteprima: "UPDATE Libri\nSET Prezzo = Prezzo * 80 / 100\nWHERE AnnoPubblicazione < 2000;" }
    ]
  },
  {
    id: "due-tabelle",
    titolo: "Tabelle collegate e JOIN",
    breve: "Due tabelle",
    libro: "Libro 5.7",
    descrizione: "La chiave esterna e i modi di unire le righe di due tabelle.",
    esempi: [
      { file: "chiave-esterna.html", pronta: true, titolo: "La chiave esterna",
        domanda: "Che cosa controlla il DBMS quando inserisco una riga?",
        anteprima: "INSERT INTO Progetti (titolo, studente_id)\nVALUES ('App per la scuola', 5);" },
      { file: "cross-join.html", pronta: true, titolo: "Dal prodotto cartesiano alla JOIN",
        domanda: "Perché serve un collegamento?",
        anteprima: "SELECT *\nFROM Progetti, Studenti;" },
      { file: "inner-join.html", pronta: true, titolo: "INNER JOIN",
        domanda: "Come si unisce ogni progetto al suo studente?",
        anteprima: "FROM Progetti AS p\nINNER JOIN Studenti AS s\n  ON p.studente_id = s.id;" },
      { file: "left-join.html", pronta: true, titolo: "LEFT JOIN",
        domanda: "Come si vedono anche le righe senza collegamento?",
        anteprima: "FROM Progetti AS p\nLEFT JOIN Studenti AS s\n  ON p.studente_id = s.id;" }
    ]
  },
  {
    id: "raggruppare",
    titolo: "Raggruppare e unire più tabelle",
    breve: "Gruppi e più tabelle",
    libro: "Libro 5.7, 5.8",
    descrizione: "Contare, sommare, fare medie per gruppo, e lavorare con tre tabelle.",
    esempi: [
      { file: "aggregazione.html", gruppo: "Riassumere e raggruppare", pronta: true, titolo: "COUNT, SUM, AVG, MIN, MAX",
        domanda: "Come si passa da tante righe a un solo valore?",
        anteprima: "SELECT COUNT(*) AS TotDipendenti\nFROM Impiegati;" },
      { file: "group-by.html", gruppo: "Riassumere e raggruppare", pronta: true, titolo: "GROUP BY",
        domanda: "Come si ottiene un totale per ogni categoria?",
        anteprima: "SELECT Categoria, SUM(Importo)\nFROM Vendite\nGROUP BY Categoria;" },
      { file: "having.html", gruppo: "Riassumere e raggruppare", pronta: true, titolo: "HAVING o WHERE?",
        domanda: "Come si tengono solo alcuni gruppi?",
        anteprima: "FROM Vendite\nGROUP BY Categoria\nHAVING COUNT(*) >= 2;" },
      { file: "tre-tabelle.html", gruppo: "Più tabelle insieme", pronta: true, titolo: "JOIN tra tre tabelle",
        domanda: "Come si passa da una tabella all'altra se il collegamento è molti a molti?",
        anteprima: "FROM Studenti AS s\nINNER JOIN Iscrizioni AS i ON …\nINNER JOIN Corsi AS c ON …;" },
      { file: "query-completa.html", gruppo: "Più tabelle insieme", pronta: true, titolo: "Tutte le clausole insieme",
        domanda: "In che ordine si eseguono sette clausole?",
        anteprima: "FROM … JOIN … WHERE …\nGROUP BY … HAVING …\nORDER BY …;" }
    ]
  }
];
const PROVA = "prova.html";
