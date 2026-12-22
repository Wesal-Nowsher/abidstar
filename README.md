# Abid Star Technical Services website

Plain HTML, CSS and JavaScript with no build step. Quote requests are saved in a Neon Postgres database and managed at `/admin`.

| Path | What it is |
|---|---|
| `public/index.html` | All pages of the website (English text) |
| `public/content.js`, `public/content-ar.js` | The 37 services and FAQs, in English and Arabic |
| `public/i18n.js` | Arabic translations of the page text, loaded only when needed |
| `public/styles.css` | Styles. The navy, gold and silver colours are at the top, in `:root` |
| `public/admin.*` | The admin page: quote requests only |
| `api/`, `lib/` | Small server functions that talk to the database |

## Setup on Vercel

1. Import this repository (Framework preset: **Other**, no build command).
2. Open **Storage** and connect a **Neon** database. This adds `DATABASE_URL`.
3. In **Settings > Environment Variables**, add:
   - `ADMIN_PASSWORD`: a long password for `/admin`
   - `SESSION_SECRET`: at least 32 random characters, for example from `openssl rand -hex 32`
4. Redeploy. The database tables are created on first use.

## Change the phone numbers

The WhatsApp and main number is `971554576647` (shown as `+971 55 457 6647`) and the second number is `971523793459` (shown as `+971 52 379 3459`). Find and replace both forms in `public/index.html`, and `WA` at the top of `public/script.js`.

## Run locally

Needs Node 20+ and a Postgres database.

```bash
npm install
DATABASE_URL=postgres://user@localhost:5432/abidstar LOCAL_PG=1 ADMIN_PASSWORD=change-me SESSION_SECRET=$(openssl rand -hex 32) npm run dev
```

`LOCAL_PG=1` uses a normal Postgres connection instead of Neon's driver.
