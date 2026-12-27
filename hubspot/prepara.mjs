// Prepara HubSpot: crea gli otto campi del contatto e il modulo «Chiedi informazioni», se non ci sono già. Rilanciarlo non crea doppioni.
//   node hubspot/prepara.mjs
// Chiede la chiave (in HubSpot: Development > Keys > Service keys) senza mostrarla, e non la salva da nessuna parte.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const { MODULO } = createRequire(import.meta.url)("../docs/regole.js");

const PERCORSO = [["quando", "Prima email: quando"], ["decide", "Seconda email: chi decide"], ["passo", "Terza email: e adesso"], ["vendite", "Passato al commerciale"], ["fine", "Finito"], ["stop", "Fermato"]];
const CAMPI_NUOVI = [["percorso", "Percorso", "enumeration", "select"], ["percorso_dal", "Percorso: dal", "datetime", "date"], ["percorso_punti", "Percorso: punti", "number", "number"], ["percorso_perche", "Percorso: perché", "string", "textarea"],
  ["percorso_risposte", "Percorso: risposte", "string", "text"], ["percorso_fonte", "Percorso: prima fonte", "string", "text"], ["utm_source", "UTM source", "string", "text"], ["utm_campaign", "UTM campaign", "string", "text"]];
const PERMESSO = "Accetto di ricevere qualche email su questo argomento", TRATTAMENTO = "Accetto che usiate questi dati per rispondermi";

const PERMESSI = ["crm.objects.contacts.read", "crm.objects.contacts.write", "crm.schemas.contacts.read", "crm.schemas.contacts.write", "communication_preferences.read", "communication_preferences.write", "forms"];

