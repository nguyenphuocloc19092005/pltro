/**
 * Demo data: 4 landlords, 8 tenants, 8 boarding houses in Ho Chi Minh City with 41 rooms (3 photos each),
 * active contracts, viewing appointments and a few incidents.
 *
 *   node scripts/seed-demo.mjs                       (local XAMPP, backend/.env)
 *   node --env-file=.env.aiven scripts/seed-demo.mjs (Aiven)
 *
 * Every demo account uses the password Pltro@123. Accounts end with @demo.pltro.vn.
 * Running it twice is refused; pass --reset to delete the previous demo data first.
 */
import 'dotenv/config';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import mysql from 'mysql2/promise';
import { photosForRoom } from './room-photos.mjs';

const PASSWORD = 'Pltro@123';
const DOMAIN = '@demo.pltro.vn';
const PROVINCE = 'TP. Hồ Chí Minh';
const RESET = process.argv.includes('--reset');

// ---------------------------------------------------------------- data

const LANDLORDS = [
  { key: 'chutro1', fullName: 'Trần Văn Hùng', phone: '+84901111001', bankAccount: '0901111001' },
  { key: 'chutro2', fullName: 'Nguyễn Thị Lan', phone: '+84902222002', bankAccount: '0902222002' },
  { key: 'chutro3', fullName: 'Lê Minh Tuấn', phone: '+84903333003', bankAccount: '0903333003' },
  { key: 'chutro4', fullName: 'Phạm Thu Hà', phone: '+84904444004', bankAccount: '0904444004' },
];

const TENANTS = [
  { key: 'nguoithue1', fullName: 'Võ Thanh Tâm', phone: '+84911000001' },
  { key: 'nguoithue2', fullName: 'Đặng Ngọc Anh', phone: '+84911000002' },
  { key: 'nguoithue3', fullName: 'Huỳnh Gia Bảo', phone: '+84911000003' },
  { key: 'nguoithue4', fullName: 'Bùi Mai Phương', phone: '+84911000004' },
  { key: 'nguoithue5', fullName: 'Lý Quốc Khánh', phone: '+84911000005' },
  { key: 'nguoithue6', fullName: 'Trương Hoài Thương', phone: '+84911000006' },
  { key: 'nguoithue7', fullName: 'Phan Đức Long', phone: '+84911000007' },
  { key: 'nguoithue8', fullName: 'Châu Kim Ngân', phone: '+84911000008' },
];

/**
 * prices in VND; `rooms` = [code, floor, area, price, maxOccupants, amenities].
 * postedDaysAgo spreads listing dates so only a couple of houses show the "Mới đăng" badge.
 */
