# LoomStock

**They write in the chat. You sew.** LoomStock is for textile shops that sell on Instagram, WhatsApp and Viber. Its agent answers customers on WhatsApp, turns the chat into an order, and the cutting table says what to cut from which roll of fabric.

<a href="https://loomstock.onrender.com"><img src="docs/live.svg" alt="Open the live site" width="330"></a>

*The free server sleeps when nobody uses it, so the first page can need up to a minute to load. After that it is fast. The demo needs no account.*

![The start page: a message in Albanian is read, and the answer is written](docs/start.webp)

The field on the start page is the real reader, running in your browser. Further down you can lay dresses on fabric with the real cutting engine and talk to the real agent.

## One order, four programs

![The phone on the left, and the way of the order through four programs](docs/live.webp)

In the demo you can follow an order live. You write on the phone as a customer. LoomStock takes the order, [OrderFlow](https://github.com/lindihyseni7-svg/orderflow) packs the parcel, [InvoiceFlow](https://github.com/lindihyseni7-svg/invoiceflow) reads the invoice from a PDF, and [TracePulse](https://github.com/lindihyseni7-svg/tracepulse) shows every call. They only talk through their public interfaces, and each one also works alone.

Pull a cable out in the middle: the calls really fail, are tried three times, and the order waits. Plug it in again and it goes on from there. The same order sent twice stays one order.

To try it on your own computer, start the other programs and set `ORDERFLOW_URL`, `INVOICEFLOW_URL` and `TRACEPULSE_URL`. No keys are needed, because each of them has an open demo. A program without an address is left out.

## What it does

- **Reads messages** in Albanian, English and German, also without ë and ç, with spelling mistakes and dialect. It finds clothes, colour, size, quantity, body measures, name, phone, city and street, and underlines what it understood.
- **An agent that answers alone.** On WhatsApp it looks at the shelf, asks for what is missing, recommends a size, sends a photo and writes the order after a clear yes. It knows where a parcel is, and cancels what wasn’t sent yet. Complaints, large orders and what it doesn’t know go to a person. For each answer you can see why it was given.
- **Workflows with blocks.** Remind about an open order, ask again before a risky parcel, write when a size is back. You draw them with the mouse, try them without sending anything, and see each step of each run.
- **Answers pasted messages** from Instagram and Viber too, in the same language: price, what is sold out, which other colour is there, what is still missing. You copy the text back.
- **Size advice.** Chest and waist become a size. When a dress often came back because it was too small, people between two sizes are told to take the larger one.
- **Stock by colour and size** that explains itself. Each number is the sum of a history: sewn, promised, sent, came back, counted.
- **A cutting table.** Sizes that customers wait for are laid on the fabric, and the shortest layout is searched in the browser. It picks the roll that leaves the best rest, because clothes from one roll have the same colour. When they are sewn, the oldest waiting orders get them.
- **Cash on delivery.** Upload the list of the courier as CSV or Excel. You see which parcels were paid, where money is missing and what is still open.
- **Product photos and texts.** The colours of a photo are named in the browser. Fabric, sizes, care and price become a text for a post, or a CSV for Shopify.
- **Ctrl K** finds pages, orders, people, clothes, chats and workflows. A short guide shows the app the first time.
- Reports, customers with earlier refusals, a list for the courier, parcel slips, roles, invitations, exports and an API for messages.

| | |
|---|---|
| ![A chat with the agent on the simulated phone](docs/chats.webp) | ![A workflow](public/flow.webp) |
| ![Inbox](public/inbox.webp) | ![Cutting](public/cutting.webp) |
| ![A product](public/product.webp) | ![All clothes](docs/clothes.webp) |
| ![Reports](docs/reports.webp) | ![Courier](docs/courier.webp) |

## How it works

```mermaid
flowchart LR
  M[Pasted message] --> R[Reader] --> D[Order draft] --> P{You check it}
  X[WhatsApp] --> A[Agent] --> Y{Customer says yes}
  A -->|complaint, unsure| H[A person]
  Y -->|all on the shelf| O
  Y -->|has to be sewn| W
  P -->|all on the shelf| O[Reserved]
  P -->|something is missing| W[Waits]
  W --> C[Cutting plan] --> S[Sewn] --> O
  O --> K[Packed] --> V[Courier] --> Z[Money or return]
  Z -->|too small, too large| F[Size advice]
```

**The reader** (`loom/read.ts`) has no AI service behind it. It is a set of rules with a dictionary of words, endings and typical mistakes. From a pasted message it never writes an order by itself: a person sees the draft first.

I tested it honestly once: on 20 messages that were written after the rules, it got 36 of 41 facts right at the first try. Then I repaired the mistakes, so these 20 are normal tests now and say nothing about new messages.

**The agent** (`loom/agent.ts`) is built on the reader and has no AI service either, so no answer costs anything and no message goes to an AI company. It is one function: the state of the chat and a new message go in, the answer, the next state and the reasons come out. It can only say what stands on the shelf, in the order or in the answers the shop taught it, and it only orders after a yes to a summary. I tested it once on 20 conversations it had never seen: 12 were right from start to end. Then the mistakes were repaired. Somebody who writes in an unusual way will still reach a person sometimes.

**Workflows** (`loom/flows.ts`, `server/flows.ts`) live in PostgreSQL. What happens in the shop is written down in the same transaction as the change itself, so nothing is lost when the server stops. Each step is saved, a waiting run goes on after a restart, and the same event never starts a workflow twice.

**The cutting engine** (`loom/nest.ts`) works with the real outline of each part, not with boxes. It places parts one after another as far left as they fit, then changes the order many times and keeps the shortest result. Parts may only be turned by 180°, because the threads have to run the same way. It is a heuristic: it finds a good layout, not surely the best one. In the tests it needs 17 to 25% less fabric than laying the parts in rows. The server checks every layout again before it is saved: all parts are there, none overlap, none leave the fabric.

**One way to change the stock.** The app only inserts rows into `moves` and `roll_moves`. Triggers add them up, and the database refuses a direct change of a stock or of an old row. The variants of an order are locked in a fixed order, so 50 people who want the last dress get exactly one.

| Folder | What is in it |
|---|---|
| `loom/` | Reader, agent, workflows, answers, patterns, cutting, size advice, colours, courier lists. Pure functions |
| `server/` | Database, WhatsApp, chats, workflows, stock, orders, fabric, money, files, accounts, API |
| `components/`, `app/` | The pages |
| `e2e/` | Tests in a real browser |

**Built with** TypeScript, Next.js 16, React 19, React Flow, Tailwind CSS 4, PostgreSQL 16, Vitest and Playwright.

## The database

```mermaid
erDiagram
  workspaces ||--o{ users : has
  workspaces ||--o{ messages : receives
  messages |o--o| orders : becomes
  customers ||--o{ orders : places
  orders ||--|{ order_items : contains
  products ||--|{ variants : "has colours and sizes"
  variants ||--o{ order_items : "is in"
  variants ||--o{ moves : "is the sum of"
  fabrics ||--o{ rolls : "lies on"
  rolls ||--o{ roll_moves : "is the sum of"
  rolls ||--o{ cuts : "is cut in"
  cuts ||--|{ cut_items : makes
  statements ||--o{ orders : pays
  orders ||--o{ events : remembers
  workspaces ||--o{ chats : has
  chats ||--o{ said : contains
  flows ||--o{ runs : starts
  runs ||--o{ steps : "writes down"
  chats |o--o{ runs : "is about"
```

The schema is in [`server/migrations`](server/migrations) and is applied at the start.

## Run it

With Docker:

```bash
docker compose up --build
```

Without Docker you need Node 22 and PostgreSQL:

```bash
cp .env.example .env
npm install
npm run dev
```

Then open <http://localhost:5090> and click **Open the demo shop**. The demo is a made-up shop with made-up people and 90 days behind it. It belongs to you alone and is deleted after a day.

| Variable | |
|---|---|
| `DATABASE_URL` | Needed. PostgreSQL |
| `SITE_URL` | The address of the site, for links in e-mails |
| `ENCRYPTION_KEY` | Needed only for WhatsApp, at least 16 characters. Locks the keys of Meta in the database |
| `ORDERFLOW_URL`, `INVOICEFLOW_URL`, `TRACEPULSE_URL` | Optional. The other programs for the live order in the demo |
| `SMTP_URL`, `MAIL_FROM` | Optional. Without them, the admin sees the links and passes them on |

## Connect WhatsApp

You need a Meta business account and an app with WhatsApp in it. LoomStock uses the official Cloud API directly.

1. Set `ENCRYPTION_KEY` on the server.
2. In LoomStock, open **Chats**, then **How it answers**. Enter the phone number ID, the token of a system user and the app secret.
3. Copy the callback URL and the verify token into the Meta app, and subscribe to `messages`.

Somebody who was silent for more than 24 hours can only be reached with a template that Meta approved. A workflow has a field for its name. What Meta charges for messages is between you and Meta. On a free server that sleeps, the first answer after a quiet time comes late.

Without an account, **Try it as a customer** opens a simulated phone with the same agent and the real shelf.

## Tests

```bash
npm run check && npm run lint
npm test          # needs TEST_DATABASE_URL or a local database "loomstock_test"
npm run build && npm start
npm run e2e       # while the app is running
```

The tests run against a real PostgreSQL. Among other things they check that

- 50 example messages in three languages are read as they should,
- no parts overlap on the fabric, and none are missing,
- 50 buyers of one dress give exactly one reserved order,
- a message becomes an order, waits, is cut and sewn, gets its dress, is sent and comes back, and all numbers still agree,
- the database refuses a direct change of the stock and of the history,
- whole conversations in three languages end in the right order, with a person, or with a reminder,
- a WhatsApp message with a wrong signature is refused, and the same message sent twice is answered once,
- every page passes axe and fits on a phone.

## The API

An admin makes a key in the settings. A program can then put messages into the inbox:

```bash
curl -H "Authorization: Bearer ls_..." -H "Content-Type: application/json" \
  -d '{"externalId": "msg-501", "channel": "WHATSAPP", "sender": "Arta", "text": "Dua fustanin Luna M"}' \
  http://localhost:5090/api/messages
```

The same `externalId` sent twice is still one message. With the same key, a program can write into a chat: `POST /api/chats/send` with `phone` and `text`.

**n8n and others.** The block “Tell another program” sends JSON to an HTTPS address, signed with HMAC-SHA256 in `X-LoomStock-Signature` and with a stable `X-LoomStock-Key` for each step. [`docs/n8n-example.json`](docs/n8n-example.json) is a workflow for n8n that answers when somebody waits for a person. I tried it with n8n 2.49.9 on the same computer: the event arrived, and the message came back into the chat. After the import, change the address of LoomStock in the last node and add a header credential with `Authorization` and `Bearer ls_...`.

All routes stand in [`server/api.ts`](server/api.ts), each with the role that is needed.

## Security

- Passwords with scrypt. Of sessions, links and API keys only a hash is stored.
- Every query is limited to the shop of the person, and the server checks the role on every route.
- Limits for logins and demos, a strict Content Security Policy, and requests from other websites are refused.
- The type of a photo is checked by its content, not by its name.
- The keys of Meta are encrypted with AES-256-GCM. Messages from Meta are only accepted with a valid signature.
- Workflows can’t reach addresses inside a private network, also not through a name that points there.
- Cells in exports that begin like a formula are made harmless.

## Put it online

`render.yaml` describes a free web service on [Render](https://render.com). Create it as a Blueprint and set `DATABASE_URL`, for example from [Neon](https://neon.tech). `ENCRYPTION_KEY` is made by Render. It is only deployed after the tests are green.

## What it can't do

- WhatsApp was tested against a small copy of Meta's interface, not with a real number. Instagram and Viber aren't connected: you paste messages and copy answers, or a program uses the API.
- The agent reads text only. Voice messages and pictures go to a person.
- The worker for chats and workflows runs inside the web server, so on a free server that sleeps, a reminder comes when it wakes up.
- The sewing patterns are simple shapes from body measures. They are good for planning metres, not for sewing without a pattern maker. There is no seam allowance setting and no pattern matching for stripes or checks.
- The Shopify file follows the columns that Shopify asks for, but it wasn't tested with a real store. The courier list was tested with example files.
- One currency (euro) and no tax. The invoice PDF only exists for the live order in the demo.
- The request limits live in memory, so they count per server.

## Licence

[MIT](LICENSE)
