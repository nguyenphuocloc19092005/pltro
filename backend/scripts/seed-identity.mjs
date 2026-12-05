/**
 * Demo CCCD for the demo tenants (nguoithue1..8@demo.pltro.vn): a fake 12-digit number, encrypted
 * exactly like IdentityService does, plus the sample photos in scripts/assets.
 * Only tenants without a CCCD are filled; real accounts are never touched.
 *
 *   node scripts/seed-identity.mjs
 *   node --env-file=.env.aiven scripts/seed-identity.mjs     (Aiven; uploads to Cloudinary if STORAGE_DRIVER=cloudinary)
 *
 * Needs sql/008_tenant_identity.sql. Use the same DATA_ENCRYPTION_KEY as the backend, or the backend cannot read the numbers.
 */
import 'dotenv/config';
import { createCipheriv, createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';

const DOMAIN = '@demo.pltro.vn';
const ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'assets');

function required(key) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    console.error(`Thiếu biến ${key} trong .env`);
    process.exit(1);
  }
  return value;
}

function caCert() {
  if (process.env.DB_CA_CERT) return process.env.DB_CA_CERT.replace(/\\n/g, '\n');
  if (process.env.DB_CA_FILE) return readFileSync(process.env.DB_CA_FILE, 'utf8');
  return undefined;
}

// ----- Same key derivation and format as src/common/utils/field-cipher.util.ts -----
const dataKey = process.env.DATA_ENCRYPTION_KEY;
const secret = dataKey !== undefined && dataKey.length >= 32 ? dataKey : `dev:${required('JWT_ACCESS_SECRET')}`;
const encryptionKey = createHash('sha256').update(`enc:${secret}`).digest();
const indexKey = createHash('sha256').update(`idx:${secret}`).digest();

function encrypt(plain) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey, iv, { authTagLength: 16 });
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

function blindIndex(plain) {
  return createHmac('sha256', indexKey).update(plain).digest('hex');
}

// ----- Same storage behaviour as src/modules/storage/storage.service.ts -----
async function saveFile(key, data) {
  if (process.env.STORAGE_DRIVER === 'cloudinary') {
    const folder = process.env.CLOUDINARY_FOLDER ?? 'pltro';
    const dot = key.lastIndexOf('.');
    const publicId = `${folder}/${key.slice(0, dot)}-${randomUUID()}${key.slice(dot)}`;
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHash('sha1')
      .update(`public_id=${publicId}&timestamp=${timestamp}${required('CLOUDINARY_API_SECRET')}`)
      .digest('hex');
    const form = new FormData();
    form.set('file', `data:application/octet-stream;base64,${data.toString('base64')}`);
    form.set('public_id', publicId);
    form.set('timestamp', timestamp);
    form.set('api_key', required('CLOUDINARY_API_KEY'));
    form.set('signature', signature);
    const response = await fetch(`https://api.cloudinary.com/v1_1/${required('CLOUDINARY_CLOUD_NAME')}/raw/upload`, {
      method: 'POST',
      body: form,
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || typeof body?.secure_url !== 'string') {
      throw new Error(`Cloudinary upload failed (HTTP ${response.status})`);
    }
    return `cld:${body.secure_url}`;
  }
  const root = resolve(process.env.STORAGE_ROOT ?? join(process.cwd(), 'storage'));
  const fullPath = resolve(root, key);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, data);
  return key;
}

/** Fake but well-formed: province 079 (TP.HCM), gender/century digit, birth year, 6 random digits. */
function fakeCitizenId(index) {
  const year = String(2000 + (index % 6)).slice(2);
  const genderCentury = index % 2 === 0 ? '2' : '3';
  return `079${genderCentury}${year}${String(100000 + ((index * 7919) % 900000)).padStart(6, '0')}`;
}

const ca = caCert();
const db = await mysql.createConnection({
  host: required('DB_HOST'),
  port: Number(required('DB_PORT')),
  user: required('DB_USERNAME'),
  password: process.env.DB_PASSWORD ?? '',
  database: required('DB_NAME'),
  charset: 'utf8mb4',
  timezone: 'Z',
  ssl: ca !== undefined ? { ca, rejectUnauthorized: true } : undefined,
});

try {
  const [tenants] = await db.query(
    `SELECT id, email FROM users
      WHERE email LIKE ? AND role = 'TENANT' AND (citizen_id_encrypted IS NULL OR citizen_id_front_key IS NULL OR citizen_id_back_key IS NULL)
      ORDER BY id`,
    [`%${DOMAIN}`],
  );
  if (tenants.length === 0) {
    console.log('Các người thuê demo đều đã có CCCD (hoặc chưa chạy seed-demo.mjs).');
    process.exit(0);
  }

  const front = await readFile(join(ASSETS, 'cccd-demo-front.png'));
  const back = await readFile(join(ASSETS, 'cccd-demo-back.png'));

  for (const [index, tenant] of tenants.entries()) {
    const citizenId = fakeCitizenId(tenant.id + index);
    const frontKey = await saveFile(`identity/${tenant.id}/front-${randomUUID()}.png`, front);
    const backKey = await saveFile(`identity/${tenant.id}/back-${randomUUID()}.png`, back);
    await db.query(
      `UPDATE users
          SET citizen_id_encrypted = ?, citizen_id_hash = ?, citizen_id_front_key = ?, citizen_id_back_key = ?, citizen_id_updated_at = NOW()
        WHERE id = ?`,
      [encrypt(citizenId), blindIndex(citizenId), frontKey, backKey, tenant.id],
    );
    console.log(`  ${tenant.email}: ${citizenId}`);
  }
  console.log(`Đã thêm CCCD mẫu cho ${tenants.length} người thuê demo.`);
} catch (error) {
  console.error('LỖI:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.end();
}
