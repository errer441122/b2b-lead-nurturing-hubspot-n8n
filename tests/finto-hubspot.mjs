// Un finto HubSpot in memoria, per le prove: accetta solo le chiamate che il progetto usa davvero, con gli stessi rifiuti di quello vero.
import http from "node:http";
import assert from "node:assert/strict";

const DI_SERIE = ["email", "firstname", "lastname", "company", "jobtitle", "numemployees", "message", "hs_language", "hubspot_owner_id", "lifecyclestage", "hs_lead_status", "hs_email_optout", "hs_email_bounce", "num_conversion_events", "recent_conversion_date", "recent_conversion_event_name", "notes_last_contacted", "hs_email_domain"];
export function fintoHubspot(porta) {
  const H = { contatti: [], attivita: [], consensi: {}, campi: new Map(), gruppi: [], moduli: [], guasto: null, ai: "", chiamate: [] };
  const vale = (p, { propertyName: n, operator: o, value: v, values }) => { const x = p[n] ?? "", num = (y) => (/^\d+$/.test(y) ? +y : Date.parse(y)); return o === "EQ" ? String(x).toLowerCase() === v.toLowerCase() : o === "IN" ? values.includes(x) : o === "HAS_PROPERTY" ? x !== "" : x === "" ? false : o === "GTE" ? num(x) >= num(v) : o === "LTE" ? num(x) <= num(v) : assert.fail("operatore " + o); };
  http.createServer(async (req, res) => {
    let t = ""; for await (const c of req) t += c;
    const corpo = t ? JSON.parse(t) : null, u = new URL(req.url, "http://x"), p = decodeURIComponent(u.pathname), dice = (stato, j) => res.writeHead(stato, { "content-type": "application/json" }).end(JSON.stringify(j)), no = (stato, message) => dice(stato, { status: "error", message });
    H.chiamate.push({ m: req.method, p, corpo });
    if (p.startsWith("/v1/")) return H.ai === null ? no(500, "AI spenta") : dice(200, { choices: [{ message: { content: typeof H.ai === "function" ? H.ai(corpo.messages[1].content) : H.ai } }] });
    if (req.headers.authorization !== "Bearer prova") return no(401, "chiave sbagliata");
    if (H.guasto?.(req.method, p)) return no(503, "HubSpot non risponde");
    let q;
    if (p === "/account-info/2026-09/details") return dice(200, { portalId: 1, dataHostingLocation: "eu1" });
    if (p === "/crm/owners/2026-09") return dice(200, { results: [{ id: "77", email: "paola@nostra-azienda.example", firstName: "Paola", lastName: "Gatti" }] });
    if (p === "/communication-preferences/2026-09/definitions") return dice(200, { results: [{ id: "5", name: "Marketing Information", purpose: "Marketing", isActive: true, isInternal: false }, { id: "6", name: "One to One", purpose: "Sales", isActive: true, isInternal: false }] });
    if (p === "/crm/properties/2026-09/contacts" && req.method === "POST") { if (H.campi.size >= 10) return no(400, "limite dei campi personalizzati"); assert.ok(corpo.groupName && corpo.label && corpo.fieldType); H.campi.set(corpo.name, corpo); return dice(201, corpo); }
    if ((q = p.match(/^\/crm\/properties\/2026-09\/contacts\/(\w+)$/))) return H.campi.has(q[1]) ? dice(200, H.campi.get(q[1])) : no(404, "campo sconosciuto");
    if (p === "/marketing/v3/forms") {
      if (req.method === "GET") return dice(200, { results: H.moduli });
      for (const g of corpo.fieldGroups) for (const f of g.fields) if (!DI_SERIE.includes(f.name) && !H.campi.has(f.name)) return no(400, "campo del modulo sconosciuto: " + f.name);
      H.moduli.push({ ...corpo, id: "modulo-1" }); return dice(201, H.moduli.at(-1));
    }
    if ((q = p.match(/^\/submissions\/v3\/integration\/secure\/submit\/1\/(.+)$/))) {
      const modulo = H.moduli.find((m) => m.id === q[1]), dati = Object.fromEntries(corpo.fields.map((f) => [f.name, f.value])); if (!modulo) return no(404, "modulo sconosciuto");
      let c = H.contatti.find((x) => x.properties.email === dati.email); if (!c) H.contatti.push((c = { id: String(100 + H.contatti.length), properties: { lifecyclestage: "lead", num_conversion_events: "0" } }));
      Object.assign(c.properties, Object.fromEntries(Object.entries(dati).filter(([, v]) => v)), { hs_email_domain: dati.email.split("@")[1], recent_conversion_date: new Date(+corpo.submittedAt).toISOString(), recent_conversion_event_name: `${corpo.context.pageName}: ${modulo.name}`, num_conversion_events: String(+c.properties.num_conversion_events + 1) });
      for (const x of corpo.legalConsentOptions?.consent?.communications || []) if (x.value) H.consensi[dati.email] = { [x.subscriptionTypeId]: "SUBSCRIBED" };
      return dice(200, { inlineMessage: "ok" });
    }
    if (p === "/crm/objects/2026-09/contacts/search") {
      assert.ok(corpo.limit <= 200 && corpo.filterGroups.length <= 5); const x = H.contatti.filter((c) => corpo.filterGroups.some((g) => g.filters.every((f) => vale(c.properties, f))));
      return dice(200, { total: x.length, results: x.map((c) => ({ id: c.id, properties: Object.fromEntries(corpo.properties.map((n) => [n, c.properties[n] || null])) })) });
    }
    if ((q = p.match(/^\/crm\/objects\/2026-09\/contacts\/(\d+)$/))) {
      const c = H.contatti.find((x) => x.id === q[1]); if (!c) return no(404, "contatto sconosciuto"); if (req.method === "GET") return dice(200, c);
      for (const [n, v] of Object.entries(corpo.properties)) { const campo = H.campi.get(n); if (!campo && !DI_SERIE.includes(n)) return no(400, "campo sconosciuto: " + n); if (campo?.options && v && !campo.options.some((o) => o.value === v)) return no(400, `valore non previsto per ${n}: ${v}`); if (campo?.type === "datetime" && v && !Date.parse(v)) return no(400, "data non valida"); }
      Object.assign(c.properties, corpo.properties); return dice(200, c);
    }
    if (p === "/crm/objects/2026-09/tasks") { assert.ok(H.contatti.some((c) => c.id === corpo.associations[0].to.id) && corpo.associations[0].types[0].associationTypeId === 204 && Date.parse(corpo.properties.hs_timestamp)); H.attivita.push(corpo.properties); return dice(201, { id: String(900 + H.attivita.length) }); }
    if ((q = p.match(/^\/communication-preferences\/2026-09\/statuses\/(.+)$/))) {
      if (req.method === "GET") return dice(200, { results: Object.entries(H.consensi[q[1]] || {}).map(([subscriptionId, status]) => ({ subscriptionId, status })) });
      assert.ok(corpo.channel === "EMAIL" && corpo.legalBasis && Number.isInteger(corpo.subscriptionId)); H.consensi[q[1]] = { ...H.consensi[q[1]], [corpo.subscriptionId]: corpo.statusState }; return dice(200, {});
    }
    no(404, "percorso sconosciuto: " + p);
  }).listen(porta);
  return H;
}
