// Fa girare il workflow vero dentro n8n per quattro settimane, un giorno lavorativo alla volta, e controlla che in HubSpot succeda esattamente quello che mostra la pagina.
//   docker run --rm --network none -v "${PWD}:/repo:ro" --entrypoint node n8nio/n8n:2.48.7 /repo/tests/n8n.mjs
// Aggiungendo «settimane» o «guasti» fa solo quella metà: sono indipendenti e si possono lanciare insieme.
// Con --vero usa il tuo HubSpot al posto di quello finto: vedi hubspot/README.md. La posta resta finta e dentro il contenitore, quindi non parte nessuna email.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fintaCasella, fintaSpedizione } from "./finte-caselle.mjs";
import { fintoHubspot } from "./finto-hubspot.mjs";
import { chiedi, chiediChiave, cliente, compilato, prepara } from "../hubspot/prepara.mjs";
const carica = createRequire(import.meta.url), R = carica("../docs/regole.js"), { CONTATTI, INIZIO, succede } = carica("../docs/contatti.js"), { mondo } = carica("../docs/simula.js"), { RISPOSTE_AI } = carica("../docs/risposte-ai.js");

const VERO = process.argv.includes("--vero"), META = process.argv.find((x) => x === "settimane" || x === "guasti"), FINTO = "http://127.0.0.1:8099", casa = process.env.HOME, OGGETTI = "/crm/objects/2026-09", pausa = (ms) => new Promise((f) => setTimeout(f, ms));
const H = fintoHubspot(8099), uscita = fintaSpedizione(8025), casella = fintaCasella(8143), P = uscita.arrivate;
H.ai = (t) => { const c = CONTATTI.find((x) => x.message && t.includes(x.message)); return c ? RISPOSTE_AI[c.id] : '{"chiede":"","quando":""}'; };      // le risposte vere del modello, registrate
const chiave = VERO ? await chiediChiave() : "prova", chiama = cliente(chiave, VERO ? undefined : FINTO);
const { iscrizione, invio, fatti } = await prepara(chiama).catch((e) => { console.error(e.message); process.exit(1); }), modulo = VERO ? invio : invio.replace(/^https:\/\/[^/]+/, FINTO); console.log(fatti.length ? `Creato in HubSpot: ${fatti.join(", ")}.` : "In HubSpot c'era già tutto.");
assert.deepEqual((await prepara(chiama)).fatti, [], "preparare due volte non crea doppioni");

// il workflow com'è scaricato: cambiano solo indirizzi, credenziali di prova e attese tra i tentativi, e le due sveglie diventano pulsanti
const W = JSON.parse(readFileSync(new URL("../workflows/dal-modulo-al-commerciale.n8n.json", import.meta.url), "utf8").replaceAll("https://api.hubapi.com", VERO ? "https://api.hubapi.com" : FINTO));
const PULSANTI = { "Ogni quarto d'ora": "giro", "Lunedì mattina": "lunedi" }, VALORI = { prova: '={{ $json.body?.prova || "" }}', iscrizione: `={{ $json.body?.iscrizione || "${iscrizione}" }}`, indirizzo_ai: `${FINTO}/v1/chat/completions`, adesso: '={{ $json.body?.adesso || DateTime.fromRFC2822($json.date).setZone("Europe/Rome").toISO() }}' };
for (const n of W.nodes) {
  if (n.parameters.nodeCredentialType) n.credentials = { hubspotAppToken: { id: "hubspot", name: "h" } };
  if (n.type.endsWith("emailSend")) n.credentials = { smtp: { id: "posta", name: "p" } };
  if (n.type.endsWith("emailReadImap")) n.credentials = { imap: { id: "casella", name: "i" } };
  if (n.name in PULSANTI) Object.assign(n, { type: "n8n-nodes-base.webhook", typeVersion: 2, webhookId: PULSANTI[n.name], parameters: { httpMethod: "POST", path: PULSANTI[n.name], responseMode: "lastNode", options: {} } });
  if (n.waitBetweenTries && !VERO) n.waitBetweenTries = 50;
  if (n.name === "Valori da cambiare") for (const a of n.parameters.assignments.assignments) if (a.name in VALORI) a.value = VALORI[a.name];
}
mkdirSync(`${casa}/f`, { recursive: true }); writeFileSync(`${casa}/f/w.json`, JSON.stringify({ ...W, id: "percorso" }));
writeFileSync(`${casa}/c.json`, JSON.stringify([{ id: "hubspot", name: "h", type: "hubspotAppToken", data: { appToken: chiave } }, { id: "casella", name: "i", type: "imap", data: { user: "laura", password: "prova", host: "127.0.0.1", port: 8143, secure: false, allowUnauthorizedCerts: false } },
  { id: "posta", name: "p", type: "smtp", data: { user: "", password: "", host: "127.0.0.1", port: 8025, secure: false, disableStartTls: true } }]));
