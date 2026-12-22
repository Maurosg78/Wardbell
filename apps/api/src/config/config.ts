import { z } from 'zod';

/**
 * Runtime configuration, read once from environment variables (12-factor).
 * Invalid configuration stops the process at start-up rather than failing later.
 */
const base64Key = z
  .string()
  .min(1, 'is required')
  .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes encoded as base64');

const ConfigSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  LOCAL_MASTER_KEY: base64Key,
  AUDIT_PSEUDONYM_KEY: base64Key,
});

export type Config = Readonly<{
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  databaseUrl: string;
  localMasterKey: Buffer;
  auditPseudonymKey: Buffer;
}>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    // Only variable names and reasons are reported, never values.
    const problems = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration: ${problems.join('; ')}`);
  }
  const c = parsed.data;
  if (c.NODE_ENV === 'production') {
    // The local key service is for invented data only (DEVELOPMENT_PLAN §2).
    throw new Error('Production is not allowed: this prototype handles invented data only.');
  }
  return Object.freeze({
    nodeEnv: c.NODE_ENV,
    port: c.PORT,
    databaseUrl: c.DATABASE_URL,
    localMasterKey: Buffer.from(c.LOCAL_MASTER_KEY, 'base64'),
    auditPseudonymKey: Buffer.from(c.AUDIT_PSEUDONYM_KEY, 'base64'),
  });
}
