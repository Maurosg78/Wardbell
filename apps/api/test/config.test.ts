import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/config.js';

const key = Buffer.alloc(32, 7).toString('base64');
const valid = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  LOCAL_MASTER_KEY: key,
  AUDIT_PSEUDONYM_KEY: key,
};

describe('loadConfig', () => {
  it('parses a valid environment with defaults', () => {
    const c = loadConfig(valid);
    expect(c.port).toBe(3000);
    expect(c.localMasterKey).toHaveLength(32);
    expect(Object.isFrozen(c)).toBe(true);
  });

  it('rejects keys that are not 32 bytes and never echoes the value', () => {
    const secret = Buffer.alloc(16, 1).toString('base64');
    expect(() => loadConfig({ ...valid, LOCAL_MASTER_KEY: secret })).toThrow(
      /LOCAL_MASTER_KEY: must be 32 bytes/,
    );
    try {
      loadConfig({ ...valid, LOCAL_MASTER_KEY: secret });
    } catch (e) {
      expect(String(e)).not.toContain(secret);
    }
  });

  it('rejects a non-postgres database url', () => {
    expect(() => loadConfig({ ...valid, DATABASE_URL: 'mysql://x' })).toThrow(/DATABASE_URL/);
  });

  it('refuses to run in production (invented data only)', () => {
    expect(() => loadConfig({ ...valid, NODE_ENV: 'production' })).toThrow(/invented data only/);
  });
});
