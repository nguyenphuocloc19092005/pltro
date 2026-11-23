-- Spreads the posting dates of the demo houses (seed-demo.mjs) so only recent ones show "Mới đăng".
-- phpMyAdmin -> quanlytro -> SQL -> paste and run. Only touches houses of @demo.pltro.vn landlords.
UPDATE boarding_houses h
JOIN users u ON u.id = h.landlord_id AND u.email LIKE '%@demo.pltro.vn'
SET h.created_at = UTC_TIMESTAMP(3) - INTERVAL (CASE h.name
      WHEN 'Nhà trọ Khánh Hội' THEN 210
      WHEN 'Phòng trọ Bến Vân Đồn' THEN 370
      WHEN 'Nhà trọ An Phú Đông' THEN 95
      WHEN 'Căn hộ mini Thạnh Mỹ Tây' THEN 160
      WHEN 'Nhà trọ Hạnh Thông' THEN 240
      WHEN 'Ký túc xá mini Linh Xuân' THEN 34
      WHEN 'Phòng trọ Tân Định' THEN 4
      WHEN 'Nhà trọ Đức Nhuận' THEN 18
      ELSE 30 END) DAY;

-- Separate statement: multi-table UPDATE does not guarantee left-to-right assignment.
UPDATE boarding_houses h
JOIN users u ON u.id = h.landlord_id AND u.email LIKE '%@demo.pltro.vn'
SET h.approved_at = h.created_at;

-- Rooms take the posting date of their house ("Đăng ... trước" on the search page uses rooms.created_at).
UPDATE rooms r
JOIN boarding_houses h ON h.id = r.boarding_house_id
JOIN users u ON u.id = h.landlord_id AND u.email LIKE '%@demo.pltro.vn'
SET r.created_at = h.created_at;
