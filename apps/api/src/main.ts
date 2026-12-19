import { loadConfig } from './config/config.js';
import { createPool } from './db/pool.js';
import { buildApp } from './http/app.js';

const config = loadConfig();
const db = createPool(config.databaseUrl);
const app = await buildApp({ db });

const shutdown = async (): Promise<void> => {
  await app.close();
  await db.end();
};
process.once('SIGTERM', () => void shutdown());
process.once('SIGINT', () => void shutdown());

await app.listen({ port: config.port, host: '127.0.0.1' });