let diario = "";
const n8n = (...a) => { const p = spawn("n8n", a, { env: { ...process.env, N8N_DIAGNOSTICS_ENABLED: "false", N8N_VERSION_NOTIFICATIONS_ENABLED: "false", N8N_TEMPLATES_ENABLED: "false", N8N_ENCRYPTION_KEY: "prova", N8N_LOG_LEVEL: "warn" } }); for (const u of [p.stdout, p.stderr]) u.on("data", (b) => (diario += b)); p.finito = new Promise((f) => p.on("close", f)); return p; };
for (const c of [["import:credentials", `--input=${casa}/c.json`], ["import:workflow", "--separate", `--input=${casa}/f`], ["publish:workflow", "--id=percorso"]]) assert.equal(await n8n(...c).finito, 0, diario.slice(-1500));
const server = n8n("start"), G = "http://127.0.0.1:5678/webhook/";
const aspetta = async (cosa, f, s = 90) => { for (let i = 0; i < s * (VERO ? 1 : 10); i++) { if (await f()) return; await pausa(VERO ? 1000 : 100); } throw new Error(`${cosa.call ? cosa() : cosa}: non è successo in ${s} secondi\n${diario.slice(-800)}`); };
await aspetta("n8n acceso", async () => { try { return /not registered for GET/.test(await (await fetch(G + "giro")).text()); } catch { return false; } });

const premi = async (quale, corpo) => (await fetch(G + quale, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) })).text(), giro = (adesso, altro) => premi("giro", { adesso, ...altro });
const lettera = (c, testo, quando, sopra = `Authentication-Results: mx.nostra-azienda.example; dkim=pass header.d=${c.email.split("@")[1]}\n`) => `${sopra}From: "${c.lastname}, ${c.firstname}" <${c.email}>\nTo: laura@nostra-azienda.example\nSubject: Re: una domanda\nDate: ${new Date(quando).toUTCString()}\nMIME-Version: 1.0\nContent-Type: text/plain; charset=utf-8\nContent-Transfer-Encoding: 8bit\n\n${testo}\n`;
const pieni = (r) => ({ id: r.id, ...Object.fromEntries(Object.entries(r.properties).filter(([, v]) => v)) }), GUARDA = ["percorso", "percorso_dal", "percorso_punti", "percorso_perche", "percorso_risposte", "percorso_fonte", "hs_lead_status", "recent_conversion_date"];
const leggi = async (email) => (await chiama("POST", `${OGGETTI}/contacts/batch/read`, { idProperty: "email", properties: R.CAMPI, inputs: email.map((id) => ({ id })) })).results.map(pieni);
const cercati = async (email) => (await chiama("POST", `${OGGETTI}/contacts/search`, { filterGroups: [{ filters: [{ propertyName: "email", operator: "IN", values: email }] }], properties: R.CAMPI, limit: 100 })).results.map(pieni);
const vista = (c) => GUARDA.map((k) => (k.endsWith("_dal") || k.endsWith("_date") ? Date.parse(c?.[k] || 0) || 0 : c?.[k] || "")), compiti = async (c) => { const a = (await chiama("GET", `${OGGETTI}/contacts/${c.id}?associations=tasks`)).associations?.tasks?.results || []; return Promise.all(a.map(async (x) => (await chiama("GET", `${OGGETTI}/tasks/${x.id}?properties=hs_task_subject,hs_task_body,hs_task_priority`)).properties)); };
const inOrdine = (x) => x.map((y) => JSON.stringify(y)).sort().map((y) => JSON.parse(y));      // HubSpot non dà i contatti in un ordine fisso: conta che cosa succede, non chi viene prima
let falliti = 0, fatte = 0, saltate = META === "guasti";
const prova = async (nome, f) => { if (saltate) return; fatte++; try { H.guasto = null; uscita.rifiuta = 0; uscita.inesistente = ""; await f(); console.log("ok ", nome); } catch (e) { falliti++; console.log("NO ", nome, "\n   ", e.message.slice(0, VERO ? 9000 : 1500)); } };

