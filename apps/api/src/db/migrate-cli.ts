import { loadConfig } from '../config/config.js';
import { createPool } from './pool.js';
import { migrateDownOne, migrateUp } from './migrate.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
try {
  if (process.argv[2] === 'down') {
    const v = await migrateDownOne(db);
    console.log(v ? `Reverted ${v}` : 'Nothing to revert');
  } else {
    const applied = await migrateUp(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Up to date');
  }
} finally {
  await db.end();
}
