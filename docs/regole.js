// Le regole. Le usano la pagina, il workflow di n8n e i test: un file solo, nessuna libreria.
// HubSpot conserva i contatti, n8n fa passare i giorni. Qui si decide: quanti punti, quale email, quando basta.
"use strict";

// ---------- quello che un'azienda cambia
const MODULO = "Chiedi informazioni";                     // il nome del modulo in HubSpot
const PUNTI = {
  // chi è: al massimo 50, quindi un profilo perfetto da solo non basta
  aziendale: [10, "scrive da un indirizzo aziendale"],
  ruolo: [20, "ha un ruolo che decide o compra"],
  misura: [20, "l'azienda è della misura giusta"],
  // che cosa fa: al massimo 55, quindi nemmeno l'entusiasmo da solo basta
  presto: [30, "vuole iniziare entro tre mesi"],
  anno: [5, "vuole iniziare entro un anno"],
  decide: [15, "partecipa alla decisione"],
  torna: [10, "ha compilato il modulo più di una volta"],
};
const CHI_E = ["aziendale", "ruolo", "misura"], SOGLIA = 60;
const MISURA = ["25-50", "50-100", "100-500", "500-1000"];           // i valori del campo «Number of employees» di HubSpot
const RUOLO = /titolar|direttor|direttric|responsabil|amministrator|soci[oa]\b|fondat|\bc[efotm]o\b|founder|owner|\bhead\b|manager|director|buyer|acquist|purchas|procure/i;
const NON_DECIDE = /assistent|assistant|stag|intern\b|student/i;
const ATTESE = { quando: 4, decide: 6, passo: 10 }, CALMA = 20;     // giorni lavorativi dopo ogni email; CALMA per chi si sta solo informando
const ORARIO = [9, 17];
const LINK = { quando: "https://www.nostra-azienda.example/guida", decide: "https://www.nostra-azienda.example/esempio" };

// Tre email, una domanda ciascuna. La stessa domanda non si fa due volte, e non si fa se la risposta era già nel messaggio.
// scelte: come le legge il commerciale. it ed en: come le legge chi riceve l'email
const DOMANDE = [
  { id: "quando", nome: "Quando", scelte: ["entro tre mesi", "entro un anno", "per ora si informa"],
    it: ["Quando vorreste iniziare?", "grazie per averci scritto. La guida è qui: {link}", "Una domanda sola, così vi mandiamo soltanto cose utili: quando vorreste iniziare?", "Entro tre mesi", "Più avanti, entro un anno", "Per ora ci stiamo solo informando"],
    en: ["When would you like to start?", "thank you for getting in touch. The guide is here: {link}", "Just one question, so we only send you useful things: when would you like to start?", "Within three months", "Later, within a year", "Just gathering information for now"] },
  { id: "decide", nome: "Chi decide", scelte: ["decide in prima persona", "decidono in due o tre", "decide qualcun altro"],
    it: ["Chi decide, da voi?", "qui c'è come ha scelto un'azienda simile alla vostra: {link}", "Di solito una decisione così passa da più persone. Da voi chi decide?", "Decido io", "Decidiamo in due o tre", "Decide qualcun altro"],
    en: ["Who decides on your side?", "here is how a company like yours made its choice: {link}", "A decision like this usually involves several people. Who decides on your side?", "I do", "Two or three of us", "Someone else"] },
  { id: "passo", nome: "Adesso", scelte: ["vuole una telefonata", "vuole un'idea del prezzo", "niente, grazie"],
    it: ["Vi chiamiamo o ci fermiamo qui?", "questa è l'ultima email che vi mandiamo.", "Che cosa vi serve adesso?", "Una telefonata di un quarto d'ora", "Un'idea del prezzo", "Niente, grazie"],
    en: ["Shall we call you, or stop here?", "this is the last email we will send you.", "What do you need now?", "A fifteen-minute call", "A rough price", "Nothing, thank you"] },
];
const LETTERA = {
  it: ["Buongiorno", "Basta rispondere con il numero. Se preferite scrivete due righe: le legge una persona.", "Ricevete questa email perché avete compilato il nostro modulo. Rispondete STOP e non vi scriviamo più."],
  en: ["Hello", "Just reply with the number. If you prefer, write a couple of lines: a person reads them.", "You receive this email because you filled in our form. Reply STOP and we will not write to you again."],
};
// Una richiesta così va subito a una persona, qualunque sia il punteggio
const CHIEDE = /\bpreventiv[oi]\b|\bquotazion[ei]\b|\blistin[oi]\b|\bprezz[oi]\b|\bun'offerta\b|\bofferta per\b|\bquanto (?:cost|vien|verrebb)\p{L}*|\b(?:ri)?chiamat[ei](?:mi|ci)?\b|\b(?:ri)?chiamar(?:mi|ci)\b|\bappuntament[oi]\b|\bfissare\b|\b(?:una )?demo\b|\bdimostrazione\b|\bquot(?:e|ation)\b|\bpric(?:e|es|ing)\b|\bcall (?:me|us)\b|\b(?:a|schedule a|book a) (?:call|meeting)\b|\bhow much\b/iu;

