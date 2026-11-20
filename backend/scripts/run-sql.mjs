/**
 * Runs .sql files against the database configured in backend/.env (works with Aiven SSL).
 * XAMPP's MariaDB client cannot log in to MySQL 8 (caching_sha2_password), so use this instead.
 *
 *   node scripts/run-sql.mjs schema.sql sql/002_refresh_tokens.sql sql/003_chatbot.sql sql/004_boarding_house_names.sql
 *
 * "CREATE DATABASE" and "USE" statements are skipped: the target is always DB_NAME (Aiven: defaultdb).
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

function required(key) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    console.error(`Thiếu biến ${key} trong backend/.env`);
    process.exit(1);
  }
  return value;
}

function caCert() {
  if (process.env.DB_CA_CERT) return process.env.DB_CA_CERT.replace(/\\n/g, '\n');
  if (process.env.DB_CA_FILE) return readFileSync(process.env.DB_CA_FILE, 'utf8');
  return undefined;
}

/** Removes CREATE DATABASE / USE lines so dumps made for "quanlytro" load into any database. */
function prepare(sql) {
  return sql
    .split(/\r?\n/)
    .filter((line) => !/^\s*(CREATE\s+DATABASE|USE\s+`?\w+`?\s*;)/i.test(line))
    .join('\n');
}

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Cách dùng: node scripts/run-sql.mjs <file1.sql> [file2.sql ...]');
  process.exit(1);
}

const ca = caCert();
const connection = await mysql.createConnection({
  host: required('DB_HOST'),
  port: Number(required('DB_PORT')),
  user: required('DB_USERNAME'),
  password: process.env.DB_PASSWORD ?? '',
  database: required('DB_NAME'),
  multipleStatements: true,
  charset: 'utf8mb4',
  ssl: ca !== undefined ? { ca, rejectUnauthorized: true } : undefined,
});

try {
  for (const file of files) {
    process.stdout.write(`-> ${file} ... `);
    await connection.query(prepare(readFileSync(file, 'utf8')));
    console.log('xong');
  }
  const [tables] = await connection.query('SHOW TABLES');
  console.log(`Database ${process.env.DB_NAME} hiện có ${tables.length} bảng.`);
} catch (error) {
  console.log('LỖI');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await connection.end();
}