const HOUSES = [
  {
    landlord: 'chutro1',
    name: 'Nhà trọ Khánh Hội',
    postedDaysAgo: 210,
    address: '300A Nguyễn Tất Thành',
    ward: 'Phường Xóm Chiếu',
    lat: 10.7598,
    lng: 106.7108,
    description:
      'Cách Đại học Nguyễn Tất Thành 3 phút đi bộ. Khu an ninh, có camera và khóa vân tay cổng chính. Gần chợ Xóm Chiếu, nhiều quán ăn sinh viên.',
    rules: 'Giờ giấc tự do, khóa vân tay.\nKhông nuôi thú cưng.\nGiữ yên lặng sau 22h.',
    rooms: [
      ['P101', 1, 18, 2800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WINDOW', 'FREE_HOURS', 'PARKING']],
      ['P102', 1, 20, 3000000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FREE_HOURS', 'PARKING']],
      ['P201', 2, 22, 3300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'BALCONY', 'FREE_HOURS', 'PARKING']],
      ['P202', 2, 22, 3300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'WINDOW', 'FREE_HOURS', 'PARKING']],
      ['P301', 3, 25, 3800000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'KITCHEN', 'FREE_HOURS', 'PARKING']],
      ['P302', 3, 25, 3800000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'KITCHEN', 'FREE_HOURS', 'PARKING']],
    ],
  },
  {
    landlord: 'chutro1',
    name: 'Phòng trọ Bến Vân Đồn',
    postedDaysAgo: 370,
    address: '128 Bến Vân Đồn',
    ward: 'Phường Khánh Hội',
    lat: 10.7629,
    lng: 106.6989,
    description: 'Nhìn ra kênh Bến Nghé, qua cầu là Quận 1. Phòng mới xây năm 2024, có thang máy.',
    rules: 'Đóng tiền trước ngày 5 hằng tháng.\nKhách ở lại qua đêm báo chủ nhà.',
    rooms: [
      ['A1', 1, 24, 4200000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['A2', 1, 24, 4200000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['B1', 2, 30, 5200000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'BALCONY', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['B2', 2, 30, 5500000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'BALCONY', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['C1', 3, 35, 6500000, 4, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'BALCONY', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS']],
    ],
  },
  {
    landlord: 'chutro2',
    name: 'Nhà trọ An Phú Đông',
    postedDaysAgo: 95,
    address: '45/12 Hà Huy Giáp',
    ward: 'Phường An Phú Đông',
    lat: 10.8583,
    lng: 106.7006,
    description: 'Gần cơ sở An Phú Đông của ĐH Nguyễn Tất Thành. Giá mềm cho sinh viên, có chỗ để xe rộng.',
    rules: 'Không hút thuốc trong phòng.\nĐể xe đúng chỗ, tắt điện khi ra ngoài.',
    rooms: [
      ['101', 1, 16, 1800000, 2, ['PRIVATE_WC', 'WINDOW', 'PARKING', 'FREE_HOURS']],
      ['102', 1, 16, 1800000, 2, ['PRIVATE_WC', 'WINDOW', 'PARKING', 'FREE_HOURS']],
      ['103', 1, 18, 2000000, 2, ['PRIVATE_WC', 'LOFT', 'PARKING', 'FREE_HOURS']],
      ['201', 2, 18, 2300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'LOFT', 'PARKING', 'FREE_HOURS']],
      ['202', 2, 18, 2300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'LOFT', 'PARKING', 'FREE_HOURS']],
      ['203', 2, 20, 2500000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'LOFT', 'WINDOW', 'PARKING', 'FREE_HOURS']],
    ],
  },
  {
    landlord: 'chutro2',
    name: 'Căn hộ mini Thạnh Mỹ Tây',
    postedDaysAgo: 160,
    address: '210 Điện Biên Phủ',
    ward: 'Phường Thạnh Mỹ Tây',
    lat: 10.8018,
    lng: 106.7152,
    description: 'Căn hộ dịch vụ đầy đủ nội thất, gần Landmark 81 và Hàng Xanh. Dọn phòng hằng tuần.',
    rules: 'Hợp đồng tối thiểu 6 tháng.\nKhông nấu ăn có mùi nặng ở hành lang.',
    rooms: [
      ['S01', 1, 28, 5800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['S02', 2, 28, 5800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'WASHING_MACHINE', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['S03', 3, 32, 6200000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'WASHING_MACHINE', 'BALCONY', 'BED', 'WARDROBE', 'FREE_HOURS']],
      ['S04', 4, 32, 6500000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'WASHING_MACHINE', 'BALCONY', 'BED', 'WARDROBE', 'FREE_HOURS']],
    ],
  },
  {
    landlord: 'chutro3',
    name: 'Nhà trọ Hạnh Thông',
    postedDaysAgo: 240,
    address: '88 Nguyễn Văn Nghi',
    ward: 'Phường Hạnh Thông',
    lat: 10.8226,
    lng: 106.6871,
    description: 'Ngay chợ Gò Vấp, gần ĐH Công nghiệp. Phòng sạch, có máy giặt chung tầng trệt.',
    rules: 'Cổng đóng lúc 23h30, có chìa khóa riêng.\nMáy giặt chung dùng từ 6h đến 22h.',
    rooms: [
      ['G1', 1, 18, 2500000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WINDOW', 'PARKING']],
      ['G2', 1, 18, 2500000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WINDOW', 'PARKING']],
      ['T1', 2, 20, 2800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'PARKING']],
      ['T2', 2, 20, 2800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'PARKING']],
      ['T3', 3, 22, 3100000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'BALCONY', 'PARKING']],
      ['T4', 3, 22, 3100000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'BALCONY', 'PARKING']],
    ],
  },
  {
    landlord: 'chutro3',
    name: 'Ký túc xá mini Linh Xuân',
    postedDaysAgo: 34,
    address: '15 Đường số 9, khu phố 3',
    ward: 'Phường Linh Xuân',
    lat: 10.8742,
    lng: 106.7701,
    description: 'Gần Làng Đại học Thủ Đức. Phòng ở ghép giá rẻ, có khu bếp chung và sân phơi.',
    rules: 'Phòng ghép tối đa 4 người.\nGiữ vệ sinh khu bếp chung.',
    rooms: [
      ['KX01', 1, 24, 2400000, 4, ['PRIVATE_WC', 'WINDOW', 'PARKING', 'FREE_HOURS', 'BED']],
      ['KX02', 1, 24, 2400000, 4, ['PRIVATE_WC', 'WINDOW', 'PARKING', 'FREE_HOURS', 'BED']],
      ['KX03', 2, 24, 2600000, 4, ['AIR_CONDITIONER', 'PRIVATE_WC', 'PARKING', 'FREE_HOURS', 'BED']],
      ['KX04', 2, 24, 2600000, 4, ['AIR_CONDITIONER', 'PRIVATE_WC', 'PARKING', 'FREE_HOURS', 'BED']],
      ['KX05', 3, 20, 2200000, 3, ['PRIVATE_WC', 'WINDOW', 'PARKING', 'FREE_HOURS', 'BED']],
    ],
  },
  {
    landlord: 'chutro4',
    name: 'Phòng trọ Tân Định',
    postedDaysAgo: 4,
    address: '62 Trần Quang Khải',
    ward: 'Phường Tân Định',
    lat: 10.7915,
    lng: 106.6908,
    description: 'Trung tâm thành phố, gần chợ Tân Định và nhà thờ màu hồng. Phù hợp người đi làm.',
    rules: 'Không tổ chức tiệc tại phòng.\nĐăng ký tạm trú trong 3 ngày đầu.',
    rooms: [
      ['TD1', 1, 20, 4000000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'WINDOW', 'FREE_HOURS']],
      ['TD2', 2, 22, 4300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'BALCONY', 'FREE_HOURS']],
      ['TD3', 3, 22, 4300000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'BALCONY', 'FREE_HOURS']],
      ['TD4', 4, 26, 4800000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'FRIDGE', 'KITCHEN', 'FREE_HOURS']],
    ],
  },
  {
    landlord: 'chutro4',
    name: 'Nhà trọ Đức Nhuận',
    postedDaysAgo: 18,
    address: '33 Huỳnh Văn Bánh',
    ward: 'Phường Đức Nhuận',
    lat: 10.7973,
    lng: 106.6772,
    description: 'Hẻm xe hơi yên tĩnh ở Phú Nhuận, 10 phút tới sân bay Tân Sơn Nhất.',
    rules: 'Đi nhẹ nói khẽ sau 22h.\nKhông để xe trong hẻm qua đêm.',
    rooms: [
      ['N1', 1, 18, 3200000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'PARKING', 'FREE_HOURS']],
      ['N2', 1, 18, 3200000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'PARKING', 'FREE_HOURS']],
      ['N3', 2, 21, 3500000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'PARKING', 'FREE_HOURS']],
      ['N4', 2, 21, 3500000, 2, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'PARKING', 'FREE_HOURS']],
      ['N5', 3, 25, 3900000, 3, ['AIR_CONDITIONER', 'PRIVATE_WC', 'WATER_HEATER', 'LOFT', 'BALCONY', 'PARKING', 'FREE_HOURS']],
    ],
  },
];

