// Quattro settimane in memoria: le stesse regole del workflow, un giorno lavorativo alla volta. La usano la pagina e i test.
"use strict";
if (typeof require !== "undefined") Object.assign(globalThis, require("./regole.js"), require("./contatti.js"));
function mondo(contatti = CONTATTI, inizio = INIZIO, risposteAI = {}) {
  const m = { contatti: contatti.map((c) => ({ ...c })), n: -1, oggi: "", diario: [] };
  const scrivi = (c, d) => { Object.assign(c, d.campi); m.diario.push({ giorno: m.oggi, c: c.id, azione: d.azione, perche: d.perche, email: d.email, compito: d.compito, punti: c.percorso_punti }); };
  m.avanti = () => {
    m.n++; m.oggi = m.n ? prossimo(m.oggi) : inizio;
    const ora = (h) => `${m.oggi}T${h}:00+01:00`;
    for (const e of succede(m.contatti, m.n, m.oggi, { lavorativi, rileggi })) {
      if (e.tipo === "compila") { Object.assign(e.c, { recent_conversion_date: ora("09:10"), recent_conversion_event_name: `Guida: ${MODULO}`, num_conversion_events: String(+e.c.num_conversion_events + 1) }); m.diario.push({ giorno: m.oggi, c: e.c.id, azione: "compila" }); }
      if (e.tipo === "commerciale") { Object.assign(e.c, { hs_lead_status: e.stato, notes_last_contacted: ora("09:15") }); m.diario.push({ giorno: m.oggi, c: e.c.id, azione: "stato", perche: e.stato }); }
      if (e.tipo === "risponde") { m.diario.push({ giorno: m.oggi, c: e.c.id, azione: "risponde", perche: e.testo, domanda: e.c.percorso }); const d = rispondi({ email: e.c.email, testo: e.testo, verificato: true, automatica: false }, e.c, ora("09:20")); if (d) scrivi(e.c, d); }
    }
    for (const c of m.contatti) {
      if (!daGuardare(c, ora("09:30"))) continue;
      const colleghi = m.contatti.filter((x) => dominio(x.email) && dominio(x.email) === dominio(c.email) && x.percorso);
      const d = decidi(c, { consenso: c.senzaPermesso ? "NOT_SPECIFIED" : c.percorso === "stop" ? "UNSUBSCRIBED" : "SUBSCRIBED", colleghi, ai: risposteAI[c.id], mittente: "Laura Bassi, Nostra Azienda" }, ora("09:30"));
      if (d) scrivi(c, d);
    }
    return m;
  };
  return m;
}
if (typeof module !== "undefined") module.exports = { mondo };
