# Passa al commerciale solo i contatti pronti, e dice perché

> **In English:** B2B lead nurturing on free HubSpot. Someone fills in the website form; fixed rules give points for who they are and what they said. Whoever is not ready gets three emails, one question each. Whoever is ready becomes a HubSpot task for sales, with the reason. On Monday marketing gets the accepted contacts by campaign. HubSpot + n8n + a free local AI model. [Try it in English](https://errer441122.github.io/b2b-lead-nurturing-hubspot-n8n/?lang=en).

**Che cos'è.** Il lavoro tra il modulo del sito e la telefonata del commerciale: punteggio, tre email, passaggio e conto del lunedì. HubSpot gratuito conserva i contatti ma non sa aspettare tra un'email e l'altra: lo fa n8n.

| | |
| --- | --- |
| **Chi lo usa** | il marketing che raccoglie contatti e il commerciale che li chiama |
| **Che cosa entra** | un modulo di HubSpot, con la campagna da cui arriva la persona |
| **Che cosa esce** | un'attività in HubSpot con il motivo, e il lunedì il conto per campagna |
| **Che cosa non è** | una newsletter. Manda al massimo tre email a persona, poi si ferma |

**[Provalo nel browser](https://errer441122.github.io/b2b-lead-nurturing-hubspot-n8n/?lang=it)**

[![La pagina: a sinistra che cosa è successo oggi, a destra l'attività che trova il commerciale](assets/pagina.png)](https://errer441122.github.io/b2b-lead-nurturing-hubspot-n8n/?lang=it)

> **HubSpot è vero, persone e aziende sono inventate.** Il 27 dicembre 2026 le quattro settimane della pagina sono passate su un account HubSpot gratuito: 13 moduli compilati, 10 email scritte, 6 attività create, tutto come previsto ([conteggio](hubspot/risultato.json)). La posta era finta e nessuna email è partita. Nessuna azienda lo ha ancora usato.

## Un esempio

Nadia arriva da LinkedIn e scarica la guida. Ha 50 punti: il profilo è quello giusto, ma non ha detto che cosa vuole. Riceve una domanda sola:

```text
Quando vorreste iniziare?

1  Entro tre mesi
2  Più avanti, entro un anno
3  Per ora ci stiamo solo informando
```

Risponde «1». Il commerciale trova questa attività in HubSpot:

![La scheda di Nadia in HubSpot. L'attività «Ha risposto: Nadia Ferri, Azienda Beta» dice perché ora: vuole iniziare entro tre mesi e ha 80 punti, con il motivo di ognuno. Sotto ci sono la sua risposta e la campagna da cui arriva](hubspot/prova-vera.png)

Intanto si era iscritto anche Paolo, un suo collega. Da quel momento non riceve più email: con la sua azienda parla già il commerciale.

## Il lunedì, il conto per campagna

| Campagna | Arrivati | Al commerciale | Accettati |
| --- | --- | --- | --- |
| Webinar | 3 | 3 | **2** |
| LinkedIn | **7** | 2 | 1 |
| Google | 2 | 1 | 1 |

LinkedIn porta più contatti, il webinar ne porta di più buoni. Con numeri così piccoli l'email lo dice: servono a farsi domande, non a spostare il budget.

## Come decide

| Chi è, al massimo 50 | | Che cosa ha detto, al massimo 55 | |
| --- | --- | --- | --- |
| Indirizzo aziendale | 10 | Vuole iniziare entro tre mesi | 30 |
| Ruolo che decide o compra | 20 | Vuole iniziare entro un anno | 5 |
| Azienda da 25 a 1000 persone | 20 | Partecipa alla decisione | 15 |
| | | Ha compilato il modulo più volte | 10 |

Ne servono 60, quindi nessuna delle due metà basta da sola. Chi chiede un prezzo o una telefonata passa subito. I valori li ho scelti io: un'azienda li corregge guardando chi ha comprato davvero.

**A chi non scrive:** a chi non ha dato il permesso in HubSpot, a chi risponde STOP, ai clienti, a chi è già seguito e ai suoi colleghi.

## Quanto serve l'AI

Legge solo il campo libero del modulo. Copia la richiesta e la data, parola per parola: quello che nel messaggio non c'è viene buttato.

| 40 messaggi inventati | Regole da sole | Regole e AI |
| --- | --- | --- |
| Chiede un prezzo o una telefonata | 4 su 15 | **14 su 15** |
| Dice quando vuole iniziare | 0 su 9 | **9 su 9** |
| Falsi allarmi | 3 su 25 | 3 su 25 |

Modello gratuito `qwen3.5:4b`, su un normale PC, 27 dicembre 2026. Alla prima lettura una data era sbagliata per un errore mio nel conto dei mesi: l'ho corretto e ho rifatto il conto sugli stessi messaggi.

## Esiste già?

In parte. HubSpot fa percorsi simili con i suoi [workflow](https://knowledge.hubspot.com/workflows/create-workflows), dalla versione Professional in su. Per n8n ci sono modelli gratuiti che [danno i punti e mandano un'email](https://n8n.io/workflows/9902). Qui in più la risposta cambia i punti, le email si fermano da sole, ogni passaggio ha un motivo e il conto si fa sui contatti accettati.

<details>
<summary><b>Come funziona, dove si ferma e come provarlo</b></summary>

```mermaid
flowchart LR
    M["Modulo di HubSpot"] --> G["Ogni quarto d'ora: chi c'è di nuovo, chi aspetta da troppo"]
    P["Risposta a un'email"] --> R
    G --> H["HubSpot: ha dato il permesso? un collega è già seguito?"]
    H --> A["AI: che cosa chiede, e per quando"]
    A --> R["Regole: punti, motivo, prossimo passo"]
    R --> S["Si segna in HubSpot"]
    S --> E["Email con una domanda"]
    S --> C["Attività per il commerciale"]
    L["Lunedì alle 8"] --> K["Conto per campagna"]
```

**Perché ci si può fidare**

- Prima segna in HubSpot, poi agisce: niente succede due volte. Se l'email non parte rimette tutto com'era e riprova.
- Se HubSpot non risponde, la risposta di una persona arriva per email al marketing e non va persa.
- Una risposta con un mittente non confermato ferma le email e avvisa una persona, ma non cambia i punti.
- La prima campagna di un contatto non si riscrive mai.

**Dove si ferma**

- Capisce solo 1, 2, 3 e STOP. Una risposta a parole passa a una persona.
- Le email partono dalla casella dell'azienda, quindi non vede aperture e clic.
- Dopo le tre email aspetta 4, 6 e 10 giorni lavorativi, 20 per chi si sta solo informando. Conta le feste italiane, tranne Pasquetta.
- Legge 200 contatti alla volta e crea 8 campi in HubSpot: il catalogo ne promette 10 agli account gratuiti.
- Su HubSpot vero ho provato le quattro settimane. I guasti solo su uno finto, e lì l'AI ripete le risposte già registrate.
- I dodici contatti fanno quello che ho scritto io: dicono se il programma funziona, non quanto rende.

**Provarlo**

```bash
node --test tests/*.test.mjs     # le regole e la pagina, 20 prove
docker run --rm --network none -v "${PWD}:/repo:ro" --entrypoint node n8nio/n8n:2.48.7 /repo/tests/n8n.mjs   # dentro n8n vero, 13 prove
node ai/prova.mjs                # rifà il conto sulle risposte dell'AI
```

La prova dentro n8n usa un finto HubSpot, così la può lanciare chiunque. Fa passare quattro settimane, un giorno alla volta, e controlla che contatti, email e attività siano quelli della pagina. Poi rompe HubSpot, la posta e l'AI, uno alla volta.

Per usarlo: [come collegarlo a HubSpot](hubspot/README.md). Le regole stanno tutte in [`docs/regole.js`](docs/regole.js).

</details>

Regole e prove decise da me; il codice l'hanno scritto assistenti AI. Licenza MIT.
