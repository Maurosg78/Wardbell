import { migrateUp } from '../src/db/migrate.js';
import { testDb } from './helpers.js';

/** Starts every run from an empty schema, then applies all migrations. */
export default async function setup(): Promise<void> {
  const db = testDb();
  try {
    await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrateUp(db);
  } finally {
    await db.end();
  }
}
