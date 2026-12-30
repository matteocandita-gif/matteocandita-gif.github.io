/* =========================================================
   I DATABASE DEGLI ESEMPI
   Sono le tabelle del capitolo SQL del libro.

   Una tabella:
     colonne:  [ { nome, tipo, pk, fk, nonNullo, auto } ]
               tipo: "int" | "dec" (con 2 decimali) | "testo" | "data"
               pk: true = chiave primaria (nello schema è sottolineata)
               fk: "Autori.ID" = chiave esterna (nello schema ha l'asterisco)
               (facoltativi) suElimina, suModifica: "RESTRICT" | "CASCADE" | "SET NULL"
               (facoltativi) unico: true, predefinito: valore, lung: massimo di caratteri, tipoSql: "VARCHAR(80)"
     nomeRiga: le colonne con cui si nomina una riga nelle spiegazioni («Il nome della rosa»)
     righe:    i dati, nell'ordine delle colonne (null = NULL)
   ========================================================= */

const DATABASE = {

  libreria: {
    titolo: "Libreria",
    tabelle: {
      Autori: {
        nomeRiga: ["Nome", "Cognome"],
        colonne: [
          { nome: "ID", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "Nome", tipo: "testo", lung: 60, tipoSql: "VARCHAR(60)", nonNullo: true },
          { nome: "Cognome", tipo: "testo", lung: 60, tipoSql: "VARCHAR(60)", nonNullo: true },
          { nome: "DataNascita", tipo: "data" }
        ],
        righe: [
          [1, "Alessandro", "Baricco", "1958-01-25"],
          [2, "Italo", "Calvino", "1923-10-15"],
          [3, "Umberto", "Eco", "1932-01-05"],
          [4, "Patrick", "Rothfuss", "1973-06-06"],
          [5, "Elsa", "Morante", "1912-08-18"]
        ]
      },
      Libri: {
        nomeRiga: ["Titolo"],
        colonne: [
          { nome: "ISBN", tipo: "testo", lung: 20, tipoSql: "VARCHAR(20)", pk: true, nonNullo: true },
          { nome: "Titolo", tipo: "testo", lung: 100, tipoSql: "VARCHAR(100)", nonNullo: true },
          { nome: "AnnoPubblicazione", tipo: "int" },
          { nome: "Prezzo", tipo: "dec" },
          { nome: "ID_Autore", tipo: "int", fk: "Autori.ID" }
        ],
        righe: [
          ["978-1234567890", "Il nome del vento", 2007, 22, 4],
          ["978-0987654321", "La paura del saggio", 2011, 25, 4],
          ["978-1112131415", "Il barone rampante", 1957, 13, 2],
          ["978-1617181920", "Il nome della rosa", 1980, 15, 3],
          ["978-2223242526", "Oceano mare", 1993, 11, 1],
          ["978-2728293031", "Mr Gwyn", 2011, 12.5, 1],
          ["978-3233343536", "Numero zero", 2015, 17, 3],
          ["978-3738394041", "Le mille e una notte", null, 18, null]
        ]
      }
    }
  },

  universita: {
    titolo: "Università",
    tabelle: {
      Studenti: {
        nomeRiga: ["nome", "cognome"],
        colonne: [
          { nome: "id", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "nome", tipo: "testo", nonNullo: true },
          { nome: "cognome", tipo: "testo", nonNullo: true },
          { nome: "corso_di_laurea", tipo: "testo" }
        ],
        righe: [
          [1, "Luca", "Rossi", "Ingegneria Informatica"],
          [2, "Maria", "Verdi", "Economia"],
          [3, "Giorgio", "Bianchi", "Fisica"],
          [4, "Elena", "Neri", "Lettere"],
          [5, "Marco", "Gialli", "Ingegneria Elettronica"],
          [6, "Sofia", "Blu", "Matematica"]
        ]
      },
      Progetti: {
        nomeRiga: ["titolo"],
        colonne: [
          { nome: "id", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "titolo", tipo: "testo", nonNullo: true },
          { nome: "studente_id", tipo: "int", fk: "Studenti.id" }
        ],
        righe: [
          [1, "Analisi dei dati climatici", 1],
          [2, "Business Plan Startup", 2],
          [3, "Simulazione Quantistica", 3],
          [4, "Ricerca storica", 4],
          [5, "Progetto IoT", null],
          [6, "Modelli Matematici", 4]
        ]
      }
    }
  },

  vendite: {
    titolo: "Negozio",
    tabelle: {
      Vendite: {
        nomeRiga: ["Prodotto"],
        colonne: [
          { nome: "ID_Vendita", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "Prodotto", tipo: "testo", nonNullo: true },
          { nome: "Categoria", tipo: "testo" },
          { nome: "Importo", tipo: "int" }
        ],
        righe: [
          [1, "MacBook Pro", "Elettronica", 2500],
          [2, "iPhone 15", "Elettronica", 1000],
          [3, "Scrivania", "Arredamento", 200],
          [4, "Sedia Ergonomica", "Arredamento", 150],
          [5, "Monitor 4K", "Elettronica", 400],
          [6, "Kit Lego", "Giocattoli", 80]
        ]
      }
    }
  },

  azienda: {
    titolo: "Azienda",
    tabelle: {
      Impiegati: {
        nomeRiga: ["Nome"],
        colonne: [
          { nome: "ID", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "Nome", tipo: "testo", nonNullo: true },
          { nome: "Reparto", tipo: "testo" },
          { nome: "Salario", tipo: "int" }
        ],
        righe: [
          [1, "Mario Rossi", "Amministrazione", 30000],
          [2, "Luca Bianchi", "Vendite", 28000],
          [3, "Giulia Verdi", "Vendite", null],
          [4, "Anna Neri", "IT", 32000]
        ]
      }
    }
  },

  sedi: {
    titolo: "Azienda con più sedi",
    tabelle: {
      Sedi: {
        nomeRiga: ["Codice"],
        colonne: [
          { nome: "Codice", tipo: "testo", pk: true, nonNullo: true },
          { nome: "Citta", tipo: "testo", nonNullo: true }
        ],
        righe: [["S01", "Milano"], ["S02", "Bologna"], ["S03", "Milano"], ["S04", "Milano"]]
      },
      Impiegati: {
        nomeRiga: ["Nome"],
        colonne: [
          { nome: "ID", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "Nome", tipo: "testo", nonNullo: true },
          { nome: "Salario", tipo: "int" },
          { nome: "Sede", tipo: "testo", fk: "Sedi.Codice" }
        ],
        righe: [
          [1, "Mario Rossi", 26000, "S03"],
          [2, "Luca Bianchi", 30000, "S01"],
          [3, "Giulia Verdi", 27000, "S02"],
          [4, "Anna Neri", 32000, "S01"],
          [5, "Paolo Conti", 28000, "S03"],
          [6, "Sara Galli", 35000, "S04"],
          [7, "Marco Riva", 29000, "S02"]
        ]
      }
    }
  },

  corsi: {
    titolo: "Università con i corsi",
    tabelle: {
      Studenti: {
        nomeRiga: ["nome", "cognome"],
        colonne: [
          { nome: "id", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "nome", tipo: "testo", nonNullo: true },
          { nome: "cognome", tipo: "testo", nonNullo: true }
        ],
        righe: [[1, "Luca", "Rossi"], [2, "Maria", "Verdi"], [3, "Giorgio", "Bianchi"], [4, "Elena", "Neri"], [5, "Marco", "Gialli"]]
      },
      Corsi: {
        nomeRiga: ["nome"],
        colonne: [
          { nome: "id", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "nome", tipo: "testo", nonNullo: true },
          { nome: "crediti", tipo: "int" }
        ],
        righe: [[1, "Basi di dati", 9], [2, "Statistica", 6], [3, "Inglese", 3], [4, "Reti di calcolatori", 9]]
      },
      Iscrizioni: {
        nomeRiga: ["id"],
        colonne: [
          { nome: "id", tipo: "int", pk: true, nonNullo: true, auto: true },
          { nome: "studente_id", tipo: "int", nonNullo: true, fk: "Studenti.id" },
          { nome: "corso_id", tipo: "int", nonNullo: true, fk: "Corsi.id" },
          { nome: "voto", tipo: "int" }
        ],
        righe: [[1, 1, 1, 28], [2, 1, 3, 25], [3, 2, 1, 30], [4, 3, 2, null], [5, 4, 1, 24], [6, 4, 2, 27]]
      }
    }
  },

  negozio: {
    titolo: "Clienti del negozio",
    tabelle: {
      Clienti: {
        nomeRiga: ["Nome"],
        colonne: [
          { nome: "ID", tipo: "int", tipoSql: "INT", pk: true, nonNullo: true, auto: true },
          { nome: "Nome", tipo: "testo", tipoSql: "VARCHAR(20)", lung: 20, nonNullo: true },
          { nome: "Email", tipo: "testo", tipoSql: "VARCHAR(60)", lung: 60, nonNullo: true, unico: true },
          { nome: "Citta", tipo: "testo", tipoSql: "VARCHAR(40)", lung: 40, predefinito: "Bologna" },
          { nome: "Telefono", tipo: "testo", tipoSql: "VARCHAR(15)", lung: 15 }
        ],
        righe: [
          [1, "Mario Rossi", "mario@esempio.it", "Bologna", "051 000111"],
          [2, "Giulia Verdi", "giulia@esempio.it", "Modena", null],
          [3, "Anna Neri", "anna@esempio.it", "Bologna", null]
        ]
      }
    }
  },

  vuoto: { titolo: "Database vuoto", tabelle: {} }
};

if (typeof module !== "undefined") module.exports = DATABASE;
