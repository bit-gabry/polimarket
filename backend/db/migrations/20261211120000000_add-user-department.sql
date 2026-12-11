-- Up Migration
-- Department chosen at registration (only the short code is stored).
ALTER TABLE users
  ADD COLUMN department TEXT NOT NULL DEFAULT 'DEI';

ALTER TABLE users
  ADD CONSTRAINT users_department
    CHECK (department IN ('DEI', 'DMMM', 'DIF', 'DICATECH', 'ARCOD'));

-- Down Migration
ALTER TABLE users DROP CONSTRAINT users_department;
ALTER TABLE users DROP COLUMN department;