/** [tenantKey, houseName, roomCode, monthsAgoStarted, termMonths, occupantCount] */
const CONTRACTS = [
  ['nguoithue1', 'Nhà trọ Khánh Hội', 'P101', 5, 12, 1],
  ['nguoithue2', 'Nhà trọ Khánh Hội', 'P201', 3, 12, 2],
  ['nguoithue3', 'Phòng trọ Bến Vân Đồn', 'A1', 11, 12, 1],
  ['nguoithue4', 'Nhà trọ An Phú Đông', '101', 2, 6, 2],
  ['nguoithue5', 'Căn hộ mini Thạnh Mỹ Tây', 'S01', 4, 12, 1],
  ['nguoithue6', 'Nhà trọ Hạnh Thông', 'T1', 7, 12, 2],
];

/** Tenants without a contract who booked viewings: [tenantKey, houseName, roomCode, daysFromNow, hour, status, note] */
const APPOINTMENTS = [
  ['nguoithue7', 'Nhà trọ Khánh Hội', 'P302', 1, '09:00', 'PENDING', 'Mình đi 2 người, có xe máy.'],
  ['nguoithue8', 'Nhà trọ Khánh Hội', 'P102', 1, '17:30', 'CONFIRMED', null],
  ['nguoithue7', 'Phòng trọ Bến Vân Đồn', 'B1', 2, '10:00', 'PENDING', 'Cho mình hỏi có cho nuôi mèo không?'],
  ['nguoithue8', 'Căn hộ mini Thạnh Mỹ Tây', 'S03', 3, '19:00', 'CONFIRMED', null],
  ['nguoithue7', 'Nhà trọ An Phú Đông', '203', -2, '15:00', 'COMPLETED', null],
  ['nguoithue8', 'Phòng trọ Tân Định', 'TD2', -1, '08:30', 'NO_SHOW', null],
];

