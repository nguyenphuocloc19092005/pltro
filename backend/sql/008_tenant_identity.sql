-- Tenant CCCD: encrypted number, blind index (one account per CCCD) and private photo keys.
-- phpMyAdmin: chọn database quanlytro -> tab SQL -> dán file này -> Thực hiện (chỉ chạy 1 lần).
-- Aiven: node --env-file=.env.aiven scripts/run-sql.mjs sql/008_tenant_identity.sql

-- citizen_id_encrypted may already exist from the original schema: add it only when missing.
SET @has_citizen_id := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'citizen_id_encrypted'
);
SET @add_citizen_id := IF(@has_citizen_id = 0,
  'ALTER TABLE `users` ADD COLUMN `citizen_id_encrypted` VARCHAR(255) NULL',
  'SELECT 1');
PREPARE add_citizen_id FROM @add_citizen_id;
EXECUTE add_citizen_id;
DEALLOCATE PREPARE add_citizen_id;

ALTER TABLE `users`
  ADD COLUMN `citizen_id_hash` CHAR(64) NULL AFTER `citizen_id_encrypted`,
  ADD COLUMN `citizen_id_front_key` VARCHAR(500) NULL AFTER `citizen_id_hash`,
  ADD COLUMN `citizen_id_back_key` VARCHAR(500) NULL AFTER `citizen_id_front_key`,
  ADD COLUMN `citizen_id_updated_at` DATETIME NULL AFTER `citizen_id_back_key`,
  ADD UNIQUE KEY `uq_users_citizen_id_hash` (`citizen_id_hash`);
