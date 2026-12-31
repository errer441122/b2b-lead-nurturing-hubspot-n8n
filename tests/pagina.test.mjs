// La pagina non deve dire cose diverse dal programma. node --test tests/pagina.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fintoHubspot } from "./finto-hubspot.mjs";
import { cliente, prepara } from "../hubspot/prepara.mjs";
const carica = createRequire(import.meta.url), R = carica("../docs/regole.js"), { mondo } = carica("../docs/simula.js"), { inInglese } = carica("../docs/inglese.js"), { RISPOSTE_AI } = carica("../docs/risposte-ai.js");
const leggi = (f) => readFileSync(new URL(f, import.meta.url), "utf8"), pagina = leggi("../docs/index.html"), README = leggi("../README.it.md"), INGLESE = leggi("../README.md");

test("i numeri dell'AI nella pagina e nel README sono quelli misurati", () => {
  const messaggi = JSON.parse(leggi("../ai/messaggi.json")), { risposte } = JSON.parse(leggi("../ai/risposte.json")), veri = messaggi.filter((m) => m.chiede).length, date = messaggi.filter((m) => "quando" in m).length;
  const conta = (ai) => messaggi.reduce((n, m, i) => { const x = R.leggiMessaggio(m.testo, ai ? risposte[i] : "", "2026-12-01"); if (x.chiede) n[m.chiede ? 0 : 2]++; if (x.quando !== undefined && x.quando === m.quando) n[1]++; return n; }, [0, 0, 0]), senza = conta(false), con = conta(true);
  for (const [i, su] of [veri, date, messaggi.length - veri].entries()) {
    assert.ok(pagina.includes(`<td>${senza[i]} su ${su}</td><td>${con[i]} su ${su}</td>`) && pagina.includes(`<td>${senza[i]} of ${su}</td><td>${con[i]} of ${su}</td>`), `pagina, riga ${i + 1}`);
    assert.match(README, new RegExp(`\\| ${senza[i]} su ${su} \\| \\**${con[i]} su ${su}\\** \\|`), `README, riga ${i + 1}`);
    assert.match(INGLESE, new RegExp(`\\| ${senza[i]} of ${su} \\| \\**${con[i]} of ${su}\\** \\|`), `README inglese, riga ${i + 1}`);
  }
});
test("nella pagina inglese non resta italiano", () => {
  const m = mondo(undefined, undefined, RISPOSTE_AI); for (let i = 0; i < 18; i++) m.avanti();
  const visti = [...m.diario.flatMap((d) => [d.azione === "stato" || d.azione === "disiscrivi" ? "" : d.perche, d.email?.oggetto, d.email?.testo, d.compito?.oggetto, d.compito?.testo]), ...m.contatti.flatMap((c) => [c.company, c.jobtitle, c.message, c.percorso_perche, c.percorso_fonte]), ...R.lunedi(m.contatti, "2026-12-28T08:00:00+01:00").frasi, ...Object.values(R.PUNTI).map((x) => x[1])];
  for (const t of new Set(visti.filter(Boolean))) for (const riga of inInglese(t).split("\n")) assert.ok(!/(?<!\p{L})(?:il|lo|la|gli|di|del|della|che|non|una?|con|ha|è|da|punti|entro|nessun[ao]?|già|ora|più|ne|si|se|ci|vi)(?!\p{L})/iu.test(riga), riga);
});
test("se in HubSpot non c'è più posto per i campi, dice quali ci sono già", async () => {
  const H = fintoHubspot(8098); for (const n of "abcde") H.campi.set("vecchio_" + n, { name: "vecchio_" + n });
  await assert.rejects(prepara(cliente("prova", "http://127.0.0.1:8098")), /vecchio_a, vecchio_b.*Cancella da Settings > Properties/s);
});
test("se alla chiave manca un permesso, dice quali servono e non crea niente", async () => {
  const H = fintoHubspot(8097); H.senza = "/communication-preferences";
  await assert.rejects(prepara(cliente("prova", "http://127.0.0.1:8097")), /le manca un permesso.*communication-preferences.*communication_preferences\.read/s); assert.equal(H.campi.size, 0);
});
test("i numeri della prova su HubSpot vero sono quelli della simulazione, e il README dice quelli", () => {
  const conto = JSON.parse(leggi("../hubspot/risultato.json")), m = mondo(undefined, undefined, RISPOSTE_AI); for (let i = 0; i < conto.giorni_lavorativi; i++) m.avanti();
  assert.deepEqual([conto.moduli_compilati, conto.email_scritte, conto.compiti_creati, conto.prove_riuscite], [m.diario.filter((d) => d.azione === "compila").length, m.diario.filter((d) => d.email?.testo).length, m.diario.filter((d) => d.compito).length, "3 su 3"]);
  assert.ok(README.includes(`${conto.moduli_compilati} moduli compilati, ${conto.email_scritte} email scritte, ${conto.compiti_creati} attività create`));
  assert.ok(INGLESE.includes(`${conto.moduli_compilati} forms filled in, ${conto.email_scritte} emails written, ${conto.compiti_creati} tasks created`));
});
