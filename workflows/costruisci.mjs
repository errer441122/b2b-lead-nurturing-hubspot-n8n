// Scrive il workflow di n8n. I nodi Code contengono docs/regole.js e il nodo AI le sue istruzioni: un test controlla che restino uguali.
import { readFileSync, writeFileSync } from "node:fs";
const leggi = (f) => readFileSync(new URL(f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const regole = leggi("../docs/regole.js").replace(/\nif \(typeof module[^\n]*\n?$/, "\n");
const testo = (f) => JSON.stringify(leggi(f)).replaceAll("}}", "}\\u007d");      // "}}" nel testo chiuderebbe l'espressione di n8n
const nodi = [], connections = {}, HUB = "https://api.hubapi.com", V = "$('Valori da cambiare').first().json", D = "$('Decidi').first().json";
const nodo = (name, type, typeVersion, x, y, parameters, altro = {}) => { nodi.push({ parameters, id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, type: `n8n-nodes-base.${type}`, typeVersion, position: [220 * x, 200 * y], ...altro }); return name; };
const unisci = (da, a, uscita = 0) => { const m = ((connections[da] ||= { main: [] }).main); while (m.length <= uscita) m.push([]); m[uscita].push({ node: a, type: "main", index: 0 }); };
const fila = (...n) => n.slice(1).forEach((x, i) => unisci(n[i], x));
const codice = (name, x, y, t) => nodo(name, "code", 2, x, y, { jsCode: `${regole}\n// ---------- n8n\n${t}` });
const RIPROVA = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 };
// corpo: un'espressione JavaScript. altro: come comportarsi se HubSpot non risponde
const hubspot = (name, x, y, method, url, corpo, altro = {}, options = {}) => nodo(name, "httpRequest", 4.2, x, y, { method, url: `=${url}`, authentication: "predefinedCredentialType", nodeCredentialType: "hubspotAppToken", ...(corpo ? { sendBody: true, specifyBody: "json", jsonBody: `={{ JSON.stringify(${corpo}) }}` } : {}), options: { timeout: 20000, ...options } }, { ...RIPROVA, ...altro });
const se = (name, x, y, espressione) => nodo(name, "if", 2.2, x, y, { conditions: { options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 }, combinator: "and", conditions: [{ id: "c", leftValue: `={{ ${espressione} }}`, rightValue: "", operator: { type: "boolean", operation: "true", singleValue: true } }] }, options: {} });
const posta = (name, x, y, altro) => nodo(name, "emailSend", 2.1, x, y, { fromEmail: `={{ ${V}.casella }}`, toEmail: `={{ ${D}.email.a }}`, subject: `={{ ${D}.email.oggetto }}`, emailFormat: "text", text: `={{ ${D}.email.testo }}`, options: { appendAttribution: false } }, altro);
const scrivi = (name, x, y, altro) => hubspot(name, x, y, "PATCH", `${HUB}/crm/objects/2026-09/contacts/{{ ${D}.id }}`, `{ properties: ${D}.campi }`, altro);
const SALTA = { onError: "continueErrorOutput" };                      // l'uscita d'errore torna al ciclo: quel contatto si rifà al giro dopo

// ---------- tre modi di partire
nodo("Ogni quarto d'ora", "scheduleTrigger", 1.2, 0, 0, { rule: { interval: [{ field: "cronExpression", expression: "*/15 * * * *" }] } });
// le email restano non lette: il programma le legge, le persone le trovano dove sono
nodo("Risposta nella casella", "emailReadImap", 2.2, 0, 1, { mailbox: "INBOX", postProcessAction: "nothing", format: "resolved", options: { trackLastMessageId: true } });
nodo("Lunedì mattina", "scheduleTrigger", 1.2, 0, 2, { rule: { interval: [{ field: "cronExpression", expression: "0 8 * * 1" }] } });
nodo("Valori da cambiare", "set", 3.4, 1, 1, { options: {}, assignments: { assignments: Object.entries({
  prova: "marketing@nostra-azienda.example", casella: "laura@nostra-azienda.example", firma: "Laura Bassi, Nostra Azienda", marketing: "marketing@nostra-azienda.example", server_posta: "mx.nostra-azienda.example",
  iscrizione: "il numero scritto da hubspot/prepara.mjs", indirizzo_ai: "http://localhost:11434/v1/chat/completions", modello_ai: "qwen3.5:4b", adesso: "={{ $now.toISO() }}" }).map(([name, value]) => ({ id: name, name, value, type: "string" })) } }, { executeOnce: true });

// ---------- chi c'è da guardare
codice("Che cosa cercare", 2, 1, `const v = ${V}, partito = (n) => $(n).isExecuted;
if (partito("Risposta nella casella")) return $("Risposta nella casella").all().map((x) => daEmail(x.json, v.server_posta)).filter((m) => !m.automatica).map((m) => ({ json: { tipo: "risposta", m, corpo: conEmail(m.email) } }));
return [{ json: partito("Lunedì mattina") ? { tipo: "lunedi", corpo: nelPercorso(v.adesso) } : { tipo: "giro", corpo: daCercare(v.adesso) } }];`);
hubspot("Cerca in HubSpot", 3, 1, "POST", `${HUB}/crm/objects/2026-09/contacts/search`, "$json.corpo");
codice("Chi c'è", 4, 1, `const v = ${V}, chieste = $("Che cosa cercare").all().map((x) => x.json), trovati = $input.all().map((x) => x.json.results.map((r) => ({ id: r.id, ...r.properties })));
if (chieste[0].tipo === "lunedi") { const l = lunedi(trovati[0], v.adesso); return [{ json: { azione: "report", email: { a: v.marketing, oggetto: l.oggetto, testo: l.testo } } }]; }
if (chieste[0].tipo === "giro") return trovati[0].filter((c) => daGuardare(c, v.adesso)).map((c) => ({ json: { c, colleghi: colleghiDi(c), messaggio: haScritto(c) ? c.message || "" : "" } }));
return chieste.map(({ m }, i) => { const c = trovati[i][0], d = rispondi(m, c, v.adesso); return d && { json: { ...d, id: c.id } }; }).filter(Boolean);`);
nodo("Uno alla volta", "splitInBatches", 3, 5, 1, { batchSize: 1, options: {} });
for (const n of ["Ogni quarto d'ora", "Risposta nella casella", "Lunedì mattina"]) unisci(n, "Valori da cambiare");
fila("Valori da cambiare", "Che cosa cercare", "Cerca in HubSpot", "Chi c'è", "Uno alla volta");

// ---------- un contatto: permesso, colleghi, messaggio, decisione
se("C'è da decidere?", 6, 1, "!$json.azione");
hubspot("Permesso per le email", 7, 0, "GET", `${HUB}/communication-preferences/2026-09/statuses/{{ encodeURIComponent($json.c.email) }}?channel=EMAIL`, null, { onError: "continueRegularOutput" }, { response: { response: { fullResponse: true, neverError: true } } });
hubspot("Colleghi in HubSpot", 8, 0, "POST", `${HUB}/crm/objects/2026-09/contacts/search`, "$('Uno alla volta').first().json.colleghi", { onError: "continueRegularOutput" });
se("C'è un messaggio nuovo?", 9, 0, "!!$('Uno alla volta').first().json.messaggio");
nodo("AI: chiede qualcosa?", "httpRequest", 4.2, 10, 0, { method: "POST", url: `={{ ${V}.indirizzo_ai }}`, sendBody: true, specifyBody: "json",
  jsonBody: `={{ JSON.stringify({ model: ${V}.modello_ai, temperature: 0, max_tokens: 200, ...(/:11434\\//.test(${V}.indirizzo_ai) ? { reasoning_effort: "none" } : {}), response_format: { type: "json_object" }, messages: [{ role: "system", content: ${testo("../ai/istruzioni.txt")} }, { role: "user", content: 'MESSAGGIO:\\n"""\\n' + $('Uno alla volta').first().json.messaggio + '\\n"""' }] }) }}`,
  options: { timeout: 120000 } }, { onError: "continueRegularOutput" });
codice("Decidi", 11, 1, `const v = ${V}, x = $("Uno alla volta").first().json;
if (x.azione) return [{ json: { ...x, ...(x.compito ? { attivita: attivita(x.compito) } : {}) } }];
const permesso = $("Permesso per le email").first().json, colleghi = $("Colleghi in HubSpot").first().json.results;
// se HubSpot non dice il permesso o i colleghi non si scrive a nessuno: si riprova al giro dopo
if (![200, 404].includes(permesso.statusCode) || !Array.isArray(colleghi)) return [{ json: { azione: "niente" } }];
const consenso = (permesso.body?.results || []).find((s) => String(s.subscriptionId) === String(v.iscrizione))?.status;
const d = decidi(x.c, { consenso, colleghi: colleghi.map((r) => ({ id: r.id, ...r.properties })), ai: $input.first().json.choices?.[0]?.message?.content, mittente: v.firma }, v.adesso);
return [{ json: d ? { ...d, id: x.c.id, prima: { percorso: x.c.percorso, percorso_dal: x.c.percorso_dal }, ...(d.email ? { email: conProva(d.email, v.prova) } : {}), ...(d.compito ? { attivita: attivita(d.compito) } : {}) } : { azione: "niente" } }];`);
unisci("Uno alla volta", "C'è da decidere?", 1); fila("C'è da decidere?", "Permesso per le email", "Colleghi in HubSpot", "C'è un messaggio nuovo?", "AI: chiede qualcosa?", "Decidi");
unisci("C'è da decidere?", "Decidi", 1); unisci("C'è un messaggio nuovo?", "Decidi", 1);

// ---------- quello che si fa
const AZIONI = ["email", "commerciale", "segna", "disiscrivi", "report", "niente"];
nodo("Che cosa fare?", "switch", 3.2, 12, 1, { mode: "expression", numberOutputs: AZIONI.length, output: `={{ ${JSON.stringify(AZIONI)}.indexOf($json.azione) }}` });
unisci("Decidi", "Che cosa fare?");
const esce = (azione, a) => unisci("Che cosa fare?", a, AZIONI.indexOf(azione));
// email: prima si segna, poi si invia. Se cade la linea a metà, meglio un'email da controllare che due uguali
scrivi("Segna prima di inviare", 13, -1, SALTA);
posta("Email al contatto", 14, -1, { onError: "continueErrorOutput" });
codice("Perché non è partita?", 15, -1, `const d = ${D}, errore = JSON.stringify($input.first().json);\nreturn [{ json: { properties: nonPartita(d.prima, errore) } }];`);
hubspot("Rimetti a posto", 16, -1, "PATCH", `${HUB}/crm/objects/2026-09/contacts/{{ ${D}.id }}`, "$json", { onError: "continueRegularOutput" });
esce("email", "Segna prima di inviare"); fila("Segna prima di inviare", "Email al contatto"); unisci("Email al contatto", "Perché non è partita?", 1); fila("Perché non è partita?", "Rimetti a posto");
// commerciale: prima si crea il compito, poi si segna. Se cade la linea a metà, meglio un compito doppio che un cliente perso
hubspot("Compito al commerciale", 13, 0, "POST", `${HUB}/crm/objects/2026-09/tasks`, `${D}.attivita`, SALTA);
hubspot("Togli dalle email", 13, 2, "POST", `${HUB}/communication-preferences/2026-09/statuses/{{ encodeURIComponent(${D}.email.a) }}`, `{ subscriptionId: Number(${V}.iscrizione), statusState: "UNSUBSCRIBED", channel: "EMAIL", legalBasis: "CONSENT_WITH_NOTICE", legalBasisExplanation: "Ha risposto STOP a una nostra email" }`, { onError: "continueRegularOutput" });
scrivi("Scrivi in HubSpot", 14, 1, { onError: "continueRegularOutput" });
posta("Email del lunedì", 13, 3, { ...RIPROVA, onError: "continueRegularOutput" });
esce("commerciale", "Compito al commerciale"); esce("segna", "Scrivi in HubSpot"); esce("disiscrivi", "Togli dalle email"); esce("report", "Email del lunedì"); esce("niente", "Uno alla volta");
fila("Compito al commerciale", "Scrivi in HubSpot"); fila("Togli dalle email", "Scrivi in HubSpot");
for (const n of ["Email al contatto", "Rimetti a posto", "Scrivi in HubSpot", "Email del lunedì"]) unisci(n, "Uno alla volta");
unisci("Segna prima di inviare", "Uno alla volta", 1); unisci("Compito al commerciale", "Uno alla volta", 1);

// saveDataSuccessExecution: n8n conserva solo le esecuzioni fallite, perché dentro ci sono dati di persone
writeFileSync(new URL("dal-modulo-al-commerciale.n8n.json", import.meta.url), JSON.stringify({ name: "Dal modulo al commerciale", nodes: nodi, connections, settings: { executionOrder: "v1", timezone: "Europe/Rome", saveDataSuccessExecution: "none" }, pinData: {} }, null, 2) + "\n");
console.log(nodi.length, "nodi");
