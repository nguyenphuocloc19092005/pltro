/**
 * Demo reviews: one review for each active demo contract, plus 2-3 past (EXPIRED) stays per demo house
 * with their own reviews, so every listing shows a realistic rating.
 *
 *   node scripts/seed-reviews.mjs           add reviews (refused if they already exist)
 *   node scripts/seed-reviews.mjs --reset   delete the seeded reviews and past stays, then add again
 *   node --env-file=.env.aiven scripts/seed-reviews.mjs   same on Aiven
 *
 * Needs sql/007_reviews_favorites_messages.sql and the demo data from seed-demo.mjs.
 */
import 'dotenv/config';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

const DOMAIN = '@demo.pltro.vn';
const PAST_CODE_PREFIX = 'HDCU-';
const RESET = process.argv.includes('--reset');

/** [rating, comment, landlord reply or null] */
const REVIEWS = [
  [5, 'Phòng sạch, thoáng, đúng như hình. Chủ trọ dễ thương, báo hỏng gì cũng sửa trong ngày.', 'Cảm ơn bạn đã tin tưởng ở lâu, chúc bạn học tốt!'],
  [5, 'Khu vực an ninh, có camera và khóa vân tay. Giờ giấc tự do nên đi làm ca tối rất tiện.', null],
  [4, 'Phòng ổn, giá hợp lý so với khu vực. Chỉ có điều buổi sáng hẻm hơi ồn vì gần chợ.', 'Cảm ơn góp ý, bên mình đã lắp thêm cửa cách âm cho các phòng mặt hẻm.'],
  [4, 'Điện nước tính đúng giá nhà nước, hóa đơn gửi qua email rõ ràng, thanh toán online tiện.', null],
  [5, 'Ở gần 1 năm, chưa gặp vấn đề gì. Máy lạnh được vệ sinh định kỳ, nước nóng mạnh.', null],
  [3, 'Phòng hơi nhỏ so với mô tả, chỗ để xe chật vào buổi tối. Bù lại chủ trọ hỗ trợ nhiệt tình.', 'Bãi xe đã được mở rộng thêm khu phía sau, mong bạn ghé lại.'],
  [4, 'Gác lửng cao, để đồ thoải mái. Wifi đôi lúc chập chờn vào giờ cao điểm.', 'Bên mình đã nâng gói mạng lên 300 Mbps từ tháng này.'],
  [5, 'Gần trường, đi bộ 5 phút. Chủ trọ cho trả cọc đầy đủ khi chuyển đi, rất uy tín.', null],
  [2, 'Phòng tắm bị ẩm mốc vào mùa mưa, báo nhiều lần mới được xử lý.', 'Xin lỗi bạn về sự chậm trễ. Phòng đã được chống thấm lại toàn bộ.'],
  [4, 'Nội quy rõ ràng, hàng xóm lịch sự. Giá điện hơi cao một chút nhưng chấp nhận được.', null],
  [5, 'Phòng mới, nội thất đầy đủ, xách vali vào ở luôn. Rất đáng tiền.', 'Cảm ơn bạn nhiều!'],
  [3, 'Mọi thứ tạm ổn, nhưng thời gian sửa máy giặt chung hơi lâu.', null],
];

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

function todayVN() {
  return new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
}

function addMonths(date, months) {
  const [y, m, d] = date.split('-').map(Number);
  const result = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(d, lastDay));
  return result.toISOString().slice(0, 10);
}

function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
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
  dateStrings: ['DATE'],
  ssl: ca !== undefined ? { ca, rejectUnauthorized: true } : undefined,
});

let reviewIndex = 0;
function nextReview() {
  const review = REVIEWS[reviewIndex % REVIEWS.length];
  reviewIndex += 1;
  return review;
}

