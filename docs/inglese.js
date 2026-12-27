// Solo per la pagina in inglese. In HubSpot il programma scrive in italiano, qui si traduce quello che si vede. Le email in inglese invece sono quelle vere.
"use strict";
if (typeof require !== "undefined") Object.assign(globalThis, require("./regole.js"));
const FRASI = [
  // le email: ogni frase ha già la sua versione inglese
  ...DOMANDE.flatMap((d) => d.it.map((s, i) => [s.replace("{link}", ""), d.en[i].replace("{link}", "")])), ...LETTERA.it.map((s, i) => [s, LETTERA.en[i]]), ["Nostra Azienda", "Our Company"],
  ["Quando", "When"], ["quando", "when"], ["entro tre mesi", "within three months"], ["entro un anno", "within a year"], ["per ora si informa", "only gathering information for now"],
  ["Chi decide", "Who decides"], ["chi decide", "who decides"], ["decide in prima persona", "decides alone"], ["decidono in due o tre", "two or three people decide"], ["decide qualcun altro", "someone else decides"],
  ["Adesso", "Now"], ["adesso", "now"], ["vuole una telefonata", "wants a call"], ["vuole un'idea del prezzo", "wants a rough price"], ["niente, grazie", "nothing, thank you"],
  // i punti e i motivi
  ["scrive da un indirizzo aziendale", "writes from a company address"], ["ha un ruolo che decide o compra", "has a role that decides or buys"], ["l'azienda è della misura giusta", "the company is the right size"],
  ["vuole iniziare entro tre mesi", "wants to start within three months"], ["vuole iniziare entro un anno", "wants to start within a year"], ["partecipa alla decisione", "has a say in the decision"], ["ha compilato il modulo più di una volta", "filled in the form more than once"],
  [" punti: ", " points: "], ["chiede: ", "asks: "], ["è già seguito dal commerciale", "sales already looks after them"], ["Fermato: ora lo segue il commerciale", "Stopped: sales looks after them now"],
  ["il commerciale parla già con ", "sales is already talking to "], ["Fermato: ", "Stopped: "], ["ha risposto con parole sue", "replied in their own words"], ["Ha chiesto di non ricevere altre email", "Asked for no more emails"],
  ["Nessuna email: ", "No emails: "], ["non vuole ricevere email", "does not want them"], ["non ha dato il permesso di ricevere email", "gave no permission"], ["né l'indirizzo, né il ruolo, né la misura dell'azienda sono quelli che cerchiamo", "address, role and company size are not what we look for"],
  ["Finito: nessuna risposta all'ultima email", "Finished: no reply to the last email"],
  // l'attività per il commerciale
  ["Da chiamare: ", "To call: "], ["Ha risposto: ", "Replied: "], ["Ha scritto di nuovo: ", "Wrote again: "], ["Un'altra persona della stessa azienda: ", "Another person from the same company: "],
  ["PERCHÉ ORA", "WHY NOW"], ["HA RISPOSTO", "ANSWERS"], ["HA SCRITTO", "WROTE"], ["Ruolo: ", "Role: "], ["Ultima email nostra: ", "Our last email: "], ["Arriva da: ", "Comes from: "],
  ["Dopo averlo sentito scegli il Lead Status: Connected se va avanti, Bad Timing se non è il momento, Unqualified se non è adatto. Il conto del lunedì si fa con quello.", "After speaking to them pick the Lead Status: Connected if it goes ahead, Bad Timing if it is not the moment, Unqualified if they are not a fit. The Monday count uses it."],
  // i dodici contatti
  ["Azienda ", "Company "], ["guida-acquisti", "buying-guide"], ["novembre", "november"], ["ricerca", "search"],
  ["Responsabile acquisti", "Purchasing manager"], ["Titolare", "Owner"], ["Tecnico", "Technician"], ["Direttrice marketing", "Marketing director"], ["Direttore operativo", "Operations director"], ["Responsabile produzione", "Production manager"], ["Studentessa", "Student"], ["Assistente di direzione", "Assistant to the director"], ["Responsabile qualità", "Quality manager"],
  ["Vorrei capire meglio come lavorate prima di parlarne in azienda.", "I would like to understand how you work before I bring it up at my company."], ["Mi interessa la parte tecnica.", "I am interested in the technical side."], ["Scarico la guida per un collega.", "I am downloading the guide for a colleague."],
  ["Stiamo scegliendo il fornitore e vorremmo partire entro gennaio.", "We are choosing a supplier and would like to start by January."], ["Solo la guida, grazie.", "Just the guide, thank you."], ["Siamo già vostri clienti, vorrei sapere che cosa c'è di nuovo.", "We are already your customers, I would like to know what is new."],
  ["Mi serve la guida per la tesi.", "I need the guide for my thesis."], ["Raccolgo informazioni per il direttore.", "I am gathering information for the director."], ["Ho seguito il webinar, interessante.", "I watched the webinar, interesting."], ["Ne ho parlato con il direttore, per noi se ne riparla dopo l'estate.", "I spoke to the director, for us it will be after the summer."],
];
const INGLESE = new Map(FRASI), TUTTE = new RegExp([...INGLESE.keys()].sort((a, b) => b.length - a.length).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
// il lunedì: frasi con i numeri dentro
const LUNEDI_EN = [[/^(.+) porta più contatti \((\d+)\), ma il commerciale ne accetta di più da (.+): (\d+) su (\d+), contro (\d+) su (\d+)\.$/, "$1 brings more contacts ($2), but sales accepts more of those from $3: $4 of $5, against $6 of $7."],
  [/^1 contatto passato al commerciale da almeno (\d+) giorni lavorativi e mai sentito\.$/, "1 contact has been with sales for at least $1 working days and nobody has spoken to them."], [/^I numeri sono piccoli: servono a farsi domande, non a spostare il budget\.$/, "The numbers are small: use them to ask questions, not to move the budget."]];
const inInglese = (s) => LUNEDI_EN.reduce((t, [da, a]) => t.replace(da, a), String(s ?? "")).replace(TUTTE, (x) => INGLESE.get(x));
if (typeof module !== "undefined") module.exports = { inInglese };
