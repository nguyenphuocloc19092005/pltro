-- Address names after the 2025 administrative reform; codes become optional.
ALTER TABLE `boarding_houses`
  MODIFY `province_code` VARCHAR(10) NULL,
  MODIFY `ward_code` VARCHAR(10) NULL,
  ADD COLUMN `province_name` VARCHAR(100) NOT NULL DEFAULT '' AFTER `ward_code`,
  ADD COLUMN `ward_name` VARCHAR(100) NOT NULL DEFAULT '' AFTER `province_name`,
  DROP INDEX `idx_boarding_houses_search`,
  ADD INDEX `idx_boarding_houses_search` (`listing_status`, `province_name`, `ward_name`);
