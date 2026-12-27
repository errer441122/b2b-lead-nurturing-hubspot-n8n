// node --test tests/regole.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const carica = createRequire(import.meta.url), R = carica("../docs/regole.js"), { mondo } = carica("../docs/simula.js");

const LUNEDI = "2026-12-14T10:00:00+01:00", SI = { consenso: "SUBSCRIBED", mittente: "Laura" };
const base = { id: "1", email: "nadia@beta.example.com", firstname: "Nadia", company: "Azienda Beta", jobtitle: "Responsabile acquisti", numemployees: "100-500", num_conversion_events: "1", recent_conversion_event_name: `Guida: ${R.MODULO}`, recent_conversion_date: "2026-12-14T08:50:00Z", message: "" };
const c = (altro) => ({ ...base, ...altro });
const nelPercorso = (altro) => c({ percorso: "quando", percorso_dal: "2026-12-07T09:00:00Z", recent_conversion_date: "2026-12-07T08:50:00Z", ...altro });
const risposta = (testo, altro) => ({ email: base.email, testo, verificato: true, automatica: false, ...altro });

test("né il profilo né l'interesse bastano da soli per passare al commerciale", () => {
  const chi = R.valuta(c(), {}), cosa = R.valuta({ num_conversion_events: "3" }, { quando: 0, decide: 0 });
  assert.deepEqual([chi.punti, cosa.punti], [50, 55]); assert.ok(chi.punti < R.SOGLIA && cosa.punti < R.SOGLIA);
  assert.equal(R.valuta(c({ jobtitle: "Assistente del direttore" }), {}).punti, 30, "chi assiste chi decide non decide");
  assert.equal(R.valuta(c({ email: "nadia@gmail.com" }), {}).punti, 40);
});
test("un contatto nuovo che non è pronto riceve subito la prima domanda, con STOP e senza link sconosciuti", () => {
  const d = R.decidi(c({ firstname: "male.example/x" }), SI, LUNEDI);
  assert.deepEqual([d.azione, d.campi.percorso, d.campi.percorso_punti, d.email.a], ["email", "quando", "50", base.email]);
  assert.match(d.email.testo, /1 {2}Entro tre mesi\n2 .*\n3 /); assert.match(d.email.testo, /Rispondete STOP/); assert.match(d.email.testo, /^Buongiorno,\n/, "un indirizzo al posto del nome non finisce nel saluto"); assert.match(R.decidi(c({ firstname: "Anna Maria" }), SI, LUNEDI).email.testo, /^Buongiorno Anna Maria,/);
  assert.equal(R.decidi(c({ hs_language: "en-gb" }), SI, LUNEDI).email.oggetto, "When would you like to start?");
});
test("chi chiede un prezzo o un appuntamento va subito a una persona, anche senza punti e senza permesso per le email", () => {
  const d = R.decidi(c({ email: "x@gmail.com", jobtitle: "", numemployees: "", message: "Salve. Mi mandate un preventivo per 40 sedie? Grazie" }), { consenso: "NOT_SPECIFIED" }, LUNEDI);
  assert.equal(d.azione, "commerciale"); assert.equal(d.perche, "chiede: «Mi mandate un preventivo per 40 sedie?»"); assert.equal(d.compito.urgente, true); assert.equal(d.compito.entro, "2026-12-15");
  assert.deepEqual([d.campi.lifecyclestage, d.campi.hs_lead_status], ["marketingqualifiedlead", "NEW"]);
});
test("un link scritto da uno sconosciuto non si apre mai con un clic, nemmeno dentro la frase citata o con la punteggiatura attaccata", () => {
  const d = R.decidi(c({ company: "male.example", message: "Mi mandate un preventivo? Dettagli su male.example, (www.male.example) e https://male.example/a. male.xn--p1ai/x 203.0.113.5/x, 1.500 pezzi" }), { ...SI, ai: '{"chiede":"un preventivo? Dettagli su male.example, (www.male.example)"}' }, LUNEDI);
  assert.ok(!/\w\.example/.test(d.compito.testo + d.compito.oggetto + d.campi.percorso_perche), d.compito.testo); assert.match(d.perche, /male\[\.\]example,/); assert.match(d.compito.testo, /male\[\.\]xn--p1ai\/x 203\[\.\]0\[\.\]113\[\.\]5\/x, 1\.500 pezzi/);
});
test("quello che ha già scritto non si chiede di nuovo, e l'AI deve averlo copiato parola per parola", () => {
  const ai = '{"chiede":"","quando":"entro giugno"}', quando = (message) => R.decidi(c({ message, numemployees: "" }), { ...SI, ai }, LUNEDI);
  assert.equal(quando("Vorremmo partire entro giugno").campi.percorso, "decide", "salta la prima domanda"); assert.equal(quando("Vorremmo partire presto").campi.percorso, "quando", "parole inventate: si chiede");
  const presto = R.decidi(c({ message: "Partiamo entro gennaio" }), { ...SI, ai: '{"quando":"entro gennaio"}' }, LUNEDI);
  assert.equal(presto.azione, "commerciale"); assert.equal(presto.campi.percorso_punti, "80"); assert.match(presto.compito.testo, /Quando: entro tre mesi/);
});
test("i mesi li contano le regole", () => {
  const m = (f) => R.mesiDa(f, "2026-12-14");
  assert.deepEqual([m("entro marzo"), m("a dicembre"), m("in June 2028"), m("tra due mesi"), m("entro 2 settimane"), m("entro un anno"), m("il prima possibile"), m("dopo l'estate"), m("nel primo trimestre"), m("nel 2028"), m("a marzo 2024"), m("con calma"), m("la settimana prossima")], [3, 0, 18, 2, 0.5, 12, 0, 6, 1, 13, null, null, null]);
});
test("non riceve email chi non ha dato il permesso, ha detto basta, ha un indirizzo che non riceve o non è un possibile cliente", () => {
  for (const [altro, extra, motivo] of [[{}, { consenso: "NOT_SPECIFIED" }, /permesso/], [{}, { consenso: "UNSUBSCRIBED" }, /non vuole/], [{ hs_email_optout: "true" }, SI, /non vuole/], [{ hs_email_bounce: "1" }, SI, /non riceve/], [{ email: "s@gmail.com", jobtitle: "Studentessa", numemployees: "" }, SI, /né l'indirizzo/]]) {
    const d = R.decidi(c(altro), extra, LUNEDI); assert.equal(d.azione, "segna"); assert.equal(d.campi.percorso, "stop"); assert.match(d.perche, motivo);
  }
});
test("se il commerciale segue già la persona o un collega, le email si fermano e lui viene avvisato", () => {
  const collega = { id: "9", firstname: "Ugo", company: "Azienda Beta", hubspot_owner_id: "77" };
  const nuovo = R.decidi(c(), { ...SI, colleghi: [collega] }, LUNEDI); assert.equal(nuovo.azione, "commerciale"); assert.equal(nuovo.compito.proprietario, "77"); assert.match(nuovo.perche, /Ugo, Azienda Beta/);
  assert.equal(R.decidi(nelPercorso(), { ...SI, colleghi: [collega] }, LUNEDI).campi.percorso, "stop"); assert.equal(R.decidi(nelPercorso({ hubspot_owner_id: "5" }), SI, LUNEDI).campi.percorso, "vendite");
  assert.equal(R.decidi(nelPercorso(), { ...SI, colleghi: [{ id: "9", percorso: "vendite", hs_lead_status: "BAD_TIMING" }] }, LUNEDI).azione, "email", "se il commerciale ha chiuso, il percorso continua");
  assert.equal(R.decidi(nelPercorso(), { ...SI, colleghi: [{ ...base, hubspot_owner_id: "5" }] }, LUNEDI).azione, "email", "non è collega di sé stesso");
});
test("fra un'email e l'altra passano giorni lavorativi, in orario d'ufficio, e la quarta non esiste", () => {
  assert.equal(R.lavorativi("2026-12-07", "2026-12-14"), 4, "l'8 dicembre è festa");
  const prova = (altro, quando = LUNEDI) => R.decidi(nelPercorso(altro), SI, quando);
  assert.equal(prova().campi.percorso, "decide"); assert.equal(prova({}, "2026-12-11T10:00:00+01:00"), null, "troppo presto"); assert.equal(prova({}, "2026-12-14T18:30:00+01:00"), null, "ufficio chiuso"); assert.equal(prova({}, "2026-12-25T10:00:00+01:00"), null, "Natale");
  assert.equal(prova({ percorso_risposte: "Quando: per ora si informa" }), null, "chi si informa soltanto aspetta di più"); assert.equal(prova({ percorso_risposte: "Quando: per ora si informa" }, "2027-01-11T10:00:00+01:00").campi.percorso, "decide");
  assert.equal(prova({ percorso: "passo", percorso_dal: "2026-11-27T09:00:00Z", recent_conversion_date: "2026-11-10T09:00:00Z" }).campi.percorso, "fine"); assert.equal(prova({ percorso: "fine" }), null); assert.equal(prova({ percorso: "stop" }), null);
});
test("lo stesso modulo non si lavora due volte; chi torna guadagna punti, non altre email", () => {
  const primo = R.decidi(c(), SI, LUNEDI), dopo = { ...c(), ...primo.campi }; assert.equal(R.decidi(dopo, SI, "2026-12-14T10:15:00+01:00"), null);
  assert.equal(R.decidi(c({ recent_conversion_date: "2026-12-14T08:59:00Z" }), SI, LUNEDI), null, "appena arrivato: il permesso potrebbe non esserci ancora");
  const torna = { ...dopo, recent_conversion_date: "2026-12-15T08:00:00Z", num_conversion_events: "2" }, d = R.decidi(torna, SI, "2026-12-15T10:00:00+01:00"); assert.equal(d.azione, "commerciale"); assert.equal(d.campi.percorso_punti, "60"); assert.match(d.compito.testo, /Ultima email nostra: «Quando vorreste iniziare\?»/);
  assert.ok(!/email nostra/.test(R.decidi({ ...torna, percorso: "fine" }, SI, "2026-12-15T10:00:00+01:00").compito.testo), "quando non si sa qual è l'ultima non si dice niente");
  const debole = R.decidi({ ...torna, jobtitle: "" }, SI, "2026-12-15T10:00:00+01:00"); assert.deepEqual([debole.azione, debole.campi.percorso, debole.email], ["segna", "quando", undefined]);
  assert.equal(R.decidi({ ...torna, recent_conversion_event_name: "Newsletter" }, SI, "2026-12-15T10:00:00+01:00"), null, "un altro modulo non conta");
});
test("la prima fonte non si riscrive, e non si torna mai indietro di fase", () => {
  const d = R.decidi(c({ utm_source: "google", utm_campaign: "marchio", percorso_fonte: "webinar / novembre", lifecyclestage: "opportunity", hs_lead_status: "CONNECTED" }), SI, LUNEDI);
  assert.ok(!("percorso_fonte" in d.campi) && !("lifecyclestage" in d.campi) && !("hs_lead_status" in d.campi)); assert.match(d.compito.testo, /Arriva da: webinar \/ novembre/);
  assert.equal(R.decidi(c({ utm_source: "google", utm_campaign: "marchio" }), SI, LUNEDI).campi.percorso_fonte, "google / marchio");
});
test("le risposte: un numero aggiorna i punti, parole o richieste vanno a una persona, STOP ferma tutto", () => {
  const r = (testo, altro, m) => R.rispondi(risposta(testo, m), nelPercorso(altro), LUNEDI);
  const uno = r("1"); assert.deepEqual([uno.azione, uno.campi.percorso_risposte, uno.campi.percorso_punti], ["commerciale", "Quando: entro tre mesi", "80"]);
  assert.equal(r("1", { numemployees: "", jobtitle: "" }).azione, "segna", "40 punti: si continua"); assert.equal(r("2. Più avanti, entro un anno").campi.percorso_punti, "55"); assert.equal(r("3, grazie").perche, "per ora si informa");
  const parole = r("2 persone e 30 sedie, vedi male.example/x"); assert.equal(parole.azione, "commerciale"); assert.match(parole.compito.testo, /> 2 persone e 30 sedie, vedi male\[\.\]example\/x/); assert.ok(!/non è confermato/.test(parole.compito.testo)); const falsa = r("1", {}, { verificato: false }); assert.deepEqual([falsa.azione, Object.keys(falsa.campi), falsa.campi.percorso], ["commerciale", ["percorso", "percorso_perche"], "stop"], "un mittente non confermato ferma le email e basta"); assert.match(falsa.compito.testo, /> 1\n> \(non è confermato/);
  for (const x of ["STOP", "stop grazie", "Basta!", "unsubscribe", "Non scrivetemi più"]) assert.equal(r(x).azione, "disiscrivi", x); assert.equal(r("Stoppiamo tutto fino a maggio").azione, "commerciale");
  assert.equal(r("2", { percorso: "passo" }).perche, "vuole un'idea del prezzo"); assert.equal(r("3", { percorso: "passo" }).campi.percorso, "fine"); assert.equal(r("1", {}, { automatica: true }), null); assert.equal(R.rispondi(risposta("1"), undefined, LUNEDI), null);
  for (const x of [r("STOP", { percorso: "vendite" }), r("ok", { percorso: "vendite" }, { verificato: false })]) assert.ok(!("percorso" in x.campi), "chi è già passato al commerciale non torna indietro");
  const muta = r(""); assert.equal(muta.azione, "commerciale"); assert.match(muta.perche, /non ha testo/); assert.ok(!/HA SCRITTO/.test(muta.compito.testo));
  assert.ok(!("percorso_dal" in r("3", { recent_conversion_date: "2026-12-14T08:59:00Z" }).campi), "un modulo appena arrivato non va perso");
});
test("dalle email: solo le parole nuove, niente risposte automatiche, mittente controllato", () => {
  const citazione = "Il giorno lun 7 dic 2026 alle 10:00 Laura <laura@nostra.example> ha scritto:";
  const m = (altro, testa = {}) => R.daEmail({ subject: "Re: Quando vorreste iniziare?", from: '"Ferri, Nadia" <Nadia@Beta.example.com>', textPlain: `1\n\n${citazione}\n> 1  Entro tre mesi`, textHtml: "", metadata: testa, ...altro }, "mx.nostra.example");
  assert.deepEqual([m().email, m().testo, m().automatica, m().verificato], ["nadia@beta.example.com", "1", false, false]);
  assert.equal(m({}, { "authentication-results": "mx.nostra.example; dkim=pass header.d=beta.example.com" }).verificato, true); assert.equal(m({}, { "authentication-results": "mx.male.example; dkim=pass header.d=beta.example.com" }).verificato, false);
  assert.equal(m({ from: "Ferri, Nadia <nadia@beta.example.com>" }).email, "nadia@beta.example.com"); assert.equal(m({ from: "nadia@beta.example.com" }).email, "nadia@beta.example.com"); assert.equal(m({ from: '"nadia@beta.example.com" <x@male.example>' }).email, "x@male.example");
  // il nome del mittente può contenere l'indirizzo di un altro: si legge, ma non ci si fida, nemmeno se il dominio è quello giusto
  const suo = { "authentication-results": "mx.nostra.example; dkim=pass header.d=beta.example.com" }, IO = "<nadia@beta.example.com>", LUI = "<x@beta.example.com>";
  for (const from of [IO, "Nadia " + IO, '"nadia@beta.example.com" ' + IO, `"'Nadia@Beta.example.com'" ${IO}`, "nadia@beta.example.com"]) assert.deepEqual([m({ from }, suo).email, m({ from }, suo).verificato], ["nadia@beta.example.com", true], from);
  for (const from of [`${LUI} ${IO}`, `" ${LUI} " ${IO}`, `${IO} " ${LUI} (")`, `"x@beta.example.com " ${IO}`, `${IO} "x"@beta.example.com`, `<"x"@beta.example.com> ${IO}`, `${LUI}, ${IO}`, `${IO} (x@beta.example.com)`]) assert.equal(m({ from }, suo).verificato, false, from);
  assert.deepEqual([m({ from: IO + "x".repeat(600) + LUI }).email, m({ from: "" }).automatica], ["", true]);
  const inizio = Date.now(); for (const x of ["<style", "<br ", "<blockquote", "<", "&lt;"]) m({ textPlain: "", textHtml: x.repeat(2e5) }); m({ from: "a".repeat(2e5) }); assert.ok(Date.now() - inizio < 2000, "un'email enorme non blocca le altre");
  assert.equal(m({ textPlain: "", textHtml: `<head><style>p{}</style></head><p>Ne parliamo&nbsp;a marzo</p><div>${citazione.replace("<", "&lt;").replace(">", "&gt;")}</div><blockquote>1 Entro tre mesi</blockquote>` }).testo, "Ne parliamo a marzo");
  assert.equal(m({}, { "auto-submitted": "auto-replied" }).automatica, true); assert.equal(m({ subject: "Risposta automatica: ferie" }).automatica, true);
});
test("se qualcosa non riesce: non si scrive due volte, non si perde niente, non si ferma chi non c'entra", () => {
  const prima = { percorso: "quando", percorso_dal: "2026-12-07T09:00:00Z" }, dopo = (e) => R.nonPartita(prima, e);
  assert.equal(dopo("Can't send mail - all recipients were rejected: 550 5.1.1 User unknown").percorso, "stop"); assert.ok(!("percorso" in dopo("Connection closed unexpectedly")), "forse è arrivata: non si rimanda");
  for (const e of ["550 5.7.1 Relaying denied", "Connection timeout", "connect ECONNREFUSED 127.0.0.1:25", "Invalid login: 535 5.7.8", "451 4.3.0 riprova"]) assert.deepEqual(dopo(e), prima, e); assert.deepEqual(R.nonPartita(undefined, "x"), { percorso: "", percorso_dal: "" });
  const d = R.rispondi(risposta("vedi male.example/x"), nelPercorso(), LUNEDI); assert.match(R.aMano(d, "compito").testo, /HA SCRITTO/); assert.match(R.aMano({ email: { a: base.email } }, "iscrizione").testo, /toglilo a mano/);
  assert.match(R.aMano({ risposta: { email: base.email, testo: "vedi male.example/x" } }, "contatto").testo, /male\[\.\]example/); assert.equal(R.aMano({ email: {} }, "contatto"), null, "il giro si rifà da solo");
  const a = R.attivita({ contatto: "1", proprietario: "", urgente: true, entro: "2026-12-15", oggetto: "x", testo: "<b>\nciao" }); assert.equal(a.properties.hs_task_body, "&lt;b&gt;<br>ciao"); assert.ok(!("hubspot_owner_id" in a.properties));
  assert.equal(R.conProva({ a: "x@y.example", oggetto: "z" }, "noi@nostra.example").a, "noi@nostra.example"); assert.equal(R.conProva({ a: "x@y.example", oggetto: "z" }, "").a, "x@y.example");
});
test("quattro settimane: chi passa, chi si ferma, che cosa dice il lunedì", () => {
  const m = mondo(undefined, undefined, carica("../docs/risposte-ai.js").RISPOSTE_AI); for (let i = 0; i < 18; i++) m.avanti();
  assert.equal(m.oggi, "2026-12-24"); assert.ok(!m.diario.some((d) => d.giorno === "2026-12-08"));
  const stati = Object.fromEntries(m.contatti.map((x) => [x.firstname, x.percorso])); assert.deepEqual(stati, { Nadia: "vendite", Tom: "vendite", Marco: "passo", Paolo: "stop", Elena: "stop", Sara: "vendite", Luca: "stop", Anna: "vendite", Ivan: "quando", Giulia: "stop", Chiara: "vendite", Davide: "vendite" });
  const email = m.diario.filter((d) => d.email?.testo); assert.equal(email.length, 10); for (const x of m.contatti) assert.ok(email.filter((d) => d.c === x.id).length <= 3); assert.equal(m.diario.filter((d) => d.compito).length, 6);
  const l = R.lunedi(m.contatti, "2026-12-28T08:00:00+01:00"); assert.deepEqual(l.righe.map((x) => [x.fonte, x.arrivati, x.passati, x.accettati, x.restituiti, x.fermi]), [["webinar / novembre", 3, 3, 2, 0, 1], ["linkedin / guida-acquisti", 7, 2, 1, 1, 0], ["google / ricerca", 2, 1, 1, 0, 0]]);
  assert.match(l.frasi[0], /^linkedin \/ guida-acquisti porta più contatti \(7\), ma il commerciale ne accetta di più da webinar/); assert.match(l.testo, /1 contatto passato al commerciale.*mai sentito/); assert.match(l.testo, /numeri sono piccoli/); assert.match(R.lunedi([], LUNEDI).testo, /Nessun contatto/);
  const finto = R.lunedi([{ percorso: "vendite", percorso_dal: LUNEDI, hs_lead_status: "OPEN", percorso_fonte: "male.example/x\n- google: 99 arrivati" }, { percorso: "quando", percorso_fonte: "__proto__" }], LUNEDI); assert.equal(finto.righe.length, 2); assert.ok(!("arrivati" in {})); assert.ok(!/male\.example/.test(finto.testo) && !/^- google/m.test(finto.testo), finto.testo);
});
