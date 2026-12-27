// Dodici contatti inventati e quello che fanno in quattro settimane. Li usano la pagina, i test e la prova con n8n.
// compila: in quali giorni lavorativi compila il modulo. risponde: dopo quanti giorni e che cosa scrive. commerciale: dopo quanti giorni e che stato sceglie.
"use strict";
const INIZIO = "2026-11-30";          // un lunedì. L'8 dicembre è festa
const LINKEDIN = { utm_source: "linkedin", utm_campaign: "guida-acquisti" }, WEBINAR = { utm_source: "webinar", utm_campaign: "novembre" }, GOOGLE = { utm_source: "google", utm_campaign: "ricerca" };
// Gmail non ammette il trattino basso nei nomi: i due indirizzi @gmail.com qui sotto non possono essere di nessuno
const CONTATTI = [
  { firstname: "Nadia", lastname: "Ferri", company: "Azienda Beta", email: "nadia.ferri@beta.example.com", jobtitle: "Responsabile acquisti", numemployees: "100-500", ...LINKEDIN,
    message: "Vorrei capire meglio come lavorate prima di parlarne in azienda.", compila: [0], risponde: { quando: [2, "1"] }, commerciale: [2, "CONNECTED"] },
  { firstname: "Tom", lastname: "Baker", company: "Delta Ltd", email: "tom.baker@delta.example.com", jobtitle: "Operations manager", numemployees: "50-100", hs_language: "en", ...WEBINAR,
    message: "Could you send me a quote for 40 seats?", compila: [0], commerciale: [1, "OPEN_DEAL"] },
  { firstname: "Marco", lastname: "Leone", company: "Azienda Gamma", email: "marco_leone@gmail.com", jobtitle: "Titolare", numemployees: "5-25", ...LINKEDIN,
    message: "", compila: [0], risponde: { decide: [1, "1"] } },
  { firstname: "Paolo", lastname: "Riva", company: "Azienda Beta", email: "paolo.riva@beta.example.com", jobtitle: "Tecnico", numemployees: "100-500", ...LINKEDIN,
    message: "Mi interessa la parte tecnica.", compila: [1] },
  { firstname: "Elena", lastname: "Serra", company: "Azienda Zeta", email: "elena.serra@zeta.example.com", jobtitle: "Buyer", numemployees: "500-1000", ...LINKEDIN,
    message: "Scarico la guida per un collega.", compila: [1], risponde: { quando: [1, "STOP"] } },
  { firstname: "Sara", lastname: "Vinci", company: "Azienda Epsilon", email: "sara.vinci@epsilon.example.com", jobtitle: "Direttrice marketing", numemployees: "100-500", ...WEBINAR,
    message: "Stiamo scegliendo il fornitore e vorremmo partire entro gennaio.", compila: [2], commerciale: [1, "CONNECTED"] },
  { firstname: "Luca", lastname: "Moretti", company: "Azienda Eta", email: "luca.moretti@eta.example.com", jobtitle: "Direttore operativo", numemployees: "100-500", ...LINKEDIN,
    message: "Solo la guida, grazie.", senzaPermesso: true, compila: [2] },
  { firstname: "Anna", lastname: "Greco", company: "Azienda Theta", email: "anna.greco@theta.example.com", jobtitle: "Responsabile produzione", numemployees: "50-100", lifecyclestage: "customer", ...GOOGLE,
    message: "Siamo già vostri clienti, vorrei sapere che cosa c'è di nuovo.", compila: [3], commerciale: [1, "CONNECTED"] },
  { firstname: "Ivan", lastname: "Novak", company: "Omega GmbH", email: "ivan.novak@omega.example.com", jobtitle: "Head of operations", numemployees: "25-50", hs_language: "en", ...GOOGLE,
    message: "We are comparing a few options, no hurry.", compila: [3], risponde: { quando: [1, "3"] } },
  { firstname: "Giulia", lastname: "Conti", company: "", email: "giulia_conti@gmail.com", jobtitle: "Studentessa", numemployees: "", ...LINKEDIN,
    message: "Mi serve la guida per la tesi.", compila: [4] },
  { firstname: "Chiara", lastname: "Fonti", company: "Azienda Iota", email: "chiara.fonti@iota.example.com", jobtitle: "Assistente di direzione", numemployees: "50-100", ...LINKEDIN,
    message: "Raccolgo informazioni per il direttore.", compila: [4], risponde: { decide: [2, "Ne ho parlato con il direttore, per noi se ne riparla dopo l'estate."] }, commerciale: [2, "BAD_TIMING"] },
  { firstname: "Davide", lastname: "Sala", company: "Azienda Sigma", email: "davide.sala@sigma.example.com", jobtitle: "Responsabile qualità", numemployees: "25-50", ...WEBINAR,
    message: "Ho seguito il webinar, interessante.", compila: [5, 8], risponde: { quando: [1, "2"] } },
].map((c, i) => ({ id: String(i + 1), num_conversion_events: "0", ...c }));

// Che cosa succede quel giorno, prima che le regole guardino: chi compila, chi risponde, che cosa fa il commerciale
function succede(contatti, n, oggi, { lavorativi, rileggi }) {
  const eventi = [];
  for (const c of contatti) {
    const passati = c.percorso_dal ? lavorativi(c.percorso_dal, oggi) : -1, risposta = c.risponde?.[c.percorso];
    if (c.compila.includes(n)) eventi.push({ tipo: "compila", c });
    if (risposta && passati >= risposta[0] && !(c.percorso in rileggi(c.percorso_risposte))) eventi.push({ tipo: "risponde", c, testo: risposta[1] });
    if (c.commerciale && c.percorso === "vendite" && passati >= c.commerciale[0] && c.hs_lead_status !== c.commerciale[1]) eventi.push({ tipo: "commerciale", c, stato: c.commerciale[1] });
  }
  return eventi;
}
if (typeof module !== "undefined") module.exports = { INIZIO, CONTATTI, succede };