// ---------- quattro settimane. Sull'account vero si parte da tre settimane e mezzo fa: HubSpot accetta moduli con una data passata, ma non più vecchia di un mese
const lunediScorso = (d) => { d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 21); return d.toISOString().slice(0, 10); };
// e con indirizzi nuovi ogni volta, perché chi ha detto STOP resta cancellato per sempre. Il dominio deve esistere, altrimenti HubSpot non crea il contatto:
// localtest.me porta al computer di chi lo usa, quindi dietro non c'è la casella di nessuno
const sigla = new Date().toISOString().replace(/\D/g, "").slice(4, 12), GENTE = VERO ? CONTATTI.map((c) => ({ ...c, email: c.email.replace("example.com", `${sigla}.localtest.me`).replace("@gmail.com", `_${sigla}@gmail.com`) })) : CONTATTI;
const m = mondo(GENTE, VERO ? lunediScorso(new Date()) : INIZIO, RISPOSTE_AI), TUTTI = GENTE.map((c) => c.email); let compilati = 0;
// HubSpot ci mette qualche secondo a mostrare un modulo o una modifica anche nella ricerca: si aspetta che lettura e ricerca dicano la stessa cosa
const allineato = (arrivi = []) => { let manca = ""; return aspetta(() => manca, async () => {
  const a = await leggi(TUTTI), b = await cercati(TUTTI);
  for (const c of arrivi) {
    const x = a.find((y) => y.email === c.email); if (!x) return void (manca = `HubSpot ha accettato il modulo di ${c.firstname} ma non ha creato il contatto`);
    if (Date.parse(x.recent_conversion_date || 0) !== Date.parse(c.recent_conversion_date) || x.num_conversion_events !== c.num_conversion_events) return void (manca = `${c.firstname}: HubSpot dice ${x.num_conversion_events} moduli, l'ultimo ${x.recent_conversion_date}, invece di ${c.num_conversion_events}, ${c.recent_conversion_date}`);
    if (!c.senzaPermesso && !(await chiama("GET", `/communication-preferences/2026-09/statuses/${encodeURIComponent(c.email)}?channel=EMAIL`))?.results?.some((s) => String(s.subscriptionId) === iscrizione && s.status === "SUBSCRIBED")) return void (manca = `il permesso di ${c.firstname} non risulta in HubSpot`);
  }
  manca = "la ricerca di HubSpot non è aggiornata"; return a.length === b.length && a.every((x) => String(vista(x)) === String(vista(b.find((y) => y.id === x.id))));
}, 120); };
if (VERO) {
  const trova = async (...filtro) => (await chiama("POST", `${OGGETTI}/contacts/search`, { filterGroups: [{ filters: [Object.fromEntries(["propertyName", "operator", "values"].map((k, i) => [k, filtro[i]]))] }], properties: ["email"], limit: 200 })).results, inventato = (c) => /[._]\d{8}(\.localtest\.me|@gmail\.com)$/.test(c.properties.email || "");
  if (!(await trova("percorso", "HAS_PROPERTY")).every(inventato)) { console.log("In questo HubSpot ci sono persone vere nel percorso: fai la prova in un altro account."); process.exit(1); }
  const vecchi = (await trova("lastname", "IN", CONTATTI.map((c) => c.lastname.toLowerCase()))).filter(inventato);
  if (vecchi.length) {
    if (!/^s/i.test(await chiedi(`In HubSpot ci sono ${vecchi.length} contatti inventati da una prova precedente. Li cancello con le loro attività e ricomincio? (s/n) `))) process.exit(1);
    for (const c of vecchi) { for (const x of (await chiama("GET", `${OGGETTI}/contacts/${c.id}?associations=tasks`)).associations?.tasks?.results || []) await chiama("DELETE", `${OGGETTI}/tasks/${x.id}`); await chiama("DELETE", `${OGGETTI}/contacts/${c.id}`); }
    await aspetta("contatti cancellati", async () => !(await cercati(vecchi.map((c) => c.properties.email))).length, 120);
  }
}
await prova("quattro settimane: ogni giorno HubSpot, email e compiti sono quelli della pagina", async () => {
  for (const { email, firstname, lastname, company, lifecyclestage } of GENTE.filter((c) => c.lifecyclestage)) await chiama("POST", `${OGGETTI}/contacts`, { properties: { email, firstname, lastname, company, lifecyclestage, hs_legal_basis: "Freely given consent from contact" } });
  await allineato(); const diversi = [], gia = new Set();
  // non si ferma alla prima differenza: le dice tutte in fondo, una per contatto
  const uguali = (vero, atteso, giorno, chi) => { if (!gia.has(chi) && JSON.stringify(vero) !== JSON.stringify(atteso)) { if (chi) gia.add(chi); diversi.push(`${giorno}, ${chi || "email"}\n      c'è:    ${JSON.stringify(vero)}\n      atteso: ${JSON.stringify(atteso)}`); } };
  const prosegui = (giorno, f) => f().catch((e) => { if (!VERO) throw e; diversi.push(`${giorno}, ${e.message.slice(0, 600)}`); });
  for (let n = 0; n < 18; n++) {
    const prima = m.diario.length; m.avanti(); P.length = 0;
    const oggi = m.oggi, ora = (h) => `${oggi}T${h}:00+01:00`, ci = await leggi(TUTTI), arrivi = [], previsti = m.diario.slice(prima);
    for (const e of succede(GENTE.map((c) => ({ ...c, ...ci.find((x) => x.email === c.email) })), n, oggi, R)) await prosegui(oggi, async () => {
      if (e.tipo === "compila") { await chiama("POST", modulo, compilato(e.c, ora("09:10"), iscrizione)); arrivi.push(m.contatti.find((c) => c.email === e.c.email)); compilati++; }
      if (e.tipo === "commerciale") await chiama("PATCH", `${OGGETTI}/contacts/${e.c.id}`, { properties: { hs_lead_status: e.stato } });
      if (e.tipo === "risponde") {
        const attesi = R.rispondi({ email: e.c.email, testo: e.testo, verificato: true, automatica: false }, e.c, ora("09:20")).campi; casella.consegna(lettera(e.c, `${e.testo}\n\nIl giorno ${oggi} Laura Bassi <laura@nostra-azienda.example> ha scritto:\n> 1  Entro tre mesi`, ora("09:20")));
        await aspetta(`risposta di ${e.c.firstname} registrata`, async () => { const [v] = await leggi([e.c.email]); return ["percorso", "percorso_perche", "percorso_risposte"].every((k) => !(k in attesi) || (v[k] || "") === attesi[k]); }, 60);
      }
    });
    await prosegui(oggi, () => allineato(arrivi)); await giro(ora("09:30")); await prosegui(oggi, () => allineato());
    const veri = await leggi(TUTTI);
    for (const c of m.contatti.filter((x) => x.recent_conversion_date)) uguali(vista(veri.find((x) => x.email === c.email)), vista(c), oggi, c.firstname);
    uguali(inOrdine(P.map((e) => [e.a, e.oggetto, e.testo.trim()])), inOrdine(previsti.filter((d) => d.email?.testo).map((d) => [d.email.a, d.email.oggetto, d.email.testo])), oggi);
    console.log("   ", oggi, `${arrivi.length} moduli, ${P.length} email, ${previsti.filter((d) => d.compito).length} al commerciale`);
  }
  assert.ok(!diversi.length, `${diversi.length} differenze\n${diversi.join("\n")}`);
});
await prova("ogni contatto passato ha il suo compito, uno solo, con il motivo", async () => {
  for (const c of await leggi(TUTTI)) {
    const attesi = m.diario.filter((d) => d.compito && m.contatti.find((x) => x.id === d.c).email === c.email).map((d) => R.attivita({ ...d.compito, contatto: c.id }).properties), veri = await compiti(c);
    for (const k of VERO ? ["hs_task_subject"] : ["hs_task_subject", "hs_task_body"]) assert.deepEqual(inOrdine(veri.map((x) => x[k])), inOrdine(attesi.map((x) => x[k])), c.firstname);
  }
});
let g = R.prossimo(m.oggi || INIZIO); while (new Date(g).getUTCDay() !== 1) g = R.prossimo(g);
await prova("il lunedì il marketing riceve il conto per campagna", async () => {
  P.length = 0; await premi("lunedi", { adesso: `${g}T08:00:00+01:00` }); const l = R.lunedi(m.contatti, `${g}T08:00:00+01:00`);
  assert.deepEqual(P.map((e) => [e.a, e.oggetto, e.testo.trim()]), [["marketing@nostra-azienda.example", l.oggetto, l.testo]]); console.log(l.testo.replace(/^/gm, "      "));
});
if (VERO) {
  const conto = { fatta_il: new Date().toISOString().slice(0, 10), giorni_lavorativi: 18, contatti_inventati: TUTTI.length, moduli_compilati: compilati, email_scritte: m.diario.filter((d) => d.email?.testo).length, compiti_creati: m.diario.filter((d) => d.compito).length, prove_riuscite: `${fatte - falliti} su ${fatte}` };
  if (!falliti) writeFileSync(new URL("../hubspot/risultato.json", import.meta.url), JSON.stringify(conto, null, 2) + "\n"); console.log(conto, falliti ? "Non è andata: guarda la riga NO qui sopra." : "FINITO. I contatti restano in HubSpot: si riconoscono dagli indirizzi localtest.me.");
  server.kill(); process.exit(falliti ? 1 : 0);
}

