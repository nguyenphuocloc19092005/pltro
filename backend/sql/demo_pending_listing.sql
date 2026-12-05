-- Demo data: two boarding houses waiting for admin approval (for the /quan-tri/duyet-tin screenshot).
-- Run in phpMyAdmin > database quanlytro > SQL. Safe to run once; rooms reuse photos of existing rooms.

SET @landlord := (SELECT id FROM users WHERE email = 'chutro4@demo.pltro.vn');
SET @now := NOW();

-- 1) Complete listing: photos, price list, coordinates
INSERT INTO boarding_houses
  (landlord_id, name, description, address_line, province_name, ward_name, latitude, longitude,
   billing_day, payment_due_days, rules, listing_status, created_at, updated_at)
VALUES
  (@landlord, 'Nhà trọ Bình Thạnh Xanh',
   'Gần chợ Bà Chiểu, đi bộ 5 phút ra trạm xe buýt. Có thang máy, camera, khóa vân tay.',
   '25/7 Lê Quang Định', 'TP. Hồ Chí Minh', 'Phường Bình Thạnh', 10.8079500, 106.6957600,
   5, 5, 'Cổng đóng lúc 23:00.\nKhông nuôi chó mèo.\nĐóng tiền phòng trước ngày 10 hằng tháng.',
   'PENDING', @now, @now);
SET @h1 := LAST_INSERT_ID();

INSERT INTO service_fees (boarding_house_id, name, charge_type, utility_type, unit_price, unit, is_active, created_at, updated_at) VALUES
  (@h1, 'Tiền điện', 'METERED', 'ELECTRICITY', 3500, 'kWh', 1, @now, @now),
  (@h1, 'Tiền nước', 'PER_PERSON', NULL, 100000, 'người', 1, @now, @now),
  (@h1, 'Wifi', 'PER_ROOM', NULL, 100000, 'phòng', 1, @now, @now),
  (@h1, 'Rác', 'PER_ROOM', NULL, 20000, 'phòng', 1, @now, @now);

INSERT INTO rooms (boarding_house_id, code, floor, area_m2, base_price, default_deposit, max_occupants, amenities, image_urls, status, created_at, updated_at) VALUES
  (@h1, 'B101', 1, 20, 3200000, 3200000, 2, '["AIR_CONDITIONER","PRIVATE_WC","WINDOW"]',
   (SELECT image_urls FROM rooms r WHERE JSON_LENGTH(r.image_urls) > 0 ORDER BY r.id LIMIT 1), 'AVAILABLE', @now, @now),
  (@h1, 'B102', 1, 24, 3600000, 3600000, 3, '["AIR_CONDITIONER","PRIVATE_WC","LOFT"]',
   (SELECT image_urls FROM rooms r WHERE JSON_LENGTH(r.image_urls) > 0 ORDER BY r.id LIMIT 1 OFFSET 2), 'AVAILABLE', @now, @now),
  (@h1, 'B201', 2, 26, 4000000, 4000000, 3, '["AIR_CONDITIONER","PRIVATE_WC","BALCONY"]',
   (SELECT image_urls FROM rooms r WHERE JSON_LENGTH(r.image_urls) > 0 ORDER BY r.id LIMIT 1 OFFSET 4), 'AVAILABLE', @now, @now);

-- 2) Incomplete listing: no photos, no price list (shows failed checklist items)
INSERT INTO boarding_houses
  (landlord_id, name, description, address_line, province_name, ward_name, latitude, longitude,
   billing_day, payment_due_days, rules, listing_status, created_at, updated_at)
VALUES
  (@landlord, 'Phòng trọ Gò Vấp 88', 'Phòng mới xây, giờ giấc tự do.',
   '88 Phan Văn Trị', 'TP. Hồ Chí Minh', 'Phường Gò Vấp', 10.8268000, 106.6878000,
   5, 5, NULL, 'PENDING', @now, @now);
SET @h2 := LAST_INSERT_ID();

INSERT INTO rooms (boarding_house_id, code, floor, area_m2, base_price, default_deposit, max_occupants, amenities, image_urls, status, created_at, updated_at) VALUES
  (@h2, 'P01', 1, 18, 2500000, 2500000, 2, '["WINDOW"]', '[]', 'AVAILABLE', @now, @now);
