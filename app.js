/* Camminare insieme: tutto resta sul dispositivo (localStorage). Nessuna chiamata di rete. */
(function () {
  "use strict";

  // ---------- Archivio locale ----------
  const KEY = "germoglio.v1";
  const defaults = {
    name: "",
    cleanDate: "",
    acceptedNote: false,
    checkins: {},          // "AAAA-MM-GG": {mood, energy, sleep, urge, note}
    favorites: [],
    diary: [],             // riflessioni personali: {id, t (ms), text, readingId?, readingTitle?, edited?}
    contacts: [
      // Segnaposto modificabili dall'utente nelle Impostazioni.
      { label: "Emergenze", number: "112", primary: true },
      { label: "Linea di ascolto (da confermare)", number: "" },
      { label: "Persona di fiducia / sponsor", number: "" }
    ]
  };
  function load() {
    let s;
    try { s = Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY)) || {}); }
    catch (e) { s = Object.assign({}, defaults); }
    if (!Array.isArray(s.diary)) s.diary = [];
    return s;
  }
  let state = load();
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

  // ---------- Utilità ----------
  const $ = (s, el = document) => el.querySelector(s);
  const view = $("#view");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayKey = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’`]/g, "'");
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add("hidden"), 2200);
  }

  // ---------- Riflessioni senza ripetizioni ----------
  // Ogni elenco (tutte, o un argomento) ha un ordine mescolato salvato sul telefono:
  // si scorrono tutte prima di ricominciare, e la stessa non compare mai due volte di seguito.
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function nextFrom(key, list) {
    if (!list.length) return null;
    const ids = list.map((r) => r.id);
    const decks = state.decks || (state.decks = {});
    let d = decks[key];
    if (!d || !Array.isArray(d.order)) d = decks[key] = { order: shuffle(ids.slice()), pos: 0 };
    // Allinea l'ordine ai contenuti attuali: via i testi tolti, nuovi testi tra quelli ancora da leggere.
    const before = d.order.slice(0, d.pos).filter((id) => ids.includes(id));
    const rest = d.order.slice(d.pos).filter((id) => ids.includes(id));
    ids.filter((id) => !before.includes(id) && !rest.includes(id))
      .forEach((id) => rest.splice(Math.floor(Math.random() * (rest.length + 1)), 0, id));
    d.order = before.concat(rest); d.pos = before.length;
    if (d.pos >= d.order.length) {           // giro completo: nuovo ordine
      d.order = shuffle(ids.slice()); d.pos = 0;
    }
    // Mai lo stesso testo appena mostrato.
    if (d.order[d.pos] === state.lastReading && d.order.length > 1) {
      const swap = d.pos + 1 < d.order.length ? d.pos + 1 : null;
      if (swap !== null) [d.order[d.pos], d.order[swap]] = [d.order[swap], d.order[d.pos]];
      else { d.order = shuffle(ids.slice()); d.pos = 0; if (d.order[0] === state.lastReading) d.order.push(d.order.shift()); }
    }
    const id = d.order[d.pos++];
    state.lastReading = id; save();
    return list.find((r) => r.id === id);
  }
  // La riflessione del giorno resta la stessa per tutta la giornata, ma viene dalla sequenza.
  function readingOfDay() {
    const k = todayKey();
    const cur = state.daily && state.daily.date === k && READINGS.find((r) => r.id === state.daily.id);
    if (cur) return cur;
    const r = nextFrom("tutte", READINGS);
    state.daily = { date: k, id: r.id }; save();
    return r;
  }
  const nextOfTopic = (t) => nextFrom("tema:" + t, byTopic(t));
  const byTopic = (t) => READINGS.filter((r) => r.topic === t);

  function readingCard(r, cls = "peach") {
    const fav = state.favorites.includes(r.id);
    return `<article class="card ${cls}">
      <p class="reading-title">${esc(r.title)}</p>
      <p class="reading-text">${esc(r.text)}</p>
      <div class="ask">${esc(r.ask)}</div>
      <div class="row" style="margin-top:10px">
        <button class="btn ghost" data-fav="${r.id}">${fav ? "★ Salvata" : "☆ Salva"}</button>
        <button class="btn ghost" data-write="${r.id}">✍️ Scrivi</button>
        <span class="chip">${TOPICS[r.topic].icon} ${esc(TOPICS[r.topic].label)}</span>
      </div>
    </article>`;
  }

  // ---------- Segnali di crisi ----------
  const CRISIS = [
    "suicid", "uccidermi", "ammazzarmi", "farla finita", "togliermi la vita", "non voglio piu vivere",
    "voglio morire", "vorrei morire", "meglio morto", "meglio morta", "farmi del male", "tagliarmi",
    "autolesion", "non ce la faccio piu", "spararmi", "buttarmi", "impiccarmi", "overdose", "sparire per sempre"
  ];
  const isCrisis = (txt) => { const t = norm(txt); return CRISIS.some((k) => t.includes(k)); };

  const MEDICAL = ["farmac", "medicin", "dosaggio", "dose di", "quante pastiglie", "metadone", "buprenorfin", "subutex",
    "suboxone", "naloxon", "astinenza fisica", "crisi di astinenza", "sintomi", "psicofarmac", "antidepress", "posso prendere", "interazion"];
  const isMedical = (txt) => { const t = norm(txt); return MEDICAL.some((k) => t.includes(k)); };

  function openCrisis() {
    const list = $("#crisisList");
    list.innerHTML = state.contacts.map((c) => c.number
      ? `<a href="tel:${esc(c.number.replace(/\s/g, ""))}" class="${c.primary ? "primary" : ""}"><span>📞 ${esc(c.label)}</span><span class="n">${esc(c.number)}</span></a>`
      : `<a href="#" data-goto-settings class="todo"><span>➕ ${esc(c.label)}</span><span class="n">aggiungi</span></a>`).join("");
    $("#crisis").classList.remove("hidden");
  }

  function openBreath() {
    $("#breath").classList.remove("hidden");
    const steps = [["Inspira", 4000], ["Trattieni", 2000], ["Espira", 6000]];
    let i = 0; const txt = $("#breathText");
    (function loop() {
      if ($("#breath").classList.contains("hidden")) return;
      txt.textContent = steps[i][0]; const ms = steps[i][1]; i = (i + 1) % steps.length;
      openBreath._t = setTimeout(loop, ms);
    })();
  }

  // ---------- Contatore del recupero ----------
  // Durata dalla data di inizio a oggi, in anni/mesi/giorni di calendario (o settimane se meno di un mese).
  function recoverySpan(startKey) {
    const [y0, m0, d0] = startKey.split("-").map(Number);
    const now = new Date();
    const start = new Date(y0, m0 - 1, d0);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const total = Math.round((today - start) / 864e5);
    if (isNaN(total) || total < 0) return null;
    let months = (today.getFullYear() - y0) * 12 + (today.getMonth() - (m0 - 1));
    let anchor = new Date(y0, m0 - 1 + months, Math.min(d0, new Date(y0, m0 + months, 0).getDate()));
    if (anchor > today) { months--; anchor = new Date(y0, m0 - 1 + months, Math.min(d0, new Date(y0, m0 + months, 0).getDate())); }
    const days = Math.round((today - anchor) / 864e5);
    return { total, years: Math.floor(months / 12), months: months % 12, days };
  }
  const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
  const joinParts = (p) => p.length <= 1 ? (p[0] || "") : p.slice(0, -1).join(", ") + " e " + p[p.length - 1];
  function spanText(s) {
    if (s.total === 0) return "Oggi è il primo giorno";
    if (s.years === 0 && s.months === 0) {
      const w = Math.floor(s.days / 7), d = s.days % 7;
      return joinParts([w && plural(w, "settimana", "settimane"), d && plural(d, "giorno", "giorni")].filter(Boolean));
    }
    return joinParts([s.years && plural(s.years, "anno", "anni"), s.months && plural(s.months, "mese", "mesi"), s.days && plural(s.days, "giorno", "giorni")].filter(Boolean));
  }
  // Complimenti sempre positivi, scelti in base al giorno (non alla durata).
  const PRAISE = [
    "Complimenti: ogni giorno è un passo.",
    "Bravo/a! Il tempo che hai costruito è tuo e vale.",
    "Complimenti per esserci, anche oggi.",
    "Che bel cammino: un giorno alla volta, ce la stai facendo.",
    "Ogni giorno pulito è una conquista. Complimenti!",
    "Sei qui, ed è questo che conta. Bravo/a!",
    "Complimenti: il coraggio di oggi è già un regalo a te stesso/a.",
  ];
  function counterCard() {
    const s = state.cleanDate ? recoverySpan(state.cleanDate) : null;
    if (!s) return `<div class="card sage counter-invite"><strong>🌱 Il tuo tempo di recupero</strong>
      <p class="small" style="margin:.3em 0 .5em">Se ti va, puoi inserire la data di inizio del tuo percorso: qui vedrai il tempo che stai costruendo. Nessuna fretta.</p>
      <a href="#" data-goto-settings class="small link">Apri le Impostazioni</a></div>`;
    const praise = PRAISE[s.total % PRAISE.length];
    return `<section class="card recovery" aria-label="Tempo di recupero">
      <div class="rec-label">Il tuo tempo di recupero</div>
      <div class="rec-main"><span class="rec-num">${s.total}</span><span class="rec-unit">${s.total === 1 ? "giorno" : "giorni"}</span></div>
      ${s.total >= 7 ? `<div class="rec-span">${spanText(s)}</div>` : ""}
      <div class="rec-praise">🌼 ${s.total === 0 ? "Oggi è il primo giorno. Complimenti per aver iniziato!" : praise}</div>
    </section>`;
  }

  // ---------- Schermata: Oggi ----------
  function viewOggi() {
    const r = readingOfDay();
    const hour = new Date().getHours();
    const hello = hour < 12 ? "Buongiorno" : hour < 18 ? "Buon pomeriggio" : "Buonasera";
    const counter = counterCard();
    const done = state.checkins[todayKey()];
    view.innerHTML = `
      <h1>${hello}${state.name ? ", " + esc(state.name) : ""} 🌼</h1>
      <p class="small">${new Date().toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</p>
      ${counter}
      ${!state.acceptedNote ? `<div class="card lav"><strong>Prima di iniziare</strong>
        <p class="small" style="margin:.4em 0">Camminare insieme è un piccolo compagno quotidiano. Non è un servizio medico e non sostituisce medici, terapeuti o servizi per le dipendenze. I tuoi dati restano solo su questo telefono.</p>
        <button class="btn" id="okNote">Ho capito</button></div>` : ""}
      <h2>La riflessione di oggi</h2>
      ${readingCard(r)}
      <div class="row">
        <button class="btn alt" id="another">Un'altra riflessione</button>
        ${done ? `<span class="small">Check-in di oggi fatto ✓</span>` : `<button class="btn ghost" data-tab-go="checkin">Come sto oggi?</button>`}
      </div>
      ${new Date().getHours() >= 18 && !eveningEntryToday() ? `<div class="card lav" style="margin-top:18px"><strong>🌙 Le domande della sera</strong>
        <p class="small" style="margin:.3em 0 .5em">Tre domande per ripensare alla giornata, quando hai un momento.</p>
        <button class="btn ghost" data-tab-go="diario">Rispondi</button></div>` : ""}
      <div class="disclaimer" style="margin-top:18px">Questa app non sostituisce cure professionali. Se sei in difficoltà tocca <strong>Aiuto</strong> in alto.</div>`;
    const ok = $("#okNote"); if (ok) ok.onclick = () => { state.acceptedNote = true; save(); viewOggi(); };
    $("#another").onclick = () => {
      const other = nextFrom("tutte", READINGS);
      view.querySelector("article").outerHTML = readingCard(other);
    };
  }

  // ---------- Schermata: Come sto (check-in) ----------
  const MOODS = ["😢", "😟", "😐", "🙂", "😄"];
  function viewCheckin() {
    const key = todayKey();
    const c = Object.assign({ mood: null, energy: null, sleep: null, urge: null, note: "" }, state.checkins[key] || {});
    const last7 = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
    view.innerHTML = `
      <h1>Come stai oggi?</h1>
      <p class="small">Bastano pochi secondi. Rispondi solo a quello che vuoi.</p>
      <div class="card">
        <label class="q">Umore</label>
        <div class="faces" data-field="mood">${MOODS.map((m, i) => `<button data-v="${i + 1}" aria-label="umore ${i + 1}">${m}</button>`).join("")}</div>
        <label class="q">Come hai dormito?</label>
        <div class="opts" data-field="sleep"><button data-v="1">Male</button><button data-v="2">Così così</button><button data-v="3">Bene</button></div>
        <label class="q">Come sta il corpo, l'energia?</label>
        <div class="opts" data-field="energy"><button data-v="1">Stanco/a</button><button data-v="2">Normale</button><button data-v="3">In forma</button></div>
        <label class="q">Voglia di usare</label>
        <div class="opts" data-field="urge"><button data-v="0">Nessuna</button><button data-v="1">Un po'</button><button data-v="2">Forte</button><button data-v="3">Fortissima</button></div>
        <label class="q" for="note">Vuoi scrivere qualcosa?</label>
        <textarea id="note" placeholder="Un pensiero, una cosa per cui sei grato, una difficoltà...">${esc(c.note)}</textarea>
        <button class="btn block" id="saveCheck">Salva</button>
      </div>
      <div id="suggest"></div>
      <div class="card"><strong>Ultimi 7 giorni</strong>
        <div class="history">${last7.map((d) => { const e = state.checkins[todayKey(d)]; return `<div>${e && e.mood ? MOODS[e.mood - 1] : "·"}<small>${d.toLocaleDateString("it-IT", { weekday: "short" })}</small></div>`; }).join("")}</div>
      </div>`;
    view.querySelectorAll("[data-field]").forEach((g) => {
      const f = g.dataset.field;
      g.querySelectorAll("button").forEach((b) => {
        if (String(c[f]) === b.dataset.v) b.classList.add("sel");
        b.onclick = () => { g.querySelectorAll("button").forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); c[f] = +b.dataset.v; };
      });
    });
    $("#saveCheck").onclick = () => {
      c.note = $("#note").value.trim();
      state.checkins[key] = c; save();
      if (isCrisis(c.note)) { openCrisis(); }
      const topic = topicFromCheckin(c);
      $("#suggest").innerHTML = `<p><strong>Grazie per esserti fermato un momento.</strong> ${esc(responseFor(c))}</p>${readingCard(nextOfTopic(topic), "sage")}
        ${c.urge >= 2 ? `<button class="btn alt" data-breath>Respiriamo un minuto</button>` : ""}`;
      toast("Salvato sul telefono");
      $("#suggest").scrollIntoView({ behavior: "smooth" });
    };
  }
  function topicFromCheckin(c) {
    if (c.urge >= 2) return "voglia";
    if (c.mood && c.mood <= 2) return pick(["accettazione", "insieme", "paura"]);
    if (c.energy === 1 || c.sleep === 1) return "noia";
    if (c.mood >= 4) return "gratitudine";
    return "oggi";
  }
  function responseFor(c) {
    if (c.urge >= 2) return "La voglia è forte: non devi resistere per sempre, solo per i prossimi minuti. Se puoi, chiama qualcuno.";
    if (c.mood && c.mood <= 2) return "Le giornate pesanti passano. Non devi affrontarla da solo.";
    if (c.sleep === 1) return "Dormire male rende tutto più faticoso: oggi sii gentile con te stesso.";
    if (c.mood >= 4) return "Che bello sentirti così. Ricordati di cosa ti ha aiutato.";
    return "Ecco una lettura per accompagnarti.";
  }

  // ---------- Schermata: Argomenti ----------
  function viewArgomenti(topic) {
    if (topic) {
      const t = TOPICS[topic];
      view.innerHTML = `<button class="back" id="back">← Tutti gli argomenti</button>
        <h1>${t.icon} ${esc(t.label)}</h1>${byTopic(topic).map((r) => readingCard(r)).join("")}`;
      $("#back").onclick = () => viewArgomenti();
      return;
    }
    view.innerHTML = `<h1>Argomenti</h1>
      <p class="small">Scegli quello che senti vicino adesso.</p>
      <input type="search" id="q" placeholder="Cerca: paura, ricaduta, solitudine...">
      <div id="results"></div>
      <div class="topics">${Object.entries(TOPICS).map(([k, t]) => `<button class="topic" data-topic="${k}"><span>${t.icon}</span>${esc(t.label)}</button>`).join("")}</div>
      ${state.favorites.length ? `<h2 style="margin-top:22px">★ Le mie salvate</h2>${READINGS.filter((r) => state.favorites.includes(r.id)).map((r) => readingCard(r, "lav")).join("")}` : ""}
      <div class="card sage more-link"><strong>📖 Per approfondire</strong>
        <p class="small">Un sito con informazioni sui problemi di dipendenza in generale. Si apre nel browser e serve la connessione.</p>
        <a href="https://anteprima.telavevodetto.pages.dev/" target="_blank" rel="noopener noreferrer" class="btn ghost">Apri il sito ↗</a></div>
      <div class="card peach more-link help-local"><strong>🧭 Dove trovare aiuto in Sardegna</strong>
        <p class="small">Servizi pubblici per le dipendenze. Sono gratuiti; orari e numeri possono cambiare, quindi controlla sul sito ufficiale (dati verificati a dicembre 2026).</p>
        <h3>Cagliari: SerD della ASL n. 8</h3>
        <p class="small">Servizio Sanitario Dipendenze, Cittadella della Salute, Via dei Valenzani 4, Padiglione Q.<br>Lunedì–venerdì 8:00–13:30; lunedì–giovedì anche 15:00–18:00.</p>
        <a href="tel:0706096300" class="btn alt">📞 070 609 6300</a>
        <a href="https://www.asl8cagliari.it/strutture/servizio-sanitario-dipendenze-serd-cagliari/" target="_blank" rel="noopener noreferrer" class="btn ghost">Sito ASL Cagliari ↗</a>
        <h3>Tutta la Sardegna</h3>
        <p class="small">L'elenco ufficiale dei SerD della Sardegna (Alghero, Carbonia, Iglesias, Nuoro, Olbia, Oristano, Quartu, Sassari e altri), dal sito del Dipartimento per le politiche contro la droga.</p>
        <a href="https://www.dipendenze.gov.it/it/servizi-sul-territorio/serd-in-italia/sardegna/" target="_blank" rel="noopener noreferrer" class="btn ghost">Elenco SerD Sardegna ↗</a>
        <h3>Numero verde nazionale</h3>
        <p class="small">Numero unico per le dipendenze dell'Istituto Superiore di Sanità: gratuito e anonimo, dal lunedì al venerdì. Dà informazioni e indica i servizi vicini a te.</p>
        <a href="tel:800940789" class="btn alt">📞 800 940 789</a>
        <p class="small">Per un'emergenza medica chiama il <a href="tel:112"><strong>112</strong></a>.</p></div>`;
    view.querySelectorAll("[data-topic]").forEach((b) => (b.onclick = () => viewArgomenti(b.dataset.topic)));
    $("#q").oninput = (e) => {
      const q = norm(e.target.value.trim());
      if (q.length < 2) { $("#results").innerHTML = ""; return; }
      const hits = READINGS.filter((r) => norm([r.title, r.text, r.tags.join(" "), TOPICS[r.topic].label].join(" ")).includes(q));
      $("#results").innerHTML = hits.length ? hits.map((r) => readingCard(r)).join("") : `<p class="small">Nessun risultato. Prova un argomento qui sotto.</p>`;
    };
  }

  // ---------- Schermata: Parliamo (assistente a regole) ----------
  let chatLog = [];
  const FEELINGS = [
    { label: "Ho voglia di usare", topic: "voglia", say: "Grazie per averlo detto, è già un passo importante. La voglia sale come un'onda e poi scende. Non devi resistere per sempre: solo per i prossimi cinque minuti.", extra: ["breath", "call"] },
    { label: "Mi sento solo/a", topic: "insieme", say: "La solitudine pesa. Tante persone in recupero l'hanno provata e hanno scoperto che parlarne la alleggerisce.", extra: ["call"] },
    { label: "Ansia o paura", topic: "paura", say: "Proviamo a rallentare un attimo. La paura spesso parla del futuro; adesso, in questo momento, sei qui.", extra: ["breath"] },
    { label: "Rabbia o nervosismo", topic: "accettazione", say: "La rabbia è un'emozione normale. A volte è un disagio con noi stessi travestito. Prima di agire, un respiro.", extra: ["breath"] },
    { label: "Tristezza", topic: "accettazione", say: "È normale sentirsi tristi, non è un fallimento. Sii gentile con te oggi.", extra: ["call"] },
    { label: "Noia, vuoto", topic: "noia", say: "I giorni grigi capitano. Spesso sono proprio quelli in cui, sotto sotto, si cresce.", extra: [] },
    { label: "Sono in una situazione a rischio", topic: "rischio", say: "Hai fatto bene a fermarti un attimo: accorgersi del rischio è già proteggersi. Se puoi, allontanati da quella situazione e senti subito qualcuno di fiducia.", extra: ["call", "breath"] },
    { label: "Ho avuto una ricaduta", topic: "ricaduta", say: "Grazie per la tua onestà. Una ricaduta non cancella tutto quello che hai fatto. La cosa più importante ora è non restare solo/a con questo.", extra: ["call"] }
  ];
  const KEYWORDS = [
    { k: ["voglia", "usare", "farmi", "sballo", "craving", "bere", "dose"], topic: "voglia" },
    { k: ["situazione a rischio", "a rischio", "spacciat", "pusher", "con cui usavo", "con cui mi facevo", "vecchi amici", "vecchio amico", "giro di prima",
      "ho incontrato", "soldi", "stipendio", "contanti", "festa", "feste", "natale", "capodanno", "stress", "dove usavo", "mi hanno offerto"], topic: "rischio" },
    { k: ["solo", "sola", "nessuno", "isolat"], topic: "insieme" },
    { k: ["paura", "ansia", "panico", "agitat", "preoccup"], topic: "paura" },
    { k: ["rabbia", "arrabbiat", "nervos", "incazz", "risentim"], topic: "accettazione" },
    { k: ["non sto bene", "sto male", "triste", "giu", "depress", "piango", "vuoto dentro", "inutile", "schifo"], topic: "accettazione" },
    { k: ["noia", "annoi", "stanco", "stanca", "apatia"], topic: "noia" },
    { k: ["ricadut", "ricaduto", "ho usato", "ho ripreso"], topic: "ricaduta" },
    { k: ["grazie", "grato", "grata", "felice", "contento", "contenta", "sto bene"], topic: "gratitudine" },
    { k: ["speranza", "cambiare", "futuro"], topic: "speranza" },
    { k: ["mentire", "bugie", "onest"], topic: "onesta" }
  ];

  function bot(text, opts = {}) { chatLog.push({ who: "bot", text, ...opts }); renderChat(); }
  function me(text) { chatLog.push({ who: "me", text }); renderChat(); }

  function renderChat() {
    if (currentTab !== "parla") return;
    const box = $("#chat");
    box.innerHTML = chatLog.map((m, i) => {
      if (m.who === "me") return `<div class="msg me">${esc(m.text)}</div>`;
      let html = `<div class="msg bot">${esc(m.text)}${m.reading ? readingCard(m.reading, "sage") : ""}</div>`;
      if (m.quick && i === chatLog.length - 1) html += `<div class="quick">${m.quick.map((q, j) => `<button data-q="${j}">${esc(q.label)}</button>`).join("")}</div>`;
      return html;
    }).join("");
    const last = chatLog[chatLog.length - 1];
    box.querySelectorAll("[data-q]").forEach((b) => (b.onclick = () => { const q = last.quick[+b.dataset.q]; me(q.label); setTimeout(q.run, 350); }));
    window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }

  function extrasQuick(extra) {
    const q = [];
    if (extra.includes("breath")) q.push({ label: "🌬️ Respiriamo un minuto", run: () => { openBreath(); bot("Quando hai finito sono qui. Come va adesso?", { quick: moodQuick() }); } });
    const trusted = state.contacts.find((c) => !c.primary && c.number);
    if (extra.includes("call")) q.push(trusted
      ? { label: "📞 Chiama " + trusted.label, run: () => { location.href = "tel:" + trusted.number.replace(/\s/g, ""); bot("Ottima scelta. Io resto qui se ti serve."); } }
      : { label: "📞 Salva un numero di fiducia", run: () => openSettings() });
    q.push({ label: "Altro argomento", run: askFeeling });
    q.push({ label: "Per ora basta", run: () => bot("Va bene. Grazie di aver parlato con me. Un giorno alla volta 🌱") });
    return q;
  }
  function moodQuick() {
    return [
      { label: "😊 Bene", run: () => { recordMood(4); bot("Che bello! Vuoi la riflessione di oggi o preferisci annotare una cosa per cui sei grato?", { quick: [
        { label: "La riflessione di oggi", run: () => bot("Eccola:", { reading: readingOfDay(), quick: extrasQuick([]) }) },
        { label: "Annoto una gratitudine", run: () => openWrite({ prompt: "Oggi sono grato/a per..." }) },
        { label: "Per ora basta", run: () => bot("A presto. Buona giornata 🌼") }] }); } },
      { label: "😐 Così così", run: () => { recordMood(3); askFeeling(); } },
      { label: "😟 Male", run: () => { recordMood(2); askFeeling(); } },
      { label: "Ho una domanda", run: () => bot("Scrivimi pure qui sotto. Posso parlarti del programma, delle riunioni, dei passi, o proporti delle letture.") }
    ];
  }
  function askFeeling() {
    bot("Che cosa pesa di più in questo momento?", { quick: FEELINGS.map((f) => ({ label: f.label, run: () => respondFeeling(f) }))
      .concat([{ label: "Preferisco scrivere", run: () => bot("Ti ascolto. Scrivi come ti senti, con parole tue.") }]) });
  }
  function respondFeeling(f) {
    bot(f.say, { reading: nextOfTopic(f.topic), quick: extrasQuick(f.extra) });
  }
  function recordMood(v) {
    const k = todayKey(); state.checkins[k] = Object.assign({}, state.checkins[k] || {}, { mood: v }); save();
  }

  function handleText(txt) {
    if (isCrisis(txt)) {
      openCrisis();
      bot("Mi preoccupa quello che mi scrivi e mi importa di te. Ti ho aperto i numeri di aiuto: per favore chiama adesso, o chiedi a qualcuno vicino a te di stare con te. Io non posso intervenire, ma una persona sì.", { quick: [
        { label: "📞 Mostra i numeri", run: openCrisis },
        { label: "🌬️ Respiriamo intanto", run: openBreath }] });
      return;
    }
    if (isMedical(txt)) {
      bot("Su farmaci, dosi o sintomi fisici non posso darti indicazioni: è importante parlarne con il tuo medico o con il servizio per le dipendenze. Se stai male fisicamente in modo serio, chiama il 112.", { quick: extrasQuick([]) });
      return;
    }
    const t = norm(txt);
    // Le situazioni a rischio hanno la precedenza sulle domande frequenti (es. "ho incontrato" non è "riunione").
    const risk = KEYWORDS.find((g) => g.topic === "rischio" && g.k.some((k) => t.includes(k)));
    if (risk) { respondFeeling(FEELINGS.find((x) => x.topic === "rischio")); return; }
    const faq = FAQ.find((f) => f.keys.some((k) => t.includes(norm(k))));
    if (faq) { bot(faq.answer, { reading: nextOfTopic(faq.topic), quick: extrasQuick([]) }); return; }
    const hit = KEYWORDS.find((g) => g.k.some((k) => t.includes(k)));
    if (hit) {
      const f = FEELINGS.find((x) => x.topic === hit.topic);
      if (f) { respondFeeling(f); return; }
      bot("Grazie per avermelo raccontato. Ecco qualcosa che potrebbe parlarti:", { reading: nextOfTopic(hit.topic), quick: extrasQuick([]) });
      return;
    }
    bot("Ti ho letto. Non sono sicuro di aver capito bene: vuoi scegliere tu l'argomento?", { quick: FEELINGS.slice(0, 4).map((f) => ({ label: f.label, run: () => respondFeeling(f) }))
      .concat([{ label: "Mostra tutti gli argomenti", run: () => setTab("argomenti") }]) });
  }

  function viewParla() {
    view.innerHTML = `<div class="chat" id="chat"></div>
      <form class="composer" id="composer" autocomplete="off">
        <input type="text" id="msg" placeholder="Scrivi qui..." aria-label="Messaggio">
        <button class="btn" type="submit">Invia</button>
      </form>
      <p class="small">Sono un assistente semplice, funziono senza internet e non salvo le conversazioni. Non sono un medico.</p>`;
    if (!chatLog.length) {
      const hour = new Date().getHours();
      bot((hour < 12 ? "Buongiorno" : hour < 18 ? "Ciao" : "Buonasera") + (state.name ? " " + state.name : "") + " 🌼 Come ti senti in questo momento?", { quick: moodQuick() });
    } else renderChat();
    $("#composer").onsubmit = (e) => {
      e.preventDefault(); const v = $("#msg").value.trim(); if (!v) return;
      $("#msg").value = ""; me(v); setTimeout(() => handleText(v), 400);
    };
  }

  // ---------- Diario personale ----------
  // Le riflessioni scritte dall'utente, con data e ora, salvate solo sul telefono.
  const SLEEP = ["", "male", "così così", "bene"];
  const ENERGY = ["", "stanco/a", "normale", "in forma"];
  const URGE = ["nessuna", "un po'", "forte", "fortissima"];
  const fmtDay = (d) => d.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const fmtTime = (d) => d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" });
  const keyToDate = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 23, 59); };

  function openSheet(html) {
    $("#sheetBody").innerHTML = html;
    $("#sheet").classList.remove("hidden");
    $("#sheetBody").scrollTop = 0;
  }
  const closeSheet = () => $("#sheet").classList.add("hidden");

  // Scrivere (o modificare) una riflessione. opts: {reading, entry, prompt}
  function openWrite(opts = {}) {
    const entry = opts.entry || null;
    const r = opts.reading || (entry && entry.readingId && READINGS.find((x) => x.id === entry.readingId)) || null;
    const title = r ? r.title : entry && entry.readingTitle;
    openSheet(`<h2>${entry ? "Modifica la riflessione" : "La mia riflessione"}</h2>
      ${title ? `<p class="small" style="margin:0 0 6px">Su: <strong>«${esc(title)}»</strong></p>` : ""}
      ${r && !entry ? `<div class="ask" style="margin-bottom:10px">${esc(r.ask)}</div>` : ""}
      <p class="small" style="margin:0 0 6px">${esc(fmtDay(entry ? new Date(entry.t) : new Date()))}</p>
      <textarea id="wText" class="diary-input" placeholder="${esc(opts.prompt || "Scrivi liberamente: cosa ti fa pensare, come ti senti, cosa vuoi ricordare...")}">${entry ? esc(entry.text) : ""}</textarea>
      <div class="row">
        <button class="btn" id="wSave">Salva nel diario</button>
        <button class="btn ghost" data-close="sheet">Annulla</button>
      </div>
      <p class="small">Resta solo su questo telefono. La ritrovi nella sezione <strong>Diario</strong>.</p>`);
    const ta = $("#wText");
    if (opts.prompt && !entry) { ta.value = opts.prompt + " "; }
    setTimeout(() => { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }, 50);
    $("#wSave").onclick = () => {
      const text = ta.value.trim();
      if (!text || (opts.prompt && text === opts.prompt.trim())) { toast("Scrivi qualcosa prima di salvare"); return; }
      if (entry) { entry.text = text; entry.edited = Date.now(); }
      else state.diary.push({ id: Date.now(), t: Date.now(), text, readingId: r ? r.id : null, readingTitle: r ? r.title : "" });
      save(); closeSheet(); toast("Salvata nel diario");
      if (isCrisis(text)) openCrisis();
      if (currentTab === "diario") viewDiario();
    };
  }

  // Tutte le voci (riflessioni + note di "Come sto"), dalla più recente.
  function diaryItems(opts = { diary: true, checkins: true }) {
    const items = [];
    if (opts.diary) state.diary.forEach((e) => items.push({ kind: "diary", t: e.t, e }));
    if (opts.checkins) Object.entries(state.checkins).forEach(([k, c]) => {
      if (c && (c.mood || c.sleep || c.energy || c.urge != null || c.note)) items.push({ kind: "check", t: keyToDate(k).getTime(), key: k, c });
    });
    return items.sort((a, b) => b.t - a.t);
  }
  function checkSummary(c) {
    return [c.mood && "Umore " + MOODS[c.mood - 1], c.sleep && "Sonno: " + SLEEP[c.sleep], c.energy && "Energia: " + ENERGY[c.energy],
      c.urge != null && "Voglia di usare: " + URGE[c.urge]].filter(Boolean).join(" · ");
  }

  // ---------- Le domande della sera ----------
  // Ispirate all'inventario giornaliero «Vivendo il programma» (senza riferimenti religiosi).
  // Tre domande al giorno, sempre le stesse per tutta la giornata, diverse da un giorno all'altro.
  const EVENING_Q = [
    "Oggi è stata una buona giornata? Perché?",
    "Sono stato gentile con me stesso oggi?",
    "Che cosa ho fatto oggi che non avrei voluto fare?",
    "Che cosa ho tralasciato che avrei voluto fare?",
    "Ho letto o ascoltato qualcosa che mi ha aiutato oggi?",
    "Ero contento oggi? Che cosa mi ha fatto stare bene?",
    "Ero sereno oggi? Che cosa mi ha tolto la serenità?",
    "Ho parlato con lo sponsor o con una persona di fiducia oggi?",
    "Sono andato a una riunione oggi? Che cosa mi porto a casa?",
    "Ho condiviso con qualcuno quello che sto vivendo?",
    "La dipendenza ha pesato sulle mie scelte oggi? In che modo?",
    "Chi sono le persone di cui mi fido, oggi?",
    "Chi ha fiducia in me, oggi?",
    "Ho dato qualcosa di me senza aspettarmi niente in cambio?",
    "C'è stata paura nella mia giornata? Di che cosa?",
    "Ho provato gioie o dolori forti oggi?",
    "Ho sentito o incontrato qualcuno in recupero oggi?",
    "Ero in pace con me stesso oggi?",
    "Mi sono ricordato che oggi potevo scegliere?",
    "Mi sono sentito parte delle persone intorno a me?",
    "Mi sono lasciato ossessionare da qualcosa oggi?",
    "Che cosa ho imparato di me stesso oggi?",
    "C'è qualcuno a cui dovrei delle scuse?",
    "Ho ammesso con qualcuno di aver sbagliato, oggi?",
    "Mi sono preoccupato troppo di ieri o di domani?",
    "Riesco ad accettarmi per quello che sono, oggi?",
    "Ho fatto qualcosa che ha fatto male a me o a qualcun altro?",
    "C'è qualcosa che sono disposto a cambiare? Che cosa?",
    "Restare pulito è stata la cosa più importante oggi?",
    "Per che cosa sono grato oggi?",
    "Mi sono preso un momento di calma o di silenzio oggi?",
  ];
  const EVENING_ORDER = [12, 0, 21, 7, 29, 15, 3, 26, 10, 18, 5, 24, 1, 28, 14, 8, 22, 2, 17, 30, 11, 6, 25, 13, 19, 4, 27, 9, 20, 23, 16];
  function eveningQuestions(d = new Date()) {
    const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5);
    const n = EVENING_ORDER.length;
    return [0, 1, 2].map((i) => EVENING_Q[EVENING_ORDER[(day * 3 + i) % n]]);
  }
  const eveningEntryToday = () => state.diary.find((e) => e.evening && todayKey(new Date(e.t)) === todayKey());
  function eveningCard() {
    const done = eveningEntryToday();
    if (done) return `<div class="card lav evening"><strong>🌙 Le domande della sera</strong>
      <p class="small" style="margin:.3em 0 .5em">Fatto per oggi ✓ Le tue risposte sono qui sotto, nel diario. Domani troverai domande nuove.</p></div>`;
    const qs = eveningQuestions();
    return `<div class="card lav evening"><strong>🌙 Le domande della sera</strong>
      <p class="small" style="margin:.3em 0 .4em">Tre domande per ripensare alla giornata. Rispondi solo a quelle che vuoi, con parole semplici: non ci sono risposte giuste o sbagliate.</p>
      ${qs.map((q, i) => `<label class="q" for="ev${i}">${esc(q)}</label><textarea id="ev${i}" class="ev-input" placeholder="Scrivi qui, se ti va..."></textarea>`).join("")}
      <button class="btn" id="evSave">Salva nel diario</button></div>`;
  }
  function bindEvening() {
    const b = $("#evSave"); if (!b) return;
    b.onclick = () => {
      const qs = eveningQuestions();
      const parts = qs.map((q, i) => [q, $("#ev" + i).value.trim()]).filter(([, a]) => a);
      if (!parts.length) { toast("Rispondi ad almeno una domanda"); return; }
      const text = parts.map(([q, a]) => q + "\n" + a).join("\n\n");
      state.diary.push({ id: Date.now(), t: Date.now(), text, evening: true, readingId: null, readingTitle: "Le domande della sera" });
      save(); toast("Salvato nel diario");
      if (isCrisis(text)) openCrisis();
      viewDiario();
    };
  }

  function viewDiario() {
    const showChecks = state.diaryShowChecks !== false;
    const items = diaryItems({ diary: true, checkins: showChecks });
    let lastDay = "";
    const list = items.map((it) => {
      const d = new Date(it.t); const day = fmtDay(d);
      const head = day !== lastDay ? `<h3 class="day">${esc(day)}</h3>` : ""; lastDay = day;
      if (it.kind === "check") return head + `<div class="card entry check"><div class="entry-meta">💚 Come sto</div>
        ${checkSummary(it.c) ? `<div class="small">${esc(checkSummary(it.c))}</div>` : ""}
        ${it.c.note ? `<p class="entry-text">${esc(it.c.note)}</p>` : ""}</div>`;
      const e = it.e;
      return head + `<div class="card entry"><div class="entry-meta">${e.evening ? "🌙" : "✍️"} ${esc(fmtTime(d))}${e.evening ? " · Le domande della sera" : e.readingTitle ? ` · su «${esc(e.readingTitle)}»` : ""}${e.edited ? " · modificata" : ""}</div>
        <p class="entry-text">${esc(e.text)}</p>
        <div class="row"><button class="link-btn" data-edit="${e.id}">Modifica</button><button class="link-btn del" data-del="${e.id}">Elimina</button></div></div>`;
    }).join("");
    view.innerHTML = `<h1>Il mio diario</h1>
      <p class="small">Le tue riflessioni, con la data. Restano solo su questo telefono, finché non decidi tu di inviarle.</p>
      <div class="row">
        <button class="btn" id="dNew">✍️ Scrivi una riflessione</button>
        <button class="btn alt" id="dExport" ${items.length ? "" : "disabled"}>📤 Esporta e invia</button>
      </div>
      ${eveningCard()}
      <label class="check-line"><input type="checkbox" id="dChecks" ${showChecks ? "checked" : ""}> Mostra anche le note di «Come sto»</label>
      ${list || `<div class="card sage"><strong>Il diario è vuoto</strong>
        <p class="small" style="margin:.3em 0 0">Puoi scrivere qui quello che pensi, oppure toccare <strong>✍️ Scrivi</strong> sotto una riflessione: la tua nota resterà collegata a quel testo.</p></div>`}`;
    $("#dNew").onclick = () => openWrite();
    bindEvening();
    $("#dExport").onclick = openExport;
    $("#dChecks").onchange = (e) => { state.diaryShowChecks = e.target.checked; save(); viewDiario(); };
    view.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => openWrite({ entry: state.diary.find((x) => x.id === +b.dataset.edit) })));
    view.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => {
      if (!confirm("Vuoi eliminare questa riflessione? Non si potrà recuperare.")) return;
      state.diary = state.diary.filter((x) => x.id !== +b.dataset.del); save(); viewDiario(); toast("Riflessione eliminata");
    }));
  }

  // ---------- Esportare e inviare ----------
  // Niente parte in automatico: l'utente sceglie cosa includere, vede l'anteprima e decide dove mandarla.
  function buildExport(o) {
    const from = o.days ? Date.now() - o.days * 864e5 : 0;
    const items = diaryItems({ diary: o.diary, checkins: o.checkins }).filter((it) => it.t >= from).reverse();
    const lines = ["CAMMINARE INSIEME · IL MIO DIARIO"];
    if (state.name) lines.push("Di: " + state.name);
    lines.push("Esportato il " + fmtDay(new Date()) + " alle " + fmtTime(new Date()));
    lines.push("Periodo: " + (o.days ? "ultimi " + o.days + " giorni" : "tutto"));
    const s = state.cleanDate && recoverySpan(state.cleanDate);
    if (o.recovery && s) lines.push("Tempo di recupero: " + s.total + (s.total === 1 ? " giorno" : " giorni") + " (dal " + keyToDate(state.cleanDate).toLocaleDateString("it-IT") + ")");
    lines.push("");
    if (!items.length) lines.push("(Nessuna voce in questo periodo.)");
    items.forEach((it) => {
      const d = new Date(it.t);
      lines.push("────────────");
      if (it.kind === "check") {
        lines.push(fmtDay(d) + " · Come sto");
        const sum = [it.c.mood && "Umore: " + it.c.mood + "/5", it.c.sleep && "Sonno: " + SLEEP[it.c.sleep], it.c.energy && "Energia: " + ENERGY[it.c.energy],
          it.c.urge != null && "Voglia di usare: " + URGE[it.c.urge]].filter(Boolean).join(" · ");
        if (sum) lines.push(sum);
        if (it.c.note) lines.push("Nota: " + it.c.note);
      } else {
        lines.push(fmtDay(d) + ", ore " + fmtTime(d) + (it.e.evening ? " · Le domande della sera" : it.e.readingTitle ? " · Riflessione su «" + it.e.readingTitle + "»" : " · Riflessione"));
        lines.push(it.e.text);
      }
      lines.push("");
    });
    return { text: lines.join("\n"), count: items.length };
  }

  function openExport() {
    const o = Object.assign({ days: 30, diary: true, checkins: true, recovery: true }, state.exportPrefs || {});
    openSheet(`<h2>📤 Esporta e invia</h2>
      <p class="small" style="margin-top:0">Scegli cosa mandare, per esempio allo sponsor o al terapeuta. Controlla l'anteprima: esce dal telefono solo quello che vedi, e solo quando tocchi un pulsante qui sotto.</p>
      <label class="q" for="xDays">Periodo</label>
      <select id="xDays"><option value="7">Ultimi 7 giorni</option><option value="30">Ultimi 30 giorni</option><option value="90">Ultimi 3 mesi</option><option value="0">Tutto</option></select>
      <label class="check-line"><input type="checkbox" id="xDiary"> Le mie riflessioni del diario</label>
      <label class="check-line"><input type="checkbox" id="xChecks"> Come sto: umore, sonno, energia, voglia e note</label>
      <label class="check-line"><input type="checkbox" id="xRec"> Il tempo di recupero</label>
      <label class="q" for="xPreview">Anteprima <span class="small" id="xCount"></span></label>
      <textarea id="xPreview" class="preview" readonly></textarea>
      <div class="export-actions">
        <button class="btn" id="xShare">📲 Invia con…</button>
        <button class="btn alt" id="xMail">✉️ Email</button>
        <button class="btn ghost" id="xFile">💾 Salva file</button>
        <button class="btn ghost" id="xPdf">🖨️ Stampa o PDF</button>
        <button class="btn ghost" id="xCopy">📋 Copia testo</button>
      </div>
      <button class="btn ghost block" data-close="sheet">Chiudi</button>`);
    $("#xDays").value = String(o.days); $("#xDiary").checked = o.diary; $("#xChecks").checked = o.checkins; $("#xRec").checked = o.recovery;
    if (!state.cleanDate) $("#xRec").closest("label").classList.add("hidden");
    let out;
    const refresh = () => {
      Object.assign(o, { days: +$("#xDays").value, diary: $("#xDiary").checked, checkins: $("#xChecks").checked, recovery: $("#xRec").checked });
      state.exportPrefs = o; save();
      out = buildExport(o);
      $("#xPreview").value = out.text;
      $("#xCount").textContent = "(" + (out.count === 1 ? "1 voce" : out.count + " voci") + ")";
    };
    ["xDays", "xDiary", "xChecks", "xRec"].forEach((id) => ($("#" + id).onchange = refresh));
    refresh();
    const fileName = () => "diario-camminare-insieme-" + todayKey() + ".txt";
    const subject = "Il mio diario" + (state.name ? " di " + state.name : "") + " (Camminare insieme)";
    const downloadFile = () => {
      const url = URL.createObjectURL(new Blob([out.text], { type: "text/plain;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = fileName(); document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000); toast("File salvato nei Download");
    };
    const copyText = () => {
      const done = () => toast("Testo copiato: incollalo dove vuoi");
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(out.text).then(done, fallbackCopy); else fallbackCopy();
      function fallbackCopy() { const ta = $("#xPreview"); ta.removeAttribute("readonly"); ta.select(); document.execCommand("copy"); ta.setAttribute("readonly", ""); done(); }
    };
    $("#xShare").onclick = async () => {
      if (!navigator.share) { toast("Questo browser non ha «Invia con»: uso «Salva file»"); downloadFile(); return; }
      try {
        const file = new File([out.text], fileName(), { type: "text/plain" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ title: subject, text: out.text, files: [file] });
        else await navigator.share({ title: subject, text: out.text });
      } catch (err) { if (err && err.name !== "AbortError") { try { await navigator.share({ title: subject, text: out.text }); } catch (e) { /* annullato */ } } }
    };
    $("#xMail").onclick = () => {
      let body = out.text;
      // I link email hanno un limite di lunghezza: oltre, meglio allegare il file o incollare il testo.
      if (encodeURIComponent(body).length > 6000) {
        copyText();
        body = "Il diario è lungo: l'ho copiato, incollalo qui (tieni premuto → Incolla), oppure allega il file con «Salva file».";
      }
      location.href = "mailto:?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    };
    $("#xFile").onclick = downloadFile;
    $("#xCopy").onclick = copyText;
    $("#xPdf").onclick = () => {
      const w = window.open("", "_blank");
      if (!w) { toast("Il browser ha bloccato la finestra di stampa"); return; }
      w.document.write(`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${esc(subject)}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <style>body{font-family:system-ui,sans-serif;color:#333;max-width:720px;margin:24px auto;padding:0 16px;line-height:1.5}
        pre{white-space:pre-wrap;font:inherit}</style></head><body><pre>${esc(out.text)}</pre>
        <script>setTimeout(function(){window.print()},300)<\/script></body></html>`);
      w.document.close();
    };
  }

  // ---------- Impostazioni ----------
  // Guida all'uso, mostrata nelle Impostazioni (testo semplice, una voce per funzione).
  const GUIDE = [
    ["☀️ Oggi", "Ogni giorno trovi una riflessione nuova: resta la stessa per tutta la giornata e non si ripete finché non le hai lette tutte. Con «Un'altra riflessione» ne leggi subito un'altra. Se hai inserito la data di inizio, in alto vedi il tuo tempo di recupero."],
    ["☆ Salva e ✍️ Scrivi", "Sotto ogni riflessione ci sono due pulsanti. <strong>Salva</strong> la mette tra le preferite (le ritrovi in Argomenti). <strong>Scrivi</strong> apre uno spazio dove annotare cosa ti fa pensare: la nota va nel Diario con la data e il titolo della riflessione."],
    ["💚 Come sto", "Un check-in di pochi secondi: umore, sonno, energia, voglia di usare e una nota libera. Rispondi solo a quello che vuoi. Dopo il salvataggio l'app ti propone una lettura adatta a come stai, e sotto vedi l'umore degli ultimi 7 giorni."],
    ["📔 Diario", "Qui rileggi tutto quello che hai scritto, dal più recente, diviso per giorno. Puoi scrivere una riflessione libera, modificarla o eliminarla. Se vuoi, il diario mostra anche le note di «Come sto»."],
    ["🌙 Le domande della sera", "In cima al Diario trovi ogni giorno tre domande per ripensare alla giornata (per esempio: «Sono stato gentile con me stesso oggi?»). Cambiano ogni giorno e si ripetono solo dopo una decina di giorni. Rispondi solo a quelle che vuoi: le risposte vanno nel diario con la data, e puoi rileggerle o inviarle come le altre note. Dopo le 18 la schermata Oggi te lo ricorda. Sono ispirate all'inventario giornaliero di NA «Vivendo il programma»."],
    ["📤 Esporta e invia", "Dal Diario (o qui nelle Impostazioni) puoi mandare le tue riflessioni a chi vuoi, per esempio allo sponsor o al terapeuta. Scegli il periodo e cosa includere, controlla l'anteprima e poi: <strong>Invia con…</strong> (WhatsApp, Telegram, email e le altre app del telefono), <strong>Email</strong>, <strong>Salva file</strong>, <strong>Stampa o PDF</strong> oppure <strong>Copia testo</strong>. Non parte niente senza che tu lo scelga."],
    ["📚 Argomenti", "Scegli un tema (paura, voglia di usare, ricaduta, gratitudine...) o cerca una parola. In fondo trovi le riflessioni che hai salvato."],
    ["💬 Parliamo", "Un assistente semplice che ti chiede come stai e ti propone letture o un esercizio di respiro. Funziona senza internet, non è una persona e non è un medico. La conversazione non viene salvata."],
    ["🆘 Aiuto", "Il pulsante rosso in alto apre subito i numeri di aiuto: il 112 e i numeri che inserisci qui sotto (linea di ascolto, sponsor, persona di fiducia). Ti conviene inserirli adesso, quando stai bene."],
    ["🔔 Promemoria quotidiano", "Se vuoi, l'app ti manda ogni giorno una notifica che ti ricorda la riflessione. Si attiva qui sotto, in «Promemoria quotidiano». Funziona sui telefoni Android con Chrome, con l'app installata sulla schermata Home. L'orario lo sceglie il telefono (di solito più o meno alla stessa ora, mai di notte) e in alcuni giorni potrebbe saltare. La notifica nasce sul telefono: non passa da nessun server e non costa nulla."],
    ["📲 Installare e usare offline", "Installala sulla schermata Home (vedi «Installa sul telefono» qui sotto): si apre come un'app e funziona anche senza connessione. I dati sono legati a questo telefono e a questo browser: su un altro dispositivo non li ritrovi."],
  ];

  function openSettings() {
    currentTab = "settings";
    document.querySelectorAll(".tabbar button").forEach((b) => b.classList.remove("active"));
    view.innerHTML = `<h1>Impostazioni</h1>
      <div class="card sage guide"><strong>📖 Come usare l'app</strong>
        <p class="small" style="margin:.3em 0 .4em">Tocca una voce per leggere come funziona.</p>
        ${GUIDE.map(([t, b]) => `<details><summary>${t}</summary><div class="small">${b}</div></details>`).join("")}
      </div>
      <div class="card">
        <label class="q" for="sName">Come vuoi che ti chiami? (facoltativo)</label>
        <input type="text" id="sName" value="${esc(state.name)}">
        <label class="q" for="sDate">Data di inizio del recupero (facoltativo)</label>
        <input type="date" id="sDate" value="${esc(state.cleanDate)}" max="${todayKey()}">
      </div>
      <div class="card peach"><strong>Numeri di aiuto</strong>
        <p class="small">Compaiono quando tocchi «Aiuto». Il 112 è il numero unico di emergenza.</p>
        ${state.contacts.map((c, i) => `<label class="q" for="c${i}">${esc(c.label)}</label>
          <input type="tel" id="c${i}" value="${esc(c.number)}" placeholder="Numero di telefono">`).join("")}
      </div>
      <button class="btn block" id="sSave">Salva</button>
      <div class="card sage"><strong>🔔 Promemoria quotidiano</strong>
        <p class="small" id="remStatus">Una notifica al giorno per ricordarti la riflessione.</p>
        <button class="btn" id="remToggle">Attiva il promemoria</button>
      </div>
      <div class="card"><strong>Installa sul telefono</strong>
        <p class="small" id="installHelp">Android (Chrome): menu ⋮ → «Installa app» o «Aggiungi a schermata Home». iPhone (Safari): tasto Condividi → «Aggiungi alla schermata Home».</p>
        <button class="btn alt ${deferredPrompt ? "" : "hidden"}" id="sInstall">Installa ora</button>
      </div>
      <div class="card lav"><strong>Privacy</strong>
        <p class="small">Tutti i dati restano solo su questo dispositivo. Nessun account, nessun invio automatico: qualcosa esce dal telefono solo quando lo esporti tu, con «Esporta e invia». Se cancelli i dati del browser li perdi.</p>
        <button class="btn ghost" id="sExport">📤 Esporta e invia</button>
        <button class="btn ghost" id="sWipe">Cancella tutti i miei dati</button>
      </div>
      <div class="disclaimer">Camminare insieme non è un dispositivo medico e non sostituisce medici, terapeuti o servizi per le dipendenze. Le riflessioni sono testi brevi scritti da noi, in parte ispirati alla letteratura di Narcotici Anonimi e di Alcolisti Anonimi e in parte alla letteratura sul recupero; non sono pubblicazioni ufficiali di NA o di AA.</div>`;
    $("#sSave").onclick = () => {
      state.name = $("#sName").value.trim(); state.cleanDate = $("#sDate").value;
      state.contacts.forEach((c, i) => { c.number = $("#c" + i).value.trim(); });
      save(); toast("Impostazioni salvate");
    };
    $("#sExport").onclick = openExport;
    $("#sWipe").onclick = () => {
      if (confirm("Vuoi davvero cancellare tutti i dati salvati su questo telefono, diario compreso?")) {
        localStorage.removeItem(KEY); state = load();
        navigator.serviceWorker && navigator.serviceWorker.ready.then((r) => r.periodicSync && r.periodicSync.unregister(REM_TAG)).catch(() => {}); chatLog = []; toast("Dati cancellati"); setTab("oggi");
      }
    };
    setupReminderCard();
    $("#sInstall").onclick = async () => { if (!deferredPrompt) return; deferredPrompt.prompt(); deferredPrompt = null; };
    window.scrollTo(0, 0);
  }

  // ---------- Promemoria quotidiano ----------
  // Usa la "sincronizzazione periodica" del browser (Chrome su Android, app installata):
  // il telefono sveglia il service worker circa una volta al giorno e questo mostra la notifica.
  // Nessun server, nessun costo, nessun dato inviato.
  const REM_TAG = "riflessione-del-giorno";
  async function reminderSupport() {
    if (!("serviceWorker" in navigator) || !("Notification" in window)) return "no";
    const reg = await navigator.serviceWorker.ready;
    if (!("periodicSync" in reg)) return "no";
    try {
      const st = await navigator.permissions.query({ name: "periodic-background-sync" });
      if (st.state !== "granted") return "install";   // di solito: app non installata
    } catch (e) { return "no"; }
    return "ok";
  }
  async function reminderActive() {
    try { const reg = await navigator.serviceWorker.ready; return (await reg.periodicSync.getTags()).includes(REM_TAG); }
    catch (e) { return false; }
  }
  async function setupReminderCard() {
    const btn = $("#remToggle"), st = $("#remStatus");
    if (!btn) return;
    const support = await reminderSupport().catch(() => "no");
    const on = support === "ok" && Notification.permission === "granted" && await reminderActive();
    if (currentTab !== "settings") return;
    if (support === "no") {
      st.textContent = "Questo telefono o browser non permette i promemoria automatici. Funzionano sui telefoni Android con Chrome, con l'app installata.";
      btn.classList.add("hidden"); return;
    }
    if (support === "install") {
      st.textContent = "Per ricevere il promemoria, prima installa l'app sulla schermata Home (vedi qui sotto), poi aprila dall'icona e torna qui.";
      btn.classList.add("hidden"); return;
    }
    if (Notification.permission === "denied") {
      st.textContent = "Le notifiche per questa app sono bloccate. Puoi riattivarle dalle impostazioni del telefono (App › Chrome o Camminare insieme › Notifiche).";
      btn.classList.add("hidden"); return;
    }
    st.textContent = on ? "Attivo: riceverai una notifica al giorno, a un orario scelto dal telefono." : "Una notifica al giorno per ricordarti la riflessione.";
    btn.textContent = on ? "Disattiva il promemoria" : "Attiva il promemoria";
    btn.classList.toggle("ghost", on);
    btn.onclick = async () => {
      const reg = await navigator.serviceWorker.ready;
      if (on) {
        await reg.periodicSync.unregister(REM_TAG).catch(() => {});
        state.reminder = false; save(); toast("Promemoria disattivato");
      } else {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") { toast("Senza il permesso per le notifiche il promemoria non può funzionare"); setupReminderCard(); return; }
        try { await reg.periodicSync.register(REM_TAG, { minInterval: 24 * 60 * 60 * 1000 }); }
        catch (e) { toast("Il telefono non ha permesso di attivare il promemoria"); setupReminderCard(); return; }
        state.reminder = true; save();
        reg.showNotification("Camminare insieme", { body: "Promemoria attivato: ci sentiamo ogni giorno 🌼", icon: "icons/icon-192.png", badge: "icons/icon-192.png", tag: "conferma" });
      }
      setupReminderCard();
    };
  }

  // ---------- Navigazione ----------
  let currentTab = "oggi";
  const VIEWS = { oggi: viewOggi, checkin: viewCheckin, diario: viewDiario, argomenti: () => viewArgomenti(), parla: viewParla };
  function setTab(t) {
    currentTab = t;
    document.querySelectorAll(".tabbar button").forEach((b) => b.classList.toggle("active", b.dataset.tab === t));
    VIEWS[t](); window.scrollTo(0, 0);
  }
  document.querySelectorAll(".tabbar button").forEach((b) => (b.onclick = () => setTab(b.dataset.tab)));
  $("#btnHelp").onclick = openCrisis;
  $("#btnSettings").onclick = openSettings;

  // Click delegati (preferiti, respiro, chiusura finestre)
  document.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) {
      const id = +fav.dataset.fav; const i = state.favorites.indexOf(id);
      if (i >= 0) state.favorites.splice(i, 1); else state.favorites.push(id);
      save(); fav.textContent = i >= 0 ? "☆ Salva" : "★ Salvata"; return;
    }
    if (e.target.closest("[data-breath]")) { openBreath(); return; }
    const wr = e.target.closest("[data-write]");
    if (wr) { const r = READINGS.find((x) => x.id === +wr.dataset.write); openWrite({ reading: r }); return; }
    const go = e.target.closest("[data-tab-go]"); if (go) { setTab(go.dataset.tabGo); return; }
    if (e.target.closest("[data-goto-settings]")) { e.preventDefault(); $("#crisis").classList.add("hidden"); openSettings(); return; }
    const close = e.target.closest("[data-close]");
    if (close) { $("#" + close.dataset.close).classList.add("hidden"); clearTimeout(openBreath._t); }
  });

  // ---------- Installazione e offline ----------
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferredPrompt = e; });
  if ("serviceWorker" in navigator) {
    // Se arriva una versione nuova dell'app, ricarica la pagina una sola volta per mostrarla.
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
        // Controlla gli aggiornamenti anche quando l'app torna in primo piano.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") reg.update().catch(() => {});
        });
      }).catch(() => {});
    });
  }

  // Spazio in fondo alle pagine pari all'altezza reale del menu (cambia con la dimensione del testo
  // del telefono e con l'area di sicurezza), così il menu non copre la fine dei testi.
  const tabbar = document.querySelector(".tabbar");
  function fitTabbar() {
    const h = tabbar.getBoundingClientRect().height;
    if (h > 0) document.body.style.setProperty("--tabbar-h", Math.ceil(h) + "px");
  }
  fitTabbar();
  window.addEventListener("resize", fitTabbar);
  window.addEventListener("load", fitTabbar);
  if ("ResizeObserver" in window) new ResizeObserver(fitTabbar).observe(tabbar);

  setTab("oggi");
})();
