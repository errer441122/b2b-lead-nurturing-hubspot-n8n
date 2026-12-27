# Collegarlo a HubSpot

Basta un account gratuito. Provato su uno vero il 27 dicembre 2026, con contatti inventati e una posta finta ([conteggio](risultato.json)).

1. **Chiave.** In *Development > Keys > Service keys* crea una chiave con questi permessi: `crm.objects.contacts.read` e `.write`, `crm.schemas.contacts.read` e `.write`, `communication_preferences.read` e `.write`, `forms`.
2. **Campi e modulo.** Lancia `node hubspot/prepara.mjs`. Chiede la chiave senza mostrarla e non la salva. Crea otto campi del contatto e il modulo «Chiedi informazioni», poi scrive il numero dell'iscrizione da copiare in n8n. Rilanciarlo non crea doppioni.
3. **Sito.** Metti il modulo in una pagina e usa indirizzi come `/guida?utm_source=linkedin&utm_campaign=guida-acquisti`: HubSpot riempie da solo i campi nascosti. Con `&hs_language=en` le email partono in inglese.
4. **n8n.** Importa [il workflow](../workflows/dal-modulo-al-commerciale.n8n.json), collega la chiave di HubSpot, la casella che spedisce e riceve, e scrivi i valori qui sotto nel nodo «Valori da cambiare».

| Valore | Che cos'è |
| --- | --- |
| `prova` | finché c'è un indirizzo, tutte le email arrivano lì e non ai contatti. **Si svuota per ultimo** |
| `iscrizione` | il numero scritto al punto 2 |
| `casella`, `firma` | chi scrive ai contatti |
| `marketing` | chi riceve il conto del lunedì e gli avvisi |
| `server_posta` | il nome con cui il vostro server di posta firma la riga `Authentication-Results`. Se è sbagliato, ogni risposta tranne STOP passa a una persona |
| `indirizzo_ai`, `modello_ai` | dove risponde l'AI. Senza, valgono le regole da sole |

5. **Commerciale.** L'attività va a chi segue già il contatto. Se non lo segue nessuno resta senza nome, e l'elenco di HubSpot, che parte da «assegnate a me», non la mostra: in *Tasks* salva una vista con *Assigned to* vuoto.

## Provarlo su un account vero, con contatti inventati

```bash
docker run --rm -it -v "${PWD}:/repo" --entrypoint node n8nio/n8n:2.48.7 /repo/tests/n8n.mjs --vero
```

Chiede la chiave, compila il modulo per i dodici contatti della pagina e fa passare quattro settimane, controllando ogni giorno che in HubSpot ci sia quello che dice la pagina. Calcola un quarto d'ora. **Non parte nessuna email:** la posta è finta, e l'AI ripete le risposte già registrate.

- **Usa un account di prova.** Se nel percorso ci sono persone vere, si ferma prima di toccarle.
- **I contatti restano in HubSpot** con le loro attività. Se lo rilanci chiede prima di cancellarli.
- **Gli indirizzi finiscono in `localtest.me`,** che porta al computer di chi lo usa: dietro non c'è la casella di nessuno. Con un dominio che non esiste [HubSpot rifiuta il modulo](https://community.hubspot.com/t/inconsistent-email-validation-using-forms-api/11742).
- **Il catalogo di HubSpot promette 10 campi personalizzati agli account gratuiti.** Se non c'è posto, il programma dice quali hai già.

## Se qualcosa si rompe

| Che cosa succede | Che cosa fa |
| --- | --- |
| La posta rifiuta l'email | rimette il contatto com'era e riprova dopo un quarto d'ora |
| La linea cade durante l'invio | non riprova, perché forse è arrivata. Lo scrive nel contatto |
| L'indirizzo non esiste | ferma quel contatto, gli altri vanno avanti |
| HubSpot non dice se c'è il permesso | non scrive a nessuno e riprova al giro dopo |
| HubSpot non risponde quando arriva una risposta | la manda per email al marketing |
| HubSpot non crea l'attività | la manda per email al marketing, una volta sola |
| L'AI è spenta | valgono le regole da sole |

Quando un'email o un'attività non riescono, in n8n l'esecuzione resta tra quelle fallite, dove si vede.
