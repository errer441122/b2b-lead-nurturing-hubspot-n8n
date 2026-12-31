🇮🇹 [Leggi in italiano](README.it.md)

# Only contacts who are ready reach sales, with the reason why

**What it is.** The work between the website form and the sales call: points, three emails, the hand-off and a Monday count. Free HubSpot stores the contacts but cannot wait between one email and the next: n8n does that.

| | |
| --- | --- |
| **Who uses it** | marketing, who collects contacts, and sales, who calls them |
| **What goes in** | a HubSpot form, with the campaign the person came from |
| **What comes out** | a task in HubSpot with the reason, and on Monday a count by campaign |
| **What it is not** | a newsletter. It sends three emails per person at most, then stops |

**[Try it in your browser](https://errer441122.github.io/b2b-lead-nurturing-hubspot-n8n/?lang=en)**

[![The page: on the left what happened today, on the right the task sales will find](assets/page-en.png)](https://errer441122.github.io/b2b-lead-nurturing-hubspot-n8n/?lang=en)

> **HubSpot is real, people and companies are invented.** On 27 December 2026 the four weeks shown on the page ran on a free HubSpot account: 13 forms filled in, 10 emails written, 6 tasks created, all as expected ([count](hubspot/risultato.json)). The mailbox was fake and no email was sent. No company has used it yet.

## An example

Nadia arrives from LinkedIn and downloads the guide. She has 50 points: the right profile, but she has not said what she wants. She gets a single question:

```text
When would you like to start?

1  Within three months
2  Later, within a year
3  We are only looking around for now
```

She answers "1". Sales finds this task in HubSpot (the trial ran in Italian):

![Nadia's record in HubSpot. The task says why now: she wants to start within three months and has 80 points, with the reason for each. Below are her answer and the campaign she came from](hubspot/prova-vera.png)

Meanwhile her colleague Paolo had signed up too. From that moment he gets no more emails: sales is already talking to his company.

## On Monday, the count by campaign

| Campaign | Arrived | Passed to sales | Accepted |
| --- | --- | --- | --- |
| Webinar | 3 | 3 | **2** |
| LinkedIn | **7** | 2 | 1 |
| Google | 2 | 1 | 1 |

LinkedIn brings more contacts, the webinar brings more good ones. With numbers this small the email says so: they are for asking questions, not for moving the budget.

## How it decides

| Who they are, 50 at most | | What they said, 55 at most | |
| --- | --- | --- | --- |
| Company email address | 10 | Wants to start within three months | 30 |
| Role that decides or buys | 20 | Wants to start within a year | 5 |
| Company with 25 to 1,000 people | 20 | Takes part in the decision | 15 |
| | | Filled in the form more than once | 10 |

It takes 60, so neither half is enough on its own. Whoever asks for a price or a call goes through at once. I chose the values: a company would correct them by looking at who really bought.

**Who it never writes to:** people who have not given permission in HubSpot, people who answer STOP, customers, and anyone sales is already following, colleagues included.

## What AI adds

It only reads the free text of the form. It copies the request and the date word for word: anything that is not in the message is thrown away.

| 40 invented messages | Rules alone | Rules and AI |
| --- | --- | --- |
| Asks for a price or a call | 4 of 15 | **14 of 15** |
| Says when they want to start | 0 of 9 | **9 of 9** |
| False alarms | 3 of 25 | 3 of 25 |

Free model `qwen3.5:4b`, on an ordinary PC, 27 December 2026. On the first run one date was wrong because of my own mistake in counting months: I fixed it and redid the count on the same messages.

## Does it exist already?

Partly. HubSpot builds similar paths with its [workflows](https://knowledge.hubspot.com/workflows/create-workflows), from the Professional plan up. For n8n there are free templates that [give points and send one email](https://n8n.io/workflows/9902). What is added here: answers change the points, emails stop by themselves, every hand-off has a reason, and the count looks at accepted contacts.

<details>
<summary><b>How it works, where it stops and how to try it</b></summary>

```mermaid
flowchart LR
    M["HubSpot form"] --> G["Every 15 minutes: who is new, who has waited too long"]
    P["Answer to an email"] --> R
    G --> H["HubSpot: permission given? colleague already followed?"]
    H --> A["AI: what they ask for, and by when"]
    A --> R["Rules: points, reason, next step"]
    R --> S["Written down in HubSpot"]
    S --> E["Email with one question"]
    S --> C["Task for sales"]
    L["Monday at 8"] --> K["Count by campaign"]
```

**Why you can trust it**

- It writes in HubSpot first, then acts: nothing happens twice. If the email does not leave, it puts everything back and tries again.
- If HubSpot does not respond, a person's answer reaches marketing by email and is not lost.
- An answer from an unconfirmed sender stops the emails and alerts a person, but does not change the points.
- A contact's first campaign is never overwritten.

**Where it stops**

- It only understands 1, 2, 3 and STOP. An answer in words goes to a person.
- Emails leave from the company mailbox, so it cannot see opens and clicks.
- After the three emails it waits 4, 6 and 10 working days, 20 for those only looking around. It counts Italian public holidays, except Easter Monday.
- It reads 200 contacts at a time and creates 8 fields in HubSpot: the catalogue promises 10 to free accounts.
- On real HubSpot I tried the four weeks. Failures were only tried on a fake one, where AI repeats answers recorded earlier.
- The twelve contacts do what I wrote: they show whether the program works, not how much it brings in.

**Try it**

```bash
node --test tests/*.test.mjs     # the rules and the page, 20 tests
docker run --rm --network none -v "${PWD}:/repo:ro" --entrypoint node n8nio/n8n:2.48.7 /repo/tests/n8n.mjs   # inside real n8n, 13 tests
node ai/prova.mjs                # redoes the count on the AI answers
```

The test inside n8n uses a fake HubSpot, so anyone can run it. It plays four weeks, one day at a time, and checks that contacts, emails and tasks match the page. Then it breaks HubSpot, the mailbox and the AI, one at a time.

To use it: [how to connect it to HubSpot](hubspot/README.md) (in Italian). All the rules are in [`docs/regole.js`](docs/regole.js).

</details>

I decided the rules and the tests; AI assistants wrote the code. MIT licence.