// ---------- quando qualcosa va storto
saltate = META === "settimane";
const ORA = `${g}T10:00:00+01:00`, DOPO = `${g}T10:15:00+01:00`;
const nuovo = async (firstname, azienda, altro = {}) => { const c = { firstname, lastname: "Neri", company: `Azienda ${azienda}`, email: `${firstname.toLowerCase()}@${azienda.toLowerCase()}.example.com`, jobtitle: "Direttrice", numemployees: "100-500", message: "", ...altro }; await chiama("POST", modulo, compilato(c, `${g}T09:50:00+01:00`, iscrizione)); P.length = 0; return c; };
const uno = async (c) => (await leggi([c.email]))[0], rispondeCon = async (c, testo, sopra) => { P.length = 0; casella.consegna(lettera(c, testo, DOPO, sopra)); };
await prova("una risposta falsificata ferma le email e avvisa una persona, ma non cambia i punti", async () => {
  const c = await nuovo("Ada", "Lambda"); await giro(ORA); assert.equal((await uno(c)).percorso, "quando"); const falsa = "Authentication-Results: mx.nostra-azienda.example; dkim=";
  await rispondeCon(c, "1", `${falsa}none\nReceived: da fuori\n${falsa}pass header.d=lambda.example.com\n`); await aspetta("fermata", async () => (await uno(c)).percorso === "stop", 20);
  assert.deepEqual([(await uno(c)).percorso_punti, (await uno(c)).percorso_risposte], ["50", undefined]); await aspetta("compito", async () => (await compiti(await uno(c))).length === 1, 10); assert.match((await compiti(await uno(c)))[0].hs_task_body, /non è confermato/);
});
await prova("STOP: tolto dalle email anche in HubSpot, e non riceve altro", async () => {
  const c = await nuovo("Bea", "Mu"); await giro(ORA); await rispondeCon(c, "Stop, grazie"); await aspetta("tolta", () => H.consensi[c.email]?.[iscrizione] === "UNSUBSCRIBED", 20); assert.equal((await uno(c)).percorso, "stop");
});
await prova("HubSpot non risponde quando arriva una risposta: la risposta non va persa, si avvisa per email", async () => {
  const c = await nuovo("Cleo", "Ni"); await giro(ORA); await rispondeCon(c, "Vorrei parlarne"); H.guasto = null; await aspetta("compito", async () => (await compiti(await uno(c))).length === 1, 20);
  const altra = await nuovo("Dora", "Csi"); await giro(ORA); P.length = 0; H.guasto = () => true; casella.consegna(lettera(altra, "STOP", DOPO)); await aspetta("avviso", () => P.length === 1, 30); H.guasto = null; assert.deepEqual([P[0].a, P[0].oggetto], ["marketing@nostra-azienda.example", "Da fare a mano: ha risposto dora@csi.example.com"]);
});
await prova("HubSpot non crea il compito: arriva per email, e al giro dopo non se ne crea un altro", async () => {
  const c = await nuovo("Emma", "Omicron", { message: "Mi mandate un preventivo?" }); H.guasto = (x, p) => p.endsWith("/tasks"); await giro(ORA); await aspetta("avviso", () => P.length === 1, 30); assert.match(P[0].oggetto, /^Da fare a mano: Da chiamare: Emma Neri/); assert.match(P[0].testo, /Mi mandate un preventivo/);
  H.guasto = null; await giro(DOPO); await pausa(300); assert.equal(P.length, 1); assert.equal((await compiti(await uno(c))).length, 0);
});
await prova("HubSpot non dice il permesso: non si scrive a nessuno, e si riprova al giro dopo", async () => {
  const c = await nuovo("Fede", "Pi"); H.guasto = (x, p) => p.includes("/statuses/"); await giro(ORA); assert.equal(P.length, 0); assert.equal((await uno(c)).percorso, undefined); H.guasto = null; await giro(DOPO); assert.equal(P.length, 1);
});
await prova("la posta rifiuta: si rimette tutto com'era e l'email parte una volta sola", async () => {
  const c = await nuovo("Gaia", "Ro"); uscita.rifiuta = 1; await giro(ORA); assert.equal(P.length, 0); assert.equal((await uno(c)).percorso || "", ""); await giro(DOPO); assert.equal(P.length, 1); assert.equal((await uno(c)).percorso, "quando");
});
await prova("un indirizzo che non esiste ferma solo quel contatto, gli altri ricevono la loro email", async () => {
  const c = await nuovo("Ilda", "Tau"), altra = await nuovo("Lena", "Fi"); uscita.inesistente = c.email; await giro(ORA); assert.deepEqual([(await uno(c)).percorso, P.map((e) => e.a)], ["stop", [altra.email]]);
});
await prova("AI spenta: le regole riconoscono da sole la richiesta di un prezzo, per gli altri si chiede", async () => {
  const c = await nuovo("Mara", "Chi", { message: "Quanto costa per 20 persone?" }), altra = await nuovo("Nora", "Psi", { message: "Vorremmo partire entro gennaio" }), ai = H.ai; H.ai = null; await giro(ORA); H.ai = ai; assert.deepEqual([(await uno(c)).percorso, (await uno(altra)).percorso], ["vendite", "quando"]);
});
await prova("con un indirizzo di prova nessun contatto riceve niente", async () => { const c = await nuovo("Olga", "Alfa"); await giro(ORA, { prova: "noi@nostra-azienda.example" }); assert.deepEqual(P.map((e) => [e.a, e.oggetto]), [["noi@nostra-azienda.example", `[prova, per ${c.email}] Quando vorreste iniziare?`]]); });
await prova("senza il numero dell'iscrizione non parte niente e non si scrive niente", async () => { const c = await nuovo("Pia", "Digamma"); await giro(ORA, { iscrizione: "da scrivere" }); assert.equal(P.length, 0); assert.equal((await uno(c)).percorso, undefined); });
console.log(falliti ? `${falliti} prove fallite su ${fatte}\n${diario.slice(-1500)}` : `${fatte} prove, tutte riuscite`); server.kill(); process.exit(falliti ? 1 : 0);
