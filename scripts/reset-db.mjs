// Empties one REMOTE D1 database and applies every migration from scratch (DECISIONS 2026-10-29: at launch the
// production database is reset, not migrated). Orders, products, stock and photo rows are all deleted.
//
//   node scripts/reset-db.mjs staging [--delete-texts]
//   node scripts/reset-db.mjs production     only by the user, at launch (docs/LAUNCH.md)
//
// Production is refused unless a person types the confirmation in a terminal, and a full backup is saved first,
// outside the repo. Photo files in R2 are not touched.
import { execFileSync } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';

export const TARGETS = {
  staging: { database: 'karniktochi-staging', flags: ['--env', 'staging'] },
  production: { database: 'karniktochi', flags: [] },
};

/** Tables a reset must drop: everything except SQLite's and Cloudflare's own. */
export const TABLES_SQL = "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY name";
/** Which table refers to which. */
export const REFERENCES_SQL = "SELECT m.name AS child, f.\"table\" AS parent FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f WHERE m.type = 'table' AND m.name NOT LIKE '\\_cf\\_%' ESCAPE '\\'";

/** DROP statements, tables that refer to others first (D1 enforces foreign keys while dropping). */
export function dropStatements(tables, references) {
  const left = new Set(tables);
  const out = [];
  while (left.size) {
    const free = [...left].filter((t) => !references.some((r) => r.parent === t && r.child !== t && left.has(r.child)));
    if (!free.length) throw new Error(`Tables refer to each other in a circle: ${[...left].join(', ')}`);
    for (const t of free) {
      if (!/^\w+$/.test(t)) throw new Error(`Unexpected table name: ${t}`);
      out.push(`DROP TABLE "${t}"`);
      left.delete(t);
    }
  }
  return out;
}

async function main() {
  const name = process.argv[2];
  const deleteTexts = process.argv[3] === '--delete-texts';
  if (process.argv.length !== (deleteTexts ? 4 : 3) || !Object.hasOwn(TARGETS, name)) {
    console.error('Usage: node scripts/reset-db.mjs staging|production [--delete-texts]');
    process.exit(2);
  }
  if (name === 'production' && !(process.stdin.isTTY && process.stdout.isTTY)) {
    console.error('Resetting production needs a person at a terminal. Nothing was changed.');
    process.exit(2);
  }
  const { database, flags } = TARGETS[name];
  const wrangler = (args, stdio) => execFileSync('npx', ['wrangler', ...args, ...flags], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 });
  const query = (sql) => JSON.parse(wrangler(['d1', 'execute', database, '--remote', '--json', '--command', sql], ['ignore', 'pipe', 'inherit']))[0].results;

  const tables = query(TABLES_SQL).map((t) => t.name);
  console.log(`Database ${database} (${name}):`);
  for (const t of tables) console.log(`  ${t}: ${query(`SELECT COUNT(*) AS n FROM "${t}"`)[0].n} rows`);

  // Texts typed in /admin/texts/ are the owner's work, not test data.
  if (!deleteTexts && tables.includes('texts') && query('SELECT COUNT(*) AS n FROM texts')[0].n > 0) {
    console.error('Stopped, nothing was changed: the database has site texts edited in /admin/texts/. Add --delete-texts only if they may be lost.');
    process.exit(1);
  }
  if (tables.length) {
    if (name === 'production') {
      const dir = join(homedir(), 'karniktochi-backups');
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      const file = join(dir, `${database}-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`);
      wrangler(['d1', 'export', database, '--remote', '--output', file], 'inherit');
      if (!statSync(file).size) throw new Error('The backup is empty. Nothing was changed.');
      console.log(`Backup: ${file}`);
      const phrase = 'delete all production data';
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      const answer = await rl.question(`Everything listed above will be deleted, orders included. Type "${phrase}" to go on: `);
      rl.close();
      if (answer.trim() !== phrase) {
        console.log('Stopped. Nothing was changed.');
        process.exit(1);
      }
    }
    query(dropStatements(tables, query(REFERENCES_SQL)).join('; '));
  }
  const left = query(TABLES_SQL);
  if (left.length) throw new Error(`Still there: ${left.map((t) => t.name).join(', ')}`);
  wrangler(['d1', 'migrations', 'apply', database, '--remote'], ['ignore', 'inherit', 'inherit']);
  for (const t of query(TABLES_SQL)) console.log(`  ${t.name}: ${query(`SELECT COUNT(*) AS n FROM "${t.name}"`)[0].n} rows`);
  console.log(`Done: ${database} is as new. It holds the 6 demo products from migration 0002.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
