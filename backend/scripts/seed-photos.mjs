/**
 * Adds 3 interior photos to rooms that have none.
 *
 *   node scripts/seed-photos.mjs          rooms of the demo houses only (@demo.pltro.vn landlords)
 *   node scripts/seed-photos.mjs --all    every room without photos, including your own houses
 *   node --env-file=.env.aiven scripts/seed-photos.mjs   same on Aiven
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { photosForRoom } from './room-photos.mjs';

const ALL = process.argv.includes('--all');

function required(key) {
  const value = process.env[key];
  if (value === undefined || value === '') {
    console.error(`Thiếu biến ${key} trong .env`);
    process.exit(1);
  }
  return value;
}

const ca = process.env.DB_CA_CERT
  ? process.env.DB_CA_CERT.replace(/\\n/g, '\n')
  : process.env.DB_CA_FILE
    ? readFileSync(process.env.DB_CA_FILE, 'utf8')
    : undefined;

const db = await mysql.createConnection({
  host: required('DB_HOST'),
  port: Number(required('DB_PORT')),
  user: required('DB_USERNAME'),
  password: process.env.DB_PASSWORD ?? '',
  database: required('DB_NAME'),
  charset: 'utf8mb4',
  ssl: ca !== undefined ? { ca, rejectUnauthorized: true } : undefined,
});

try {
  const [rooms] = await db.query(
    `SELECT r.id, r.code, r.amenities, r.max_occupants, h.name AS house_name
       FROM rooms r
       JOIN boarding_houses h ON h.id = r.boarding_house_id
       JOIN users u ON u.id = h.landlord_id
      WHERE r.deleted_at IS NULL
        AND JSON_LENGTH(r.image_urls) = 0
        ${ALL ? '' : 'AND u.email LIKE ?'}
      ORDER BY r.id`,
    ALL ? [] : ['%@demo.pltro.vn'],
  );

  let index = 0;
  for (const room of rooms) {
    // mysql2 returns JSON columns parsed on MySQL, as text on MariaDB (XAMPP).
    const amenities = typeof room.amenities === 'string' ? JSON.parse(room.amenities) : room.amenities;
    const photos = photosForRoom(index, amenities ?? [], room.max_occupants);
    await db.query('UPDATE rooms SET image_urls = ? WHERE id = ?', [JSON.stringify(photos), room.id]);
    index += 1;
  }
  console.log(`Đã thêm ảnh cho ${rooms.length} phòng${ALL ? '' : ' của các dãy trọ demo'}.`);
  if (rooms.length === 0) {
    console.log('Không còn phòng nào thiếu ảnh. Dùng --all để thêm cho cả các phòng bạn tự tạo.');
  }
} catch (error) {
  console.error('LỖI:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.end();
}