// Una chiamata a HubSpot. 404 in lettura vuol dire «non c'è» e dà null
export const cliente = (chiave, base = "https://api.hubapi.com") => async (metodo, dove, corpo) => {
  for (let i = 0; ; i++) {
    const r = await fetch(dove.startsWith("http") ? dove : base + dove, { method: metodo, headers: { Authorization: `Bearer ${chiave}`, "Content-Type": "application/json" }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
    if (r.status === 429 && i < 6) { await new Promise((f) => setTimeout(f, 2000)); continue; }      // troppe richieste insieme: aspetta e riprova
    let j = {}; try { j = JSON.parse((await r.text()) || "{}"); } catch { /* non è JSON */ }
    if (r.ok) return j; if (r.status === 404 && metodo === "GET") return null;
    if (r.status === 403 && j.category === "MISSING_SCOPES") throw new Error(`HubSpot riconosce la chiave, ma le manca un permesso (si è fermato su ${dove.replace(/^https:\/\/[^/]+|\?.*$/g, "").split("/")[1]}).\nUsane una con tutti questi permessi, da Development > Keys > Service keys:\n  ${PERMESSI.join("\n  ")}`);
    throw new Error(`HubSpot risponde ${r.status} a ${metodo} ${dove.replace(/^https:\/\/[^/]+|\?.*$/g, "").replace(/submit\/.*/, "submit")}: ${j.message || ""} ${(j.errors || []).map((e) => e.message).join("; ")}`);
  }
};

const STILE = { fontFamily: "arial, helvetica, sans-serif", backgroundWidth: "100%", labelTextColor: "#1f2937", labelTextSize: "14px", helpTextColor: "#4b5563", helpTextSize: "12px", legalConsentTextColor: "#1f2937", legalConsentTextSize: "13px", submitColor: "#144f8c", submitFontColor: "#ffffff", submitAlignment: "left", submitSize: "14px" };
const campo = (name, label, fieldType, altro = {}) => ({ objectTypeId: "0-1", name, label, hidden: false, required: false, fieldType, dependentFields: [], ...altro });
const scelte = (v) => ({ defaultValues: [], options: v.map(([value, label], displayOrder) => ({ value, label, displayOrder })) });
const gruppo = (...fields) => ({ groupType: "default_group", richTextType: "text", fields });
function modulo(iscrizione) {
  const adesso = new Date().toISOString();
  return { formType: "hubspot", name: MODULO, createdAt: adesso, updatedAt: adesso, archived: false,
    fieldGroups: [gruppo(campo("firstname", "Nome", "single_line_text", { required: true }), campo("lastname", "Cognome", "single_line_text")),
      gruppo(campo("email", "Email", "email", { required: true, validation: { blockedEmailDomains: [], useDefaultBlockList: false } })),
      gruppo(campo("company", "Azienda", "single_line_text"), campo("jobtitle", "Ruolo", "single_line_text")),
      gruppo(campo("numemployees", "Quante persone siete?", "dropdown", scelte(["1-5", "5-25", "25-50", "50-100", "100-500", "500-1000", "1000+"].map((x) => [x, x])))),
      gruppo(campo("message", "Che cosa vi serve?", "multi_line_text")),
      // nascosti: HubSpot li riempie dall'indirizzo della pagina, per esempio /guida?utm_source=linkedin&hs_language=en
      gruppo(campo("utm_source", "UTM source", "single_line_text", { hidden: true }), campo("utm_campaign", "UTM campaign", "single_line_text", { hidden: true }), campo("hs_language", "Lingua", "dropdown", { hidden: true, ...scelte([["it", "Italiano"], ["en", "English"]]) }))],
    configuration: { language: "it", cloneable: true, editable: true, archivable: true, recaptchaEnabled: false, notifyContactOwner: false, notifyRecipients: [], createNewContactForNewEmail: true, lifecycleStages: [], prePopulateKnownValues: false, allowLinkToResetKnownValues: false, postSubmitAction: { type: "thank_you", value: "Grazie. Vi rispondiamo per email." } },
    displayOptions: { renderRawHtml: false, theme: "default_style", submitButtonText: "Invia", style: STILE },
    legalConsentOptions: { type: "explicit_consent_to_process", privacyText: "Usiamo questi dati solo per rispondere alla vostra richiesta.", consentToProcessText: "Per rispondervi dobbiamo conservare i dati che scrivete qui.", consentToProcessCheckboxLabel: TRATTAMENTO, consentToProcessFooterText: "", communicationConsentText: "Le email si fermano quando volete: basta rispondere STOP.", communicationsCheckboxes: [{ subscriptionTypeId: iscrizione, label: PERMESSO, required: false }] } };
}

export async function prepara(chiama, nomeIscrizione) {
  const fatti = [], account = await chiama("GET", "/account-info/2026-09/details"), zona = account.dataHostingLocation || "na1";
  const attive = (await chiama("GET", "/communication-preferences/2026-09/definitions")).results.filter((t) => t.isActive && !t.isInternal), tipi = attive.filter((t) => (nomeIscrizione ? t.name === nomeIscrizione : t.purpose === "Marketing"));
  if (tipi.length !== 1) throw new Error(`Quale iscrizione uso per le email? Riscrivi il comando aggiungendo uno di questi nomi tra virgolette: ${attive.map((t) => t.name).join(", ")}`);
  for (const [name, label, type, fieldType] of CAMPI_NUOVI) {
    const dove = `/crm/properties/2026-09/contacts/${name}`, esiste = await chiama("GET", dove), formField = name.startsWith("utm_");
    if (!esiste) { await chiama("POST", "/crm/properties/2026-09/contacts", { groupName: "contactinformation", name, label, type, fieldType, formField, ...(type === "enumeration" ? { options: PERCORSO.map(([value, l], displayOrder) => ({ value, label: l, displayOrder, hidden: false })) } : {}) }).catch(async (e) => {
      const tuoi = ((await chiama("GET", "/crm/properties/2026-09/contacts"))?.results || []).filter((p) => !p.hubspotDefined).map((p) => p.name);
      throw new Error(`${e.message}\nHubSpot non ha creato il campo «${label}». L'account gratuito ammette 10 campi personalizzati e i tuoi sono già ${tuoi.length}: ${tuoi.join(", ")}.\nCancella da Settings > Properties quelli che non usi più, poi rilancia.`);
    }); fatti.push(`campo «${label}»`); }
    else if (formField && !esiste.formField) { await chiama("PATCH", dove, { formField }); fatti.push(`campo «${label}» reso disponibile nei moduli`); }
    else if (name === "percorso" && PERCORSO.some(([v]) => !esiste.options?.some((o) => o.value === v))) throw new Error("In HubSpot c'è già un campo «percorso» usato per altro: rinominalo lì, poi riprova.");
  }
  let m = (await chiama("GET", "/marketing/v3/forms?limit=100")).results.find((x) => x.name === MODULO);
  if (!m) { m = await chiama("POST", "/marketing/v3/forms", modulo(Number(tipi[0].id))); fatti.push(`modulo «${MODULO}»`); }
  return { iscrizione: String(tipi[0].id), invio: `https://api${zona === "na1" ? "" : "-" + zona}.hsforms.com/submissions/v3/integration/secure/submit/${account.portalId}/${m.id}`, fatti };
}
// Quello che manda la pagina quando qualcuno compila il modulo
export const compilato = (c, quando, iscrizione) => ({ submittedAt: String(Date.parse(quando)), fields: ["email", "firstname", "lastname", "company", "jobtitle", "numemployees", "message", "hs_language", "utm_source", "utm_campaign"].filter((n) => c[n]).map((name) => ({ objectTypeId: "0-1", name, value: c[name] })),
  context: { pageUri: "https://www.nostra-azienda.example/guida", pageName: "Guida" }, legalConsentOptions: { consent: { consentToProcess: true, text: TRATTAMENTO, communications: [{ value: !c.senzaPermesso, subscriptionTypeId: Number(iscrizione), text: PERMESSO }] } } });

// Una domanda nel terminale. Nascosta: quello che si scrive o si incolla non compare
export const chiedi = (domanda, nascosta) => new Promise((f) => {
  const t = process.stdin; let k = ""; process.stdout.write(domanda); if (nascosta) t.setRawMode?.(true); t.setEncoding("utf8");
  const leggi = (x) => { if (x.includes("\u0003")) process.exit(1); k += x; if (!/[\r\n]/.test(k)) return; t.off("data", leggi).pause(); if (nascosta) { t.setRawMode?.(false); console.log(); } f(k.replace(/\u001b\[20[01]~/g, "").trim()); };
  t.on("data", leggi).resume();
});
export async function chiediChiave() {
  const k = await chiedi("Incolla la chiave di HubSpot e premi Invio. Non si vede e non viene salvata: ", true);
  if (!/^[!-~]+$/.test(k)) throw new Error("La chiave è vuota o contiene spazi: copiala di nuovo.");
  return k;
}
if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  try {
    const { iscrizione, fatti } = await prepara(cliente(await chiediChiave()), process.argv[2]);
    console.log(fatti.length ? `Creato in HubSpot: ${fatti.join(", ")}.` : "In HubSpot c'era già tutto.", `\nIn «Valori da cambiare» scrivi iscrizione = ${iscrizione}`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
