// Quanto serve l'AI? Gli stessi 40 messaggi letti dalle regole da sole, poi con l'AI. Le risposte grezze finiscono in ai/risposte.json.
//   node ai/prova.mjs                                   rilegge le risposte già salvate
//   node ai/prova.mjs --chiedi [indirizzo] [modello]    le chiede di nuovo (Ollama sul proprio computer, o un servizio compatibile con OpenAI: chiave in AI_KEY)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { leggiMessaggio } = createRequire(import.meta.url)("../docs/regole.js"), OGGI = "2026-12-01", qui = (f) => new URL(f, import.meta.url);
const messaggi = JSON.parse(readFileSync(qui("messaggi.json"), "utf8")), istruzioni = readFileSync(qui("istruzioni.txt"), "utf8");
const [, , chiedi, indirizzo = "http://localhost:11434/v1/chat/completions", modello = "qwen3.5:4b"] = process.argv;
export const domanda = (testo, m = modello, a = indirizzo) => ({ model: m, temperature: 0, max_tokens: 200, ...(/:11434\//.test(a) ? { reasoning_effort: "none" } : {}), response_format: { type: "json_object" }, messages: [{ role: "system", content: istruzioni }, { role: "user", content: `MESSAGGIO:\n"""\n${testo}\n"""` }] });
if (chiedi === "--chiedi") {
  const risposte = [];
  for (const m of messaggi) {
    const inizio = Date.now(), r = await fetch(indirizzo, { method: "POST", headers: { "Content-Type": "application/json", ...(process.env.AI_KEY ? { Authorization: `Bearer ${process.env.AI_KEY}` } : {}) }, body: JSON.stringify(domanda(m.testo)) });
    risposte.push((await r.json()).choices?.[0]?.message?.content ?? ""); console.log(risposte.length, ((Date.now() - inizio) / 1000).toFixed(0) + " s", risposte.at(-1).replace(/\s+/g, " "));
  }
  writeFileSync(qui("risposte.json"), JSON.stringify({ modello, giorno: new Date().toISOString().slice(0, 10), risposte }, null, 1) + "\n");
}
const { risposte, modello: usato } = JSON.parse(readFileSync(qui("risposte.json"), "utf8")), veri = messaggi.filter((m) => m.chiede).length, date = messaggi.filter((m) => "quando" in m).length;
for (const [nome, con] of [["Regole da sole", false], [`Regole e ${usato}`, true]]) {
  let trovate = 0, false_ = 0, quando = 0, sbagliate = 0;
  messaggi.forEach((m, i) => { const x = leggiMessaggio(m.testo, con ? risposte[i] : "", OGGI); if (x.chiede) m.chiede ? trovate++ : (false_++, console.log(`  ${nome}, falso allarme: ${m.testo}`)); else if (m.chiede) console.log(`  ${nome}, persa: ${m.testo}`); if (x.quando !== undefined) x.quando === m.quando ? quando++ : (sbagliate++, console.log(`  ${nome}, data sbagliata (${x.parole}): ${m.testo}`)); });
  console.log(`${nome}: ${trovate} richieste su ${veri}, ${false_} falsi allarmi su ${messaggi.length - veri}. Date giuste ${quando} su ${date}, sbagliate ${sbagliate}.`);
}
