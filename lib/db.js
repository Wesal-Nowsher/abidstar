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
