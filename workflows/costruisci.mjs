// Scrive il workflow di n8n. I nodi Code contengono docs/regole.js e il nodo AI le sue istruzioni: il controllo automatico verifica che restino uguali.
import { readFileSync, writeFileSync } from "node:fs";
const leggi = (f) => readFileSync(new URL(f, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const regole = leggi("../docs/regole.js").replace(/\nif \(typeof module[^\n]*\n?$/, "\n");
const testo = (f) => JSON.stringify(leggi(f)).replaceAll("}}", "}\\u007d");      // "}}" nel testo chiuderebbe l'espressione di n8n
const nodi = [], connections = {}, HUB = "https://api.hubapi.com", V = "$('Valori da cambiare').first().json", D = "$('Decidi').first().json", UNO = "$('Uno alla volta').first().json";
const nodo = (name, type, typeVersion, x, y, parameters, altro = {}) => { nodi.push({ parameters, id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-"), name, type: `n8n-nodes-base.${type}`, typeVersion, position: [220 * x, 200 * y], ...altro }); return name; };
const unisci = (da, a, uscita = 0) => { const m = ((connections[da] ||= { main: [] }).main); while (m.length <= uscita) m.push([]); m[uscita].push({ node: a, type: "main", index: 0 }); };
const fila = (...n) => n.slice(1).forEach((x, i) => unisci(n[i], x));
const codice = (name, x, y, t) => nodo(name, "code", 2, x, y, { jsCode: `${regole}\n// ---------- n8n\n${t}` });
const RIPROVA = { retryOnFail: true, maxTries: 3, waitBetweenTries: 2000 }, AVANTI = { onError: "continueRegularOutput" }, SE_FALLISCE = { onError: "continueErrorOutput" };      // con SE_FALLISCE l'errore esce dalla seconda uscita
const hubspot = (name, x, y, method, url, corpo, altro = {}, options = {}) => nodo(name, "httpRequest", 4.2, x, y, { method, url: `=${url}`, authentication: "predefinedCredentialType", nodeCredentialType: "hubspotAppToken", ...(corpo ? { sendBody: true, specifyBody: "json", jsonBody: `={{ JSON.stringify(${corpo}) }}` } : {}), options: { timeout: 20000, ...options } }, { ...RIPROVA, ...altro });
const se = (name, x, y, espressione) => nodo(name, "if", 2.2, x, y, { conditions: { options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 }, combinator: "and", conditions: [{ id: "c", leftValue: `={{ ${espressione} }}`, rightValue: "", operator: { type: "boolean", operation: "true", singleValue: true } }] }, options: {} });
const smista = (name, x, y, uscite, espressione) => nodo(name, "switch", 3.2, x, y, { mode: "expression", numberOutputs: uscite, output: `={{ ${espressione} }}` });
const posta = (name, x, y, email, altro) => nodo(name, "emailSend", 2.1, x, y, { fromEmail: `={{ ${V}.casella }}`, toEmail: `={{ ${email}.a }}`, subject: `={{ ${email}.oggetto }}`, emailFormat: "text", text: `={{ ${email}.testo }}`, options: { appendAttribution: false } }, altro);

// ---------- tre modi di partire
nodo("Ogni quarto d'ora", "scheduleTrigger", 1.2, 0, 0, { rule: { interval: [{ field: "cronExpression", expression: "*/15 * * * *" }] } });
// le risposte restano non lette: il programma le legge, le persone le trovano dove sono
nodo("Risposta nella casella", "emailReadImap", 2.2, 0, 1, { mailbox: "INBOX", postProcessAction: "nothing", format: "simple", downloadAttachments: false, options: {} });
nodo("Lunedì mattina", "scheduleTrigger", 1.2, 0, 2, { rule: { interval: [{ field: "cronExpression", expression: "0 8 * * 1" }] } });
nodo("Valori da cambiare", "set", 3.4, 1, 1, { options: {}, assignments: { assignments: Object.entries({
  prova: "marketing@nostra-azienda.example", iscrizione: "il numero scritto da hubspot/prepara.mjs", casella: "laura@nostra-azienda.example", firma: "Laura Bassi, Nostra Azienda", marketing: "marketing@nostra-azienda.example", server_posta: "mx.nostra-azienda.example",
  indirizzo_ai: "http://localhost:11434/v1/chat/completions", modello_ai: "qwen3.5:4b", adesso: "={{ $now.toISO() }}" }).map(([name, value]) => ({ id: name, name, value, type: "string" })) } }, { executeOnce: true });

// ---------- chi c'è da guardare
codice("Che cosa cercare", 2, 1, `const v = ${V}, partito = (n) => $(n).isExecuted;
if (!/^\\d+$/.test(v.iscrizione)) throw new Error("In «Valori da cambiare» manca il numero dell'iscrizione: lo scrive hubspot/prepara.mjs");
if (partito("Risposta nella casella")) return $("Risposta nella casella").all().map((x) => daEmail(x.json, v.server_posta)).filter((m) => !m.automatica && m.testo).map((m) => ({ json: { tipo: "risposta", m, corpo: conEmail(m.email) } }));
return [{ json: partito("Lunedì mattina") ? { tipo: "lunedi", corpo: nelPercorso(v.adesso) } : { tipo: "giro", corpo: daCercare(v.adesso) } }];`);
hubspot("Cerca in HubSpot", 3, 1, "POST", `${HUB}/crm/objects/2026-09/contacts/search`, "$json.corpo", AVANTI);
codice("Chi c'è", 4, 1, `const v = ${V}, chieste = $("Che cosa cercare").all().map((x) => x.json), trovati = $input.all().map((x) => x.json.results?.map((r) => ({ id: r.id, ...r.properties })));
if (chieste[0].tipo === "risposta") return chieste.flatMap(({ m }, i) => {
  const risposta = { email: m.email, testo: m.testo }, d = trovati[i] && rispondi(m, trovati[i][0], v.adesso);
  return trovati[i] ? (d ? [{ json: { ...d, id: trovati[i][0].id, risposta } }] : []) : [{ json: { email: { a: v.marketing, ...aMano({ risposta }) } } }];
});
if (!trovati[0]) throw new Error("HubSpot non risponde");
if (chieste[0].tipo === "lunedi") { const l = lunedi(trovati[0], v.adesso); return [{ json: { email: { a: v.marketing, oggetto: l.oggetto, testo: l.testo } } }]; }
return trovati[0].filter((c) => daGuardare(c, v.adesso)).map((c) => ({ json: { c, colleghi: colleghiDi(c), messaggio: haScritto(c) ? c.message || "" : "" } }));`);
nodo("Uno alla volta", "splitInBatches", 3, 5, 1, { batchSize: 1, options: {} });
for (const n of ["Ogni quarto d'ora", "Risposta nella casella", "Lunedì mattina"]) unisci(n, "Valori da cambiare");
fila("Valori da cambiare", "Che cosa cercare", "Cerca in HubSpot", "Chi c'è", "Uno alla volta");

// ---------- un contatto: permesso, colleghi, messaggio, decisione
se("C'è da decidere?", 6, 1, "!!$json.c");
hubspot("Permesso per le email", 7, 0, "GET", `${HUB}/communication-preferences/2026-09/statuses/{{ encodeURIComponent($json.c.email) }}?channel=EMAIL`, null, AVANTI, { response: { response: { fullResponse: true, neverError: true } } });
hubspot("Colleghi in HubSpot", 8, 0, "POST", `${HUB}/crm/objects/2026-09/contacts/search`, `${UNO}.colleghi`, AVANTI);
se("C'è un messaggio nuovo?", 9, 0, `!!${UNO}.messaggio`);
nodo("AI: chiede qualcosa?", "httpRequest", 4.2, 10, 0, { method: "POST", url: `={{ ${V}.indirizzo_ai }}`, sendBody: true, specifyBody: "json",
  jsonBody: `={{ JSON.stringify({ model: ${V}.modello_ai, temperature: 0, max_tokens: 200, ...(/:11434\\//.test(${V}.indirizzo_ai) ? { reasoning_effort: "none" } : {}), response_format: { type: "json_object" }, messages: [{ role: "system", content: ${testo("../ai/istruzioni.txt")} }, { role: "user", content: 'MESSAGGIO:\\n"""\\n' + ${UNO}.messaggio + '\\n"""' }] }) }}`,
  options: { timeout: 120000 } }, AVANTI);
codice("Decidi", 11, 1, `const v = ${V}, x = ${UNO};
if (!x.c) return [{ json: { ...x, ...(x.compito ? { attivita: attivita(x.compito) } : {}) } }];      // una risposta o il conto del lunedì: è già deciso
const permesso = $("Permesso per le email").first().json, stati = permesso.body?.results || [], suo = stati.find((s) => String(s.subscriptionId) === v.iscrizione), colleghi = $("Colleghi in HubSpot").first().json.results;
if (stati.length && !suo) throw new Error("In HubSpot non c'è nessuna iscrizione numero " + v.iscrizione);
// se HubSpot non dice il permesso o i colleghi non si scrive a nessuno: si riprova al giro dopo
if (![200, 404].includes(permesso.statusCode) || !Array.isArray(colleghi)) return [{ json: {} }];
const d = decidi(x.c, { consenso: suo?.status, colleghi: colleghi.map((r) => ({ id: r.id, ...r.properties })), ai: $input.first().json.choices?.[0]?.message?.content, mittente: v.firma }, v.adesso);
return [{ json: d ? { ...d, id: x.c.id, prima: { percorso: x.c.percorso, percorso_dal: x.c.percorso_dal }, ...(d.email ? { email: conProva(d.email, v.prova) } : {}), ...(d.compito ? { attivita: attivita(d.compito) } : {}) } : {} }];`);
unisci("Uno alla volta", "C'è da decidere?", 1); fila("C'è da decidere?", "Permesso per le email", "Colleghi in HubSpot", "C'è un messaggio nuovo?", "AI: chiede qualcosa?", "Decidi");
unisci("C'è da decidere?", "Decidi", 1); unisci("C'è un messaggio nuovo?", "Decidi", 1);

// ---------- quello che si fa. Prima si segna in HubSpot, poi si agisce: se la linea cade a metà non succede due volte
const AZIONI = ["email", "commerciale", "disiscrivi", "segna"], CONTATTO = `${HUB}/crm/objects/2026-09/contacts/{{ ${D}.id }}`;
smista("Dove va?", 12, 1, 3, "$json.campi ? 0 : $json.email ? 1 : 2");
hubspot("Segna in HubSpot", 13, 0, "PATCH", CONTATTO, `{ properties: ${D}.campi }`, SE_FALLISCE);
smista("Che cosa fare?", 14, 0, AZIONI.length, `${JSON.stringify(AZIONI)}.indexOf(${D}.azione)`);
posta("Email al contatto", 15, -1, `${D}.email`, SE_FALLISCE);
codice("Perché non è partita?", 16, -1, `return [{ json: { properties: nonPartita(${D}.prima, JSON.stringify($input.first().json)) } }];`);
hubspot("Rimetti a posto", 17, -1, "PATCH", CONTATTO, "$json", AVANTI);
hubspot("Compito al commerciale", 15, 0, "POST", `${HUB}/crm/objects/2026-09/tasks`, `${D}.attivita`, SE_FALLISCE);
hubspot("Togli dalle email", 15, 1, "POST", `${HUB}/communication-preferences/2026-09/statuses/{{ encodeURIComponent(${D}.email.a) }}`, `{ subscriptionId: Number(${V}.iscrizione), statusState: "UNSUBSCRIBED", channel: "EMAIL", legalBasis: "CONSENT_WITH_NOTICE", legalBasisExplanation: "Ha risposto STOP a una nostra email" }`, SE_FALLISCE);
codice("Da fare a mano", 16, 1, `const x = aMano(${D}, { "Compito al commerciale": "compito", "Togli dalle email": "iscrizione" }[$prevNode.name]);
return [{ json: x ? { email: { a: ${V}.marketing, ...x } } : {} }];`);
posta("Email al marketing", 13, 2, "$json.email", RIPROVA);
// in fondo: se qualcosa non è riuscito l'esecuzione resta tra quelle fallite di n8n, dove si vede
codice("Tutto fatto?", 6, 2, `const male = ["Rimetti a posto", "Da fare a mano"].filter((n) => $(n).isExecuted);
if (male.length) throw new Error("Qualcosa non è riuscito. Guarda che cosa è passato da: " + male.join(", "));
return [];`);
unisci("Uno alla volta", "Tutto fatto?", 0);
fila("Decidi", "Dove va?", "Segna in HubSpot", "Che cosa fare?"); unisci("Dove va?", "Email al marketing", 1); unisci("Dove va?", "Uno alla volta", 2); unisci("Segna in HubSpot", "Da fare a mano", 1);
["Email al contatto", "Compito al commerciale", "Togli dalle email", "Uno alla volta"].forEach((n, i) => unisci("Che cosa fare?", n, i));
for (const n of ["Email al contatto", "Compito al commerciale", "Togli dalle email", "Email al marketing", "Rimetti a posto"]) unisci(n, "Uno alla volta");
unisci("Email al contatto", "Perché non è partita?", 1); fila("Perché non è partita?", "Rimetti a posto");
for (const n of ["Compito al commerciale", "Togli dalle email"]) unisci(n, "Da fare a mano", 1);
unisci("Da fare a mano", "Dove va?");

// saveDataSuccessExecution: n8n conserva solo le esecuzioni fallite, perché dentro ci sono dati di persone
writeFileSync(new URL("dal-modulo-al-commerciale.n8n.json", import.meta.url), JSON.stringify({ name: "Dal modulo al commerciale", nodes: nodi, connections, settings: { executionOrder: "v1", timezone: "Europe/Rome", saveDataSuccessExecution: "none" }, pinData: {} }, null, 2) + "\n");
console.log(nodi.length, "nodi");
