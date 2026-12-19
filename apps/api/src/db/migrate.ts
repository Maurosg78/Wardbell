import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { Db } from './pool.js';

export const MIGRATIONS_DIR = fileURLToPath(new URL('../../migrations', import.meta.url));

const UP = /^(\d{4})_[a-z0-9_]+\.up\.sql$/;
const VERSION = /^\d{4}_[a-z0-9_]+$/;

// File names below are either the fixed migrations directory or names that
// passed UP/VERSION, so they cannot escape it (path traversal).
/* eslint-disable security/detect-non-literal-fs-filename */

/**
 * Minimal versioned migration runner. Each `NNNN_name.up.sql` has a matching
 * `NNNN_name.down.sql`. Migrations run in order, each in its own transaction,
 * under an advisory lock so two processes never migrate at once.
 */
export async function migrateUp(db: Db, dir = MIGRATIONS_DIR): Promise<string[]> {
  const files = (await readdir(dir)).filter((f) => UP.test(f)).sort();
  const client = await db.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock(7428001)');
    await client.query(
      `CREATE TABLE IF NOT EXISTS schema_migration (
         version text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    const done = new Set(
      (await client.query<{ version: string }>('SELECT version FROM schema_migration')).rows.map(
        (r) => r.version,
      ),
    );
    for (const file of files) {
      const version = file.replace('.up.sql', '');
      if (done.has(version)) continue;
      const sql = await readFile(path.join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migration (version) VALUES ($1)', [version]);
        await client.query('COMMIT');
        applied.push(version);
      } catch (err) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${version} failed`, { cause: err });
      }
    }
    return applied;
  } finally {
    await client.query('SELECT pg_advisory_unlock(7428001)');
    client.release();
  }
}

/** Reverts the most recent migration. Development and tests only. */
export async function migrateDownOne(db: Db, dir = MIGRATIONS_DIR): Promise<string | null> {
  const last = await db.query<{ version: string }>(
    'SELECT version FROM schema_migration ORDER BY version DESC LIMIT 1',
  );
  const version = last.rows[0]?.version;
  if (!version) return null;
  if (!VERSION.test(version)) throw new Error('Invalid migration version in schema_migration');
  const sql = await readFile(path.join(dir, `${version}.down.sql`), 'utf8');
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('DELETE FROM schema_migration WHERE version = $1', [version]);
    await client.query('COMMIT');
    return version;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
/* eslint-enable security/detect-non-literal-fs-filename */
