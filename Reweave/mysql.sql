-- MySQL 8.0. Run in Workbench with a database administrator account.
-- Set up a separate application account with access to this database.
CREATE DATABASE IF NOT EXISTS reweave CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- Examples only. Choose your own password and uncomment the two lines.
-- CREATE USER 'reweave_app'@'localhost' IDENTIFIED BY 'CHANGE_THIS_PASSWORD';
-- GRANT SELECT,INSERT,UPDATE,DELETE,CREATE,REFERENCES ON reweave.* TO 'reweave_app'@'localhost';
-- Tables are created by server/database.mjs on first start.
