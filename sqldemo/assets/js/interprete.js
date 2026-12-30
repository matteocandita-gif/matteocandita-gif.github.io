/* =========================================================
   INTERPRETE SQL
   Legge una query, la esegue sulle tabelle di dati.js con le regole
   di MySQL e descrive ogni passo per la scena (motore.js).
   Non tocca la pagina: si può provare anche da solo, con Node.

   SQL.esegui(testo, db) → {
     testo,                     // la query (una clausola per riga)
     clausole: [ { id, i, f, ordine } ],   // dove comincia ogni clausola e in che ordine si esegue
     passi:    [ ... ],         // vedi "I PASSI"
     risultato: { colonne: [nomi], righe: [[valori]] },   // solo SELECT
     errore:   { codice, messaggio, spiega } | null
   }
   Le istruzioni INSERT, UPDATE, DELETE e CREATE TABLE modificano "db": passare una copia (SQL.copia(db)).

   Che cosa capisce: SELECT (DISTINCT, alias, espressioni, funzioni del libro), FROM,
   INNER/LEFT/RIGHT/CROSS JOIN, WHERE, GROUP BY, HAVING, ORDER BY, LIMIT; INSERT, UPDATE, DELETE;
   CREATE TABLE con tipi, NOT NULL, UNIQUE, DEFAULT, AUTO_INCREMENT, PRIMARY KEY, FOREIGN KEY (ON DELETE, ON UPDATE).
   Non ci sono: sottoquery, UNION, ALTER, DROP, istruzioni sui database (messaggio dedicato).

   I PASSI: ogni passo descrive lo stato COMPLETO in quel momento ("Indietro" è sempre sicuro)
     clausola:   "where"                 // clausola in esecuzione (pallino blu nel codice)
     fatte:      { from: "8 righe" }     // clausole già eseguite, con quante righe/colonne lasciano
     fuoco:      [inizio, fine]          // pezzo di testo da evidenziare
     didascalia: "testo (può contenere HTML)"
     valuta:     { passaggi: ["«1980» > 2000"], ris: "FALSO", esito: false }   // il fumetto
                 { elenco: [ { testo, ris } ] }                                // più calcoli insieme
     viste:      [ { id, titolo, colonne, righe } ]     // le tabelle sulla scena a fine passo
     durante:    [ ... ]                 // le tabelle mentre il calcolo è in corso
     legami:     [ { da: [vista, riga, colonna], a: [...] } ]   // linee tra chiave esterna e primaria
     errore:     { codice, messaggio }
   ========================================================= */

