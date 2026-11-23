// Load .env before AppDataSource is instantiated (needed by both NestJS and the TypeORM CLI).
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { DataSource, DataSourceOptions } from 'typeorm';
import { ENTITIES } from './entities';

function requireEnv(key: string): string {
  const value = process.env[key];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

/**
 * Shared options for TypeOrmModule.forRootAsync(...) and the TypeORM CLI (migrations).
 * Aiven MySQL requires SSL: pass the project CA certificate via DB_CA_CERT.
 */
/** CA certificate from DB_CA_CERT (Render env var, multi-line or with \n) or DB_CA_FILE (local path). */
function loadCaCert(): string | undefined {
  const inline = process.env.DB_CA_CERT;
  if (inline !== undefined && inline.trim() !== '') {
    return inline.replace(/\\n/g, '\n');
  }
  const file = process.env.DB_CA_FILE;
  if (file !== undefined && file.trim() !== '') {
    return readFileSync(file, 'utf8');
  }
  return undefined;
}

export function buildDataSourceOptions(): DataSourceOptions {
  const caCert = loadCaCert();

  return {
    type: 'mysql',
    host: requireEnv('DB_HOST'),
    port: Number(requireEnv('DB_PORT')),
    username: requireEnv('DB_USERNAME'),
    /** XAMPP's default root account has an empty password. */
    password: process.env.DB_PASSWORD ?? '',
    database: requireEnv('DB_NAME'),
    charset: 'utf8mb4_unicode_ci',
    /** Store and read DATETIME in UTC; convert to Asia/Ho_Chi_Minh in the presentation layer. */
    timezone: 'Z',
    /** Return DATE as 'YYYY-MM-DD' strings to avoid timezone shifting of calendar dates. */
    dateStrings: ['DATE'],
    supportBigNumbers: true,
    bigNumberStrings: true,
    entities: [...ENTITIES],
    migrations: [__dirname + '/migrations/*.{ts,js}'],
    migrationsTableName: 'typeorm_migrations',
    synchronize: false,
    // Set DB_LOG_QUERIES=true in .env to print every SQL query while debugging.
    logging: process.env.DB_LOG_QUERIES === 'true' ? ['error', 'warn', 'query'] : ['error', 'warn'],
    ssl: caCert !== undefined ? { ca: caCert, rejectUnauthorized: true } : undefined,
    extra: {
      connectionLimit: Number(process.env.DB_POOL_SIZE ?? '10'),
    },
  };
}

/** Used by the TypeORM CLI: `typeorm-ts-node-commonjs migration:generate -d src/database/data-source.ts` */
export const AppDataSource = new DataSource(buildDataSourceOptions());
