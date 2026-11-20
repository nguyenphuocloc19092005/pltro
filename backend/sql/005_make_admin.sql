-- Promote an existing account to ADMIN (register it normally first, then run this in phpMyAdmin).
-- Replace the email below with your own.
UPDATE `users` SET `role` = 'ADMIN' WHERE `email` = 'admin@pltro.vn';