/** [tenantKey (must have a contract), title, description, priority, status] */
const INCIDENTS = [
  ['nguoithue1', 'Máy lạnh chảy nước', 'Máy lạnh nhỏ nước xuống giường từ tối qua, đã tắt máy.', 'HIGH', 'OPEN'],
  ['nguoithue2', 'Bóng đèn nhà tắm bị cháy', 'Đèn nhà tắm không sáng, mình đã thử thay công tắc nhưng không được.', 'LOW', 'IN_PROGRESS'],
  ['nguoithue6', 'Rò nước dưới bồn rửa', 'Ống nước dưới bồn rửa bị rỉ, nước chảy ra sàn bếp.', 'URGENT', 'OPEN'],
];

// ---------------------------------------------------------------- helpers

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

/** Today in Vietnam as 'YYYY-MM-DD'. */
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

const email = (key) => `${key}${DOMAIN}`;

// ---------------------------------------------------------------- main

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

async function resetDemo() {
  const [rows] = await db.query('SELECT id FROM users WHERE email LIKE ?', [`%${DOMAIN}`]);
  const userIds = rows.map((row) => row.id);
  if (userIds.length === 0) return;
  const [houseRows] = await db.query('SELECT id FROM boarding_houses WHERE landlord_id IN (?)', [userIds]);
  const houseIds = houseRows.map((row) => row.id);
  // Children first: the schema uses ON DELETE RESTRICT for business data.
  if (houseIds.length > 0) {
    await db.query('DELETE FROM payments WHERE invoice_id IN (SELECT id FROM invoices WHERE boarding_house_id IN (?))', [houseIds]);
    await db.query('DELETE FROM invoice_items WHERE invoice_id IN (SELECT id FROM invoices WHERE boarding_house_id IN (?))', [houseIds]);
    await db.query('DELETE FROM invoices WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM utility_readings WHERE room_id IN (SELECT id FROM rooms WHERE boarding_house_id IN (?))', [houseIds]);
    await db.query('DELETE FROM incidents WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM appointments WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM contracts WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM reservations WHERE room_id IN (SELECT id FROM rooms WHERE boarding_house_id IN (?))', [houseIds]);
    await db.query('DELETE FROM rooms WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM service_fees WHERE boarding_house_id IN (?)', [houseIds]);
    await db.query('DELETE FROM boarding_houses WHERE id IN (?)', [houseIds]);
  }
  await db.query('DELETE FROM notifications WHERE user_id IN (?)', [userIds]);
  await db.query('DELETE FROM appointments WHERE tenant_id IN (?)', [userIds]);
  await db.query('DELETE FROM users WHERE id IN (?)', [userIds]);
  console.log(`Đã xóa dữ liệu demo cũ (${userIds.length} tài khoản).`);
}