async function insertReview(contract, createdAt) {
  const [rating, comment, reply] = nextReview();
  const repliedAt = reply !== null ? new Date(createdAt.getTime() + 2 * 86_400_000) : null;
  await db.query(
    `INSERT INTO room_reviews
       (contract_id, boarding_house_id, room_id, tenant_id, rating, comment, landlord_reply, replied_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [contract.id, contract.houseId, contract.roomId, contract.tenantId, rating, comment, reply, repliedAt, createdAt, createdAt],
  );
}

try {
  const [houses] = await db.query(
    `SELECT h.id, h.name FROM boarding_houses h JOIN users u ON u.id = h.landlord_id
      WHERE u.email LIKE ? AND h.deleted_at IS NULL ORDER BY h.id`,
    [`%${DOMAIN}`],
  );
  if (houses.length === 0) {
    console.error('Chưa có dữ liệu demo. Chạy node scripts/seed-demo.mjs trước.');
    process.exit(1);
  }
  const houseIds = houses.map((house) => house.id);

  const [[{ existing }]] = await db.query('SELECT COUNT(*) AS existing FROM room_reviews WHERE boarding_house_id IN (?)', [houseIds]);
  if (Number(existing) > 0) {
    if (!RESET) {
      console.error('Đánh giá demo đã có. Chạy lại với --reset để xóa và tạo mới.');
      process.exit(1);
    }
    await db.query('DELETE FROM room_reviews WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM contracts WHERE boarding_house_id IN (?) AND code LIKE ?', [houseIds, `${PAST_CODE_PREFIX}%`]);
    console.log('Đã xóa đánh giá demo cũ.');
  }

  const [tenants] = await db.query(`SELECT id, full_name AS fullName FROM users WHERE email LIKE ? AND role = 'TENANT' ORDER BY id`, [
    `%${DOMAIN}`,
  ]);
  const today = todayVN();
  let count = 0;

  // 1) Active demo contracts that started at least 7 days ago.
  const [active] = await db.query(
    `SELECT id, boarding_house_id AS houseId, room_id AS roomId, tenant_id AS tenantId, start_date AS startDate
       FROM contracts WHERE boarding_house_id IN (?) AND status = 'ACTIVE' AND start_date <= ?`,
    [houseIds, addDays(today, -7)],
  );
  for (const contract of active) {
    const createdAt = new Date(Date.parse(`${addDays(contract.startDate, 20 + randomInt(0, 20))}T05:00:00Z`));
    await insertReview(contract, createdAt > new Date() ? new Date() : createdAt);
    count += 1;
  }

  // 2) Past stays: 2-3 expired contracts per house, each with a review.
  for (const [houseIndex, house] of houses.entries()) {
    const [rooms] = await db.query('SELECT id, code, base_price AS price FROM rooms WHERE boarding_house_id = ? AND deleted_at IS NULL ORDER BY id', [
      house.id,
    ]);
    if (rooms.length === 0) continue;
    const stays = 2 + (houseIndex % 2);
    for (let stay = 0; stay < stays; stay += 1) {
      const room = rooms[(stay * 2 + houseIndex) % rooms.length];
      const tenant = tenants[(houseIndex * 3 + stay) % tenants.length];
      const startDate = addMonths(today.slice(0, 8) + '01', -(14 + stay * 7 + houseIndex));
      const endDate = addDays(addMonths(startDate, 6), -1);
      const price = Number(room.price);
      const code = `${PAST_CODE_PREFIX}${startDate.replace(/-/g, '').slice(2)}-${room.code}-${randomInt(1000, 9999)}`;
      const occupants = [{ fullName: tenant.fullName, phone: null, citizenIdEncrypted: null, residenceRegistered: true }];
      const [result] = await db.query(
        `INSERT INTO contracts
           (code, room_id, boarding_house_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount,
            deposit_status, deposit_refunded, occupant_count, occupants, service_snapshot,
            init_electric_index, init_water_index, status, signed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REFUNDED', ?, 1, ?, '[]', ?, ?, 'EXPIRED', ?, ?, ?)`,
        [
          code,
          room.id,
          house.id,
          tenant.id,
          startDate,
          endDate,
          price,
          price,
          price,
          JSON.stringify(occupants),
          500 + randomInt(0, 400),
          50 + randomInt(0, 40),
          new Date(`${startDate}T03:00:00Z`),
          new Date(`${startDate}T03:00:00Z`),
          new Date(`${endDate}T03:00:00Z`),
        ],
      );
      const createdAt = new Date(Date.parse(`${addDays(endDate, -10 - randomInt(0, 30))}T05:00:00Z`));
      await insertReview({ id: result.insertId, houseId: house.id, roomId: room.id, tenantId: tenant.id }, createdAt);
      count += 1;
    }
  }

  console.log(`Đã thêm ${count} đánh giá cho ${houses.length} dãy trọ demo.`);
} catch (error) {
  console.error('LỖI:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.end();
}
