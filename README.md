# Abid Star Building Maintenance & Technical Services website

Plain HTML, CSS and JavaScript with no build step. Quote requests are saved in a Neon Postgres database and managed at `/admin`.

| Path | What it is |
|---|---|
| `public/index.html` | All pages of the website (English text) |
| `public/content.js`, `public/content-ar.js` | The 37 services and FAQs, in English and Arabic |
| `public/i18n.js` | Arabic translations of the page text, loaded only when needed |
| `public/styles.css` | Styles. The navy, gold and silver colours are at the top, in `:root` |
| `public/assets/img/logo*.png`, `icon.png` | Logo with transparent background: `logo` (light backgrounds), `logo-light` (navy backgrounds), `logo-full` (full size, for other uses) |
| `public/admin.*` | The admin: requests, customers, quotations, invoices, settings |
| `public/paper.js`, `public/doc.css` | The quotation / invoice design and money rules, shared by the admin and the customer's page |
| `public/download.js` | The "Preparing PDF..." loader on download buttons |
| `lib/pdf.js`, `lib/pdf-assets/` | The same design drawn as a PDF. Change its colours together with `doc.css`. Keep `pdfkit` at 0.20.x: 0.21 crashes on Vercel |
| `api/`, `lib/` | Small server functions that talk to the database |

## Setup on Vercel

1. Import this repository (Framework preset: **Other**, no build command).
2. Open **Storage** and connect a **Neon** database. This adds `DATABASE_URL`.
3. In **Settings > Environment Variables**, add:
   - `ADMIN_PASSWORD`: a long password for `/admin`
   - `SESSION_SECRET`: at least 32 random characters, for example from `openssl rand -hex 32`
4. Redeploy. The database tables are created on first use.

## Admin

- Everyone who sends a quote request becomes a customer, matched by phone number.
- Requests can only be read and deleted. One is marked handled when a quotation or invoice is created from it.
- Create a quotation or invoice from a request or customer, then type directly on the page. A quotation converts to an invoice in one click.
- Each document has a private link (`/d/...`) where the customer can view it and download the PDF. Deleting the document stops the link.
- **Send by WhatsApp** and **Send by email** open your own app with the message and links filled in.
- Set the company email, TRN, bank account and standard notes in **Settings**. Bank details are copied into each new document, where they can be changed or left out with the Include bank details box.

## Change the phone number

The phone and WhatsApp number is `971553178355` (shown as `+971 55 317 8355`). Find and replace both forms in `public/index.html`, and `WA` at the top of `public/script.js`. For quotations and invoices, change it in the admin under **Settings**.

## Run locally

Needs Node 20+ and a Postgres database.

```bash
npm install
DATABASE_URL=postgres://user@localhost:5432/abidstar LOCAL_PG=1 ADMIN_PASSWORD=change-me SESSION_SECRET=$(openssl rand -hex 32) npm run dev
```

`LOCAL_PG=1` uses a normal Postgres connection instead of Neon's driver.
