# LoomStock

**They write in the chat. You sew.** LoomStock is for textile shops that sell on Instagram, WhatsApp and Viber. It turns a customer message into an order, answers with what is on the shelf, and says what to cut from which roll of fabric.

![The start page: a message in Albanian is read, and the answer is written](docs/start.webp)

The field on the start page is the real reader, running in your browser. Below it you can lay dresses on fabric with the real cutting engine.

## What it does

- **Reads messages** in Albanian, English and German, also without ë and ç, with spelling mistakes and dialect. It finds clothes, colour, size, quantity, body measures, name, phone, city and street, and underlines what it understood.
- **Writes the answer** in the same language: price, what is sold out, which other colour is there, what is still missing.
- **Size advice.** Chest and waist become a size. When a dress often came back because it was too small, people between two sizes are told to take the larger one.
- **Stock by colour and size** that explains itself. Each number is the sum of a history: sewn, promised, sent, came back, counted.
- **A cutting table.** Sizes that customers wait for are laid on the fabric, and the shortest layout is searched in the browser. It picks the roll that leaves the best rest, because clothes from one roll have the same colour. When they are sewn, the oldest waiting orders get them.
- **Cash on delivery.** Upload the list of the courier as CSV or Excel. You see which parcels were paid, where money is missing and what is still open.
- **Product photos and texts.** The colours of a photo are named in the browser. Fabric, sizes, care and price become a text for a post, or a CSV for Shopify.
- Reports, customers with earlier refusals, a list for the courier, parcel slips, roles, invitations, exports and an API for messages.

| | |
|---|---|
| ![Inbox](public/inbox.webp) | ![Cutting](public/cutting.webp) |
| ![A product](public/product.webp) | ![All clothes](docs/clothes.webp) |
| ![Reports](docs/reports.webp) | ![Courier](docs/courier.webp) |

## How it works

```mermaid
flowchart LR
  M[Message] --> R[Reader] --> D[Order draft] --> P{You check it}
  P -->|all on the shelf| O[Reserved]
  P -->|something is missing| W[Waits]
  W --> C[Cutting plan] --> S[Sewn] --> O
  O --> K[Packed] --> V[Courier] --> Z[Money or return]
  Z -->|too small, too large| F[Size advice]
```

**The reader** (`loom/read.ts`) has no AI service behind it. It is a set of rules with a dictionary of words, endings and typical mistakes. It never writes an order by itself: a person sees the draft first.

I tested it honestly once: on 20 messages that were written after the rules, it got 36 of 41 facts right at the first try. Then I repaired the mistakes, so these 20 are normal tests now and say nothing about new messages.

**The cutting engine** (`loom/nest.ts`) works with the real outline of each part, not with boxes. It places parts one after another as far left as they fit, then changes the order many times and keeps the shortest result. Parts may only be turned by 180°, because the threads have to run the same way. It is a heuristic: it finds a good layout, not surely the best one. In the tests it needs 17 to 25% less fabric than laying the parts in rows. The server checks every layout again before it is saved: all parts are there, none overlap, none leave the fabric.

**One way to change the stock.** The app only inserts rows into `moves` and `roll_moves`. Triggers add them up, and the database refuses a direct change of a stock or of an old row. The variants of an order are locked in a fixed order, so 50 people who want the last dress get exactly one.

| Folder | What is in it |
|---|---|
| `loom/` | Reader, answers, patterns, cutting, size advice, colours, courier lists. Pure functions |
| `server/` | Database, stock, orders, fabric, money, files, accounts, API |
| `components/`, `app/` | The pages |
| `e2e/` | Tests in a real browser |

**Built with** TypeScript, Next.js 16, React 19, Tailwind CSS 4, PostgreSQL 16, Vitest and Playwright.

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
| `SMTP_URL`, `MAIL_FROM` | Optional. Without them, the admin sees the links and passes them on |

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
- every page passes axe and fits on a phone.

## The API

An admin makes a key in the settings. A program can then put messages into the inbox:

```bash
curl -H "Authorization: Bearer ls_..." -H "Content-Type: application/json" \
  -d '{"externalId": "msg-501", "channel": "WHATSAPP", "sender": "Arta", "text": "Dua fustanin Luna M"}' \
  http://localhost:5090/api/messages
```

The same `externalId` sent twice is still one message. All routes stand in [`server/api.ts`](server/api.ts), each with the role that is needed.

## Security

- Passwords with scrypt. Of sessions, links and API keys only a hash is stored.
- Every query is limited to the shop of the person, and the server checks the role on every route.
- Limits for logins and demos, a strict Content Security Policy, and requests from other websites are refused.
- The type of a photo is checked by its content, not by its name.
- Cells in exports that begin like a formula are made harmless.

## Put it online

`render.yaml` describes a free web service on [Render](https://render.com). Create it as a Blueprint and set `DATABASE_URL`, for example from [Neon](https://neon.tech). It is only deployed after the tests are green.

## What it can't do

- It isn't connected to Instagram, WhatsApp or Viber. You paste messages and copy answers, or a program uses the API.
- The sewing patterns are simple shapes from body measures. They are good for planning metres, not for sewing without a pattern maker. There is no seam allowance setting and no pattern matching for stripes or checks.
- The Shopify file follows the columns that Shopify asks for, but it wasn't tested with a real store. The courier list was tested with example files.
- One currency (euro), no invoices and no tax.
- The request limits live in memory, so they count per server.

## Licence

[MIT](LICENSE)