const SQL = (function () {

  /* ---------- Errori: il messaggio vero di MySQL e una spiegazione ---------- */
  class ErroreSQL extends Error {
    constructor(codice, messaggio, spiega, i, f) {
      super(messaggio);
      this.codice = codice; this.messaggio = messaggio; this.spiega = spiega; this.i = i; this.f = f;
    }
  }

  /* =========================================================
     1. DAL TESTO AI PEZZI (parole, numeri, stringhe, simboli)
     ========================================================= */
  const RISERVATE = new Set(("SELECT DISTINCT FROM WHERE GROUP BY HAVING ORDER LIMIT OFFSET AS AND OR NOT IN BETWEEN LIKE IS NULL " +
    "JOIN INNER LEFT RIGHT CROSS OUTER ON ASC DESC INSERT INTO VALUES UPDATE SET DELETE UNION NATURAL USING CREATE DROP ALTER TABLE " +
    "EXISTS CASE WHEN THEN ELSE XOR DIV MOD TRUE FALSE " +
    "PRIMARY KEY FOREIGN REFERENCES UNIQUE DEFAULT CHECK CONSTRAINT INT INTEGER SMALLINT TINYINT BIGINT DECIMAL NUMERIC FLOAT DOUBLE CHAR VARCHAR").split(" "));
  // parole che si colorano solo dentro CREATE TABLE (altrove possono essere funzioni o nomi)
  const CHIAVI_CREATE = new Set("DATE YEAR TIME DATETIME TEXT ENUM BOOLEAN AUTO_INCREMENT CASCADE RESTRICT NO ACTION UNSIGNED IF".split(" "));

  function pezzi(testo) {
    const r = [];
    let p = 0;
    const n = testo.length;
    const riga = k => testo.slice(0, k).split("\n").length;
    while (p < n) {
      const c = testo[p];
      if (/\s/.test(c)) { p++; continue; }
      if (testo.startsWith("--", p) && (p + 2 >= n || /\s/.test(testo[p + 2])) || c === "#") {
        while (p < n && testo[p] !== "\n") p++;
        continue;
      }
      if (testo.startsWith("/*", p)) { const e = testo.indexOf("*/", p + 2); p = e < 0 ? n : e + 2; continue; }
      const i = p;
      if (/[‘’“”]/.test(c)) {
        throw new ErroreSQL(1064, sintassi(testo, i, riga(i)),
          "Qui c'è una virgoletta curva (<code>" + c + "</code>), quella dei programmi di scrittura. In SQL ci vuole l'apice dritto: <code>'</code>.", i, i + 1);
      }
      if (c === "'" || c === '"') {
        let v = ""; p++;
        while (true) {
          if (p >= n) throw new ErroreSQL(1064, sintassi(testo, i, riga(i)),
            "Questa stringa si apre con <code>" + c + "</code> ma non si chiude: manca l'apice finale.", i, n);
          if (testo[p] === "\\" && p + 1 < n) {
            // in LIKE, \% e \_ restano con la barra
            v += /[%_]/.test(testo[p + 1]) ? "\\" + testo[p + 1] : testo[p + 1]; p += 2; continue;
          }
          if (testo[p] === c) { if (testo[p + 1] === c) { v += c; p += 2; continue; } p++; break; }
          v += testo[p++];
        }
        r.push({ t: "str", v: v, i: i, f: p });
        continue;
      }
      if (c === "`") {
        const e = testo.indexOf("`", p + 1);
        if (e < 0) throw new ErroreSQL(1064, sintassi(testo, i, riga(i)), "Manca l'accento grave di chiusura.", i, n);
        p = e + 1;
        r.push({ t: "nome", v: testo.slice(i + 1, e), citato: true, i: i, f: p });
        continue;
      }
      let m = /^(\d+\.\d*|\.\d+|\d+)/.exec(testo.slice(p));
      if (m && !(c === "." && r.length && r[r.length - 1].t === "nome")) {
        p += m[0].length;
        if (/[A-Za-z_]/.test(testo[p] || "")) { while (/\w/.test(testo[p] || "")) p++; r.push({ t: "nome", v: testo.slice(i, p), i: i, f: p }); }
        else r.push({ t: "num", v: Number(m[0]), testo: m[0], i: i, f: p });
        continue;
      }
      m = /^[A-Za-z_À-ÿ$][\wÀ-ÿ$]*/.exec(testo.slice(p));
      if (m) { p += m[0].length; r.push({ t: "nome", v: m[0], i: i, f: p }); continue; }
      const due = testo.substr(p, 2);
      if (["<=", ">=", "<>", "!=", "==", "&&", "||"].includes(due)) { p += 2; r.push({ t: "op", v: due, i: i, f: p }); continue; }
      if ("()+-*/%=<>,.;!".includes(c)) { p++; r.push({ t: "op", v: c, i: i, f: p }); continue; }
      throw new ErroreSQL(1064, sintassi(testo, i, riga(i)), "Il simbolo <code>" + esc(c) + "</code> non fa parte di SQL.", i, i + 1);
    }
    r.push({ t: "fine", v: "", i: n, f: n });
    return r;
  }

  function sintassi(testo, i, riga) {
    let resto = testo.slice(i).replace(/\s*;?\s*$/, "");
    if (resto.length > 60) resto = resto.slice(0, 60) + "…";
    return "You have an error in your SQL syntax; … near '" + resto + "' at line " + riga;
  }

  /* =========================================================
     2. DAI PEZZI ALL'ALBERO DELLA QUERY
     ========================================================= */
  const AGGREGATE = ["COUNT", "SUM", "AVG", "MIN", "MAX"];
  const ORDINE_SCRITTO = ["SELECT", "FROM", "WHERE", "GROUP BY", "HAVING", "ORDER BY", "LIMIT"];

  function analizza(testo) {
    const P = pezzi(testo);
    let k = 0;
    const ora = () => P[k];
    const poi = (d) => P[Math.min(k + (d || 1), P.length - 1)];
    const parola = (p, x) => p.t === "nome" && !p.citato && p.v.toUpperCase() === x;
    const e = x => parola(ora(), x);
    const op = x => ora().t === "op" && ora().v === x;
    const avanza = () => P[k++];

    function sbagliato(spiega, dove) {
      const p = dove || ora();
      const riga = testo.slice(0, p.i).split("\n").length;
      return new ErroreSQL(1064, sintassi(testo, p.i, riga), spiega || suggerimento(p), p.i, Math.max(p.f, p.i + 1));
    }
    // spiegazione dell'errore di sintassi: cerca gli sbagli più comuni
    function suggerimento(p) {
      if (p.t === "op" && p.v === "==") return "In SQL l'uguaglianza si scrive con <strong>un solo</strong> uguale: <code>=</code>.";
      const vicino = [P[P.indexOf(p) - 1], p].filter(Boolean);
      for (const q of vicino) {
        if (q.t !== "nome" || q.citato || RISERVATE.has(q.v.toUpperCase())) continue;
        const giusta = somiglia(q.v);
        if (giusta) return "Hai scritto <code>" + esc(q.v) + "</code>: forse volevi scrivere <code>" + giusta + "</code>?";
      }
      if (p.t === "nome" && !p.citato) {
        const u = p.v.toUpperCase();
        const nome = u === "GROUP" || u === "ORDER" ? u + " BY" : u;
        if (ORDINE_SCRITTO.includes(nome) && viste.length) {
          const dopo = ORDINE_SCRITTO.indexOf(nome);
          const prima = viste.find(v => ORDINE_SCRITTO.indexOf(v) > dopo);
          if (prima) return "Le clausole vanno scritte in un ordine preciso: <code>" + nome + "</code> va <strong>prima</strong> di <code>" + prima + "</code>.";
          if (viste.includes(nome)) return "<code>" + nome + "</code> c'è già: ogni clausola si scrive una volta sola. Per più condizioni si usano <code>AND</code> e <code>OR</code>.";
        }
      }
      const prec = P[P.indexOf(p) - 1];
      if (prec && prec.t === "op" && prec.v === ",") return "Subito prima c'è una <strong>virgola</strong> di troppo, oppure manca un elemento dopo la virgola.";
      if (p.t === "fine") return "La query finisce troppo presto: manca un pezzo.";
      return "MySQL non capisce la query da <code>" + esc(testo.slice(p.i, p.f)) + "</code> in poi: l'errore è in quel punto o subito prima.";
    }
    const viste = [];   // clausole già lette (per i suggerimenti)

    function vuole(x, spiega) {
      if (op(x)) return avanza();
      throw sbagliato(spiega);
    }
    function vuoleParola(x, spiega) {
      if (e(x)) return avanza();
      throw sbagliato(spiega);
    }
    function nome(spiega) {
      const p = ora();
      if (p.t === "nome" && (p.citato || !RISERVATE.has(p.v.toUpperCase()))) return avanza();
      throw sbagliato(spiega);
    }

    /* --- espressioni, dalla precedenza più bassa alla più alta --- */
    const nodo = (kk, i, extra) => Object.assign({ k: kk, i: i, f: P[k - 1].f }, extra);

    function espr() {
      let a = eCong();
      while (e("OR") || op("||")) { avanza(); const b = eCong(); a = nodo("or", a.i, { a: a, b: b }); }
      return a;
    }
    function eCong() {
      let a = eNon();
      while (e("AND") || op("&&")) { avanza(); const b = eNon(); a = nodo("and", a.i, { a: a, b: b }); }
      return a;
    }
    function eNon() {
      if (e("NOT") || op("!")) { const i = avanza().i; const a = eNon(); return nodo("not", i, { a: a }); }
      return eConfronto();
    }
    function eConfronto() {
      let a = eSomma();
      while (true) {
        const p = ora();
        if (p.t === "op" && ["=", "<", ">", "<=", ">=", "<>", "!="].includes(p.v)) {
          avanza();
          const b = eSomma();
          a = nodo("conf", a.i, { op: p.v, a: a, b: b });
        } else if (e("IS")) {
          avanza();
          const neg = e("NOT") ? (avanza(), true) : false;
          vuoleParola("NULL", "Dopo <code>IS</code> (o <code>IS NOT</code>) ci va <code>NULL</code>.");
          a = nodo("nullo", a.i, { a: a, neg: neg });
        } else if (e("BETWEEN") || e("LIKE") || e("IN") || (e("NOT") && ["BETWEEN", "LIKE", "IN"].some(x => parola(poi(), x)))) {
          const neg = e("NOT") ? (avanza(), true) : false;
          const quale = avanza().v.toUpperCase();
          if (quale === "BETWEEN") {
            const b = eSomma();
            vuoleParola("AND", "<code>BETWEEN</code> vuole due valori separati da <code>AND</code>: <code>BETWEEN 2000 AND 2010</code>.");
            const c = eSomma();
            a = nodo("tra", a.i, { a: a, b: b, c: c, neg: neg });
          } else if (quale === "LIKE") {
            const b = eSomma();
            a = nodo("like", a.i, { a: a, b: b, neg: neg });
          } else {
            vuole("(", "Dopo <code>IN</code> ci va l'elenco dei valori tra parentesi tonde: <code>IN (1, 2, 3)</code>.");
            if (e("SELECT")) throw nonPrevisto("Le <strong>sottoquery</strong>", ora());
            const lista = [espr()];
            while (op(",")) { avanza(); lista.push(espr()); }
            vuole(")", "Manca la parentesi che chiude l'elenco di <code>IN</code>.");
            a = nodo("in", a.i, { a: a, lista: lista, neg: neg });
          }
        } else return a;
      }
    }
    function eSomma() {
      let a = eProd();
      while (op("+") || op("-")) { const o = avanza().v; const b = eProd(); a = nodo("bin", a.i, { op: o, a: a, b: b }); }
      return a;
    }
    function eProd() {
      let a = eUnario();
      while (op("*") || op("/") || op("%") || e("DIV") || e("MOD")) {
        const o = avanza().v.toUpperCase(); const b = eUnario();
        a = nodo("bin", a.i, { op: o === "MOD" ? "%" : o, a: a, b: b });
      }
      return a;
    }
    function eUnario() {
      if (op("-")) { const i = avanza().i; const a = eUnario(); return nodo("neg", i, { a: a }); }
      if (op("+")) { avanza(); return eUnario(); }
      return eBase();
    }
    function eBase() {
      const p = ora();
      if (p.t === "num") { avanza(); return nodo("lit", p.i, { v: p.v, tipo: "num", testo: p.testo }); }
      if (p.t === "str") { avanza(); return nodo("lit", p.i, { v: p.v, tipo: "str" }); }
      if (op("(")) {
        avanza();
        if (e("SELECT")) throw nonPrevisto("Le <strong>sottoquery</strong>", ora());
        const a = espr();
        vuole(")", "Manca una parentesi tonda chiusa.");
        return nodo("par", p.i, { a: a });
      }
      if (p.t === "nome") {
        const u = p.v.toUpperCase();
        if (!p.citato) {
          if (u === "NULL") { avanza(); return nodo("lit", p.i, { v: null, tipo: "null" }); }
          if (u === "TRUE" || u === "FALSE") { avanza(); return nodo("lit", p.i, { v: u === "TRUE" ? 1 : 0, tipo: "num", testo: u }); }
          if (u === "CASE") throw nonPrevisto("<code>CASE</code>", p);
          if (u === "EXISTS") throw nonPrevisto("Le <strong>sottoquery</strong>", p);
          const tonda = poi().t === "op" && poi().v === "(";
          if (tonda && (!RISERVATE.has(u) || ["LEFT", "RIGHT", "MOD"].includes(u))) return funzione(u);
        }
        nome();
        if (op(".")) {
          avanza();
          if (op("*")) { avanza(); return nodo("tutte", p.i, { tab: p.v }); }
          const c = ora();
          if (c.t !== "nome") throw sbagliato("Dopo il punto ci va il nome della colonna: <code>" + esc(p.v) + ".colonna</code>.");
          avanza();
          return nodo("col", p.i, { tab: p.v, nome: c.v });
        }
        return nodo("col", p.i, { tab: null, nome: p.v });
      }
      throw sbagliato();
    }
    function funzione(u) {
      const p = avanza(), t = avanza();
      if (AGGREGATE.includes(u)) {
        if (t.i > p.f) throw new ErroreSQL(1064, sintassi(testo, t.f, testo.slice(0, t.f).split("\n").length),
          "Tra <code>" + u + "</code> e la parentesi non ci va lo spazio: <code>" + u + "(…)</code>.", p.i, t.f);
        if (op("*")) {
          if (u !== "COUNT") throw sbagliato("L'asterisco si usa solo con <code>COUNT(*)</code>: <code>" + u + "</code> vuole il nome di una colonna.");
          avanza(); vuole(")");
          return nodo("agg", p.i, { nome: u, arg: null });
        }
        const distinto = e("DISTINCT") ? (avanza(), true) : false;
        const arg = espr();
        vuole(")", "Manca la parentesi che chiude <code>" + u + "(</code>.");
        return nodo("agg", p.i, { nome: u, arg: arg, distinto: distinto });
      }
      const args = [];
      if (!op(")")) {
        if (u === "TIMESTAMPDIFF") args.push({ k: "lit", v: nome().v.toUpperCase(), tipo: "unita" }), vuole(",");
        args.push(espr());
        while (op(",")) { avanza(); args.push(espr()); }
      }
      vuole(")", "Manca la parentesi che chiude <code>" + u + "(</code>.");
      const n = nodo("fun", p.i, { nome: u, args: args });
      if (!FUNZIONI[u]) throw new ErroreSQL(1305, "FUNCTION " + u + " does not exist",
        "Questo sito non conosce la funzione <code>" + esc(u) + "</code>. Ci sono quelle del libro: " +
        "<code>UPPER</code>, <code>LOWER</code>, <code>CHAR_LENGTH</code>, <code>ROUND</code>, <code>FLOOR</code>, <code>CEIL</code>, <code>YEAR</code>, <code>MONTH</code>, <code>DAY</code>, <code>DATEDIFF</code>, <code>NOW</code>, <code>CURDATE</code>, <code>CONCAT</code>…", n.i, n.f);
      const [min, max] = FUNZIONI[u].quanti;
      if (args.length < min || args.length > max) throw new ErroreSQL(1582,
        "Incorrect parameter count in the call to native function '" + u + "'", "<code>" + u + "</code> vuole " + (min === max ? min : "da " + min + " a " + max) + (max === 1 ? " valore" : " valori") + " tra parentesi.", n.i, n.f);
      return n;
    }
    function nonPrevisto(cosa, p) {
      return new ErroreSQL(0, "", cosa + " non ci sono in questo sito: provale in phpMyAdmin.", p.i, p.f);
    }

    /* --- le istruzioni --- */
    const clausole = [];
    const clausola = (id, i, chiave) => { const c = { id: id, i: i, f: i, chiave: chiave }; clausole.push(c); return c; };
    const chiudi = c => { c.f = P[k - 1].f; };

    function fine() {
      if (op(";")) avanza();
      if (ora().t !== "fine") {
        if (P[k - 1].v === ";" && P[k - 1].t === "op") throw new ErroreSQL(0, "", "Qui si esegue <strong>una query alla volta</strong>: togli quello che c'è dopo il punto e virgola.", ora().i, testo.length);
        throw sbagliato();
      }
    }

    function tabella() {
      if (op("(")) throw nonPrevisto("Le <strong>sottoquery</strong>", ora());
      const p = nome("Qui ci va il nome di una tabella.");
      const t = { k: "tab", nome: p.v, alias: null, i: p.i, f: p.f };
      if (e("AS")) { avanza(); const a = nome("Dopo <code>AS</code> ci va l'alias della tabella."); t.alias = a.v; t.f = a.f; }
      else if (ora().t === "nome" && (ora().citato || !RISERVATE.has(ora().v.toUpperCase()))) { const a = avanza(); t.alias = a.v; t.f = a.f; }
      return t;
    }

    function select() {
      const q = { tipo: "select", lista: [], da: [], dove: null, gruppi: [], avendo: null, ordine: [], limite: null };
      let c = clausola("select", avanza().i, "SELECT");
      viste.push("SELECT");
      if (e("DISTINCT")) { avanza(); q.distinto = true; }
      do {
        if (q.lista.length) avanza();
        const i = ora().i;
        let x;
        if (op("*")) { avanza(); x = nodo("tutte", i, { tab: null }); }
        else x = espr();
        const v = { espr: x, alias: null, i: i };
        if (e("AS")) { avanza(); const a = ora(); if (a.t === "str") { avanza(); v.alias = a.v; } else v.alias = nome("Dopo <code>AS</code> ci va il nome da dare alla colonna.").v; }
        else if (x.k !== "tutte" && (ora().t === "str" || ora().t === "nome" && (ora().citato || !RISERVATE.has(ora().v.toUpperCase())))) { v.alias = avanza().v; v.senzaAs = true; }
        v.f = P[k - 1].f;
        q.lista.push(v);
      } while (op(","));
      chiudi(c);
      if (e("FROM")) {
        c = clausola("from", avanza().i, "FROM"); viste.push("FROM");
        q.da.push(tabella());
        chiudi(c);
        let j = 0;
        while (true) {
          const i = ora().i;
          let tipo = null;
          if (op(",")) { avanza(); tipo = "cross"; }
          else if (e("NATURAL")) throw nonPrevisto("<code>NATURAL JOIN</code>", ora());
          else if (e("JOIN")) { avanza(); tipo = "inner"; }
          else if (e("INNER") || e("CROSS")) { tipo = avanza().v.toLowerCase(); vuoleParola("JOIN"); }
          else if (e("LEFT") || e("RIGHT")) { tipo = avanza().v.toLowerCase(); if (e("OUTER")) avanza(); vuoleParola("JOIN"); }
          else break;
          const virgola = testo[i] === ",";
          const t = tabella();
          t.join = { tipo: tipo, su: null, virgola: virgola };
          let id = "from";
          if (!virgola) { id = "join" + (++j); c = clausola(id, i, "JOIN"); }
          if (e("USING")) throw nonPrevisto("<code>USING</code>", ora());
          if (e("ON") && !virgola) { avanza(); t.join.su = espr(); }
          else if (tipo === "left" || tipo === "right") throw sbagliato("Manca <code>ON</code>: una <code>" + tipo.toUpperCase() + " JOIN</code> deve dire quali colonne collegano le due tabelle.");
          t.join.id = id;
          t.join.i = i; t.join.f = P[k - 1].f;
          q.da.push(t);
          chiudi(c);
        }
      }
      if (e("WHERE")) { c = clausola("where", avanza().i, "WHERE"); viste.push("WHERE"); q.dove = espr(); chiudi(c); }
      if (e("GROUP")) {
        c = clausola("group", avanza().i, "GROUP BY"); vuoleParola("BY", "Si scrive <code>GROUP BY</code>, in due parole."); viste.push("GROUP BY");
        q.gruppi.push(espr()); while (op(",")) { avanza(); q.gruppi.push(espr()); }
        chiudi(c);
      }
      if (e("HAVING")) { c = clausola("having", avanza().i, "HAVING"); viste.push("HAVING"); q.avendo = espr(); chiudi(c); }
      if (e("ORDER")) {
        c = clausola("order", avanza().i, "ORDER BY"); vuoleParola("BY", "Si scrive <code>ORDER BY</code>, in due parole."); viste.push("ORDER BY");
        do {
          if (q.ordine.length) avanza();
          const x = espr(); let verso = "asc";
          if (e("ASC")) avanza(); else if (e("DESC")) { avanza(); verso = "desc"; }
          q.ordine.push({ espr: x, verso: verso, i: x.i, f: P[k - 1].f });
        } while (op(","));
        chiudi(c);
      }
      if (e("LIMIT")) {
        c = clausola("limit", avanza().i, "LIMIT"); viste.push("LIMIT");
        const num = () => { const p = ora(); if (p.t !== "num" || !Number.isInteger(p.v)) throw sbagliato("Dopo <code>LIMIT</code> ci va un numero intero."); avanza(); return p.v; };
        q.limite = { n: num(), salta: 0 };
        if (op(",")) { avanza(); q.limite.salta = q.limite.n; q.limite.n = num(); }
        else if (e("OFFSET")) { avanza(); q.limite.salta = num(); }
        chiudi(c);
      }
      if (e("UNION")) throw nonPrevisto("<code>UNION</code>", ora());
      fine();
      if (!q.da.length && (q.dove || q.gruppi.length || q.avendo)) throw sbagliato("Manca il <code>FROM</code>: da quale tabella si prendono i dati?", P[P.length - 1]);
      return q;
    }

    function insert() {
      const q = { tipo: "insert", righe: [] };
      let c = clausola("insert", avanza().i, "INSERT INTO");
      vuoleParola("INTO", "Si scrive <code>INSERT INTO</code>, in due parole.");
      const t = nome("Dopo <code>INSERT INTO</code> ci va il nome della tabella.");
      q.tabella = { nome: t.v, i: t.i, f: t.f };
      if (op("(")) {
        avanza(); q.colonne = [];
        do { if (q.colonne.length) avanza(); const n = nome("Qui ci vanno i nomi delle colonne, separati da virgole."); q.colonne.push({ nome: n.v, i: n.i, f: n.f }); } while (op(","));
        vuole(")", "Manca la parentesi che chiude l'elenco delle colonne.");
      }
      chiudi(c);
      if (e("SELECT")) throw nonPrevisto("<code>INSERT … SELECT</code>", ora());
      if (!e("VALUES")) throw sbagliato("Dopo le colonne ci va <code>VALUES</code>, poi i valori tra parentesi.");
      c = clausola("values", avanza().i, "VALUES");
      do {
        if (q.righe.length) avanza();
        const a = vuole("(", "I valori di ogni riga vanno tra parentesi tonde.");
        const v = [];
        do { if (v.length) avanza(); v.push(espr()); } while (op(","));
        vuole(")", "Manca la parentesi che chiude i valori, oppure una virgola tra un valore e l'altro.");
        q.righe.push({ valori: v, i: a.i, f: P[k - 1].f });
      } while (op(","));
      chiudi(c);
      fine();
      return q;
    }

    function update() {
      const q = { tipo: "update", assegna: [], dove: null };
      let c = clausola("update", avanza().i, "UPDATE");
      const t = nome("Dopo <code>UPDATE</code> ci va il nome della tabella.");
      q.tabella = { nome: t.v, i: t.i, f: t.f };
      chiudi(c);
      if (!e("SET")) throw sbagliato("Dopo la tabella ci va <code>SET</code>, con le colonne da cambiare.");
      c = clausola("set", avanza().i, "SET");
      do {
        if (q.assegna.length) avanza();
        const n = nome("Dopo <code>SET</code> ci va <code>colonna = valore</code>.");
        vuole("=", "Dopo il nome della colonna ci va <code>=</code> e il nuovo valore.");
        // "SET a = 1 AND b = 2" è un errore tipico: MySQL lo legge come un'unica espressione
        const x = espr();
        q.assegna.push({ nome: n.v, espr: x, i: n.i, f: P[k - 1].f });
      } while (op(","));
      chiudi(c);
      if (e("WHERE")) { c = clausola("where", avanza().i, "WHERE"); q.dove = espr(); chiudi(c); }
      fine();
      return q;
    }

    function cancella() {
      const q = { tipo: "delete", dove: null };
      let c = clausola("delete", avanza().i, "DELETE FROM");
      if (op("*")) throw sbagliato("<code>DELETE</code> elimina righe intere: l'asterisco non ci va. Si scrive <code>DELETE FROM tabella</code>.");
      vuoleParola("FROM", "Si scrive <code>DELETE FROM</code> e poi il nome della tabella.");
      const t = nome("Qui ci va il nome della tabella.");
      q.tabella = { nome: t.v, i: t.i, f: t.f };
      chiudi(c);
      if (e("WHERE")) { c = clausola("where", avanza().i, "WHERE"); q.dove = espr(); chiudi(c); }
      fine();
      return q;
    }

    /* CREATE TABLE: ogni riga tra le parentesi è una colonna o un vincolo */
    function crea() {
      const q = { tipo: "create", voci: [] };
      const c = clausola("create", avanza().i, "CREATE TABLE");
      if (!e("TABLE")) throw nonPrevisto("<code>CREATE " + esc(ora().v.toUpperCase()) + "</code>", ora());
      avanza();
      if (e("IF")) { avanza(); vuoleParola("NOT"); vuoleParola("EXISTS"); q.seManca = true; }
      const t = nome("Dopo <code>CREATE TABLE</code> ci va il nome della nuova tabella.");
      q.tabella = { nome: t.v, i: t.i, f: t.f };
      vuole("(", "Dopo il nome della tabella si apre una parentesi tonda, con dentro le colonne.");
      chiudi(c);
      let n = 0;
      while (true) {
        const i = ora().i;
        if (op(")") && n) throw sbagliato("C'è una <strong>virgola di troppo</strong> prima della parentesi: dopo l'ultima voce non ci va.");
        const v = voceCreate();
        v.i = i; v.f = P[k - 1].f;
        const cl = clausola("voce" + (++n), i, v.nome || (v.k === "pk" ? "PRIMARY KEY" : v.k === "fk" ? "FOREIGN KEY" : "UNIQUE"));
        cl.f = v.f; v.clausola = cl.id;
        q.voci.push(v);
        if (op(",")) { avanza(); continue; }
        if (op(")")) { avanza(); break; }
        if (ora().t === "fine") throw sbagliato("Manca la parentesi tonda che chiude l'elenco delle colonne.");
        throw sbagliato("Prima di <code>" + esc(testo.slice(ora().i, ora().f)) + "</code> manca una <strong>virgola</strong>, oppure c'è una parola che MySQL non si aspetta in quel punto.");
      }
      fine();
      return q;
    }
    function elencoNomi() {
      vuole("(", "Qui ci va il nome della colonna, tra parentesi tonde.");
      const r = [];
      do { if (r.length) avanza(); const n = nome("Qui ci va il nome di una colonna."); r.push({ nome: n.v, i: n.i, f: n.f }); } while (op(","));
      vuole(")", "Manca una parentesi tonda chiusa.");
      return r;
    }
    function voceCreate() {
      if (e("CONSTRAINT")) { avanza(); if (!e("FOREIGN") && !e("PRIMARY") && !e("UNIQUE")) nome(); }
      if (e("PRIMARY")) { avanza(); vuoleParola("KEY", "Si scrive <code>PRIMARY KEY</code>, in due parole."); return { k: "pk", colonne: elencoNomi() }; }
      if (e("UNIQUE")) { avanza(); if (e("KEY")) avanza(); return { k: "unico", colonne: elencoNomi() }; }
      if (e("CHECK")) throw nonPrevisto("<code>CHECK</code>", ora());
      if (e("FOREIGN")) {
        avanza(); vuoleParola("KEY", "Si scrive <code>FOREIGN KEY</code>, in due parole.");
        const v = { k: "fk", colonne: elencoNomi() };
        vuoleParola("REFERENCES", "Dopo la colonna ci va <code>REFERENCES</code>, con la tabella e la chiave primaria a cui si riferisce.");
        const t = nome("Dopo <code>REFERENCES</code> ci va il nome dell'altra tabella.");
        v.altra = { nome: t.v, i: t.i, f: t.f };
        v.punta = elencoNomi();
        while (e("ON")) {
          avanza();
          const quale = e("DELETE") ? "suElimina" : e("UPDATE") ? "suModifica" : null;
          if (!quale) throw sbagliato("Dopo <code>ON</code> ci va <code>DELETE</code> oppure <code>UPDATE</code>.");
          avanza();
          if (e("CASCADE") || e("RESTRICT")) v[quale] = avanza().v.toUpperCase();
          else if (e("SET")) { avanza(); vuoleParola("NULL"); v[quale] = "SET NULL"; }
          else if (e("NO")) { avanza(); vuoleParola("ACTION"); v[quale] = "RESTRICT"; }
          else throw sbagliato("Qui si sceglie tra <code>RESTRICT</code>, <code>CASCADE</code> e <code>SET NULL</code>.");
        }
        if (v.colonne.length > 1) throw nonPrevisto("Le chiavi esterne di più colonne", { i: v.colonne[0].i, f: v.colonne[v.colonne.length - 1].f });
        return v;
      }
      // una colonna: nome, tipo, vincoli
      const n = nome("Qui ci va il nome di una colonna, oppure <code>PRIMARY KEY</code> o <code>FOREIGN KEY</code>.");
      const v = { k: "colonna", nome: n.v, col: tipoColonna(n.v) };
      const c = v.col;
      c.nome = n.v;
      while (true) {
        if (e("NOT")) { avanza(); vuoleParola("NULL"); c.nonNullo = true; }
        else if (e("NULL")) avanza();
        else if (e("UNIQUE")) { avanza(); if (e("KEY")) avanza(); c.unico = true; }
        else if (e("AUTO_INCREMENT")) { avanza(); c.auto = true; }
        else if (e("PRIMARY")) { avanza(); vuoleParola("KEY"); v.pk = true; }
        else if (e("DEFAULT")) { avanza(); const x = eUnario(); if (!["lit", "neg"].includes(x.k)) throw sbagliato("Dopo <code>DEFAULT</code> ci va un valore: un numero, o un testo tra apici."); v.predefinito = x; }
        else if (e("CHECK")) throw nonPrevisto("<code>CHECK</code>", ora());
        else if (e("REFERENCES")) throw nonPrevisto("<code>REFERENCES</code> scritto accanto alla colonna non ha effetto in MySQL: la chiave esterna si scrive in una riga a parte, con <code>FOREIGN KEY</code>. Le chiavi esterne scritte così", ora());
        else return v;
      }
    }
    function tipoColonna(colonna) {
      const p = ora();
      if (p.t !== "nome") throw sbagliato("Dopo il nome della colonna " + "<code>" + esc(colonna) + "</code> ci va il <strong>tipo</strong>: <code>INT</code>, <code>VARCHAR(60)</code>, <code>DATE</code>…");
      const u = p.v.toUpperCase();
      const numeri = (min, max) => {
        const r = [];
        if (op("(")) {
          avanza();
          do { if (r.length) avanza(); const x = ora(); if (x.t !== "num") throw sbagliato("Tra le parentesi del tipo ci va un numero."); avanza(); r.push(x.v); } while (op(","));
          vuole(")", "Manca la parentesi che chiude il tipo.");
        }
        if (r.length < min) throw sbagliato("<code>" + u + "</code> vuole tra parentesi il numero massimo di caratteri: <code>" + u + "(60)</code>.");
        return r;
      };
      const senzaSegno = () => { if (e("UNSIGNED")) { avanza(); return " UNSIGNED"; } return ""; };
      if (["INT", "INTEGER", "SMALLINT", "TINYINT", "BIGINT"].includes(u)) { avanza(); numeri(0, 1); return { tipo: "int", tipoSql: (u === "INTEGER" ? "INT" : u) + senzaSegno() }; }
      if (u === "BOOLEAN" || u === "BOOL") { avanza(); return { tipo: "int", tipoSql: "BOOLEAN" }; }
      if (u === "YEAR") { avanza(); numeri(0, 1); return { tipo: "int", tipoSql: "YEAR" }; }
      if (u === "DECIMAL" || u === "NUMERIC") { avanza(); const n = numeri(0, 2); const cifre = n[0] || 10, d = n[1] || 0; return { tipo: "dec", decimali: d, cifre: cifre, tipoSql: "DECIMAL(" + cifre + "," + d + ")" + senzaSegno() }; }
      if (u === "FLOAT" || u === "DOUBLE") { avanza(); numeri(0, 2); return { tipo: "calc", scala: 6, tipoSql: u }; }
      if (u === "VARCHAR") { avanza(); const n = numeri(1, 1); return { tipo: "testo", lung: n[0], tipoSql: "VARCHAR(" + n[0] + ")" }; }
      if (u === "CHAR") { avanza(); const n = numeri(0, 1); return { tipo: "testo", lung: n[0] || 1, tipoSql: "CHAR(" + (n[0] || 1) + ")" }; }
      if (u === "DATE") { avanza(); return { tipo: "data", tipoSql: "DATE" }; }
      if (["TEXT", "TIME", "DATETIME"].includes(u)) { avanza(); return { tipo: "testo", tipoSql: u }; }
      if (u === "ENUM") {
        avanza(); vuole("(", "<code>ENUM</code> vuole l'elenco dei valori ammessi tra parentesi.");
        const r = [];
        do { if (r.length) avanza(); const x = ora(); if (x.t !== "str") throw sbagliato("I valori di <code>ENUM</code> sono testi tra apici."); avanza(); r.push(x.v); } while (op(","));
        vuole(")");
        return { tipo: "testo", valori: r, tipoSql: "ENUM(" + r.map(x => "'" + x + "'").join(",") + ")" };
      }
      if (["STRING", "NUMBER", "BLOB", "TIMESTAMP", "LONGTEXT", "MEDIUMTEXT", "JSON", "BIT", "REAL"].includes(u) && !["STRING", "NUMBER"].includes(u)) throw nonPrevisto("Le colonne di tipo <code>" + u + "</code>", p);
      throw new ErroreSQL(4161, "Unknown data type: '" + p.v + "'", "<code>" + esc(p.v) + "</code> non è un tipo di MySQL. I più usati sono <code>INT</code>, <code>DECIMAL(6,2)</code>, <code>VARCHAR(60)</code>, <code>DATE</code>.", p.i, p.f);
    }

    let q;
    if (ora().t === "fine") throw new ErroreSQL(1065, "Query was empty", "Non c'è ancora nessuna query: scrivila e premi il pulsante.", 0, 0);
    if (e("SELECT")) q = select();
    else if (e("INSERT")) q = insert();
    else if (e("UPDATE")) q = update();
    else if (e("DELETE")) q = cancella();
    else if (e("CREATE")) q = crea();
    else if (["ALTER", "DROP", "TRUNCATE", "USE", "SHOW", "GRANT", "REVOKE", "DESCRIBE"].some(e))
      throw nonPrevisto("Le istruzioni <code>" + ora().v.toUpperCase() + "</code>", ora());
    else throw sbagliato(somiglia(ora().v) ? undefined : "Una query comincia con <code>SELECT</code>, <code>INSERT INTO</code>, <code>UPDATE</code>, <code>DELETE FROM</code> o <code>CREATE TABLE</code>.");
    q.clausole = clausole;
    return q;
  }

  // parola chiave più simile a una parola scritta male (una o due lettere di differenza)
  function somiglia(parola) {
    const u = String(parola).toUpperCase();
    if (u.length < 3) return null;
    const possibili = ["SELECT", "FROM", "WHERE", "GROUP", "HAVING", "ORDER", "LIMIT", "INSERT", "UPDATE", "DELETE", "VALUES", "BETWEEN", "JOIN", "INNER", "LEFT", "LIKE", "INTO"];
    let migliore = null, minimo = 3;
    possibili.forEach(function (p) {
      const d = distanza(u, p);
      if (d > 0 && d < minimo && d <= (p.length <= 4 ? (ordinate(u) === ordinate(p) ? 2 : 1) : 2)) { minimo = d; migliore = p; }
    });
    return migliore;
  }
  const ordinate = t => t.split("").sort().join("");
  function distanza(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }

  /* =========================================================
     3. I VALORI: confronti e calcoli come in MySQL
     ========================================================= */
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  // maiuscole, minuscole e accenti non contano (impostazioni predefinite di MySQL)
  const piega = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/ +$/, "");
  const numero = v => typeof v === "number" ? v : (m => m ? Number(m[0]) : 0)(/^\s*[-+]?(\d+\.?\d*|\.\d+)/.exec(v));
  const pulisci = x => Number(x.toPrecision(14));

  // confronto: negativo, zero o positivo; null se uno dei due è NULL
  function confronta(a, b) {
    if (a === null || b === null) return null;
    if (typeof a === "number" || typeof b === "number") {
      const d = pulisci(numero(a)) - pulisci(numero(b));
      return Math.abs(d) < 1e-9 ? 0 : d;
    }
    const x = piega(a), y = piega(b);
    return x < y ? -1 : x > y ? 1 : 0;
  }
  function data(v) {
    if (v === null) return null;
    const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v));
    return m ? { a: +m[1], m: +m[2], g: +m[3], giorni: Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000) } : null;
  }
  const due = n => String(n).padStart(2, "0");
  const oggi = () => { const d = new Date(); return d.getFullYear() + "-" + due(d.getMonth() + 1) + "-" + due(d.getDate()); };
  const adesso = () => { const d = new Date(); return due(d.getHours()) + ":" + due(d.getMinutes()) + ":" + due(d.getSeconds()); };
  function arrotonda(x, d) {
    const p = Math.pow(10, d);
    return Math.sign(x) * Math.round(pulisci(Math.abs(x) * p)) / p;
  }
  const nn = f => (...a) => a.some(x => x === null) ? null : f(...a);   // un NULL tra i valori dà NULL
  const testoDi = v => String(v);

  // quanti = [minimo, massimo] argomenti · scala = decimali del risultato
  const FUNZIONI = {
    UPPER:       { quanti: [1, 1], fa: nn(x => testoDi(x).toUpperCase()), tipo: "testo" },
    LOWER:       { quanti: [1, 1], fa: nn(x => testoDi(x).toLowerCase()), tipo: "testo" },
    CHAR_LENGTH: { quanti: [1, 1], fa: nn(x => Array.from(testoDi(x)).length), scala: () => 0 },
    LENGTH:      { quanti: [1, 1], fa: nn(x => unescape(encodeURIComponent(testoDi(x))).length), scala: () => 0 },
    CONCAT:      { quanti: [1, 99], fa: nn((...a) => a.map(testoDi).join("")), tipo: "testo" },
    TRIM:        { quanti: [1, 1], fa: nn(x => testoDi(x).replace(/^ +| +$/g, "")), tipo: "testo" },
    REPLACE:     { quanti: [3, 3], fa: nn((x, a, b) => testoDi(a) === "" ? testoDi(x) : testoDi(x).split(testoDi(a)).join(testoDi(b))), tipo: "testo" },
    REVERSE:     { quanti: [1, 1], fa: nn(x => Array.from(testoDi(x)).reverse().join("")), tipo: "testo" },
    LEFT:        { quanti: [2, 2], fa: nn((x, n) => testoDi(x).slice(0, Math.max(0, n))), tipo: "testo" },
    RIGHT:       { quanti: [2, 2], fa: nn((x, n) => n <= 0 ? "" : testoDi(x).slice(-n)), tipo: "testo" },
    SUBSTRING:   { quanti: [2, 3], fa: nn((x, i, n) => { const t = testoDi(x); if (i === 0) return ""; const s = i > 0 ? i - 1 : t.length + i; return s < 0 ? "" : n === undefined ? t.slice(s) : t.slice(s, s + Math.max(0, n)); }), tipo: "testo" },
    ROUND:       { quanti: [1, 2], fa: nn((x, d) => arrotonda(numero(x), d || 0)), scala: (s, args) => args[1] && args[1].k === "lit" ? Math.max(0, args[1].v) : args[1] ? s : 0 },
    FLOOR:       { quanti: [1, 1], fa: nn(x => Math.floor(pulisci(numero(x)))), scala: () => 0 },
    CEIL:        { quanti: [1, 1], fa: nn(x => Math.ceil(pulisci(numero(x)))), scala: () => 0 },
    ABS:         { quanti: [1, 1], fa: nn(x => Math.abs(numero(x))), scala: s => s },
    MOD:         { quanti: [2, 2], fa: nn((a, b) => numero(b) === 0 ? null : pulisci(numero(a) % numero(b))), scala: s => s },
    IFNULL:      { quanti: [2, 2], fa: (a, b) => a === null ? b : a, scala: s => s },
    COALESCE:    { quanti: [1, 99], fa: (...a) => a.find(x => x !== null) ?? null, scala: s => s },
    NOW:         { quanti: [0, 0], fa: () => oggi() + " " + adesso(), tipo: "testo" },
    CURDATE:     { quanti: [0, 0], fa: oggi, tipo: "data" },
    CURTIME:     { quanti: [0, 0], fa: adesso, tipo: "testo" },
    YEAR:        { quanti: [1, 1], fa: x => { const d = data(x); return d ? d.a : null; }, scala: () => 0 },
    MONTH:       { quanti: [1, 1], fa: x => { const d = data(x); return d ? d.m : null; }, scala: () => 0 },
    DAY:         { quanti: [1, 1], fa: x => { const d = data(x); return d ? d.g : null; }, scala: () => 0 },
    DATEDIFF:    { quanti: [2, 2], fa: (a, b) => { const x = data(a), y = data(b); return x && y ? x.giorni - y.giorni : null; }, scala: () => 0 },
    TIMESTAMPDIFF: { quanti: [3, 3], fa: (u, a, b) => {
      const x = data(a), y = data(b);
      if (!x || !y) return null;
      if (u === "DAY") return y.giorni - x.giorni;
      let mesi = (y.a - x.a) * 12 + (y.m - x.m);
      if (mesi > 0 && y.g < x.g) mesi--; else if (mesi < 0 && y.g > x.g) mesi++;
      return u === "MONTH" ? mesi : u === "YEAR" ? Math.trunc(mesi / 12) : null;
    }, scala: () => 0 }
  };
  FUNZIONI.CEILING = FUNZIONI.CEIL; FUNZIONI.UCASE = FUNZIONI.UPPER; FUNZIONI.LCASE = FUNZIONI.LOWER;
  FUNZIONI.CHARACTER_LENGTH = FUNZIONI.CHAR_LENGTH; FUNZIONI.SUBSTR = FUNZIONI.SUBSTRING; FUNZIONI.DAYOFMONTH = FUNZIONI.DAY;

  function comeLike(testo, modello) {
    let r = "";
    const m = piegaFisso(modello);
    for (let i = 0; i < m.length; i++) {
      if (m[i] === "\\" && i + 1 < m.length) r += m[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      else if (m[i] === "%") r += "[\\s\\S]*";
      else if (m[i] === "_") r += "[\\s\\S]";
      else r += m[i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }
    return new RegExp("^" + r + "$").test(piegaFisso(testo));
  }
  const piegaFisso = t => String(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  const vero = v => v === null ? null : typeof v === "number" ? v !== 0 : numero(v) !== 0;
  const logico = b => b === null ? null : b ? 1 : 0;

  /* valore di un'espressione.
     ctx.colonna(n) = valore della colonna · ctx.gruppo = righe del gruppo (per COUNT, SUM…) */
  function valore(n, ctx) {
    switch (n.k) {
      case "lit": return n.v;
      case "par": return valore(n.a, ctx);
      case "col": return ctx.colonna(n);
      case "neg": { const a = valore(n.a, ctx); return a === null ? null : -numero(a); }
      case "bin": {
        const a = valore(n.a, ctx), b = valore(n.b, ctx);
        if (a === null || b === null) return null;
        const x = numero(a), y = numero(b);
        if (n.op === "+") return pulisci(x + y);
        if (n.op === "-") return pulisci(x - y);
        if (n.op === "*") return pulisci(x * y);
        if (y === 0) return null;                           // divisione per zero: NULL
        if (n.op === "/") return x / y;
        if (n.op === "DIV") return Math.trunc(pulisci(x / y));
        return pulisci(x % y);
      }
      case "conf": {
        const c = confronta(valore(n.a, ctx), valore(n.b, ctx));
        if (c === null) return null;
        return logico({ "=": c === 0, "<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0, "<>": c !== 0, "!=": c !== 0 }[n.op]);
      }
      case "nullo": return logico((valore(n.a, ctx) === null) !== n.neg);
      case "tra": {
        const v = valore(n.a, ctx);
        const a = confronta(v, valore(n.b, ctx)), b = confronta(v, valore(n.c, ctx));
        const r = e3(a === null ? null : a >= 0, b === null ? null : b <= 0);
        return logico(r === null ? null : r !== n.neg);
      }
      case "in": {
        const v = valore(n.a, ctx);
        if (v === null) return null;
        let vuoto = false;
        for (const x of n.lista) { const c = confronta(v, valore(x, ctx)); if (c === 0) return logico(!n.neg); if (c === null) vuoto = true; }
        return vuoto ? null : logico(n.neg);
      }
      case "like": {
        const a = valore(n.a, ctx), b = valore(n.b, ctx);
        if (a === null || b === null) return null;
        return logico(comeLike(testoDi(a), testoDi(b)) !== n.neg);
      }
      case "not": { const a = vero(valore(n.a, ctx)); return a === null ? null : logico(!a); }
      case "and": return logico(e3(vero(valore(n.a, ctx)), vero(valore(n.b, ctx))));
      case "or": {
        const a = vero(valore(n.a, ctx)), b = vero(valore(n.b, ctx));
        return logico(a === true || b === true ? true : a === null || b === null ? null : false);
      }
      case "fun": return FUNZIONI[n.nome].fa(...n.args.map(x => valore(x, ctx)));
      case "agg": return ctx.aggregata(n);
    }
    throw new Error("nodo sconosciuto: " + n.k);
  }
  const e3 = (a, b) => a === false || b === false ? false : a === null || b === null ? null : true;

  function aggrega(n, valori, quante) {
    if (n.nome === "COUNT" && !n.arg) return quante;
    let v = valori.filter(x => x !== null);
    if (n.distinto) v = v.filter((x, i) => v.findIndex(y => confronta(x, y) === 0) === i);
    if (n.nome === "COUNT") return v.length;
    if (v.length === 0) return null;
    if (n.nome === "SUM" || n.nome === "AVG") {
      const s = pulisci(v.reduce((a, x) => a + numero(x), 0));
      return n.nome === "SUM" ? s : s / v.length;
    }
    return v.reduce((a, x) => (n.nome === "MIN" ? confronta(x, a) < 0 : confronta(x, a) > 0) ? x : a);
  }

  /* decimali con cui MySQL calcola un'espressione (null = non è un numero) */
  function scala(n, colDi) {
    switch (n.k) {
      case "lit": return n.tipo === "num" ? (String(n.testo).split(".")[1] || "").length : null;
      case "par": case "neg": return scala(n.a, colDi);
      case "col": { const c = colDi(n); return c.tipo === "dec" ? c.decimali ?? 2 : c.tipo === "int" ? 0 : c.tipo === "calc" ? c.scala : null; }
      case "bin": {
        const a = scala(n.a, colDi) ?? 6, b = scala(n.b, colDi) ?? 6;
        return n.op === "*" ? a + b : n.op === "/" ? a + 4 : n.op === "DIV" ? 0 : Math.max(a, b);
      }
      case "fun": { const f = FUNZIONI[n.nome]; if (f.tipo) return null; const s = n.args.map(x => x.tipo === "unita" ? 0 : scala(x, colDi)); return s.includes(null) && f.scala(0, n.args) !== 0 && n.nome !== "ROUND" ? null : f.scala(Math.max(0, ...s.map(x => x ?? 0)), n.args); }
      case "agg": { if (n.nome === "COUNT") return 0; const s = scala(n.arg, colDi); return n.nome === "AVG" ? (s ?? 2) + 4 : n.nome === "SUM" ? s ?? 2 : s; }
      default: return 0;
    }
  }

  /* come si scrive un valore: tipo della colonna, oppure numero calcolato senza zeri finali
     (MySQL scriverebbe 30000.0000: gli zeri in fondo qui si tolgono) */
  function mostra(v, colonna) {
    if (v === null) return "NULL";
    if (typeof v === "number") {
      if (colonna && colonna.tipo === "dec") return v.toFixed(colonna.decimali ?? 2);
      if (colonna && colonna.tipo === "calc" && colonna.scala !== null && colonna.scala !== undefined) return String(arrotonda(v, colonna.scala));
      return String(arrotonda(v, 6));
    }
    return String(v);
  }

  /* =========================================================
     4. IL CALCOLO, UN PASSAGGIO ALLA VOLTA (per il fumetto)
     «…» = valore appena messo al posto della colonna
     ========================================================= */
  const PAROLA = v => v === null ? "NULL" : v ? "VERO" : "FALSO";
  const LOGICI = ["conf", "nullo", "tra", "in", "like", "not", "and", "or"];

  function traccia(n, ctx, colDi) {
    const cita = (v, col) => v === null ? "NULL" : typeof v === "number" ? mostra(v, col) : "'" + v + "'";
    // albero di lavoro: ogni nodo diventa "fatto" quando il suo valore è stato calcolato
    function prepara(x) {
      if (x.k === "lit") return { fatto: true, testo: x.tipo === "num" ? x.testo : cita(x.v) };
      if (x.k === "col") return { fatto: true, testo: "«" + cita(ctx.colonna(x), senzaZeri(colDi(x))) + "»" };
      if (x.k === "agg") return { fatto: true, testo: "«" + cita(ctx.aggregata(x), { tipo: "calc", scala: scala(x, colDi) }) + "»" };
      if (x.k === "par") { const a = prepara(x.a); return { par: true, figli: [a] }; }
      if (x.k === "and" || x.k === "or") {          // a AND b AND c: un solo passaggio
        const figli = [];
        (function raccogli(y) { if (y.k === x.k) { raccogli(y.a); raccogli(y.b); } else figli.push(prepara(y)); })(x);
        return { gen: "logico", nodo: x, figli: figli, scrivi: f => f.join(" " + x.k.toUpperCase() + " ") };
      }
      const no = x.neg && x.k !== "neg" ? "NOT " : "";
      const casi = {
        not:   () => ({ gen: "logico", figli: [prepara(x.a)], scrivi: f => "NOT " + f[0] }),
        neg:   () => ({ gen: "conto", figli: [prepara(x.a)], scrivi: f => "-" + f[0] }),
        bin:   () => ({ gen: "conto", figli: [prepara(x.a), prepara(x.b)], scrivi: f => f[0] + " " + x.op + " " + f[1] }),
        fun:   () => ({ gen: "conto", figli: x.args.map(prepara), scrivi: f => x.nome + "(" + f.join(", ") + ")" }),
        conf:  () => ({ gen: "conf", figli: [prepara(x.a), prepara(x.b)], scrivi: f => f[0] + " " + x.op + " " + f[1] }),
        nullo: () => ({ gen: "conf", figli: [prepara(x.a)], scrivi: f => f[0] + " IS " + no + "NULL" }),
        tra:   () => ({ gen: "conf", figli: [prepara(x.a), prepara(x.b), prepara(x.c)], scrivi: f => f[0] + " " + no + "BETWEEN " + f[1] + " AND " + f[2] }),
        like:  () => ({ gen: "conf", figli: [prepara(x.a), prepara(x.b)], scrivi: f => f[0] + " " + no + "LIKE " + f[1] }),
        in:    () => ({ gen: "conf", figli: [prepara(x.a)].concat(x.lista.map(prepara)), scrivi: f => f[0] + " " + no + "IN (" + f.slice(1).join(", ") + ")" })
      };
      const r = casi[x.k]();
      r.nodo = x;
      return r;
    }
    const albero = prepara(n);
    const scritto = t => t.testo !== undefined ? t.testo : t.par ? "(" + scritto(t.figli[0]) + ")" : t.scrivi(t.figli.map(scritto));
    const risolvi = function (t) {
      const v = valore(t.nodo, ctx);
      t.testo = "«" + (LOGICI.includes(t.nodo.k) ? PAROLA(vero(v)) : cita(v, { tipo: "calc", scala: scala(t.nodo, colDi) })) + "»";
      t.fatto = true;
    };
    const smarca = function (t) { if (t.testo) t.testo = t.testo.replace(/[«»]/g, ""); (t.figli || []).forEach(smarca); };
    const chiudiPar = function (t) { (t.figli || []).forEach(chiudiPar); if (t.par && t.figli[0].fatto) { t.testo = t.figli[0].testo; t.fatto = true; } };
    // tutti i nodi pronti di un certo genere (con i figli già calcolati)
    const pronti = function (t, generi, r) {
      if (t.fatto) return r;
      (t.figli || []).forEach(f => pronti(f, generi, r));
      if (!t.par && generi.includes(t.gen) && t.figli.every(f => f.fatto)) r.push(t);
      return r;
    };
    chiudiPar(albero);
    const passaggi = [scritto(albero)];
    let giri = 0;
    while (!albero.fatto && giri++ < 20) {
      smarca(albero);
      let scelti;
      // prima tutti i conti, poi tutti i confronti, poi AND/OR/NOT dall'interno verso l'esterno
      if (pronti(albero, ["conto"], []).length) {
        while ((scelti = pronti(albero, ["conto"], [])).length) { scelti.forEach(risolvi); chiudiPar(albero); }
      } else if ((scelti = pronti(albero, ["conf"], [])).length) { scelti.forEach(risolvi); chiudiPar(albero); }
      else { scelti = pronti(albero, ["logico"], []); scelti.forEach(risolvi); chiudiPar(albero); }
      passaggi.push(scritto(albero));
    }
    const ris = passaggi.pop().replace(/[«»]/g, "");
    return { passaggi: passaggi.length ? passaggi : [ris], ris: ris };
  }
  const senzaZeri = c => c && c.tipo === "dec" ? { tipo: "calc", scala: c.decimali ?? 2 } : c;

  function valutazione(n, ctx, colDi) {
    const t = traccia(n, ctx, colDi);
    const v = valore(n, ctx);
    if (LOGICI.includes(n.k) || n.k === "par") t.esito = vero(v);
    return t;
  }

  /* =========================================================
     5. L'ESECUZIONE, CLAUSOLA PER CLAUSOLA
     ========================================================= */
  const TROPPE = 14;            // oltre queste righe la JOIN ne mostra 4 una alla volta e il resto insieme
  const UNA_PER_VOLTA = 3;      // WHERE e HAVING: le prime 3 righe una alla volta, le altre insieme…
  const POCHE = 4;              // …ma con 4 righe o meno si mostrano tutte
  const quante = (n, uno, tanti) => n + " " + (n === 1 ? uno : tanti);
  const righeN = n => n === 0 ? "nessuna riga" : quante(n, "riga", "righe");
  const cod = t => "<code>" + esc(t) + "</code>";

  function copia(db) {
    const r = { titolo: db.titolo, tabelle: {} };
    Object.keys(db.tabelle).forEach(function (t) {
      const x = db.tabelle[t];
      r.tabelle[t] = { nomeRiga: x.nomeRiga, colonne: x.colonne, prossimo: x.prossimo || 1, contatore: Math.max(x.contatore || 0, ...x.righe.map(y => { const j = x.colonne.findIndex(c => c.auto); return j < 0 ? 0 : y[j]; })),
                       chiavi: x.chiavi ? x.chiavi.slice() : x.righe.map((_, i) => i + 1), righe: x.righe.map(y => y.slice()) };
      r.tabelle[t].prossimo = Math.max(0, ...r.tabelle[t].chiavi) + 1;
    });
    return r;
  }

  function trovaTabella(db, t) {
    const vero = Object.keys(db.tabelle).find(x => x.toLowerCase() === t.nome.toLowerCase());
    if (!vero) throw new ErroreSQL(1146, "Table '" + t.nome + "' doesn't exist",
      "La tabella " + cod(t.nome) + " non esiste. In questo database ci sono: " + Object.keys(db.tabelle).map(cod).join(", ") + ".", t.i, t.f);
    return vero;
  }

  // le colonne di una tabella, con l'alias con cui si possono chiamare
  function colonneDi(db, nomeTab, alias) {
    return db.tabelle[nomeTab].colonne.map((c, j) => ({
      id: (alias || nomeTab) + "." + c.nome, nome: c.nome, tab: alias || nomeTab, tabella: nomeTab, j: j,
      tipo: c.tipo, decimali: c.decimali, scala: c.scala, pk: Boolean(c.pk), fk: c.fk || null, nomeRiga: (db.tabelle[nomeTab].nomeRiga || []).includes(c.nome)
    }));
  }

  // un nome per parlare di una riga: «Il nome della rosa», «Elena Neri»
  function chiama(colonne, v) {
    const primo = colonne.findIndex(c => c.nomeRiga);
    if (primo < 0) return "";
    const tab = colonne[primo].tab;
    const p = colonne.map((c, i) => c.nomeRiga && c.tab === tab && v[i] !== null ? v[i] : null).filter(x => x !== null);
    return "«" + esc(p.join(" ")) + "»";
  }

  function trovaColonna(colonne, n, dove, altre) {
    const u = n.nome.toLowerCase();
    let r = [];
    colonne.forEach(function (c, i) {
      if (c.nome.toLowerCase() === u && (!n.tab || c.tab.toLowerCase() === n.tab.toLowerCase())) r.push(i);
    });
    if (r.length === 1) return r[0];
    if (r.length > 1) {
      const tab = r.map(i => colonne[i].tab);
      throw new ErroreSQL(1052, "Column '" + n.nome + "' in " + dove + " is ambiguous",
        "La colonna " + cod(n.nome) + " c'è in più tabelle, e MySQL non sa quale prendere. Scrivi da dove viene: " + tab.map(t => cod(t + "." + n.nome)).join(" oppure ") + ".", n.i, n.f);
    }
    const intero = (n.tab ? n.tab + "." : "") + n.nome;
    let spiega;
    const tabelle = [...new Set(colonne.map(c => c.tab))];
    if (altre && altre.alias && altre.alias.some(a => a && a.toLowerCase() === u) && !n.tab) {
      spiega = cod(n.nome) + " è un nome dato nel <code>SELECT</code>, ma il <code>WHERE</code> viene eseguito <strong>prima</strong> del <code>SELECT</code>: in quel momento il nome non esiste ancora.";
    } else if (n.tab && !tabelle.some(t => t.toLowerCase() === n.tab.toLowerCase())) {
      const vera = colonne.find(c => c.tabella.toLowerCase() === n.tab.toLowerCase());
      spiega = vera ? "Alla tabella " + cod(vera.tabella) + " hai dato l'alias " + cod(vera.tab) + ": da lì in poi si chiama solo " + cod(vera.tab) + ", quindi " + cod(vera.tab + "." + n.nome) + "."
                    : "Nella query non c'è nessuna tabella chiamata " + cod(n.tab) + ". Ci sono: " + tabelle.map(cod).join(", ") + ".";
    } else if (!colonne.length) {
      spiega = "Qui ci va un valore. Se " + cod(n.nome) + " è un testo, ci vogliono gli apici: " + cod("'" + n.nome + "'") + ".";
    } else {
      const qui = colonne.filter(c => !n.tab || c.tab.toLowerCase() === n.tab.toLowerCase());
      spiega = "La colonna " + cod(intero) + " non esiste. Le colonne disponibili sono: " + qui.map(c => cod(tabelle.length > 1 ? c.tab + "." + c.nome : c.nome)).join(", ") +
        ". Se invece è un testo, ci vogliono gli apici: " + cod("'" + n.nome + "'") + ".";
    }
    throw new ErroreSQL(1054, "Unknown column '" + intero + "' in " + dove, spiega, n.i, n.f);
  }

  // visita un albero di espressione
  function visita(n, f) {
    if (!n || typeof n !== "object") return;
    if (f(n) === false) return;
    ["a", "b", "c", "arg"].forEach(x => n[x] && visita(n[x], f));
    (n.lista || []).forEach(x => visita(x, f));
    (n.args || []).forEach(x => visita(x, f));
  }
  const contieneAggregate = n => { let r = false; visita(n, x => { if (x.k === "agg") r = true; }); return r; };

  /* ---------- Il registratore dei passi ---------- */
  function registratore(q, testo) {
    const passi = [];
    let fatte = {};
    return {
      passi: passi,
      fatta: function (id, quanto) { fatte = Object.assign({}, fatte, { [id]: quanto === "nessuna riga" ? "0 righe" : quanto }); },
      passo: function (p) {
        const c = q.clausole.find(x => x.id === p.clausola);
        if (c && !p.fuoco) p.fuoco = null;
        p.fatte = fatte;
        passi.push(p);
      }
    };
  }

  /* una tabella sulla scena.
     opz.stati: { idRiga: "esame" | "tenuta" | "scartata" | "nuova" | "spenta" }
     opz.usate: [indici di colonna]  celle in evidenza nella riga in esame
     opz.colonne: { indice: "scelta" | "esclusa" | "nuova" | "chiave" } */
  function vista(id, titolo, colonne, righe, opz) {
    const o = opz || {};
    const piu = new Set(colonne.map(c => c.tab).filter(Boolean)).size > 1;
    return {
      id: id, titolo: titolo, nota: o.nota || "", tipo: o.tipo || "",
      colonne: colonne.map((c, i) => ({ id: c.id || String(i), nome: c.nome, tab: piu ? c.tab : "", pk: c.pk, fk: Boolean(c.fk), num: ["int", "dec", "calc"].includes(c.tipo) && c.scala !== null,
                                        stato: (o.colonne || {})[i] || "" })),
      righe: righe.map(r => ({
        id: r.id, celle: r.v.map((v, i) => ({ t: mostra(v, colonne[i]), nullo: v === null })),
        stato: (o.stati || {})[r.id] || "", gruppo: r.gruppo === undefined ? null : r.gruppo,
        usate: (o.usateIn || {})[r.id] || ((o.stati || {})[r.id] && o.usate ? o.usate : [])
      }))
    };
  }

  /* ---------- WHERE e HAVING: una riga (o un gruppo) alla volta ---------- */
  function scorri(reg, s) {
    // s: { clausola, fuoco, espr, righe, colonne, ctx(riga), viste(stati, usate), nome(riga), colDi, tieni, scarta }
    const stati = {};
    const tenute = [];
    const usate = [];
    visita(s.espr, x => { if (x.k === "col") { const i = s.indice(x); if (i >= 0 && !usate.includes(i)) usate.push(i); } });
    const una = function (r) {
      const ctx = s.ctx(r);
      const val = valutazione(s.espr, ctx, s.colDi);
      const esito = vero(valore(s.espr, ctx));
      val.esito = esito;
      return { r: r, val: val, ok: esito === true, esito: esito };
    };
    // una riga si mostra da sola se è tra le prime, o se ha un esito mai visto finora
    // (la prima vera, la prima falsa, la prima NULL): sono quelle da non perdere
    const tutte = s.righe.map(una), visti = [], guarda = reg.guarda || [];
    tutte.forEach(function (u, i) {
      u.sola = tutte.length <= POCHE || i < UNA_PER_VOLTA || !visti.includes(u.esito) || Boolean(u.r.v && guarda.some(x => u.r.v.includes(x)));
      if (!visti.includes(u.esito)) visti.push(u.esito);
    });
    for (let i = 0; i < tutte.length;) {
      let j = i;
      while (j < tutte.length && !tutte[j].sola) j++;
      if (j - i > 1) {                               // un gruppo di righe, tutte in un passo
        const blocco = tutte.slice(i, j), inEsame = {};
        blocco.forEach(u => { inEsame[u.r.id] = "esame"; });
        const durante = s.viste(Object.assign({}, stati, inEsame), usate);
        blocco.forEach(function (u) { stati[u.r.id] = u.ok ? "tenuta" : "scartata"; if (u.ok) tenute.push(u.r); });
        reg.passo({ clausola: s.clausola, fuoco: s.fuoco, didascalia: s.insieme(blocco.length, blocco.filter(u => u.ok).length, j === tutte.length), durante: durante, viste: s.viste(Object.assign({}, stati), usate) });
        i = j;
        continue;
      }
      const u = tutte[i++];
      const durante = s.viste(Object.assign({}, stati, { [u.r.id]: "esame" }), usate, u.r);
      stati[u.r.id] = u.ok ? "tenuta" : "scartata";
      if (u.ok) tenute.push(u.r);
      reg.passo({ clausola: s.clausola, fuoco: s.fuoco, didascalia: s.frase(u.r, u), valuta: u.val, durante: durante, viste: s.viste(Object.assign({}, stati), usate, u.r) });
    }
    return { tenute: tenute, stati: stati };
  }

  /* ---------- FROM e JOIN ---------- */
  function daTabelle(q, db, reg) {
    const alias = new Set();
    q.da.forEach(function (t) {
      t.vera = trovaTabella(db, t);
      const a = (t.alias || t.vera).toLowerCase();
      if (alias.has(a)) throw new ErroreSQL(1066, "Not unique table/alias: '" + (t.alias || t.nome) + "'", "Due tabelle hanno lo stesso nome nella query: dai a ognuna un alias diverso con <code>AS</code>.", t.i, t.f);
      alias.add(a);
      t.colonne = colonneDi(db, t.vera, t.alias);
    });
    // controllo di tutte le condizioni ON prima di partire
    let col = q.da[0].colonne.slice();
    q.da.slice(1).forEach(function (t) {
      col = col.concat(t.colonne);
      t.fin = col.length;
      if (t.join.su) visita(t.join.su, x => {
        if (x.k === "agg") throw new ErroreSQL(1111, "Invalid use of group function", "In <code>ON</code> non ci vanno le funzioni di aggregazione.", x.i, x.f);
        if (x.k === "col") x.pos = trovaColonna(col, x, "'on clause'");
      });
    });
    return col;
  }
  const righeTabella = (db, t) => db.tabelle[t.vera].righe.map((v, i) => ({ id: (t.alias || t.vera) + ":" + db.tabelle[t.vera].chiavi[i], v: v.slice() }));
  const titoloTab = t => t.vera + (t.alias ? " (" + t.alias + ")" : "");

  function eseguiFrom(q, db, reg) {
    const prima = q.da[0];
    let righe = righeTabella(db, prima), colonne = prima.colonne;
    const soloUna = q.da.length === 1;
    const cFrom = q.clausole.find(c => c.id === "from");
    reg.passo({
      clausola: "from", fuoco: [prima.i, prima.f],
      didascalia: "Si parte dal <code>FROM</code>: si prende la tabella " + cod(prima.vera) + ", " +
        (righe.length ? "con <strong>tutte</strong> le sue " + quante(righe.length, "riga", "righe") : "che è <strong>vuota</strong>") + (soloUna ? " e tutte le sue " + colonne.length + " colonne" : "") + "." +
        (prima.alias ? " Nella query si chiama " + cod(prima.alias) + "." : ""),
      viste: [vista("lavoro", titoloTab(prima), colonne, righe)]
    });
    reg.fatta("from", righeN(righe.length));
    for (let k = 1; k < q.da.length; k++) {
      const r = unisci(q, db, reg, q.da[k], colonne, righe, k);
      colonne = r.colonne; righe = r.righe;
    }
    return { colonne: colonne, righe: righe };
  }

  function unisci(q, db, reg, t, colSx, righeSx, k) {
    const j = t.join, id = j.id, su = j.su;
    const righeDx = righeTabella(db, t), colDx = t.colonne;
    const colonne = colSx.concat(colDx);
    const titoloSx = k === 1 ? titoloTab(q.da[0]) : "Righe fin qui";
    const fuoco = su ? [su.i, su.f] : [j.i, j.f];
    const nomeSx = k === 1 ? q.da[0].vera : "delle righe fin qui", nomeDx = t.vera;
    const colDi = n => colonne[n.pos];
    const colDes = colDx.length, base = colSx.length;
    const ctx = v => ({ colonna: n => v[n.pos] });
    const vale = (a, b) => !su || vero(valore(su, ctx(a.v.concat(b.v)))) === true;
    // condizione semplice: colonna di sinistra = colonna di destra
    let semplice = null;
    let nodo = su; while (nodo && nodo.k === "par") nodo = nodo.a;
    if (nodo && nodo.k === "conf" && nodo.op === "=" && nodo.a.k === "col" && nodo.b.k === "col") {
      const x = nodo.a.pos, y = nodo.b.pos;
      if (x < base && y >= base) semplice = { sx: x, dx: y - base }; else if (y < base && x >= base) semplice = { sx: y, dx: x - base };
    }
    const vuotaDx = colDx.map(() => null), vuotaSx = colSx.map(() => null);
    const inverti = j.tipo === "right";
    const guida = inverti ? righeDx : righeSx, altra = inverti ? righeSx : righeDx;
    const idGuida = inverti ? "destra" : "lavoro", idAltra = inverti ? "lavoro" : "destra";
    const esterna = j.tipo === "left" || j.tipo === "right";
    const uniti = [];
    const statiG = {}, trovateA = {};
    const NOMI = { inner: "INNER JOIN", left: "LEFT JOIN", right: "RIGHT JOIN", cross: "CROSS JOIN" };
    const senzaFiltro = !su;

    const scena = (statiGuida, statiAltra, nuove, usateG, usateA) => {
      const sG = { stati: statiGuida, usateIn: usateG || {}, colonne: {} }, sA = { stati: statiAltra, usateIn: usateA || {}, colonne: {} };
      const vSx = vista("lavoro", titoloSx, colSx, righeSx, inverti ? sA : sG);
      const vDx = vista("destra", titoloTab(t), colDx, righeDx, inverti ? sG : sA);
      const r = [vSx, vDx];
      if (uniti.length) {
        const st = {}; (nuove || []).forEach(x => { st[x] = "nuova"; });
        r.push(vista("unione", "Risultato della JOIN", colonne, uniti, { stati: st, tipo: "sotto" }));
      } else r.push({ id: "unione", titolo: "Risultato della JOIN", colonne: [], righe: [], vuota: "ancora nessuna riga", tipo: "sotto", nota: "" });
      return r;
    };

    let intro;
    if (senzaFiltro) intro = (j.virgola ? "Due tabelle separate da una virgola: " : "<code>CROSS JOIN</code>: ") + "<strong>ogni riga</strong> della prima si combina con <strong>tutte</strong> le righe della seconda. È il <strong>prodotto cartesiano</strong>: " + righeSx.length + " × " + righeDx.length + " = " + righeSx.length * righeDx.length + " righe.";
    else if (semplice) intro = "Si aggiunge la tabella " + cod(nomeDx) + ". Per ogni riga di " + (inverti ? cod(nomeDx) : k === 1 ? cod(nomeSx) : "sinistra") + " si cercano, nell'altra tabella, le righe che rispettano la condizione dopo <code>ON</code>: " + cod(su && q.testo.slice(su.i, su.f)) + ".";
    else intro = "Si aggiunge la tabella " + cod(nomeDx) + ". Per ogni riga si cercano, nell'altra tabella, le righe per cui è vera la condizione dopo <code>ON</code>.";
    if (j.tipo === "cross" && su || j.tipo === "inner" && senzaFiltro) intro = intro.replace("<code>CROSS JOIN</code>: ", "Una <code>JOIN</code> senza <code>ON</code>: ");
    reg.passo({ clausola: id, fuoco: [j.i, j.f], didascalia: intro, viste: scena({}, {}, []) });

    const insieme = guida.length > TROPPE;
    // dalla seconda JOIN il meccanismo è già chiaro: 3 righe, poi il resto insieme (ma chi non trova niente si vede)
    let saltate = 0, vistoVuoto = false, stA0 = {}, nuove0 = [];
    const svuota = function (ultime) {
      if (!saltate) return;
      reg.passo({ clausola: id, fuoco: fuoco, didascalia: "Lo stesso si fa per " + (saltate === 1 ? "un'altra riga." : (ultime ? "le altre " : "altre ") + saltate + " righe."), viste: scena(Object.assign({}, statiG), {}, nuove0) });
      saltate = 0; nuove0 = [];
    };
    guida.forEach(function (g, n) {
      const trovate = altra.filter(a => inverti ? vale(a, g) : vale(g, a));
      const nuove = [];
      const componi = (a, b) => ({ id: a.id + "|" + b.id, v: a.v.concat(b.v) });
      const vuoto = !trovate.length;
      const mostraPasso = insieme ? n < 4 : k === 1 || guida.length <= POCHE || n < UNA_PER_VOLTA || vuoto && !vistoVuoto;
      if (vuoto) vistoVuoto = true;
      if (mostraPasso && !insieme) svuota(false);
      const usG = {}, usA = {};
      if (semplice) { usG[g.id] = [inverti ? semplice.dx : semplice.sx]; trovate.forEach(a => { usA[a.id] = [inverti ? semplice.sx : semplice.dx]; }); }
      const stA = {}; trovate.forEach(a => { stA[a.id] = "trovata"; trovateA[a.id] = true; });
      const durante = mostraPasso ? scena(Object.assign({}, statiG, { [g.id]: "esame" }), {}, [], usG, {}) : null;
      trovate.forEach(function (a) { const r = inverti ? componi(a, g) : componi(g, a); uniti.push(r); nuove.push(r.id); });
      if (!trovate.length && esterna) {
        const r = inverti ? componi({ id: "vuota", v: vuotaSx }, g) : componi(g, { id: "vuota", v: vuotaDx });
        uniti.push(r); nuove.push(r.id);
      }
      const stG = Object.assign({}, statiG, { [g.id]: "esame" });
      statiG[g.id] = trovate.length || esterna ? "" : "scartata";
      if (!mostraPasso) { saltate++; nuove0.push(...nuove); return; }
      const nome = chiama(inverti ? colDx : colSx, g.v);
      let frase, valuta = null;
      if (senzaFiltro) frase = nome + " si combina con tutte e " + altra.length + " le righe di " + cod(inverti ? nomeSx : nomeDx) + ": " + (nuove.length === 1 ? "una riga nuova" : nuove.length + " righe nuove") + ".";
      else if (semplice) {
        const cG = (inverti ? colDx : colSx)[inverti ? semplice.dx : semplice.sx], cA = (inverti ? colSx : colDx)[inverti ? semplice.sx : semplice.dx];
        const v = g.v[inverti ? semplice.dx : semplice.sx];
        const vt = cod(mostra(v, cG));
        const cosa = nome + ": " + cod(cG.nome) + " vale " + vt + ". ";
        if (trovate.length) {
          frase = cosa + "In " + cod(cA.tab + "." + cA.nome) + " " + (trovate.length === 1 ? "c'è una riga con lo stesso valore, " + chiama(inverti ? colSx : colDx, trovate[0].v) + ": le due righe si uniscono."
                : "ci sono " + trovate.length + " righe con lo stesso valore: si formano <strong>" + trovate.length + " righe</strong>.");
          const vv = mostra(v, cG), q1 = typeof v === "string" ? "'" + vv + "'" : vv;
          valuta = { passaggi: ["«" + q1 + "» = «" + q1 + "»"], ris: "VERO", esito: true };
        } else {
          frase = cosa + (v === null ? "<code>NULL</code> non è uguale a nessun valore: " : "Nessuna riga ha quel valore in " + cod(cA.tab + "." + cA.nome) + ": ") +
            (esterna ? "la <code>" + NOMI[j.tipo] + "</code> tiene <strong>lo stesso</strong> la riga e riempie le altre colonne con <code>NULL</code>." : "la riga <strong>resta fuori</strong> dal risultato.");
        }
      } else frase = nome + ": la condizione è vera per " + righeN(trovate.length) + (trovate.length ? "." : esterna ? ": la riga resta, con <code>NULL</code> nelle altre colonne." : ": la riga resta fuori.");
      const legami = trovate.length && altra.length <= TROPPE ? trovate.map(a => ({ da: [idGuida, g.id, semplice ? (inverti ? semplice.dx : semplice.sx) : -1], a: [idAltra, a.id, semplice ? (inverti ? semplice.sx : semplice.dx) : -1] })) : [];
      if (!trovate.length && !esterna) stG[g.id] = "scartata";
      reg.passo({ clausola: id, fuoco: fuoco, didascalia: frase, valuta: valuta, durante: durante, viste: scena(stG, stA, nuove, usG, usA), legami: legami });
    });
    svuota(true);

    // chi è rimasto fuori
    const statiA = {}; altra.forEach(a => { if (!trovateA[a.id] && !senzaFiltro) statiA[a.id] = "scartata"; });
    const fuoriA = altra.filter(a => statiA[a.id]), fuoriG = guida.filter(g => statiG[g.id] === "scartata");
    if (fuoriA.length || fuoriG.length) {
      const elenco = (x, c) => x.length > 4 ? x.length + " righe" : x.map(r => chiama(c, r.v)).join(", ");
      const p = [];
      if (fuoriG.length) p.push("di " + cod(inverti ? nomeDx : (k === 1 ? nomeSx : "sinistra")) + ": " + elenco(fuoriG, inverti ? colDx : colSx));
      if (fuoriA.length) p.push("di " + cod(inverti ? nomeSx : nomeDx) + ": " + elenco(fuoriA, inverti ? colSx : colDx));
      reg.passo({ clausola: id, fuoco: [j.i, j.f], didascalia: "Restano <strong>fuori</strong> le righe senza collegamento " + p.join("; ") + "." +
        (esterna ? " La <code>" + NOMI[j.tipo] + "</code> tiene tutte le righe della tabella di " + (inverti ? "destra" : "sinistra") + "; dell'altra, solo quelle collegate." : ""), viste: scena(statiG, statiA, []) });
    }
    const righe = uniti.slice();
    reg.passo({ clausola: id, fuoco: [j.i, j.f],
      didascalia: "Da qui in poi si lavora su <strong>una sola tabella</strong>, con le colonne di tutte e due: " + righeN(righe.length) + " e " + colonne.length + " colonne.",
      viste: [vista("unione", "Risultato della JOIN", colonne, righe)] });
    reg.fatta(id, righeN(righe.length));
    return { colonne: colonne, righe: righe };
  }

  /* ---------- SELECT ---------- */
  function eseguiSelect(q, db, reg) {
    const testo = q.testo;
    // a) si controllano i nomi, come fa MySQL prima di cominciare
    let colonne = q.da.length ? daTabelle(q, db, reg) : [];
    const voci = [];      // le colonne del risultato
    q.lista.forEach(function (v) {
      if (v.espr.k === "tutte") {
        const n = v.espr;
        if (!q.da.length) throw new ErroreSQL(1096, "No tables used", "L'asterisco vuol dire «tutte le colonne»: serve il <code>FROM</code> con una tabella.", n.i, n.f);
        let qui = colonne.map((c, i) => i);
        if (n.tab) {
          qui = qui.filter(i => colonne[i].tab.toLowerCase() === n.tab.toLowerCase());
          if (!qui.length) throw new ErroreSQL(1051, "Unknown table '" + n.tab + "'", "Nella query non c'è nessuna tabella chiamata " + cod(n.tab) + ".", n.i, n.f);
        }
        qui.forEach(i => voci.push({ espr: { k: "col", pos: i, nome: colonne[i].nome, tab: colonne[i].tab, i: n.i, f: n.f }, nome: colonne[i].nome, alias: null, i: v.i, f: v.f, stella: true }));
      } else voci.push({ espr: v.espr, nome: v.alias || nomeVoce(v.espr, testo), alias: v.alias, senzaAs: v.senzaAs, i: v.i, f: v.f });
    });
    const alias = q.lista.map(v => v.alias);
    const risolvi = (n, dove, extra) => visita(n, function (x) { if (x.k === "col" && x.pos === undefined) x.pos = trovaColonna(colonne, x, dove, extra); });
    const senzaAggregate = (n, dove) => visita(n, function (x) {
      if (x.k === "agg") throw new ErroreSQL(1111, "Invalid use of group function",
        dove === "WHERE" ? "Il <code>WHERE</code> controlla le righe <strong>una per una, prima</strong> del raggruppamento: " + cod(testo.slice(x.i, x.f)) + " in quel momento non esiste ancora. Per filtrare i gruppi si usa <code>HAVING</code>, dopo <code>GROUP BY</code>."
                         : "Una funzione di aggregazione non può stare in <code>" + dove + "</code>.", x.i, x.f);
    });
    const annidate = n => visita(n, function (x) { if (x.k === "agg" && x.arg && contieneAggregate(x.arg)) throw new ErroreSQL(1111, "Invalid use of group function", "Una funzione di aggregazione non può contenerne un'altra.", x.i, x.f); });
    voci.forEach(v => { risolvi(v.espr, "'field list'"); annidate(v.espr); });
    if (q.dove) { risolvi(q.dove, "'where clause'", { alias: alias }); senzaAggregate(q.dove, "WHERE"); }
    // GROUP BY: colonna, alias o posizione
    q.gruppi = q.gruppi.map(function (g) {
      let x = g;
      if (x.k === "lit" && x.tipo === "num") { const v = voci[x.v - 1]; if (!v) throw new ErroreSQL(1054, "Unknown column '" + x.v + "' in 'group statement'", "Nel <code>SELECT</code> non c'è una colonna numero " + x.v + ".", x.i, x.f); return Object.assign({}, v.espr, { i: g.i, f: g.f }); }
      if (x.k === "col" && !x.tab && !colonne.some(c => c.nome.toLowerCase() === x.nome.toLowerCase())) {
        const v = voci.find(y => y.alias && y.alias.toLowerCase() === x.nome.toLowerCase());
        if (v) { if (contieneAggregate(v.espr)) throw new ErroreSQL(1056, "Can't group on '" + x.nome + "'", "Non si può raggruppare per il risultato di un'aggregazione.", x.i, x.f); return Object.assign({}, v.espr, { i: g.i, f: g.f }); }
      }
      if (contieneAggregate(x)) throw new ErroreSQL(1111, "Invalid use of group function", "Nel <code>GROUP BY</code> ci va la colonna per cui raggruppare, non una funzione di aggregazione.", x.i, x.f);
      risolvi(x, "'group statement'");
      return x;
    });
    // HAVING: alias del SELECT, colonne del SELECT o del GROUP BY, aggregate
    if (q.avendo) {
      annidate(q.avendo);
      (function cerca(n, dentro) {
        visita(n, function (x) {
          if (x.k === "agg" && x.arg) { risolvi(x.arg, "'having clause'"); return false; }
          if (x.k === "col") {
            const v = voci.findIndex(y => !x.tab && y.alias && y.alias.toLowerCase() === x.nome.toLowerCase());
            if (v >= 0) { x.voce = v; return false; }
            const possibili = colonne.map((c, i) => i).filter(i => voci.some(y => y.espr.k === "col" && y.espr.pos === i) || q.gruppi.some(g => g.k === "col" && g.pos === i));
            const p = possibili.filter(i => colonne[i].nome.toLowerCase() === x.nome.toLowerCase() && (!x.tab || colonne[i].tab.toLowerCase() === x.tab.toLowerCase()));
            if (p.length) { x.pos = p[0]; return false; }
            trovaColonna(colonne, x, "'having clause'");
            throw new ErroreSQL(1054, "Unknown column '" + (x.tab ? x.tab + "." : "") + x.nome + "' in 'having clause'",
              "In <code>HAVING</code> si possono usare le funzioni di aggregazione e le colonne del <code>GROUP BY</code>. Per filtrare le righe con " + cod(x.nome) + " si usa <code>WHERE</code>.", x.i, x.f);
          }
        });
      })(q.avendo);
    }
    // ORDER BY: posizione, alias, colonna, espressione
    q.ordine.forEach(function (o) {
      const x = o.espr;
      if (x.k === "lit" && x.tipo === "num") { if (!voci[x.v - 1]) throw new ErroreSQL(1054, "Unknown column '" + x.v + "' in 'order clause'", "Nel <code>SELECT</code> non c'è una colonna numero " + x.v + ".", x.i, x.f); o.voce = x.v - 1; return; }
      if (x.k === "col" && !x.tab) { const v = voci.findIndex(y => (y.alias || "").toLowerCase() === x.nome.toLowerCase()); if (v >= 0) { o.voce = v; return; } }
      annidate(x);
      visita(x, function (y) { if (y.k === "col") { const v = voci.findIndex(z => !y.tab && (z.alias || "").toLowerCase() === y.nome.toLowerCase()); if (v >= 0 && y !== x && !colonne.some(c => c.nome.toLowerCase() === y.nome.toLowerCase())) y.voce = v; else y.pos = trovaColonna(colonne, y, "'order clause'"); } });
      if (x.k === "col") { const v = voci.findIndex(y => y.espr.k === "col" && y.espr.pos === x.pos); if (v >= 0) o.voce = v; }
    });

    const aggregata = q.gruppi.length > 0 || voci.some(v => contieneAggregate(v.espr)) || Boolean(q.avendo && contieneAggregate(q.avendo)) || q.ordine.some(o => contieneAggregate(o.espr));
    const colDi = n => n.voce !== undefined ? { tipo: "calc", scala: scala(voci[n.voce].espr, colDi) } : colonne[n.pos];
    const contesto = (riga, gruppo) => {
      const ctx = {
        riga: riga, gruppo: gruppo,
        colonna: n => n.voce !== undefined ? valore(voci[n.voce].espr, ctx) : riga ? riga.v[n.pos] : null,
        aggregata: n => aggrega(n, n.arg ? gruppo.map(r => valore(n.arg, { colonna: m => r.v[m.pos] })) : [], gruppo.length)
      };
      return ctx;
    };

    // b) si parte
    reg.passo({ clausola: null, didascalia: q.inizio || "La query è pronta. I numeri a sinistra della query dicono in che <strong>ordine</strong> si eseguono le clausole: premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.", viste: [], vuota: true });
    let righe;
    if (q.da.length) { const r = eseguiFrom(q, db, reg); colonne = r.colonne; righe = r.righe; }
    else righe = [{ id: "sola", v: [] }];
    const titolo = q.da.length === 1 ? titoloTab(q.da[0]) : "Risultato della JOIN";
    const idV = q.da.length === 1 ? "lavoro" : "unione";

    // WHERE
    if (q.dove) {
      const tutte = righe;
      const s = scorri(reg, {
        clausola: "where", fuoco: [q.dove.i, q.dove.f], espr: q.dove, righe: righe, indice: n => n.pos, colDi: colDi,
        ctx: r => contesto(r),
        viste: (stati, usate, r) => [vista(idV, titolo, colonne, tutte, { stati: stati, usateIn: r ? { [r.id]: usate } : {} })],
        insieme: (n, si, ultime) => "Lo stesso controllo si fa sulle " + (ultime ? "altre " : "") + "<strong>" + n + " righe</strong>" + (ultime ? "" : " successive") + ": " + (si === n ? "restano tutte." : si === 0 ? "vengono tutte scartate." : (si === 1 ? "una resta" : si + " restano") + ", " + (n - si === 1 ? "una viene scartata." : n - si + " vengono scartate.")),
        frase: function (r, u) {
          const n = chiama(colonne, r.v);
          const esito = vero(valore(q.dove, contesto(r)));
          return n + ": " + (esito === true ? "la condizione è <strong>vera</strong>, la riga resta."
            : esito === false ? "la condizione è <strong>falsa</strong>, la riga viene scartata."
            : "con un <code>NULL</code> il confronto non è né vero né falso: dà <code>NULL</code>. Il <code>WHERE</code> tiene solo le righe con la condizione vera, quindi la riga viene <strong>scartata</strong>.");
        }
      });
      righe = s.tenute;
      reg.fatta("where", righeN(righe.length));
      reg.passo({ clausola: "where", fuoco: [q.dove.i, q.dove.f],
        didascalia: tutte.length === 0 ? "Non ci sono righe da controllare." : righe.length === tutte.length ? "La condizione è vera per tutte le righe: ne restano " + righe.length + " su " + tutte.length + "."
          : righe.length === 0 ? "Nessuna riga rispetta la condizione: non resta <strong>niente</strong>. Non è un errore: il risultato è vuoto."
          : (righe.length === 1 ? "Resta <strong>1 riga</strong>" : "Restano <strong>" + righe.length + " righe</strong>") + " su " + tutte.length + ". Questa operazione si chiama <strong>selezione</strong>.",
        durante: [vista(idV, titolo, colonne, tutte, { stati: s.stati })], viste: [vista(idV, titolo, colonne, righe)] });
    }

    // GROUP BY e HAVING
    let gruppi = null;
    if (aggregata) {
      gruppi = [];
      const perGruppo = q.gruppi;
      righe.forEach(function (r) {
        const chiave = perGruppo.map(g => valore(g, contesto(r)));
        let g = gruppi.find(x => x.chiave.every((v, i) => v === null ? chiave[i] === null : chiave[i] !== null && confronta(v, chiave[i]) === 0));
        if (!g) gruppi.push(g = { chiave: chiave, righe: [] });
        g.righe.push(r);
      });
      if (!perGruppo.length && !gruppi.length) gruppi.push({ chiave: [], righe: [] });
      gruppi.forEach((g, i) => { g.n = i; g.righe.forEach(r => { r.gruppo = i; }); });
      if (perGruppo.length) {
        const colG = {}; perGruppo.forEach(g => visita(g, x => { if (x.k === "col") colG[x.pos] = "chiave"; }));
        const cosa = perGruppo.map(g => cod(testo.slice(g.i, g.f))).join(" e ");
        const neutre = righe.map(r => ({ id: r.id, v: r.v }));
        reg.passo({ clausola: "group", fuoco: [perGruppo[0].i, perGruppo[perGruppo.length - 1].f],
          didascalia: righe.length ? "Si guarda " + cosa + ": le righe con lo <strong>stesso valore</strong> fanno parte dello stesso gruppo." : "Non ci sono righe, quindi non si forma nessun gruppo.",
          durante: [vista(idV, titolo, colonne, neutre, { colonne: colG })], viste: [vista(idV, titolo, colonne, righe, { colonne: colG })] });
        righe = [].concat(...gruppi.map(g => g.righe));
        if (righe.length) reg.passo({ clausola: "group", fuoco: [perGruppo[0].i, perGruppo[perGruppo.length - 1].f],
          didascalia: "Le righe si raccolgono in <strong>" + quante(gruppi.length, "gruppo", "gruppi") + "</strong>. Da qui in poi ogni gruppo diventerà <strong>una sola riga</strong> del risultato.",
          viste: [vista(idV, titolo, colonne, righe, { colonne: colG, tipo: "gruppi" })] });
        reg.fatta("group", quante(gruppi.length, "gruppo", "gruppi"));
      }
    }
    const tipoG = q.gruppi.length ? "gruppi" : "";
    const vGruppi = (stati, usateIn, col) => vista(idV, titolo, colonne, righe, { stati: stati, usateIn: usateIn, tipo: tipoG, colonne: col });
    const nomeGruppo = g => g.chiave.length ? "Gruppo " + g.chiave.map((v, i) => cod(mostra(v, colDi1(q.gruppi[i])))).join(", ") : "Tutta la tabella è un unico gruppo";
    const colDi1 = g => g.k === "col" ? senzaZeri(colonne[g.pos]) : { tipo: "calc", scala: scala(g, colDi) };

    if (q.avendo) {
      const elementi = aggregata ? gruppi.map(g => ({ id: "g" + g.n, g: g })) : righe.map(r => ({ id: r.id, r: r }));
      const ctxE = x => x.g ? contesto(x.g.righe[0] || null, x.g.righe) : contesto(x.r);
      const espandi = function (stati) { const o = {}; elementi.forEach(x => { if (stati[x.id]) (x.g ? x.g.righe : [x.r]).forEach(r => { o[r.id] = stati[x.id]; }); }); return o; };
      const s = scorri(reg, {
        clausola: "having", fuoco: [q.avendo.i, q.avendo.f], espr: q.avendo, righe: elementi, indice: n => n.voce !== undefined ? -1 : n.pos, colDi: colDi, ctx: ctxE,
        insieme: (n, si) => "Lo stesso controllo si fa su altri " + n + " gruppi: " + (si === n ? "restano tutti." : si === 0 ? "vengono tutti scartati." : si + " su " + n + " restano."),
        viste: stati => [aggregata ? vGruppi(espandi(stati)) : vista(idV, titolo, colonne, righe, { stati: espandi(stati) })],
        frase: function (x, u) {
          const pezzo = [];
          visita(q.avendo, y => { if (y.k === "agg") pezzo.push(cod(testo.slice(y.i, y.f)) + " vale " + mostra(aggregaIn(y, ctxE(x)), { tipo: "calc", scala: scala(y, colDi) })); else if (y.k === "col" && y.voce !== undefined) pezzo.push(cod(y.nome) + " vale " + mostra(valore(y, ctxE(x)), colDi(y))); });
          const n = x.g ? nomeGruppo(x.g) : chiama(colonne, x.r.v);
          return n + (pezzo.length ? ": " + [...new Set(pezzo)].join(", ") : "") + ". La condizione è " + (u.ok ? "<strong>vera</strong>: " + (x.g ? "il gruppo resta." : "la riga resta.") : "<strong>" + (u.val.ris === "NULL" ? "NULL" : "falsa") + "</strong>: " + (x.g ? "<strong>tutto il gruppo</strong> viene scartato." : "la riga viene scartata."));
        }
      });
      const primaR = aggregata ? vGruppi(espandi(s.stati)) : vista(idV, titolo, colonne, righe, { stati: espandi(s.stati) });
      const n0 = elementi.length;
      if (aggregata) { gruppi = s.tenute.map(x => x.g); righe = [].concat(...gruppi.map(g => g.righe)); }
      else righe = s.tenute.map(x => x.r);
      const n1 = s.tenute.length;
      reg.fatta("having", aggregata ? n1 === 0 ? "0 gruppi" : quante(n1, "gruppo", "gruppi") : righeN(n1));
      reg.passo({ clausola: "having", fuoco: [q.avendo.i, q.avendo.f],
        didascalia: (n1 === 1 ? "Resta " : "Restano ") + (aggregata ? n1 === 0 ? "zero gruppi" : quante(n1, "gruppo", "gruppi") : righeN(n1)) + " su " + n0 + "." + (aggregata ? " <code>HAVING</code> filtra i <strong>gruppi</strong>, dopo il raggruppamento; <code>WHERE</code> filtra le <strong>righe</strong>, prima." : ""),
        durante: [primaR], viste: [aggregata ? vGruppi({}) : vista(idV, titolo, colonne, righe)] });
    }

    // SELECT
    const colRis = voci.map(function (v, i) {
      const c = v.espr.k === "col" ? colonne[v.espr.pos] : null;
      return c ? { id: "r" + i, nome: v.nome, tab: "", tipo: c.tipo, pk: false, fk: null, nomeRiga: c.nomeRiga, scala: c.scala }
               : { id: "r" + i, nome: v.nome, tab: "", tipo: "calc", scala: scala(v.espr, colDi), pk: false, fk: null };
    });
    const fuocoS = [q.lista[0].i, q.lista[q.lista.length - 1].f];
    let uscita;
    let avviso = "";
    if (aggregata) {
      uscita = [];
      // colonne né raggruppate né aggregate: in un gruppo possono avere valori diversi
      const dipende = function (n) {
        let r = null;
        (function cerca(x) {
          if (r || q.gruppi.some(g => stesso(g, x))) return;
          if (x.k === "agg") return;
          if (x.k === "col") {
            const c = colonne[x.pos];
            const pk = colonne.map((y, i) => y.tab === c.tab && y.pk ? i : -1).filter(i => i >= 0);
            if (pk.length && pk.every(i => q.gruppi.some(g => g.k === "col" && g.pos === i))) return;
            r = x; return;
          }
          ["a", "b", "c"].forEach(y => x[y] && cerca(x[y])); (x.lista || []).concat(x.args || []).forEach(y => y.k && cerca(y));
        })(n);
        return r;
      };
      const libera = voci.map(v => dipende(v.espr)).find(Boolean);
      const diverse = libera && gruppi.some(g => g.righe.some(r => (x => x === null || x !== 0)(confronta(r.v[libera.pos], g.righe[0].v[libera.pos])) && !(r.v[libera.pos] === null && g.righe[0].v[libera.pos] === null)));
      if (diverse) avviso = "Attenzione a " + cod(libera.nome) + ": non è nel <code>GROUP BY</code> né in una funzione di aggregazione, e nel gruppo ha <strong>valori diversi</strong>. MySQL dà errore; MariaDB, quello di XAMPP, ne mostra uno solo, preso da una riga qualsiasi: <strong>non è un dato affidabile</strong>.";
      if (gruppi.length === 0) reg.passo({ clausola: "select", fuoco: fuocoS, didascalia: "Non c'è nessun gruppo: il risultato è vuoto.", viste: [vista("risultato", "Risultato", colRis, [])] });
      gruppi.forEach(function (g) {
        const ctx = contesto(g.righe[0] || null, g.righe);
        const r = { id: "g" + g.n, v: voci.map(v => valore(v.espr, ctx)), gruppo: q.gruppi.length ? g.n : undefined, ctx: ctx };
        const stati = {}, usateIn = {}, us = [];
        voci.forEach(v => visita(v.espr, x => { if (x.k === "col" && !us.includes(x.pos)) us.push(x.pos); }));
        g.righe.forEach(x => { stati[x.id] = "gruppo-attivo"; usateIn[x.id] = us; });
        const elenco = [];
        const fatti = new Set();
        voci.forEach(v => visita(v.espr, function (x) { if (x.k === "agg") { const t = testo.slice(x.i, x.f); if (!fatti.has(t)) { fatti.add(t); elenco.push(contoAggregata(x, t, ctx)); } } }));
        voci.forEach(v => { if (contieneAggregate(v.espr) && v.espr.k !== "agg") { const t = traccia(v.espr, ctx, colDi); elenco.push({ testo: t.passaggi[0].replace(/[«»]/g, ""), ris: t.ris }); } });
        const durante = [vGruppi(stati, usateIn), vista("risultato", "Risultato", colRis, uscita)];
        uscita.push(r);
        reg.passo({ clausola: "select", fuoco: fuocoS, valuta: elenco.length ? { elenco: elenco } : null,
          didascalia: nomeGruppo(g) + (g.chiave.length ? " (" + righeN(g.righe.length) + ")" : g.righe.length ? ", di " + righeN(g.righe.length) : ", ed è vuoto") + ": si calcola " + (elenco.length ? "ogni funzione del <code>SELECT</code>" : "il valore delle colonne del <code>SELECT</code>") + ", e nel risultato si aggiunge <strong>una riga</strong>.",
          durante: durante, viste: [vGruppi(stati, usateIn), vista("risultato", "Risultato", colRis, uscita, { stati: { [r.id]: "nuova" } })] });
      });
      if (avviso) reg.passo({ clausola: "select", fuoco: [libera.i, libera.f], didascalia: avviso, avviso: true, viste: [vGruppi({}, {}, { [libera.pos]: "sospetta" }), vista("risultato", "Risultato", colRis, uscita, { colonne: { [voci.findIndex(v => dipende(v.espr))]: "sospetta" } })] });
    } else {
      uscita = righe.map(r => { const ctx = contesto(r); return { id: r.id, v: voci.map(v => valore(v.espr, ctx)), ctx: ctx }; });
      const calcolate = voci.map((v, i) => i).filter(i => voci[i].espr.k !== "col");
      const scelte = voci.filter(v => v.espr.k === "col").map(v => v.espr.pos);
      const tutteLe = q.lista.length === 1 && q.lista[0].espr.k === "tutte" && !q.lista[0].espr.tab;
      const statoCol = {}; colonne.forEach((c, i) => { statoCol[i] = scelte.includes(i) ? "scelta" : "esclusa"; });
      if (!tutteLe && q.da.length && scelte.length) {
        const n = new Set(scelte).size;
        reg.passo({ clausola: "select", fuoco: fuocoS, didascalia: "Ora il <code>SELECT</code>: " + (n === 1 ? "si tiene solo la colonna " : "si tengono solo le colonne ") + [...new Set(scelte)].map(i => cod(colonne[i].nome)).join(", ") + ". Questa operazione si chiama <strong>proiezione</strong>.",
          viste: [vista(idV, titolo, colonne, righe, { colonne: statoCol })] });
      }
      // una colonna calcolata alla volta: il conto della prima riga, poi tutte
      const extraC = [], extraI = [];
      calcolate.forEach(function (i) {
        if (!righe.length) return;
        const v = voci[i];
        const fissa = !(function () { let r = false; visita(v.espr, x => { if (x.k === "col") r = true; }); return r; })();
        const base = colonne.concat(extraC);
        const prima = righe.map((r, k) => ({ id: r.id, v: r.v.concat(extraI.map(j => uscita[k].v[j])) }));
        extraC.push(colRis[i]); extraI.push(i);
        const dopo = righe.map((r, k) => ({ id: r.id, v: r.v.concat(extraI.map(j => uscita[k].v[j])) }));
        const us = []; visita(v.espr, x => { if (x.k === "col") us.push(x.pos); });
        const sc = scelte.length ? statoCol : {};
        const nuovaCol = Object.assign({}, sc, { [base.length]: "nuova" });
        const t = traccia(v.espr, contesto(righe[0]), colDi);
        if (q.da.length) reg.passo({ clausola: "select", fuoco: [v.i, v.f], valuta: fissa && t.passaggi[0] === t.ris ? null : t,
          didascalia: (v.espr.k === "fun" ? "Si calcola la funzione " : "Si calcola ") + cod(testo.slice(v.espr.i, v.espr.f)) + ": nel fumetto c'è il conto della prima riga, " + chiama(colonne, righe[0].v) + ". Lo stesso si fa per <strong>ogni riga</strong>" + (v.alias ? ", e la colonna si chiama " + cod(v.alias) : "") + ".",
          durante: [vista(idV, titolo, base, prima, { colonne: sc, stati: { [righe[0].id]: "esame" }, usateIn: { [righe[0].id]: us } })],
          viste: [vista(idV, titolo, base.concat([colRis[i]]), dopo, { colonne: nuovaCol })] });
        else reg.passo({ clausola: "select", fuoco: [v.i, v.f], valuta: t, didascalia: "Senza <code>FROM</code> non c'è nessuna tabella: si calcola solo il valore.", viste: [vista("risultato", "Risultato", colRis.slice(0, i + 1), [{ id: "sola", v: uscita[0].v.slice(0, i + 1) }])] });
      });
      const strano = voci.find(v => v.senzaAs && v.espr.k === "col" && colonne.some(c => c.nome.toLowerCase() === v.alias.toLowerCase()));
      if (strano) avviso = "Attenzione: tra " + cod(strano.espr.nome) + " e " + cod(strano.alias) + " manca la <strong>virgola</strong>. MySQL non segnala un errore: legge " + cod(strano.alias) + " come il nuovo nome della colonna " + cod(strano.espr.nome) + ".";
      // se dopo il SELECT non c'è altro, il risultato lo mostra direttamente il passo finale
      if (q.da.length && (tutteLe || strano || q.distinto || q.ordine.length || q.limite)) reg.passo({ clausola: "select", fuoco: strano ? [strano.i, strano.f] : fuocoS, avviso: Boolean(strano),
        didascalia: avviso || (tutteLe ? "Il <code>SELECT</code> con l'asterisco tiene <strong>tutte le colonne</strong>: non c'è nessuna proiezione." : "Ecco le " + voci.length + " colonne del <code>SELECT</code>, nell'ordine in cui sono scritte.").replace("Ecco le 1 colonne del <code>SELECT</code>, nell'ordine in cui sono scritte.", "Ecco la colonna del <code>SELECT</code>."),
        viste: [vista("risultato", "Risultato", colRis, uscita)] });
    }
    reg.fatta("select", quante(voci.length, "colonna", "colonne"));
    // con i gruppi, la riga di ogni gruppo mantiene il suo colore solo finché serve
    if (aggregata && (q.distinto || q.ordine.length || q.limite)) uscita.forEach(r => { delete r.gruppo; });

    if (q.distinto) {
      const stati = {}, viste1 = [];
      uscita.forEach(r => { if (viste1.some(y => y.v.every((v, i) => v === null ? r.v[i] === null : r.v[i] !== null && confronta(v, r.v[i]) === 0))) stati[r.id] = "scartata"; else viste1.push(r); });
      const via = uscita.length - viste1.length;
      const i = testo.toUpperCase().indexOf("DISTINCT");
      reg.passo({ clausola: "select", fuoco: [i, i + 8], didascalia: "<code>DISTINCT</code> toglie i doppioni: " + (via ? quante(via, "riga è uguale", "righe sono uguali") + " a una già presente." : "qui non ce ne sono."),
        durante: [vista("risultato", "Risultato", colRis, uscita, { stati: stati })], viste: [vista("risultato", "Risultato", colRis, viste1)] });
      uscita = viste1;
    }

    if (q.ordine.length) {
      const chiavi = r => q.ordine.map(o => o.voce !== undefined ? r.v[o.voce] : valore(o.espr, r.ctx));
      const prima = uscita.slice();
      const conChiavi = uscita.map((r, i) => ({ r: r, c: chiavi(r), i: i }));
      conChiavi.sort(function (x, y) {
        for (let i = 0; i < q.ordine.length; i++) {
          const a = x.c[i], b = y.c[i];
          let d = a === null && b === null ? 0 : a === null ? -1 : b === null ? 1 : confronta(a, b);
          if (q.ordine[i].verso === "desc") d = -d;
          if (d) return d;
        }
        return x.i - y.i;
      });
      uscita = conChiavi.map(x => x.r);
      const col = {}; q.ordine.forEach(o => { if (o.voce !== undefined) col[o.voce] = "chiave"; });
      const nascosta = q.ordine.find(o => o.voce === undefined);
      const nomi = q.ordine.map(o => cod(testo.slice(o.espr.i, o.espr.f)) + " in ordine " + (o.verso === "desc" ? "<strong>decrescente</strong> (<code>DESC</code>)" : "<strong>crescente</strong>"));
      const conNull = conChiavi.some(x => x.c.includes(null));
      reg.passo({ clausola: "order", fuoco: [q.ordine[0].i, q.ordine[q.ordine.length - 1].f],
        didascalia: uscita.length < 2 ? "Si ordina per " + nomi.join("; poi, a parità di valore, per ") + ": con " + righeN(uscita.length) + " non cambia niente."
          : "Le righe si mettono in ordine: " + nomi.join("; a parità di valore, ") + "." + (conNull ? " Le righe con <code>NULL</code> vanno " + (q.ordine[0].verso === "desc" ? "in fondo" : "per prime") + "." : "") +
            (nascosta ? " La colonna " + cod(testo.slice(nascosta.espr.i, nascosta.espr.f)) + " non è nel <code>SELECT</code>, ma per ordinare si può usare lo stesso." : ""),
        durante: [vista("risultato", "Risultato", colRis, prima, { colonne: col })], viste: [vista("risultato", "Risultato", colRis, uscita, { colonne: col })] });
      reg.fatta("order", righeN(uscita.length));
    }

    if (q.limite) {
      const stati = {};
      const tenute = uscita.slice(q.limite.salta, q.limite.salta + q.limite.n);
      uscita.forEach(r => { stati[r.id] = tenute.includes(r) ? "tenuta" : "scartata"; });
      const c = q.clausole.find(x => x.id === "limit");
      reg.passo({ clausola: "limit", fuoco: [c.i, c.f],
        didascalia: (q.limite.salta ? "Si saltano le prime " + q.limite.salta + " righe e se ne tengono al massimo " + q.limite.n : "Si tengono solo le <strong>prime " + q.limite.n + "</strong> righe") + ": ne restano " + tenute.length + " su " + uscita.length + "." +
          (q.ordine.length ? "" : " Senza <code>ORDER BY</code> però l'ordine delle righe non è garantito: non si sa quali saranno le prime."),
        durante: [vista("risultato", "Risultato", colRis, uscita, { stati: stati })], viste: [vista("risultato", "Risultato", colRis, tenute)] });
      uscita = tenute;
      reg.fatta("limit", righeN(uscita.length));
    }
    uscita.forEach(r => { delete r.gruppo; });
    reg.passo({ clausola: null, fine: true, didascalia: "Fine: la query " + (uscita.length ? "restituisce <strong>" + righeN(uscita.length) + "</strong> e " + quante(colRis.length, "colonna", "colonne") : "non restituisce <strong>nessuna riga</strong>") + ". Le tabelle del database non sono cambiate.",
      viste: [vista("risultato", "Risultato", colRis, uscita, { tipo: "finale" })] });
    return { colonne: colRis.map(c => c.nome), righe: uscita.map(r => r.v.map((v, i) => typeof v === "number" ? Number(mostra(v, colRis[i])) : v)), testo: uscita.map(r => r.v.map((v, i) => mostra(v, colRis[i]))), avviso: avviso };
  }

  const aggregaIn = (n, ctx) => ctx.aggregata(n);
  function stesso(a, b) {        // due espressioni uguali?
    if (a.k === "par") return stesso(a.a, b);
    if (b.k === "par") return stesso(a, b.a);
    if (a.k !== b.k) return false;
    if (a.k === "col") return a.pos === b.pos;
    if (a.k === "lit") return a.v === b.v;
    if ((a.op || a.nome) !== (b.op || b.nome)) return false;
    return ["a", "b", "c"].every(x => !a[x] && !b[x] || a[x] && b[x] && stesso(a[x], b[x])) &&
      (a.args || []).length === (b.args || []).length && (a.args || []).every((x, i) => stesso(x, b.args[i]));
  }

  // il conto di una funzione di aggregazione, scritto per il fumetto
  function contoAggregata(n, testo, ctx) {
    const gr = ctx.gruppo;
    const ris = mostra(aggregaIn(n, ctx), { tipo: "calc", scala: n.nome === "COUNT" ? 0 : 4 });
    if (!n.arg) return { testo: testo + ": " + righeN(gr.length), ris: ris };
    let v = gr.map(r => valore(n.arg, { colonna: m => r.v[m.pos] }));
    const nulli = v.filter(x => x === null).length;
    v = v.filter(x => x !== null);
    if (n.distinto) v = v.filter((x, i) => v.findIndex(y => confronta(x, y) === 0) === i);
    const nota = nulli ? " (" + (nulli === 1 ? "1 NULL ignorato" : nulli + " NULL ignorati") + ")" : "";
    if (n.nome === "COUNT") return { testo: testo + ": " + quante(v.length, "valore", "valori") + (n.distinto ? " diversi" : "") + nota, ris: ris };
    if (!v.length) return { testo: testo + ": nessun valore" + nota, ris: "NULL" };
    let t = v.map(x => mostra(x));
    if (t.length > 6) t = t.slice(0, 3).concat(["…"], t.slice(-1));
    if (n.nome === "SUM") return { testo: testo + ": " + t.join(" + ") + nota, ris: ris };
    if (n.nome === "AVG") return { testo: testo + ": " + (v.length > 1 ? "(" + t.join(" + ") + ")" : t[0]) + " / " + v.length + nota, ris: ris };
    return { testo: testo + ": " + (n.nome === "MIN" ? "il minimo" : "il massimo") + " tra " + t.join(", ") + nota, ris: ris };
  }

  function nomeVoce(n, testo) {
    if (n.k === "col") return n.nome;
    if (n.k === "lit" && n.tipo === "str") return n.v;
    return testo.slice(n.i, n.f);
  }

  /* ---------- INSERT, UPDATE, DELETE ---------- */
  const fkDi = (db, nomeTab) => {      // chiavi esterne di una tabella
    return db.tabelle[nomeTab].colonne.map((c, j) => c.fk ? { j: j, nome: c.nome, tab: c.fk.split(".")[0], col: c.fk.split(".")[1], suElimina: c.suElimina || "RESTRICT", suModifica: c.suModifica || "RESTRICT" } : null).filter(Boolean);
  };
  const versoDi = (db, nomeTab) => {   // chiavi esterne di altre tabelle che puntano a questa
    const r = [];
    Object.keys(db.tabelle).forEach(t => fkDi(db, t).forEach(f => { if (f.tab === nomeTab) r.push(Object.assign({ da: t }, f)); }));
    return r;
  };
  const erroreFiglia = (f, nomeTab) => "Cannot add or update a child row: a foreign key constraint fails (" + nomeTab + ", FOREIGN KEY (" + f.nome + ") REFERENCES " + f.tab + " (" + f.col + "))";
  const errorePadre = f => "Cannot delete or update a parent row: a foreign key constraint fails (" + f.da + ", FOREIGN KEY (" + f.nome + ") REFERENCES " + f.tab + " (" + f.col + "))";

  function converti(v, c, tab) {        // un valore scritto nella query → il tipo della colonna
    if (v === null) return null;
    if (c.tipo === "int" || c.tipo === "dec") {
      if (typeof v === "string" && !/^\s*[-+]?(\d+\.?\d*|\.\d+)\s*$/.test(v)) throw new ErroreSQL(1366, "Incorrect integer value: '" + v + "' for column '" + c.nome + "'", "La colonna " + cod(c.nome) + " contiene numeri: " + cod("'" + v + "'") + " non lo è.");
      const x = arrotonda(numero(v), c.tipo === "int" ? 0 : c.decimali ?? 2);
      if (c.cifre && Math.abs(x) >= Math.pow(10, c.cifre - c.decimali)) throw new ErroreSQL(1264, "Out of range value for column '" + c.nome + "' at row 1", "La colonna " + cod(c.nome) + " è " + cod(c.tipoSql) + ": al massimo " + c.cifre + " cifre in tutto, di cui " + (c.decimali === 1 ? "1 decimale." : c.decimali + " decimali."));
      return x;
    }
    if (c.tipo === "calc") return numero(v);
    if (c.tipo === "data") {
      const d = data(v);
      if (!d || d.m < 1 || d.m > 12 || d.g < 1 || d.g > 31) throw new ErroreSQL(1292, "Incorrect date value: '" + v + "' for column '" + c.nome + "'", "Le date si scrivono <code>'AAAA-MM-GG'</code>, per esempio <code>'2026-03-15'</code>.");
      return d.a + "-" + due(d.m) + "-" + due(d.g);
    }
    const t = testoDi(v);
    if (c.valori && !c.valori.some(x => piega(x) === piega(t))) throw new ErroreSQL(1265, "Data truncated for column '" + c.nome + "' at row 1", "La colonna " + cod(c.nome) + " accetta solo: " + c.valori.map(x => cod(x)).join(", ") + ".");
    if (c.lung && Array.from(t).length > c.lung) throw new ErroreSQL(1406, "Data too long for column '" + c.nome + "' at row 1", "La colonna " + cod(c.nome) + " contiene al massimo <strong>" + c.lung + " caratteri</strong>: questo testo ne ha " + Array.from(t).length + ".");
    return t;
  }

  function eseguiInsert(q, db, reg) {
    const nomeTab = trovaTabella(db, q.tabella), T = db.tabelle[nomeTab];
    const colonne = colonneDi(db, nomeTab);
    const cols = q.colonne ? q.colonne.map(c => trovaColonna(colonne, { nome: c.nome, tab: null, i: c.i, f: c.f }, "'field list'")) : colonne.map((c, i) => i);
    q.righe.forEach(function (r, n) {
      if (r.valori.length !== cols.length) throw new ErroreSQL(1136, "Column count doesn't match value count at row " + (n + 1),
        "Le colonne sono " + cols.length + " e i valori " + r.valori.length + ": devono essere lo stesso numero, nello stesso ordine.", r.i, r.f);
      r.valori.forEach(x => visita(x, y => { if (y.k === "col") trovaColonna([], y, "'field list'"); }));
    });
    const righe = () => T.righe.map((v, i) => ({ id: nomeTab + ":" + T.chiavi[i], v: v.slice() }));
    reg.passo({ clausola: null, didascalia: q.inizio || "L'istruzione è pronta. Premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.", viste: [], vuota: true });
    reg.passo({ clausola: "insert", fuoco: [q.tabella.i, q.clausole[0].f], didascalia: "Si aggiungono righe alla tabella " + cod(nomeTab) + ", che ora ne ha " + T.righe.length + ".", viste: [vista("lavoro", nomeTab, colonne, righe())] });
    reg.fatta("insert", righeN(T.righe.length));
    const salvate = T.righe.length;
    const annulla = () => { T.righe.length = salvate; T.chiavi.length = salvate; };
    q.righe.forEach(function (r) {
      const v = colonne.map(() => null), dati = {};
      try {
        cols.forEach((j, n) => { v[j] = converti(valore(r.valori[n], { colonna: () => null }), T.colonne[j], nomeTab); dati[j] = true; });
      } catch (err) {
        annulla();
        const x = r.valori[Object.keys(dati).length];
        if (err.i === undefined && x) { err.i = x.i; err.f = x.f; }
        throw err;
      }
      const auto = [], predef = [], contatore = T.contatore;
      T.colonne.forEach(function (c, j) {
        if (c.auto && v[j] === null) {
          // come in MySQL, un numero già assegnato non si riusa, nemmeno se l'inserimento viene poi rifiutato
          v[j] = Math.max(T.contatore || 0, ...T.righe.map(x => x[j])) + 1; T.contatore = v[j]; auto.push(c.nome);
        }
        else if (!dati[j] && c.predefinito !== undefined && c.predefinito !== null) { v[j] = c.predefinito; predef.push(c); }
      });
      const bozza = { id: "bozza", v: v };
      const mostraBozza = extra => [vista("lavoro", nomeTab, colonne, righe(), extra), vista("bozza", "Riga da inserire", colonne, [bozza], { stati: { bozza: "esame" }, usateIn: { bozza: (extra || {}).guarda || [] }, tipo: "sotto" })];
      T.colonne.forEach(function (c, j) {
        if (!c.nonNullo || v[j] !== null) return;
        T.contatore = contatore;
        reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: "La colonna " + cod(c.nome) + " è <strong>obbligatoria</strong> (<code>NOT NULL</code>), ma " + (dati[j] ? "il valore è <code>NULL</code>." : "nella query non c'è."), viste: mostraBozza({ guarda: [j], colonne: { [j]: "chiave" } }) });
        annulla();
        throw dati[j]
          ? new ErroreSQL(1048, "Column '" + c.nome + "' cannot be null", "La colonna " + cod(c.nome) + " è obbligatoria (<code>NOT NULL</code>): MySQL rifiuta la riga.", r.i, r.f)
          : new ErroreSQL(1364, "Field '" + c.nome + "' doesn't have a default value", "La colonna " + cod(c.nome) + " è obbligatoria e non ha un valore predefinito: MySQL rifiuta la riga.", r.i, r.f);
      });
      const pk = T.colonne.map((c, j) => c.pk ? j : -1).filter(j => j >= 0);
      const doppia = T.righe.findIndex(x => pk.every(j => confronta(x[j], v[j]) === 0));
      if (doppia >= 0) {
        const id = nomeTab + ":" + T.chiavi[doppia];
        reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: "La chiave primaria " + pk.map(j => cod(T.colonne[j].nome)).join(", ") + " deve essere <strong>unica</strong>: il valore " + cod(mostra(v[pk[0]])) + " c'è già.",
          viste: mostraBozza({ stati: { [id]: "scartata" }, usateIn: { [id]: pk } }), legami: [{ da: ["bozza", "bozza", pk[0]], a: ["lavoro", id, pk[0]], rotto: true }] });
        annulla();
        throw new ErroreSQL(1062, "Duplicate entry '" + pk.map(j => mostra(v[j])).join("-") + "' for key 'PRIMARY'", "Esiste già una riga con questa chiave primaria: MySQL rifiuta l'inserimento.", r.i, r.f);
      }
      T.colonne.forEach(function (c, j) {
        if (!c.unico || v[j] === null) return;
        const k = T.righe.findIndex(x => x[j] !== null && confronta(x[j], v[j]) === 0);
        if (k < 0) return;
        const id = nomeTab + ":" + T.chiavi[k];
        reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: "La colonna " + cod(c.nome) + " è <code>UNIQUE</code>: ogni riga deve avere un valore <strong>diverso</strong>. " + cod(mostra(v[j], colonne[j])) + " c'è già.",
          viste: mostraBozza({ stati: { [id]: "scartata" }, usateIn: { [id]: [j] }, guarda: [j] }), legami: [{ da: ["bozza", "bozza", j], a: ["lavoro", id, j], rotto: true }] });
        annulla();
        throw new ErroreSQL(1062, "Duplicate entry '" + mostra(v[j]) + "' for key '" + c.nome + "'", "In " + cod(c.nome) + " non ci possono essere due valori uguali: MySQL rifiuta la riga.", r.i, r.f);
      });
      fkDi(db, nomeTab).forEach(function (f) {
        const altra = db.tabelle[f.tab], cAltra = colonneDi(db, f.tab), jj = altra.colonne.findIndex(c => c.nome === f.col);
        const righeA = altra.righe.map((x, i) => ({ id: f.tab + ":" + altra.chiavi[i], v: x }));
        const trovata = v[f.j] === null ? null : righeA.find(x => confronta(x.v[jj], v[f.j]) === 0);
        const scena = st => [vista("padre", f.tab, cAltra, righeA, st), vista("bozza", "Riga da inserire in " + nomeTab, colonne, [bozza], { stati: { bozza: "esame" }, usateIn: { bozza: [f.j] }, tipo: "sotto" })];
        if (v[f.j] === null) reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: "La chiave esterna " + cod(f.nome) + " è <code>NULL</code>: la riga non è collegata a nessuna riga di " + cod(f.tab) + ". Qui è permesso, perché la colonna è facoltativa.", viste: scena({}) });
        else if (trovata) reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: cod(f.nome) + " è una <strong>chiave esterna</strong>: il suo valore deve esistere in " + cod(f.tab + "." + f.col) + ". Il " + cod(mostra(v[f.j])) + " c'è, è " + chiama(cAltra, trovata.v) + ": si può inserire.",
          valuta: { passaggi: ["«" + (typeof v[f.j] === "string" ? "'" + v[f.j] + "'" : v[f.j]) + "» esiste in " + f.tab + "." + f.col], ris: "VERO", esito: true },
          viste: scena({ stati: { [trovata.id]: "trovata" }, usateIn: { [trovata.id]: [jj] } }), legami: [{ da: ["bozza", "bozza", f.j], a: ["padre", trovata.id, jj] }] });
        else {
          reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: cod(f.nome) + " è una <strong>chiave esterna</strong>: il suo valore deve esistere in " + cod(f.tab + "." + f.col) + ". Il " + cod(mostra(v[f.j])) + " <strong>non c'è</strong>.",
            valuta: { passaggi: ["«" + (typeof v[f.j] === "string" ? "'" + v[f.j] + "'" : v[f.j]) + "» esiste in " + f.tab + "." + f.col], ris: "FALSO", esito: false }, viste: scena({ colonne: { [jj]: "chiave" } }) });
          annulla();
          throw new ErroreSQL(1452, erroreFiglia(f, nomeTab), "Il vincolo di <strong>integrità referenziale</strong> rifiuta la riga: non si può collegare a una riga di " + cod(f.tab) + " che non esiste.", r.i, r.f);
        }
      });
      T.righe.push(v); T.chiavi.push(T.prossimo++);
      const id = nomeTab + ":" + T.chiavi[T.chiavi.length - 1];
      reg.passo({ clausola: "values", fuoco: [r.i, r.f], didascalia: chiama(colonne, v) + ": la riga è <strong>inserita</strong>." + (auto.length ? " Il valore di " + auto.map(cod).join(", ") + " lo sceglie MySQL (<code>AUTO_INCREMENT</code>)." : "") +
          predef.map(c => " " + cod(c.nome) + " non è nella query: prende il valore predefinito " + cod(mostra(c.predefinito, c)) + " (<code>DEFAULT</code>).").join("") +
          (function (m) { return m.length ? " " + (m.length === 1 ? "La colonna " : "Le colonne ") + m.map(cod).join(", ") + ", senza valore, " + (m.length === 1 ? "resta" : "restano") + " <code>NULL</code>." : ""; })(T.colonne.filter((c, j) => !dati[j] && v[j] === null).map(c => c.nome)),
        viste: [vista("lavoro", nomeTab, colonne, righe(), { stati: { [id]: "nuova" } })] });
    });
    reg.fatta("values", quante(q.righe.length, "riga nuova", "righe nuove"));
    reg.passo({ clausola: null, fine: true, didascalia: "Fine: " + quante(q.righe.length, "riga inserita", "righe inserite") + ". Ora " + cod(nomeTab) + " ha " + T.righe.length + " righe.", viste: [vista("lavoro", nomeTab, colonne, righe(), { tipo: "finale" })] });
    return { toccate: q.righe.length };
  }

  function eseguiModifica(q, db, reg) {
    const nomeTab = trovaTabella(db, q.tabella), T = db.tabelle[nomeTab];
    const colonne = colonneDi(db, nomeTab);
    const risolvi = (n, dove) => visita(n, function (x) {
      if (x.k === "agg") throw new ErroreSQL(1111, "Invalid use of group function", "Qui non ci vanno le funzioni di aggregazione.", x.i, x.f);
      if (x.k === "col") x.pos = trovaColonna(colonne, x, dove);
    });
    const togli = q.tipo === "delete";
    if (!togli) q.assegna.forEach(function (a) { a.pos = trovaColonna(colonne, { nome: a.nome, tab: null, i: a.i, f: a.i + a.nome.length }, "'field list'"); risolvi(a.espr, "'field list'"); });
    if (q.dove) risolvi(q.dove, "'where clause'");
    const colDi = n => colonne[n.pos];
    const contesto = r => ({ colonna: n => r.v[n.pos] });
    const lista = () => T.righe.map((v, i) => ({ id: nomeTab + ":" + T.chiavi[i], v: v.slice() }));
    let righe = lista();
    const prima = togli ? "delete" : "update";
    reg.passo({ clausola: null, didascalia: q.inizio || "L'istruzione è pronta. Premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.", viste: [], vuota: true });
    reg.passo({ clausola: prima, fuoco: [q.tabella.i, q.tabella.f], didascalia: "Si lavora sulla tabella " + cod(nomeTab) + ", che ha " + righeN(righe.length) + ".", viste: [vista("lavoro", nomeTab, colonne, righe)] });
    reg.fatta(prima, righeN(righe.length));
    let scelte = righe;
    if (q.dove) {
      const s = scorri(reg, {
        clausola: "where", fuoco: [q.dove.i, q.dove.f], espr: q.dove, righe: righe, indice: n => n.pos, colDi: colDi, ctx: contesto,
        viste: (stati, usate, r) => [vista("lavoro", nomeTab, colonne, righe, { stati: Object.fromEntries(Object.entries(stati).map(([k, v]) => [k, v === "scartata" ? "spenta" : v])), usateIn: r ? { [r.id]: usate } : {} })],
        insieme: (n, si, ultime) => "Lo stesso controllo si fa sulle " + (ultime ? "altre " : "") + "<strong>" + n + " righe</strong>" + (ultime ? "" : " successive") + ": " + (si === 0 ? "nessuna rispetta la condizione, non si toccano." : si === n ? (togli ? "saranno tutte eliminate." : "saranno tutte modificate.") : si + " su " + n + (togli ? " da eliminare." : " da modificare.")),
        frase: (r, u) => chiama(colonne, r.v) + ": la condizione è " + (u.ok ? "<strong>vera</strong>, questa riga " + (togli ? "sarà eliminata." : "sarà modificata.") : "<strong>" + (u.val.ris === "NULL" ? "NULL" : "falsa") + "</strong>, la riga non si tocca.")
      });
      scelte = s.tenute;
      reg.fatta("where", righeN(scelte.length));
    } else {
      const stati = {}; righe.forEach(r => { stati[r.id] = "tenuta"; });
      reg.passo({ clausola: prima, fuoco: [q.clausole[0].i, q.clausole[q.clausole.length - 1].f], avviso: true, didascalia: "Non c'è il <code>WHERE</code>: l'istruzione vale per <strong>tutte le " + righe.length + " righe</strong>. MySQL non chiede conferma.", viste: [vista("lavoro", nomeTab, colonne, righe, { stati: stati })] });
    }
    const ids = new Set(scelte.map(r => r.id));
    const toccateAltrove = [];
    if (togli) {
      // righe di altre tabelle che puntano a quelle da eliminare: decide ON DELETE
      const foto = Object.fromEntries(Object.entries(db.tabelle).map(([n, t]) => [n, { righe: t.righe.map(v => v.slice()), chiavi: t.chiavi.slice() }]));
      const righeDi = n => db.tabelle[n].righe.map((v, i) => ({ id: n + ":" + db.tabelle[n].chiavi[i], v: v }));
      (function propaga(tab, via) {
        versoDi(db, tab).forEach(function (f) {
          const j = db.tabelle[tab].colonne.findIndex(c => c.nome === f.col), altra = db.tabelle[f.da], cA = colonneDi(db, f.da), cT = colonneDi(db, tab);
          const coppie = [];
          via.forEach(r => righeDi(f.da).forEach(x => { if (x.v[f.j] !== null && confronta(x.v[f.j], r.v[j]) === 0 && !(f.da === tab && via.some(y => y.id === x.id))) coppie.push([r, x]); }));
          if (!coppie.length) return;
          const vieta = f.suElimina === "RESTRICT", padri = [...new Set(coppie.map(c => c[0]))];
          const us = {}, st = {}, usP = {}, stP = {};
          const mostrate = vieta ? coppie.filter(c => c[0] === padri[0]) : coppie;
          mostrate.forEach(([r, x]) => { us[x.id] = [f.j]; st[x.id] = "trovata"; usP[r.id] = [j]; stP[r.id] = "esame"; });
          const n = mostrate.length, chi = vieta || padri.length === 1 ? chiama(cT, padri[0].v) : padri.length + " righe";
          const prima = [vista("figlia", f.da, cA, righeDi(f.da), { stati: st, usateIn: us }), vista("lavoro", tab, cT, righeDi(tab), { stati: stP, usateIn: usP })];
          const legami = mostrate.map(([r, x]) => ({ da: ["figlia", x.id, f.j], a: ["lavoro", r.id, j] }));
          const quali = n === 1 ? "c'è una riga collegata" : "ci sono " + n + " righe collegate";
          reg.passo({ clausola: "delete", fuoco: [q.clausole[0].i, q.clausole[0].f], didascalia: "Prima di eliminare " + chi + " MySQL controlla la chiave esterna " + cod(f.da + "." + f.nome) + ": " + quali + (vieta ? ", che resterebbe" + (n === 1 ? "" : "ro") + " senza riferimento." : "."), viste: prima, legami: legami });
          if (vieta) {
            Object.entries(foto).forEach(([m, t]) => { db.tabelle[m].righe = t.righe; db.tabelle[m].chiavi = t.chiavi; });
            throw new ErroreSQL(1451, errorePadre(f), "Il vincolo di <strong>integrità referenziale</strong> impedisce l'eliminazione (è il comportamento predefinito, <code>RESTRICT</code>).", q.clausole[0].i, q.clausole[0].f);
          }
          const figlie = [...new Map(coppie.map(c => [c[1].id, c[1]])).values()], idF = new Set(figlie.map(x => x.id));
          const durante = [vista("figlia", f.da, cA, righeDi(f.da), { stati: Object.fromEntries(figlie.map(x => [x.id, f.suElimina === "CASCADE" ? "scartata" : "esame"])), usateIn: us }), prima[1]];
          if (f.suElimina === "CASCADE") {
            propaga(f.da, figlie);
            const tieni = altra.chiavi.map(k => !idF.has(f.da + ":" + k));
            altra.righe = altra.righe.filter((v, i) => tieni[i]); altra.chiavi = altra.chiavi.filter((v, i) => tieni[i]);
          } else altra.righe.forEach((v, i) => { if (idF.has(f.da + ":" + altra.chiavi[i])) v[f.j] = null; });
          toccateAltrove.push(f.da);
          reg.passo({ clausola: "delete", fuoco: [q.clausole[0].i, q.clausole[0].f],
            didascalia: "La chiave esterna è stata creata con " + cod("ON DELETE " + f.suElimina) + ": " + (f.suElimina === "CASCADE" ? (figlie.length === 1 ? "la riga collegata viene <strong>eliminata anche lei</strong>." : "le " + figlie.length + " righe collegate vengono <strong>eliminate anche loro</strong>.")
              : (figlie.length === 1 ? "la riga collegata resta" : "le " + figlie.length + " righe collegate restano") + ", ma " + cod(f.nome) + " diventa <code>NULL</code>: il collegamento si perde."),
            durante: durante, viste: [vista("figlia", f.da, cA, righeDi(f.da), { stati: f.suElimina === "CASCADE" ? {} : Object.fromEntries(figlie.map(x => [x.id, "nuova"])), usateIn: f.suElimina === "CASCADE" ? {} : us }), prima[1]] });
        });
      })(nomeTab, scelte);
      const stati = {}; scelte.forEach(r => { stati[r.id] = "scartata"; });
      T.righe = T.righe.filter((v, i) => !ids.has(nomeTab + ":" + T.chiavi[i]));
      T.chiavi = T.chiavi.filter(k => !ids.has(nomeTab + ":" + k));
      reg.passo({ clausola: "delete", fuoco: [q.clausole[0].i, q.clausole[0].f], didascalia: scelte.length ? (scelte.length === 1 ? "La riga trovata viene <strong>eliminata</strong> tutta intera" : "Le " + scelte.length + " righe trovate vengono <strong>eliminate</strong> tutte intere") + ". Non si torna indietro." : "Nessuna riga da eliminare: non succede niente.",
        durante: [vista("lavoro", nomeTab, colonne, righe, { stati: stati })], viste: [vista("lavoro", nomeTab, colonne, lista())] });
      reg.passo({ clausola: null, fine: true, didascalia: "Fine: " + quante(scelte.length, "riga eliminata", "righe eliminate") + ". Ora " + cod(nomeTab) + " ha " + righeN(T.righe.length) + "." + (toccateAltrove.length ? " È cambiata anche " + [...new Set(toccateAltrove)].map(cod).join(" e ") + "." : ""),
        viste: [vista("lavoro", nomeTab, colonne, lista(), { tipo: "finale" })].concat([...new Set(toccateAltrove)].map(n => vista("figlia", n, colonneDi(db, n), db.tabelle[n].righe.map((v, i) => ({ id: n + ":" + db.tabelle[n].chiavi[i], v: v })), { tipo: "finale" }))) });
      return { toccate: scelte.length };
    }
    // UPDATE: si applica SET a ogni riga trovata
    const cSet = q.clausole.find(c => c.id === "set");
    const primaDi = Object.fromEntries(Object.entries(db.tabelle).map(([n, t]) => [n, t.righe.map(v => v.slice())]));
    const col = {}; q.assegna.forEach(a => { col[a.pos] = "chiave"; });
    if (q.dove && scelte.length) {
      const st = {}; righe.forEach(r => { st[r.id] = ids.has(r.id) ? "tenuta" : "spenta"; });
      reg.passo({ clausola: "where", fuoco: [q.dove.i, q.dove.f], didascalia: (scelte.length === 1 ? "La riga da modificare è <strong>1</strong>" : "Le righe da modificare sono <strong>" + scelte.length + "</strong>") + " su " + righe.length + ".", viste: [vista("lavoro", nomeTab, colonne, righe, { stati: st })] });
    }
    const insieme = scelte.length > POCHE;
    const cambiate = {};
    let davvero = 0;
    scelte.forEach(function (r, n) {
      const i = T.chiavi.indexOf(Number(r.id.split(":").pop()));
      const nuova = r.v.slice();
      const elenco = [], seguito = [];
      try {
        q.assegna.forEach(function (a) {
          const ctx = { colonna: m => nuova[m.pos] };
          const t = traccia(a.espr, ctx, colDi);
          nuova[a.pos] = converti(valore(a.espr, ctx), T.colonne[a.pos], nomeTab);
          elenco.push({ testo: a.nome + ": " + t.passaggi[0].replace(/[«»]/g, ""), ris: mostra(nuova[a.pos], colonne[a.pos]) });
          if (T.colonne[a.pos].nonNullo && nuova[a.pos] === null) throw new ErroreSQL(1048, "Column '" + a.nome + "' cannot be null", "La colonna " + cod(a.nome) + " è obbligatoria (<code>NOT NULL</code>).", a.i, a.f);
          const f = fkDi(db, nomeTab).find(x => x.j === a.pos);
          if (f && nuova[a.pos] !== null) {
            const altra = db.tabelle[f.tab], jj = altra.colonne.findIndex(c => c.nome === f.col);
            if (!altra.righe.some(x => confronta(x[jj], nuova[a.pos]) === 0)) throw new ErroreSQL(1452, erroreFiglia(f, nomeTab), "In " + cod(f.tab + "." + f.col) + " non c'è il valore " + cod(mostra(nuova[a.pos])) + ": il vincolo di <strong>integrità referenziale</strong> rifiuta la modifica.", a.i, a.f);
          }
          if (T.colonne[a.pos].unico && nuova[a.pos] !== null && T.righe.some((x, k) => k !== i && x[a.pos] !== null && confronta(x[a.pos], nuova[a.pos]) === 0))
            throw new ErroreSQL(1062, "Duplicate entry '" + mostra(nuova[a.pos]) + "' for key '" + a.nome + "'", "La colonna " + cod(a.nome) + " è <code>UNIQUE</code>: questo valore c'è già.", a.i, a.f);
          if (T.colonne[a.pos].pk && confronta(nuova[a.pos], r.v[a.pos]) !== 0) {
            if (T.righe.some((x, k) => k !== i && confronta(x[a.pos], nuova[a.pos]) === 0)) throw new ErroreSQL(1062, "Duplicate entry '" + mostra(nuova[a.pos]) + "' for key 'PRIMARY'", "La chiave primaria deve essere unica: questo valore c'è già.", a.i, a.f);
            versoDi(db, nomeTab).forEach(function (g) {
              const figlie = db.tabelle[g.da].righe.filter(x => x[g.j] !== null && confronta(x[g.j], r.v[a.pos]) === 0);
              if (!figlie.length) return;
              if (g.suModifica === "RESTRICT") throw new ErroreSQL(1451, errorePadre(g), "Ci sono righe di " + cod(g.da) + " collegate a questa chiave: non si può cambiare.", a.i, a.f);
              figlie.forEach(x => { x[g.j] = g.suModifica === "CASCADE" ? nuova[a.pos] : null; });
              seguito.push(" In " + cod(g.da) + " " + (figlie.length === 1 ? "la riga collegata" : "le " + figlie.length + " righe collegate") + (g.suModifica === "CASCADE" ? " si aggiorna" + (figlie.length === 1 ? "" : "no") + " da sol" + (figlie.length === 1 ? "a" : "e") : " perd" + (figlie.length === 1 ? "e" : "ono") + " il riferimento") + " (<code>ON UPDATE " + g.suModifica + "</code>).");
            });
          }
        });
      } catch (err) { Object.entries(primaDi).forEach(([m, righeM]) => { db.tabelle[m].righe = righeM; }); if (err.i === undefined) { err.i = q.assegna[0].i; err.f = q.assegna[0].f; } throw err; }
      const st = Object.assign({}, cambiate, { [r.id]: "esame" });
      const durante = [vista("lavoro", nomeTab, colonne, lista(), { stati: st, usateIn: { [r.id]: q.assegna.map(a => a.pos) }, colonne: col })];
      if (nuova.some((x, j) => x !== T.righe[i][j])) davvero++;
      T.righe[i] = nuova;
      cambiate[r.id] = "modificata";
      if (!insieme || n < 3) reg.passo({ clausola: "set", fuoco: [cSet.i, cSet.f], valuta: { elenco: elenco }, didascalia: chiama(colonne, r.v) + ": " + (q.assegna.length === 1 ? cod(q.assegna[0].nome) + " passa da " + cod(mostra(r.v[q.assegna[0].pos], colonne[q.assegna[0].pos])) + " a <strong>" + esc(mostra(nuova[q.assegna[0].pos], colonne[q.assegna[0].pos])) + "</strong>." : "cambiano " + q.assegna.map(a => cod(a.nome)).join(", ") + ".") + seguito.join(""),
        durante: durante, viste: [vista("lavoro", nomeTab, colonne, lista(), { stati: Object.assign({}, cambiate, { [r.id]: "nuova" }), usateIn: { [r.id]: q.assegna.map(a => a.pos) }, colonne: col })] });
    });
    if (insieme) reg.passo({ clausola: "set", fuoco: [cSet.i, cSet.f], didascalia: "Lo stesso si fa per le altre " + (scelte.length - 3) + " righe.", viste: [vista("lavoro", nomeTab, colonne, lista(), { stati: cambiate, colonne: col })] });
    reg.fatta("set", quante(scelte.length, "riga cambiata", "righe cambiate"));
    reg.passo({ clausola: null, fine: true, didascalia: "Fine: " + (scelte.length ? quante(scelte.length, "riga modificata", "righe modificate") : "nessuna riga modificata") + ". Il cambiamento è <strong>salvato nella tabella</strong>, non è solo nel risultato.", viste: [vista("lavoro", nomeTab, colonne, lista(), { stati: cambiate, tipo: "finale" })] });
    return { toccate: scelte.length, cambiate: davvero };
  }

  /* ---------- CREATE TABLE ---------- */
  const DESCRIVI = function (c) {
    if (c.valori) return "uno solo tra questi valori: " + c.valori.map(cod).join(", ");
    if (c.tipoSql === "YEAR") return "un anno";
    if (c.tipoSql === "BOOLEAN") return "vero o falso (1 o 0)";
    if (c.tipoSql === "TIME") return "un orario";
    if (c.tipoSql === "DATETIME") return "data e ora";
    if (c.tipo === "int") return "un numero intero";
    if (c.tipo === "dec") return "un numero con " + (c.decimali === 1 ? "1 decimale" : c.decimali + " decimali") + ", di " + c.cifre + " cifre in tutto (fino a " + (Math.pow(10, c.cifre - c.decimali) - Math.pow(10, -c.decimali)).toFixed(c.decimali) + ")";
    if (c.tipo === "calc") return "un numero con la virgola";
    if (c.tipo === "data") return "una data, che si scrive <code>'AAAA-MM-GG'</code>";
    if (c.tipoSql === "TEXT") return "un testo lungo";
    return (/^CHAR/.test(c.tipoSql) ? "un testo corto, di " : "un testo di al massimo ") + c.lung + " caratteri";
  };
  function struttura(titolo, id, colonne, opz) {
    const nomi = ["Campo", "Tipo", "NULL", "Predefinito", "Vincoli"].map(n => ({ id: n, nome: n, tab: "", tipo: "testo" }));
    const righe = colonne.map(c => ({ id: c.nome, v: [c.nome, c.tipoSql || { int: "INT", dec: "DECIMAL(6,2)", data: "DATE", testo: "VARCHAR(100)" }[c.tipo], c.nonNullo || c.pk ? "no" : "sì",
      c.predefinito === undefined || c.predefinito === null ? "" : mostra(c.predefinito, c),
      [c.pk ? "chiave primaria" : "", c.auto ? "AUTO_INCREMENT" : "", c.unico ? "unico" : "", c.fk ? "chiave esterna → " + c.fk : "", c.suElimina && c.suElimina !== "RESTRICT" ? "ON DELETE " + c.suElimina : ""].filter(Boolean).join(", ")] }));
    if (!righe.length) return { id: id, titolo: titolo, colonne: [], righe: [], vuota: "ancora nessuna colonna", tipo: "", nota: "" };
    const v = vista(id, titolo, nomi, righe, opz);
    v.conto = righe.length === 1 ? "1 colonna" : righe.length + " colonne";
    return v;
  }

  function eseguiCreate(q, db, reg) {
    const nome = q.tabella.nome;
    const esiste = Object.keys(db.tabelle).find(x => x.toLowerCase() === nome.toLowerCase());
    if (esiste && !q.seManca) throw new ErroreSQL(1050, "Table '" + nome + "' already exists", "Una tabella " + cod(esiste) + " c'è già: per crearne un'altra serve un nome diverso.", q.tabella.i, q.tabella.f);
    const colonne = [];
    const cerca = n => colonne.find(c => c.nome.toLowerCase() === n.nome.toLowerCase());
    const manca = n => new ErroreSQL(1072, "Key column '" + n.nome + "' doesn't exist in table", "La colonna " + cod(n.nome) + " non è tra quelle della tabella: controlla come è scritta.", n.i, n.f);
    // a) controlli, prima di creare qualcosa
    const tutte = [];
    let pkVista = null;
    q.voci.forEach(function (v) {
      if (v.k === "colonna") {
        if (tutte.some(c => c.toLowerCase() === v.nome.toLowerCase())) throw new ErroreSQL(1060, "Duplicate column name '" + v.nome + "'", "Ci sono due colonne che si chiamano " + cod(v.nome) + ".", v.i, v.f);
        tutte.push(v.nome);
      }
      if (v.k === "pk" || v.pk) {
        if (pkVista) throw new ErroreSQL(1068, "Multiple primary key defined", "La <code>PRIMARY KEY</code> è <strong>una sola</strong>. Se è formata da più colonne, si scrivono nella stessa parentesi: <code>PRIMARY KEY (colonna1, colonna2)</code>.", v.i, v.f);
        pkVista = v;
      }
    });
    const c0 = n => q.voci.find(v => v.k === "colonna" && v.nome.toLowerCase() === n.nome.toLowerCase());
    q.voci.forEach(function (v) { if (v.colonne) v.colonne.forEach(n => { if (!c0(n)) throw manca(n); }); });
    const inChiave = n => q.voci.some(v => (v.k === "pk" || v.k === "unico") && v.colonne[0].nome.toLowerCase() === n.toLowerCase()) || q.voci.some(v => v.k === "colonna" && v.nome === n && (v.pk || v.col.unico));
    const auto = q.voci.filter(v => v.k === "colonna" && v.col.auto);
    if (auto.length > 1 || auto.length && !inChiave(auto[0].nome)) throw new ErroreSQL(1075, "Incorrect table definition; there can be only one auto column and it must be defined as a key",
      auto.length > 1 ? "In una tabella ci può essere una sola colonna <code>AUTO_INCREMENT</code>." : "Una colonna <code>AUTO_INCREMENT</code> deve essere la chiave primaria: manca <code>PRIMARY KEY (" + esc(auto[0].nome) + ")</code>.", auto[auto.length - 1].i, auto[auto.length - 1].f);
    q.voci.forEach(function (v) {
      if (v.predefinito === undefined) return;
      try { v.col.predefinito = converti(valore(v.predefinito, { colonna: () => null }), v.col); if (v.col.predefinito === null && v.col.nonNullo) throw new ErroreSQL(0, "", ""); }
      catch (err) { if (!(err instanceof ErroreSQL)) throw err; throw new ErroreSQL(1067, "Invalid default value for '" + v.nome + "'", "Il valore predefinito non va bene per una colonna " + cod(v.col.tipoSql) + (v.col.nonNullo ? " <code>NOT NULL</code>" : "") + ".", v.predefinito.i, v.predefinito.f); }
    });
    const malformata = (spiega, i, f) => new ErroreSQL(1005, "Can't create table '" + nome + "' (errno: 150 \"Foreign key constraint is incorrectly formed\")", spiega, i, f);
    q.voci.filter(v => v.k === "fk").forEach(function (v) {
      const mia = c0(v.colonne[0]);
      const vera = v.altra.nome.toLowerCase() === nome.toLowerCase() ? nome : Object.keys(db.tabelle).find(x => x.toLowerCase() === v.altra.nome.toLowerCase());
      if (!vera) throw malformata("La chiave esterna si riferisce alla tabella " + cod(v.altra.nome) + ", che <strong>non esiste ancora</strong>. Va creata prima la tabella a cui ci si riferisce.", v.altra.i, v.altra.f);
      const cols = vera === nome ? q.voci.filter(x => x.k === "colonna").map(x => Object.assign({}, x.col, { pk: x.pk || q.voci.some(y => y.k === "pk" && y.colonne[0].nome.toLowerCase() === x.nome.toLowerCase()) })) : db.tabelle[vera].colonne;
      const la = cols.find(c => c.nome.toLowerCase() === v.punta[0].nome.toLowerCase());
      if (!la) throw malformata("Nella tabella " + cod(vera) + " non c'è la colonna " + cod(v.punta[0].nome) + ".", v.punta[0].i, v.punta[0].f);
      if (!la.pk && !la.unico) throw malformata("La chiave esterna deve riferirsi alla <strong>chiave primaria</strong> dell'altra tabella: " + cod(vera + "." + la.nome) + " non lo è.", v.punta[0].i, v.punta[0].f);
      if (la.tipo !== mia.col.tipo || /UNSIGNED/.test(la.tipoSql || "") !== /UNSIGNED/.test(mia.col.tipoSql)) throw malformata("Le due colonne devono avere lo <strong>stesso tipo</strong>: " + cod(mia.nome) + " è " + cod(mia.col.tipoSql) + ", " + cod(vera + "." + la.nome) + " è " + cod(la.tipoSql || { int: "INT", testo: "VARCHAR", data: "DATE", dec: "DECIMAL" }[la.tipo]) + ".", mia.i, mia.f);
      if ((v.suElimina === "SET NULL" || v.suModifica === "SET NULL") && (mia.col.nonNullo || mia.pk)) throw malformata(cod(mia.nome) + " è <code>NOT NULL</code>: con <code>SET NULL</code> non potrebbe diventare <code>NULL</code>.", mia.i, mia.f);
      v.vera = vera; v.la = la.nome;
    });

    // b) la tabella prende forma, una riga alla volta
    reg.passo({ clausola: null, didascalia: q.inizio || "L'istruzione è pronta. Premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.", viste: [], vuota: true });
    if (esiste) {
      reg.passo({ clausola: null, fine: true, didascalia: "La tabella " + cod(esiste) + " esiste già: con <code>IF NOT EXISTS</code> non succede niente, e non è un errore.", viste: [] });
      return { toccate: 0 };
    }
    const tit = "Struttura di " + nome;
    reg.passo({ clausola: "create", fuoco: [q.tabella.i, q.tabella.f], didascalia: "Si crea la tabella " + cod(nome) + ". Tra le parentesi si descrivono le colonne, una per riga, separate da virgole.", viste: [struttura(tit, "nuova", [])] });
    q.voci.forEach(function (v) {
      let frase, altre = [], legami = [], us = {}, st = {};
      if (v.k === "colonna") {
        const c = Object.assign({ pk: Boolean(v.pk) }, v.col);
        colonne.push(c);
        const chiave = q.voci.some(x => x.k === "pk" && x.colonne.some(n => n.nome.toLowerCase() === c.nome.toLowerCase()));
        frase = "Colonna " + cod(c.nome) + ": " + DESCRIVI(c) + "." + (c.nonNullo ? " <code>NOT NULL</code>: è <strong>obbligatoria</strong>." : chiave || c.pk ? "" : " Senza <code>NOT NULL</code> può restare vuota.") +
          (c.auto ? " <code>AUTO_INCREMENT</code>: il numero lo sceglie MySQL, uno in più a ogni riga." : "") + (c.unico ? " <code>UNIQUE</code>: due righe non possono avere lo stesso valore." : "") +
          (c.predefinito !== undefined && c.predefinito !== null ? " <code>DEFAULT</code>: se il valore non viene dato, è " + cod(mostra(c.predefinito, c)) + "." : "") + (c.pk ? " È la <strong>chiave primaria</strong>." : "");
        st[c.nome] = "nuova";
      } else {
        v.colonne.forEach(n => { const c = cerca(n); st[c.nome] = "nuova"; us[c.nome] = [4];
          if (v.k === "pk") { c.pk = true; us[c.nome] = [2, 4]; } else if (v.k === "unico") c.unico = v.colonne.length === 1; });
        const nomi = v.colonne.map(n => cod(cerca(n).nome)).join(" e ");
        if (v.k === "pk") frase = (v.colonne.length > 1 ? "La <strong>chiave primaria</strong> è composta da " + nomi + ": la coppia di valori non si può ripetere." : "La <strong>chiave primaria</strong> è " + nomi + ": identifica ogni riga, quindi è unica e non può essere <code>NULL</code>.");
        else if (v.k === "unico") frase = nomi + ": i valori non si possono ripetere.";
        else {
          const c = cerca(v.colonne[0]);
          c.fk = v.vera + "." + v.la; c.suElimina = v.suElimina; c.suModifica = v.suModifica;
          frase = nomi + " è una <strong>chiave esterna</strong>: i suoi valori devono esistere in " + cod(c.fk) + "." +
            (v.suElimina ? " " + cod("ON DELETE " + v.suElimina) + ": se si elimina la riga collegata, " + { RESTRICT: "MySQL lo impedisce.", CASCADE: "si elimina anche questa.", "SET NULL": "qui resta <code>NULL</code>." }[v.suElimina] : "") +
            (v.suModifica ? " " + cod("ON UPDATE " + v.suModifica) + ": se cambia la chiave collegata, " + { RESTRICT: "MySQL lo impedisce.", CASCADE: "si aggiorna anche questa.", "SET NULL": "qui resta <code>NULL</code>." }[v.suModifica] : "");
          if (v.vera !== nome) {
            altre = [struttura("Struttura di " + v.vera, "altra", db.tabelle[v.vera].colonne, { stati: { [v.la]: "trovata" }, usateIn: { [v.la]: [0] } })];
            legami = [{ da: ["nuova", c.nome, 0], a: ["altra", v.la, 0] }];
            altre[0].tipo = "sotto";
          }
        }
      }
      reg.passo({ clausola: v.clausola, fuoco: [v.i, v.f], didascalia: frase, viste: [struttura(tit, "nuova", colonne, { stati: st, usateIn: us })].concat(altre), legami: legami });
    });
    const parla = colonne.filter(c => !c.pk && !c.fk && /^(nome|cognome|titolo|prodotto|descrizione|email)/i.test(c.nome));
    const nomeRiga = (parla.length ? parla : colonne.filter(c => c.tipo === "testo" && !c.fk).slice(0, 1).concat(colonne.filter(c => c.pk)).slice(0, 1).concat(colonne.slice(0, 1)).slice(0, 1)).map(c => c.nome);
    db.tabelle[nome] = { nomeRiga: nomeRiga, colonne: colonne, righe: [], chiavi: [], prossimo: 1 };
    const senzaPk = !colonne.some(c => c.pk);
    reg.passo({ clausola: null, fine: true, avviso: senzaPk, didascalia: "Fine: la tabella " + cod(nome) + " esiste, con " + quante(colonne.length, "colonna", "colonne") + ", ed è <strong>vuota</strong>." + (senzaPk ? " Attenzione: <strong>manca la chiave primaria</strong>. MySQL lo permette, ma ogni tabella dovrebbe averla." : " Le righe si aggiungono con <code>INSERT INTO</code>."),
      viste: [struttura(tit, "nuova", colonne), vista("tabella", nome, colonneDi(db, nome), [], { tipo: "sotto finale" })] });
    return { toccate: 0 };
  }

  // in che ordine si eseguono le clausole (i numeri nei pallini accanto al codice)
  function numera(q) {
    const giunzioni = q.clausole.filter(c => /^join/.test(c.id)).map(c => c.id);
    const ordine = ["insert", "values", "delete", "update", "from"].concat(giunzioni, ["where", "set", "group", "having", "select", "order", "limit"]);
    let n = 0;
    ordine.forEach(id => { const c = q.clausole.find(x => x.id === id); if (c) c.ordine = ++n; });
  }

  /* ---------- Tutto insieme ---------- */
  // guarda: valori che fanno mostrare la loro riga da sola (la pagina la vuole far notare)
  function esegui(testo, db, inizio, guarda) {
    let q = null, reg = null, esito = null, errore = null;
    try {
      q = analizza(testo);
      q.testo = testo; q.inizio = inizio;
      numera(q);
      reg = registratore(q, testo);
      reg.guarda = guarda;
      if (q.tipo === "select") esito = eseguiSelect(q, db, reg);
      else if (q.tipo === "insert") esito = eseguiInsert(q, db, reg);
      else if (q.tipo === "create") esito = eseguiCreate(q, db, reg);
      else esito = eseguiModifica(q, db, reg);
    } catch (err) {
      if (!(err instanceof ErroreSQL)) throw err;
      errore = { codice: err.codice, messaggio: err.messaggio, spiega: err.spiega, i: err.i, f: err.f };
      const passi = reg ? reg.passi : [];
      if (!passi.length) passi.push({ clausola: null, didascalia: inizio || "La query è pronta. Premi <strong>▶ Riproduci</strong>, oppure <kbd>→</kbd> per un passo alla volta.", viste: [], vuota: true, fatte: {} });
      const c = q && q.clausole.find(x => err.i >= x.i && err.i < x.f);
      const ultime = passi[passi.length - 1].viste || [];
      // l'errore arriva prima di cominciare: nessuna tabella; durante INSERT/DELETE: si vedono le tabelle
      passi.push({ clausola: c ? c.id : null, fuoco: err.i === undefined ? null : [err.i, err.f], errore: errore, didascalia: err.spiega, viste: ultime, legami: passi[passi.length - 1].legami, fatte: passi[passi.length - 1].fatte || {} });
      return { testo: testo, tipo: q && q.tipo, clausole: q ? q.clausole : [], passi: passi, risultato: null, errore: errore };
    }
    return { testo: testo, tipo: q.tipo, clausole: q.clausole, passi: reg.passi, risultato: esito, errore: null };
  }

  // Una clausola per riga (per le query scritte a mano)
  function impagina(testo) {
    let q;
    try { q = analizza(testo); } catch (err) { if (err instanceof ErroreSQL) return testo.trim(); throw err; }
    const inizi = new Set(q.clausole.map(c => c.i));
    const ultima = q.clausole[q.clausole.length - 1].f;
    let r = "", prec = null;
    pezzi(testo).forEach(function (p) {
      if (p.t === "fine") return;
      const spazio = prec && p.i > prec.f;
      r += !prec ? "" : inizi.has(p.i) ? (q.tipo === "create" ? "\n  " : "\n") : q.tipo === "create" && p.v === ")" && p.i >= ultima ? "\n" : spazio ? " " : "";
      r += testo.slice(p.i, p.f);
      prec = p;
    });
    return /;$/.test(r) ? r : r + ";";
  }

  return { esegui: esegui, copia: copia, impagina: impagina, mostra: mostra, analizza: analizza, esc: esc, RISERVATE: RISERVATE, CHIAVI_CREATE: CHIAVI_CREATE };
})();

if (typeof module !== "undefined") module.exports = SQL;