// ---------- il tempo: le date sono testi ISO con l'ora locale, come le dà n8n
const giorno = (iso) => String(iso).slice(0, 10), ms = (d) => Date.parse(d || 0) || 0;
const FESTE = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"];      // ponytail: manca Pasquetta, che cambia ogni anno
const lavora = (g) => new Date(g).getUTCDay() % 6 !== 0 && !FESTE.includes(g.slice(5));
const dopo = (g, n) => new Date(Date.parse(g) + n * 864e5).toISOString().slice(0, 10);
function lavorativi(da, a) { let n = 0; for (let g = dopo(giorno(da), 1); g <= giorno(a); g = dopo(g, 1)) if (lavora(g)) n++; return n; }
function prossimo(iso) { let g = dopo(giorno(iso), 1); while (!lavora(g)) g = dopo(g, 1); return g; }
const inOrario = (iso) => lavora(giorno(iso)) && +iso.slice(11, 13) >= ORARIO[0] && +iso.slice(11, 13) < ORARIO[1];

// ---------- piccoli attrezzi
const semplice = (s) => String(s ?? "").toLowerCase().replace(/[’`´]/g, "'").replace(/[“”"«»]/g, "").replace(/\s+/g, " ").trim();
// una citazione dell'AI vale solo se nel messaggio c'è proprio così, parola per parola
function citata(testo, frase) {
  const intera = String(frase ?? "").replace(/^[.,;:!?()"'\s]+|[.,;:!?()"'\s]+$/g, ""), f = semplice(intera), t = semplice(testo), lettera = /[\p{L}\d]/u;
  if (f) for (let i = t.indexOf(f); i >= 0; i = t.indexOf(f, i + 1)) if (!lettera.test(t[i - 1] || " ") && !lettera.test(t[i + f.length] || " ")) return intera;
  return "";
}
// i link di uno sconosciuto restano leggibili ma non si aprono con un clic: male.example/a diventa male[.]example/a
const senzaLink = (s) => String(s ?? "").replace(/\S+/g, (p) => (/:\/\/|www\.|[\p{L}\d-]\.(?:xn--[a-z\d-]+|\p{L}{2,})(?![\p{L}\d-])|\b\d{1,3}(?:\.\d{1,3}){3}\b/iu.test(p) && !/^[<("']*[\w.%+-]+@[\w.-]+[>)"'.,;:!?]*$/.test(p) ? p.replaceAll("://", "[:]//").replaceAll(".", "[.]") : p));
// Indirizzi personali: lo stesso dominio non vuol dire la stessa azienda
const PERSONALI = /^(?:(?:gmail|googlemail|yahoo|ymail|hotmail|outlook|live|msn|aol|gmx|proton|protonmail|icloud|yandex|zoho)\.[a-z.]{2,6}|(?:me|mac|mail|qq|163|126|naver|btinternet|comcast)\.com|(?:libero|inwind|iol|blu|virgilio|tin|tim|tiscali|alice|fastwebnet|email|pec|legalmail|arubapec|postecert|poste)\.it|pec\.[a-z]+\.it|(?:web|t-online|freenet|arcor)\.de|(?:orange|wanadoo|free|sfr)\.fr|laposte\.net|bluewin\.ch|seznam\.cz|(?:wp|o2|onet|interia)\.pl|telefonica\.net|mail\.ru|pm\.me)$/;
const dominio = (email) => { const d = String(email || "").toLowerCase().split("@")[1] || ""; return PERSONALI.test(d) ? "" : d; };
// nel saluto di un'email va solo un nome fatto di lettere: chi compila il modulo potrebbe scriverci qualsiasi cosa
const nomeProprio = (s) => (/^[\p{L}\p{M}][\p{L}\p{M}' -]{0,39}$/u.test(String(s || "").trim()) ? String(s).trim() : "");
const inRiga = (s) => senzaLink(String(s ?? "").replace(/\s+/g, " ").trim()).slice(0, 120);
const chiE = (c) => [[c.firstname, c.lastname].filter(Boolean).join(" ") || c.email, c.company].filter(Boolean).map(inRiga).join(", ");

// ---------- il messaggio libero: l'AI copia le parole, il conto dei mesi lo fanno le regole
const MESI = ["gennaio|january", "febbraio|february", "marzo|march", "aprile|april", "maggio|may", "giugno|june", "luglio|july", "agosto|august", "settembre|september", "ottobre|october", "novembre|november", "dicembre|december"];
const QUANTI = { due: 2, two: 2, "un paio di": 2, tre: 3, three: 3, quattro: 4, four: 4, cinque: 5, five: 5, sei: 6, six: 6 };
function mesiDa(frase, oggi) {
  const f = semplice(frase), [anno, mese] = oggi.split("-").map(Number), ha = (r) => new RegExp(`(?<!\\p{L})(?:${r})(?!\\p{L})`, "u").test(f), a = +(f.match(/\b20\d\d\b/) || [0])[0];
  if (/subito|urgen|prima possibile|più presto|immediat|\basap\b|right away|soon as|(?:quest[oa]|this) (?:mese|settimana|month|week)/.test(f)) return 0;
  const n = f.match(/(?<!\p{L})(\d+|un paio di|due|tre|quattro|cinque|sei|two|three|four|five|six|una?|one|an?) (?:prossim[ie] )?(giorn|settiman|mes|ann|day|week|month|year)/u);
  if (n) return (+n[1] || QUANTI[n[1]] || 1) * { g: 1 / 30, d: 1 / 30, s: 1 / 4, w: 1 / 4, m: 1, a: 12, y: 12 }[n[2][0]];
  const m = MESI.findIndex(ha), stagione = [["primavera|spring", 3], ["estate|summer", 6], ["autunno|autumn", 9], ["inverno|winter", 12], ["primo trimestre|q1", 1], ["secondo trimestre|q2", 4], ["terzo trimestre|q3", 7], ["quarto trimestre|q4", 10]].find(([r]) => ha(r));
  const arriva = m >= 0 ? m + 1 : stagione?.[1];
  if (arriva) { const d = a ? (a - anno) * 12 + arriva - mese : (arriva - mese + 12) % 12; return d < 0 ? null : d; }
  if (/fine (?:dell')?anno|quest'anno|entro l'anno|this year|end of the year/.test(f) && !a) return 12 - mese;
  if (a > anno || /prossimo anno|anno (?:nuovo|prossimo)|next year/.test(f)) return ((a || anno + 1) - anno) * 12 - mese + 1;
  return null;
}
// risposta: il testo dell'AI, o niente se non ha risposto. In quel caso la domanda si fa per email, come a tutti
function leggiMessaggio(testo, risposta, oggi) {
  let j = {};
  try { j = JSON.parse(String(risposta).replace(/^[^{]*|[^}]*$/g, "")) || {}; } catch { /* AI spenta, o non è JSON */ }
  const parole = citata(testo, j.quando), mesi = parole ? mesiDa(parole, oggi) : null, regola = String(testo || "").match(CHIEDE);
  const frase = citata(testo, j.chiede), intorno = regola && String(testo).slice(0, regola.index).split(/[.!?\n]/).at(-1) + String(testo).slice(regola.index).match(/^[^.!?\n]*[.!?]?/)[0];
  return { chiede: senzaLink((frase.split(/\s+/).length > 1 ? frase : intorno || "").trim().slice(0, 160)), quando: mesi === null ? undefined : mesi <= 3 ? 0 : mesi <= 12 ? 1 : 2, parole };
}

// ---------- i punti, sempre con il motivo accanto
const scrivi = (r) => DOMANDE.filter((d) => d.id in r).map((d) => `${d.nome}: ${d.scelte[r[d.id]]}`).join("; ");
const rileggi = (t) => Object.fromEntries(DOMANDE.map((d) => [d.id, d.scelte.findIndex((s) => String(t || "").includes(`${d.nome}: ${s}`))]).filter(([, i]) => i >= 0));
function valuta(c, r) {
  const si = { aziendale: !!dominio(c.email), ruolo: RUOLO.test(c.jobtitle || "") && !NON_DECIDE.test(c.jobtitle), misura: MISURA.includes(c.numemployees), presto: r.quando === 0, anno: r.quando === 1, decide: r.decide === 0 || r.decide === 1, torna: +c.num_conversion_events > 1 };
  const voci = Object.keys(PUNTI).filter((k) => si[k]), somma = (v) => v.reduce((s, k) => s + PUNTI[k][0], 0);
  return { chi: somma(voci.filter((k) => CHI_E.includes(k))), punti: somma(voci), perche: voci.map((k) => `${PUNTI[k][1]} +${PUNTI[k][0]}`) };
}

// ---------- chi non deve ricevere email
const CHIUSI = ["UNQUALIFIED", "BAD_TIMING"], ACCETTATI = ["OPEN", "IN_PROGRESS", "CONNECTED", "OPEN_DEAL"], DOPO_LEAD = ["salesqualifiedlead", "opportunity", "customer", "evangelist"];
const seguito = (c) => !!c.hubspot_owner_id || DOPO_LEAD.includes(c.lifecyclestage) || [...ACCETTATI, "ATTEMPTED_TO_CONTACT"].includes(c.hs_lead_status) || (c.percorso === "vendite" && !CHIUSI.includes(c.hs_lead_status));
const vietato = (c, consenso) => (consenso === "UNSUBSCRIBED" || c.hs_email_optout === "true" ? "non vuole ricevere email" : consenso !== "SUBSCRIBED" ? "non ha dato il permesso di ricevere email" : +c.hs_email_bounce > 0 ? "il suo indirizzo non riceve" : "");

// ---------- che cosa chiedere a HubSpot
const CAMPI = ["email", "firstname", "lastname", "company", "jobtitle", "numemployees", "message", "hs_language", "hubspot_owner_id", "lifecyclestage", "hs_lead_status", "hs_email_optout", "hs_email_bounce", "num_conversion_events", "recent_conversion_date", "recent_conversion_event_name", "notes_last_contacted", "utm_source", "utm_campaign", "percorso", "percorso_dal", "percorso_punti", "percorso_perche", "percorso_risposte", "percorso_fonte"];
const cerca = (filterGroups, sorts = []) => ({ filterGroups: filterGroups.map((g) => ({ filters: g.map(([propertyName, operator, v]) => ({ propertyName, operator, ...(Array.isArray(v) ? { values: v } : v === undefined ? {} : { value: String(v) }) })) })), properties: CAMPI, sorts, limit: 200 });      // ponytail: i primi 200, oltre serve leggere più pagine
const daCercare = (adesso) => cerca([[["recent_conversion_date", "GTE", ms(adesso) - 14 * 864e5]], [["percorso", "IN", DOMANDE.map((d) => d.id)], ["percorso_dal", "LTE", ms(adesso) - 4 * 864e5]]]);
const colleghiDi = (c) => cerca([[["hs_email_domain", "EQ", dominio(c.email) || "nessuno"]]]);
const conEmail = (email) => cerca([[["email", "EQ", email || "nessuna"]]]);
const nelPercorso = (adesso) => cerca([[["percorso", "HAS_PROPERTY"], ["percorso_dal", "GTE", ms(adesso) - 90 * 864e5]]]);

// ha compilato il nostro modulo dopo l'ultima volta che l'abbiamo guardato
const haScritto = (c) => String(c.recent_conversion_event_name || "").includes(MODULO) && ms(c.recent_conversion_date) > ms(c.percorso_dal);
const attesaFinita = (c, adesso) => c.percorso in ATTESE && lavorativi(c.percorso_dal, adesso) >= (rileggi(c.percorso_risposte).quando === 2 ? CALMA : ATTESE[c.percorso]);
// HubSpot registra prima il contatto e poi il permesso: un modulo arrivato da meno di due minuti si guarda al giro dopo
const daGuardare = (c, adesso) => (haScritto(c) && ms(adesso) - ms(c.recent_conversion_date) >= 12e4) || (inOrario(adesso) && attesaFinita(c, adesso));

// ---------- la decisione. Restituisce { azione, campi da scrivere in HubSpot, email o compito } oppure null se non c'è niente da fare
const lingua = (c) => (/^en/i.test(c.hs_language || "") ? "en" : "it");
function email(c, d, mittente) {
  const [oggetto, apre, chiede, ...scelte] = d[lingua(c)], [ciao, come, stop] = LETTERA[lingua(c)];
  return { a: c.email, oggetto, testo: [`${ciao} ${nomeProprio(c.firstname)}`.trim() + ",", "", apre.replace("{link}", LINK[d.id]), "", chiede, "", ...scelte.map((s, i) => `${i + 1}  ${s}`), "", come, "", mittente, "", stop].join("\n") };
}
function compito(c, v, r, { titolo, perche, parole, urgente, segue }, adesso) {
  const ultima = DOMANDE.find((d) => d.id === c.percorso);
  return {
    contatto: c.id, proprietario: segue?.hubspot_owner_id || "", urgente: !!urgente, entro: prossimo(adesso), oggetto: `${titolo}: ${chiE(c)}`,
    testo: ["PERCHÉ ORA", `- ${perche}`, `- ${v.punti} punti: ${v.perche.join(", ") || "nessuno"}`, ...(scrivi(r) ? ["", "HA RISPOSTO", ...scrivi(r).split("; ").map((x) => "- " + x)] : []),
      ...(parole ? ["", "HA SCRITTO", ...senzaLink(parole).slice(0, 2000).split("\n").map((x) => "> " + x)] : []), "", `Ruolo: ${inRiga(c.jobtitle || "non indicato")}. Arriva da: ${inRiga(c.percorso_fonte || fonte(c))}.${ultima ? ` Ultima email nostra: «${ultima[lingua(c)][0]}»` : ""}`,
      "", "Dopo averlo sentito scegli il Lead Status: Connected se va avanti, Bad Timing se non è il momento, Unqualified se non è adatto. Il conto del lunedì si fa con quello."].join("\n"),
  };
}
const fonte = (c) => (c.utm_source ? [c.utm_source, c.utm_campaign].filter(Boolean).join(" / ") : "non indicata").slice(0, 120);
// la prima fonte non si riscrive mai; di fase e stato si riempiono solo i vuoti, così non si torna indietro
const passaggio = (c) => ({ percorso: "vendite", ...(["", "subscriber", "lead"].includes(c.lifecyclestage || "") ? { lifecyclestage: "marketingqualifiedlead" } : {}), ...(c.hs_lead_status && !CHIUSI.includes(c.hs_lead_status) ? {} : { hs_lead_status: "NEW" }) });

function decidi(c, { consenso, colleghi = [], ai = "", mittente = "" }, adesso) {
  if (!daGuardare(c, adesso)) return null;
  const nuovo = haScritto(c);
  const r = rileggi(c.percorso_risposte), letto = nuovo ? leggiMessaggio(c.message, ai, giorno(adesso)) : { chiede: "" };
  if (letto.quando !== undefined && !("quando" in r)) r.quando = letto.quando;
  const v = valuta(c, r), altri = colleghi.filter((x) => x.id !== c.id), suo = seguito(c), collega = altri.find(seguito), no = vietato(c, consenso);
  const campi = (altro, perche) => ({ percorso_dal: new Date(adesso).toISOString(), percorso_punti: String(v.punti), percorso_perche: perche || `${v.punti} punti: ${v.perche.join(", ")}`, percorso_risposte: scrivi(r), ...(c.percorso_fonte ? {} : { percorso_fonte: fonte(c) }), ...altro });
  const alCommerciale = (x) => ({ azione: "commerciale", perche: x.perche, campi: campi(passaggio(c), x.perche), compito: compito(c, v, r, { parole: nuovo ? c.message : "", ...x }, adesso) });
  const segna = (percorso, perche) => ({ azione: "segna", perche, campi: campi({ percorso }, perche) });

  if (nuovo && letto.chiede) return alCommerciale({ titolo: "Da chiamare", perche: `chiede: «${letto.chiede}»`, urgente: true, segue: suo ? c : collega });
  if (suo) return nuovo ? alCommerciale({ titolo: "Ha scritto di nuovo", perche: "è già seguito dal commerciale", segue: c }) : segna("vendite", "Fermato: ora lo segue il commerciale");
  if (collega) return nuovo ? alCommerciale({ titolo: "Un'altra persona della stessa azienda", perche: `il commerciale parla già con ${chiE(collega)}`, segue: collega }) : segna("stop", `Fermato: il commerciale parla già con ${chiE(collega)}`);
  if (no) return segna("stop", `Nessuna email: ${no}`);
  if (!v.chi) return segna("stop", "Nessuna email: né l'indirizzo, né il ruolo, né la misura dell'azienda sono quelli che cerchiamo");
  if (v.punti >= SOGLIA) return alCommerciale({ titolo: "Da chiamare", perche: v.perche.at(-1).replace(/ \+\d+$/, "") });
  if (nuovo && c.percorso) return segna(c.percorso, "");             // le tre email si ricevono una volta sola: chi torna guadagna punti, non altre email
  const d = DOMANDE.slice(DOMANDE.findIndex((x) => x.id === c.percorso) + 1).find((x) => !(x.id in r));
  if (!d) return segna("fine", "Finito: nessuna risposta all'ultima email");
  return { azione: "email", perche: `chiede ${d.nome.toLowerCase()}`, campi: campi({ percorso: d.id }), email: email(c, d, mittente) };
}

// ---------- quello che si manda a HubSpot e alla posta
const attivita = (x) => ({ properties: { hs_task_subject: x.oggetto, hs_task_body: x.testo.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>"), hs_timestamp: `${x.entro}T08:00:00.000Z`, hs_task_status: "NOT_STARTED", hs_task_type: "CALL", hs_task_priority: x.urgente ? "HIGH" : "MEDIUM", ...(x.proprietario ? { hubspot_owner_id: x.proprietario } : {}) },
  associations: [{ to: { id: x.contatto }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: 204 }] }] });
// finché c'è un indirizzo di prova, ogni email arriva lì e non al contatto
const conProva = (e, prova) => (prova ? { ...e, a: prova, oggetto: `[prova, per ${e.a}] ${e.oggetto}` } : e);
// Tutto si segna in HubSpot prima di farlo, così niente succede due volte. Se poi l'email non parte: indirizzo sbagliato, ci si ferma;
// linea caduta a metà, forse è arrivata e non si riprova; tutto il resto, si rimette com'era e fra un quarto d'ora si riprova
function nonPartita(prima, errore) {
  if (/\b5\.[12]\.\d|(?:no such|unknown|invalid) (?:user|recipient|mailbox)|user unknown|mailbox unavailable|does not exist/i.test(errore)) return { percorso: "stop", percorso_perche: "Nessuna email: il suo indirizzo non riceve" };
  if (/timeout|timed out|closed|reset|hang up/i.test(errore) && !/connection timeout|greeting|refused/i.test(errore)) return { percorso_perche: "Email da controllare: la linea è caduta durante l'invio, forse è arrivata" };
  return { percorso: prima?.percorso || "", percorso_dal: prima?.percorso_dal || "" };
}
// Quello che HubSpot non ha accettato lo fa una persona, avvisata per email. Il giro di ogni quarto d'ora invece si rifà da solo
function aMano({ risposta, compito, email }, che) {
  if (che === "compito") return { oggetto: `Da fare a mano: ${compito.oggetto}`, testo: `HubSpot non ha creato questa attività.\n\n${compito.testo}` };
  if (che === "iscrizione") return { oggetto: `Da fare a mano: ${email.a} non vuole altre email`, testo: "Ha risposto STOP. Il programma non gli scrive più, ma in HubSpot risulta ancora iscritto: toglilo a mano." };
  return risposta ? { oggetto: `Da fare a mano: ha risposto ${risposta.email}`, testo: `HubSpot non risponde, quindi questa risposta non è registrata. Aprila nella casella.\n\n${senzaLink(risposta.testo).slice(0, 2000)}` } : null;
}

// ---------- le risposte alle email
const INTESTA = /^(?:(?:il|on|am|le) .{6,200}(?:ha scritto|wrote|schrieb|a écrit).{0,120}:|-{2,} ?(?:original message|messaggio originale).*|_{10,}|(?:da|from|von): .+@.+)$/i;
function soloRisposta(testo) {
  const out = [];
  for (const x of String(testo ?? "").slice(0, 50000).replace(/\r\n?/g, "\n").replace(/\n((?:Il|On) [^\n]{6,120})\n([^\n]{0,120}(?:ha scritto|wrote)[^\n]{0,20}:)/g, "\n$1 $2").split("\n")) { if (INTESTA.test(x.trim()) || /^-- ?$/.test(x)) break; if (!x.startsWith(">")) out.push(x); }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
// Il mittente di un'email si può falsificare: ci si fida solo di quello che ha controllato il server di posta dell'azienda, riconosciuto dal nome
function verificata(riga, indirizzo, server) {
  const pezzi = riga.replace(/"[^"]*"|\([^()]*\)/g, " ").split(";").map((x) => x.trim()), d = indirizzo.split("@")[1], suo = (x) => !!x && (x === d || d.endsWith("." + x) || x.endsWith("." + d));
  if (!server || !d || pezzi[0].split(/\s/)[0] !== server.toLowerCase() || pezzi.some((x) => /^dmarc=fail/.test(x))) return false;
  return pezzi.some((x) => (/^dkim=pass\b/.test(x) && suo((x.match(/\bheader\.(?:d=|i=[^\s@]*@)([^\s;]+)/) || [])[1])) || (/^spf=pass\b/.test(x) && suo((x.match(/\bsmtp\.mailfrom=(?:[^\s@]*@)?([^\s;]+)/) || [])[1])));
}
// Il nome del mittente lo scrive chi vuole, anche con dentro l'indirizzo di un altro. Ci si fida solo di «Nome <indirizzo>» o dell'indirizzo da solo,
// senza nient'altro che assomigli a un indirizzo. Negli altri casi si legge lo stesso, ma come mittente non confermato
function chiScrive(from) {
  const s = String(from || "").trim().toLowerCase(), tutti = s.length > 500 ? [] : (s.match(/[^\s<>()[\]",;:@]+@[^\s<>()[\]",;:@]+/g) || []).map((x) => x.replace(/^'+|'+$/g, ""));
  return { da: tutti.at(-1) || "", chiaro: new Set(tutti).size === 1 && tutti.length === s.split("@").length - 1 && /^[^<>]*(?:<[^<>]*>)?$/.test(s) };
}
const daHtml = (h) => String(h || "").slice(0, 200000).replace(/<(style|script|title)\b[^]*?(?:<\/\1>|$)|<blockquote\b[^]*$/gi, "").replace(/<br\b[^<>]*>|<\/(?:p|div)>/gi, "\n").replace(/<[^<>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
// m: l'email come la dà n8n nel formato «simple», che di ogni intestazione tiene la prima riga: la scrive il server di posta dell'azienda, sopra a quelle del mittente.
// Le risposte automatiche non contano come risposte
function daEmail(m, server) {
  const testa = (n) => String(m.metadata?.[n] || "").trim().toLowerCase(), { da, chiaro } = chiScrive(m.from);
  return { email: da, testo: soloRisposta(m.textPlain || daHtml(m.textHtml)), verificato: chiaro && verificata(testa("authentication-results"), da, server),
    automatica: !da || !["", "no"].includes(testa("auto-submitted")) || !!testa("x-autoreply") || /bulk|junk|auto_reply|list/.test(testa("precedence")) || /^(mailer-daemon|postmaster)@/.test(da) || /^\s*(automatic reply|autoreply|risposta automatica|fuori (?:sede|ufficio)|out of (?:the )?office)/i.test(m.subject || "") };
}
const STOP = /^\W*(?:stop|unsubscribe|cancellat?emi|cancellami|disiscriv\p{L}*|basta|non scriv\p{L}+ più|remove me)(?!\p{L})/iu;
function rispondi(m, c, adesso) {
  if (m.automatica || !c?.percorso) return null;
  const r = rileggi(c.percorso_risposte), d = DOMANDE.find((x) => x.id === c.percorso), n = m.testo.match(/^\W*([123])(?!\d)[\s.,;:)-]*([^]*)$/);
  // vale come numero solo se non c'è altro, o se ha ricopiato la scelta: «2 persone e 30 sedie» lo legge una persona
  const resto = n && semplice(n[2]).replace(/[.!,]+$/, ""), scelta = d && n && (!resto || /^(?:grazie|thanks|thank you|saluti|cordiali saluti)/.test(resto) || [d.it, d.en].some((l) => semplice(l[2 + +n[1]]) === resto)) ? n[1] - 1 : -1;
  // ferma le email a chi le sta ricevendo. Chi è già passato al commerciale resta dov'è
  const ferma = (perche) => (c.percorso in ATTESE ? { percorso: "stop", percorso_perche: perche } : { percorso_perche: c.percorso_perche || perche });
  // STOP vale sempre, anche da un mittente non confermato: meglio perdere un contatto che scrivere a chi ha detto basta
  if (STOP.test(m.testo)) return { azione: "disiscrivi", perche: "ha scritto STOP", email: { a: c.email }, campi: ferma("Ha chiesto di non ricevere altre email") };
  const vale = scelta >= 0 && m.verificato; if (vale) r[d.id] = scelta;
  const v = valuta(c, r), base = { percorso_punti: String(v.punti), percorso_perche: `${v.punti} punti: ${v.perche.join(", ")}`, percorso_risposte: scrivi(r), ...(haScritto(c) ? {} : { percorso_dal: new Date(adesso).toISOString() }) };      // l'attesa riparte da quando risponde
  const alCommerciale = (perche, urgente) => ({ azione: "commerciale", perche, campi: { ...base, ...passaggio(c), percorso_perche: perche }, compito: compito(c, v, r, { titolo: urgente ? "Da chiamare" : "Ha risposto", perche, parole: vale ? "" : m.testo + (m.verificato ? "" : "\n(non è confermato che l'abbia scritta questa persona: apri l'email nella casella prima di rispondere)"), urgente, segue: c }, adesso) });
  // un mittente non confermato ferma le email e crea un compito, ma non cambia né i punti né la fase del contatto
  if (!m.verificato) return { ...alCommerciale("ha risposto, ma il mittente non è confermato", CHIEDE.test(m.testo)), campi: ferma("Fermato: ha risposto un mittente non confermato, controlla l'email") };
  if (!vale) return alCommerciale(m.testo ? "ha risposto con parole sue" : "ha risposto, ma l'email non ha testo: aprila nella casella", CHIEDE.test(m.testo));
  if (d.id === "passo") return scelta < 2 ? alCommerciale(d.scelte[scelta], true) : { azione: "segna", perche: "niente, grazie", campi: { ...base, percorso: "fine", percorso_perche: "Finito: ha risposto «Niente, grazie»" } };
  return v.punti >= SOGLIA && !seguito(c) ? alCommerciale(`${d.nome.toLowerCase()}: ${d.scelte[scelta]}`) : { azione: "segna", perche: d.scelte[scelta], campi: base };
}

// ---------- il lunedì: quali campagne portano contatti che il commerciale accetta
const quanti = (n, parola) => `${n} ${parola}${n === 1 ? "o" : "i"}`;
const FERMO_DOPO = 3;                                             // giorni lavorativi senza che il commerciale abbia toccato il contatto
function conta(contatti, adesso) {
  const righe = new Map();
  for (const c of contatti.filter((x) => x.percorso)) {
    const da = inRiga(c.percorso_fonte || "non indicata"), x = righe.get(da) || { fonte: da, arrivati: 0, email: 0, passati: 0, accettati: 0, restituiti: 0, fermi: 0 }, passato = c.percorso === "vendite";
    righe.set(da, x); x.arrivati++; if (c.percorso in ATTESE) x.email++; if (!passato) continue;
    x.passati++;
    if (CHIUSI.includes(c.hs_lead_status)) x.restituiti++; else if (ACCETTATI.includes(c.hs_lead_status) || DOPO_LEAD.includes(c.lifecyclestage)) x.accettati++;
    else if (ms(c.notes_last_contacted) < ms(c.percorso_dal) && lavorativi(c.percorso_dal, adesso) >= FERMO_DOPO) x.fermi++;
  }
  return [...righe.values()].sort((a, b) => b.accettati - a.accettati || b.arrivati - a.arrivati || a.fonte.localeCompare(b.fonte));
}
function lunedi(contatti, adesso) {
  const righe = conta(contatti, adesso), tot = (k) => righe.reduce((s, x) => s + x[k], 0), piena = [...righe].sort((a, b) => b.arrivati - a.arrivati)[0], buona = righe[0], frasi = [];
  if (!righe.length) return { righe, frasi: ["Nessun contatto negli ultimi 90 giorni."], oggetto: "Contatti: nessuno", testo: "Nessun contatto negli ultimi 90 giorni." };
  if (buona.accettati && piena.fonte !== buona.fonte && piena.accettati < buona.accettati) frasi.push(`${piena.fonte} porta più contatti (${piena.arrivati}), ma il commerciale ne accetta di più da ${buona.fonte}: ${buona.accettati} su ${buona.arrivati}, contro ${piena.accettati} su ${piena.arrivati}.`);
  else if (buona.accettati) frasi.push(`${buona.fonte} è la fonte da cui il commerciale accetta più contatti: ${buona.accettati} su ${buona.arrivati}.`);
  else frasi.push("Il commerciale non ha ancora accettato nessun contatto.");
  if (tot("fermi")) frasi.push(`${tot("fermi")} ${tot("fermi") === 1 ? "contatto passato" : "contatti passati"} al commerciale da almeno ${FERMO_DOPO} giorni lavorativi e mai ${tot("fermi") === 1 ? "sentito" : "sentiti"}.`);
  if (tot("accettati") < 20) frasi.push("I numeri sono piccoli: servono a farsi domande, non a spostare il budget.");
  const riga = (x) => `- ${x.fonte}: ${quanti(x.arrivati, "arrivat")}, ${x.passati} al commerciale, ${quanti(x.accettati, "accettat")}, ${quanti(x.restituiti, "restituit")}`;
  return { righe, frasi, oggetto: `Contatti: ${quanti(tot("arrivati"), "arrivat")}, ${tot("passati")} al commerciale, ${quanti(tot("accettati"), "accettat")}`, testo: [...frasi, "", ...righe.map(riga)].join("\n") };
}

if (typeof module !== "undefined") module.exports = { MODULO, PUNTI, SOGLIA, DOMANDE, LETTERA, ATTESE, CALMA, CAMPI, giorno, lavorativi, prossimo, dominio, mesiDa, leggiMessaggio, valuta, rileggi, seguito, daCercare, colleghiDi, conEmail, nelPercorso, haScritto, daGuardare, decidi, attivita, conProva, nonPartita, aMano, soloRisposta, daEmail, rispondi, conta, lunedi };
