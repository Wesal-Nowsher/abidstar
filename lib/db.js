// Database access through Neon's serverless driver.
// For local testing against a normal Postgres, set LOCAL_PG=1 (uses the `pg` package).
let run;
function client() {
  if (run) return run;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error('DATABASE_URL is not set (connect the Neon database in Vercel)');
  if (process.env.LOCAL_PG) {
    const { Pool } = require('pg');
    const pool = new Pool({ connectionString: url });
    run = async (text, params = []) => (await pool.query(text, params)).rows;
  } else {
    const { neon } = require('@neondatabase/serverless');
    const sql = neon(url);
    run = (text, params = []) => sql.query(text, params);
  }
  return run;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS quotes (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    phone       TEXT NOT NULL,
    service     TEXT NOT NULL,
    area        TEXT NOT NULL,
    property    TEXT NOT NULL DEFAULT '',
    date        TEXT NOT NULL DEFAULT '',
    details     TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'new',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `ALTER TABLE quotes ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT ''`,
  // phone_key is the number in international form, so one person is one customer
  `CREATE TABLE IF NOT EXISTS customers (
    id          SERIAL PRIMARY KEY,
    name        TEXT NOT NULL,
    phone       TEXT NOT NULL DEFAULT '',
    phone_key   TEXT NOT NULL DEFAULT '',
    email       TEXT NOT NULL DEFAULT '',
    address     TEXT NOT NULL DEFAULT '',
    trn         TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS customers_phone ON customers (phone_key) WHERE phone_key <> ''`,
  // Runs once: links requests received before there were customers.
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'quotes' AND column_name = 'customer_id') THEN
      ALTER TABLE quotes ADD COLUMN customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL, ADD COLUMN phone_key TEXT NOT NULL DEFAULT '';
      UPDATE quotes SET phone_key = regexp_replace(regexp_replace(regexp_replace(regexp_replace(phone, '\\D', '', 'g'), '^00', ''), '^0(?=\\d{8,9}$)', '971'), '^(5\\d{8})$', '971\\1');
      INSERT INTO customers (name, phone, phone_key, created_at) SELECT DISTINCT ON (phone_key) name, phone, phone_key, created_at FROM quotes WHERE phone_key <> '' ORDER BY phone_key, id ON CONFLICT DO NOTHING;
      UPDATE quotes q SET customer_id = c.id FROM customers c WHERE c.phone_key = q.phone_key;
      ALTER TABLE quotes DROP COLUMN phone_key;
    END IF;
  END $$`,
  // Quotations and invoices. customer is a copy, so later edits to a customer never change an issued document.
  `CREATE TABLE IF NOT EXISTS docs (
    id              SERIAL PRIMARY KEY,
    kind            TEXT NOT NULL,
    number          TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'draft',
    token           TEXT NOT NULL UNIQUE,
    customer_id     INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    quotation_id    INTEGER UNIQUE REFERENCES docs(id) ON DELETE SET NULL,
    customer        JSONB NOT NULL,
    issue_date      TEXT NOT NULL,
    due_date        TEXT NOT NULL DEFAULT '',
    lines           JSONB NOT NULL,
    vat_enabled     BOOLEAN NOT NULL,
    vat_rate        NUMERIC NOT NULL,
    discount_type   TEXT NOT NULL,
    discount_value  NUMERIC NOT NULL,
    total           NUMERIC NOT NULL,
    paid            NUMERIC NOT NULL DEFAULT 0,
    notes           TEXT NOT NULL DEFAULT '',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (kind, number)
  )`,
  // Bank details are a copy too: { show, name, account, iban, swift, branch }
  `ALTER TABLE docs ADD COLUMN IF NOT EXISTS bank JSONB NOT NULL DEFAULT '{}'`,
  `CREATE TABLE IF NOT EXISTS counters (kind TEXT PRIMARY KEY, n INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK (id = 1), value JSONB NOT NULL)`,
  // recent form submissions and failed logins, to limit abuse
  `CREATE TABLE IF NOT EXISTS rate_hits (kind TEXT NOT NULL, ip TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT now())`
];
const createTables = async () => { for (const s of SCHEMA) await client()(s); };

let ready;
async function query(text, params) {
  // Two first requests at once can clash while creating the tables, so try twice.
  ready = ready || createTables().catch(createTables).catch(e => { ready = null; throw e; });
  await ready;
  return client()(text, params);
}

module.exports = { query };
