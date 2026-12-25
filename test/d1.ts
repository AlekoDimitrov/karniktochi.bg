import { readFileSync, readdirSync } from 'node:fs';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { afterAll } from 'vitest';

const migrations = () => readdirSync('migrations').sort();

/** The statements of a SQL file (no semicolons or `--` inside string literals). */
const statements = (path: string) =>
  readFileSync(path, 'utf8').replace(/--.*$/gm, '').split(';').map((s: string) => s.trim()).filter(Boolean);

/** Runs a SQL file in one batch, so all of it applies or none. */
export async function runSqlFile(db: D1Database, path: string) {
  await db.batch(statements(path).map((stmt) => db.prepare(stmt)));
}

/** Applies the migration files in order, from the one after `after` (or the first) up to and including `upTo`. */
export async function migrate(db: D1Database, { after, upTo }: { after?: string; upTo?: string } = {}) {
  const files = migrations();
  const from = after ? files.indexOf(after) + 1 : 0;
  const to = upTo ? files.indexOf(upTo) + 1 : files.length;
  // One batch for all of them: a round trip per file adds up over hundreds of fresh databases.
  await db.batch(files.slice(from, to).flatMap((file) => statements(`migrations/${file}`)).map((stmt) => db.prepare(stmt)));
}

/** Test setup: sets a variant's stock row, creating it if missing (the old admin stock form's upsert). */
export async function setStock(db: D1Database, variantId: string, quantity: number) {
  await db
    .prepare('INSERT INTO stock (variant_id, quantity) VALUES (?, ?) ON CONFLICT (variant_id) DO UPDATE SET quantity = excluded.quantity')
    .bind(variantId, quantity)
    .run();
}

// Starting Miniflare is the slow part of a test, so each test file starts one with many empty databases and
// buckets, and every freshDb() call takes the next unused pair: tests never share data. Stopped after the file.
const PER_INSTANCE = 40;
const instances: { mf: Miniflare; used: number }[] = [];
afterAll(async () => {
  await Promise.all(instances.splice(0).map((i) => i.mf.dispose()));
});

/**
 * A fresh in-memory D1 database with all migrations applied, or only those up to and including `upTo`, and an
 * empty in-memory R2 bucket (the MEDIA binding). Never handed out twice.
 */
export async function freshDb(upTo?: string) {
  let instance = instances.at(-1);
  if (!instance || instance.used >= PER_INSTANCE) {
    const n = Array.from({ length: PER_INSTANCE }, (_, i) => i);
    const mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: 'export default {}',
        d1Databases: n.map((i) => `DB${i}`),
        r2Buckets: n.map((i) => `MEDIA${i}`),
      }),
    );
    instance = { mf, used: 0 };
    instances.push(instance);
  }
  const i = instance.used++;
  const db = (await instance.mf.getD1Database(`DB${i}`)) as unknown as D1Database;
  const bucket = (await instance.mf.getR2Bucket(`MEDIA${i}`)) as unknown as R2Bucket;
  await migrate(db, { upTo });
  return { db, bucket, dispose: async () => {} };
}
