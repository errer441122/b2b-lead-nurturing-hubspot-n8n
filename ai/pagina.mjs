// Le risposte vere dell'AI ai messaggi dei dodici contatti della pagina, registrate una volta: chi apre la pagina non deve installare niente.
//   node ai/pagina.mjs [indirizzo] [modello]
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { CONTATTI } = createRequire(import.meta.url)("../docs/contatti.js"), istruzioni = readFileSync(new URL("istruzioni.txt", import.meta.url), "utf8");
const [, , indirizzo = "http://localhost:11434/v1/chat/completions", modello = "qwen3.5:4b"] = process.argv, risposte = {};
for (const c of CONTATTI.filter((x) => x.message)) {
  const r = await fetch(indirizzo, { method: "POST", headers: { "Content-Type": "application/json", ...(process.env.AI_KEY ? { Authorization: `Bearer ${process.env.AI_KEY}` } : {}) }, body: JSON.stringify({ model: modello, temperature: 0, max_tokens: 200, ...(/:11434\//.test(indirizzo) ? { reasoning_effort: "none" } : {}), response_format: { type: "json_object" }, messages: [{ role: "system", content: istruzioni }, { role: "user", content: `MESSAGGIO:\n"""\n${c.message}\n"""` }] }) });
  risposte[c.id] = (await r.json()).choices[0].message.content; console.log(c.firstname, risposte[c.id].replace(/\s+/g, " "));
}
writeFileSync(new URL("../docs/risposte-ai.js", import.meta.url), `// Risposte di ${modello}, registrate con ai/pagina.mjs\n"use strict";\nconst RISPOSTE_AI = ${JSON.stringify(risposte, null, 2)};\nif (typeof module !== "undefined") module.exports = { RISPOSTE_AI };\n`);