try {
  const [[existing]] = await db.query('SELECT COUNT(*) AS total FROM users WHERE email LIKE ?', [`%${DOMAIN}`]);
  if (existing.total > 0) {
    if (!RESET) {
      console.error('Dữ liệu demo đã có. Chạy lại với --reset để xóa và tạo mới.');
      process.exit(1);
    }
    await resetDemo();
  }

  await db.beginTransaction();
  const now = new Date();
  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const userIds = new Map();

  for (const landlord of LANDLORDS) {
    const [result] = await db.query(
      `INSERT INTO users (email, password_hash, full_name, phone, role, is_active, email_verified_at, landlord_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'LANDLORD', 1, ?, ?, ?, ?)`,
      [email(landlord.key), passwordHash, landlord.fullName, landlord.phone, now, now, now, now],
    );
    userIds.set(landlord.key, result.insertId);
  }
  for (const tenant of TENANTS) {
    const [result] = await db.query(
      `INSERT INTO users (email, password_hash, full_name, phone, role, is_active, email_verified_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'TENANT', 1, ?, ?, ?)`,
      [email(tenant.key), passwordHash, tenant.fullName, tenant.phone, now, now, now],
    );
    userIds.set(tenant.key, result.insertId);
  }

  const houses = new Map(); // name -> { id, landlordId, fees, rooms: Map(code -> { id, price }) }
  let roomCount = 0;
  for (const house of HOUSES) {
    const landlord = LANDLORDS.find((item) => item.key === house.landlord);
    const landlordId = userIds.get(house.landlord);
    const postedAt = new Date(now.getTime() - house.postedDaysAgo * 86_400_000);
    const [result] = await db.query(
      `INSERT INTO boarding_houses
         (landlord_id, name, description, address_line, province_name, ward_name, latitude, longitude,
          billing_day, payment_due_days, rules, payout_bank_bin, payout_account_no, payout_account_name,
          listing_status, approved_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 5, 5, ?, '970422', ?, ?, 'APPROVED', ?, ?, ?)`,
      [
        landlordId,
        house.name,
        house.description,
        house.address,
        PROVINCE,
        house.ward,
        house.lat,
        house.lng,
        house.rules,
        landlord.bankAccount,
        landlord.fullName.toUpperCase(),
        postedAt,
        postedAt,
        now,
      ],
    );
    const houseId = result.insertId;

    const feeRows = [
      ['Tiền điện', 'METERED', 'ELECTRICITY', 3500, 'kWh'],
      ['Tiền nước', 'PER_PERSON', null, 100000, 'người'],
      ['Wifi', 'PER_ROOM', null, 100000, 'phòng'],
      ['Rác', 'PER_ROOM', null, 20000, 'phòng'],
    ];
    const fees = [];
    for (const [name, chargeType, utilityType, unitPrice, unit] of feeRows) {
      const [feeResult] = await db.query(
        `INSERT INTO service_fees (boarding_house_id, name, charge_type, utility_type, unit_price, unit, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [houseId, name, chargeType, utilityType, unitPrice, unit, postedAt, now],
      );
      fees.push({ serviceFeeId: feeResult.insertId, name, chargeType, utilityType, unitPrice, unit });
    }

    const rooms = new Map();
    for (const [code, floor, area, price, maxOccupants, amenities] of house.rooms) {
      const photos = photosForRoom(roomCount, amenities, maxOccupants);
      const [roomResult] = await db.query(
        `INSERT INTO rooms (boarding_house_id, code, floor, area_m2, base_price, default_deposit, max_occupants, amenities, image_urls, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'AVAILABLE', ?, ?)`,
        [houseId, code, floor, area, price, price, maxOccupants, JSON.stringify(amenities), JSON.stringify(photos), postedAt, now],
      );
      rooms.set(code, { id: roomResult.insertId, price });
      roomCount += 1;
    }
    houses.set(house.name, { id: houseId, landlordId, fees, rooms });
  }

  const today = todayVN();
  const contractIds = new Map(); // tenantKey -> { id, houseId, roomId }
  for (const [tenantKey, houseName, roomCode, monthsAgo, term, occupantCount] of CONTRACTS) {
    const house = houses.get(houseName);
    const room = house.rooms.get(roomCode);
    const tenant = TENANTS.find((item) => item.key === tenantKey);
    const startDate = addMonths(today.slice(0, 8) + '01', -monthsAgo);
    const endDate = addDays(addMonths(startDate, term), -1);
    const occupants = [{ fullName: tenant.fullName, phone: tenant.phone.replace('+84', '0'), residenceRegistered: true }];
    if (occupantCount > 1) {
      occupants.push({ fullName: 'Người ở cùng', phone: null, residenceRegistered: false });
    }
    const snapshot = house.fees.map((fee) => ({
      ...fee,
      quantity: fee.chargeType === 'PER_PERSON' ? occupantCount : 1,
    }));
    const code = `HD${startDate.replace(/-/g, '').slice(2)}-${roomCode}-${randomInt(1000, 9999)}`;
    const [result] = await db.query(
      `INSERT INTO contracts
         (code, room_id, boarding_house_id, tenant_id, start_date, end_date, monthly_rent, deposit_amount,
          deposit_status, deposit_refunded, occupant_count, occupants, service_snapshot,
          init_electric_index, init_water_index, status, signed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'HELD', 0, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      [
        code,
        room.id,
        house.id,
        userIds.get(tenantKey),
        startDate,
        endDate,
        room.price,
        room.price,
        occupantCount,
        JSON.stringify(occupants),
        JSON.stringify(snapshot),
        1000 + randomInt(0, 500),
        100 + randomInt(0, 50),
        new Date(`${startDate}T03:00:00Z`),
        now,
        now,
      ],
    );
    await db.query(`UPDATE rooms SET status = 'OCCUPIED' WHERE id = ?`, [room.id]);
    contractIds.set(tenantKey, { id: result.insertId, houseId: house.id, roomId: room.id });
  }

  for (const [tenantKey, houseName, roomCode, daysFromNow, time, status, note] of APPOINTMENTS) {
    const house = houses.get(houseName);
    const room = house.rooms.get(roomCode);
    const scheduledAt = new Date(`${addDays(today, daysFromNow)}T${time}:00+07:00`);
    await db.query(
      `INSERT INTO appointments
         (room_id, boarding_house_id, tenant_id, scheduled_at, duration_minutes, status, source, tenant_note, landlord_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, 30, ?, 'WEB', ?, ?, ?, ?)`,
      [room.id, house.id, userIds.get(tenantKey), scheduledAt, status, note, status === 'CONFIRMED' ? 'Tới cổng gọi mình ra mở nhé.' : null, now, now],
    );
  }

  for (const [tenantKey, title, description, priority, status] of INCIDENTS) {
    const contract = contractIds.get(tenantKey);
    await db.query(
      `INSERT INTO incidents
         (room_id, boarding_house_id, contract_id, reporter_id, title, description, image_urls, priority, status, landlord_response, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, ?)`,
      [
        contract.roomId,
        contract.houseId,
        contract.id,
        userIds.get(tenantKey),
        title,
        description,
        priority,
        status,
        status === 'IN_PROGRESS' ? 'Chiều mai thợ điện qua thay, bạn có ở phòng không?' : null,
        new Date(now.getTime() - randomInt(2, 48) * 3600_000),
        now,
      ],
    );
  }

  await db.commit();
  console.log(`Đã tạo: ${LANDLORDS.length} chủ trọ, ${TENANTS.length} người thuê, ${HOUSES.length} dãy trọ, ${roomCount} phòng,`);
  console.log(`        ${CONTRACTS.length} hợp đồng, ${APPOINTMENTS.length} lịch xem phòng, ${INCIDENTS.length} sự cố.`);
  console.log(`\nĐăng nhập (mật khẩu chung: ${PASSWORD})`);
  for (const landlord of LANDLORDS) console.log(`  Chủ trọ    ${email(landlord.key).padEnd(28)} ${landlord.fullName}`);
  for (const tenant of TENANTS) console.log(`  Người thuê ${email(tenant.key).padEnd(28)} ${tenant.fullName}`);
} catch (error) {
  await db.rollback().catch(() => undefined);
  console.error('LỖI:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await db.end();
}
