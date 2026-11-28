-- =============================================================================
-- 002 - Users
-- Off-chain identity profiles: institutional login (simulated with e-mail and
-- password) paired with a Web3 wallet through SIWE (ERC-4361).
-- On-chain authorisation never relies on this table.
-- =============================================================================
BEGIN;

CREATE TABLE users (
  id               BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  first_name       TEXT        NOT NULL,
  last_name        TEXT        NOT NULL,
  student_id       TEXT        NOT NULL,
  email            TEXT        NOT NULL,
  password_hash    TEXT        NOT NULL,
  role             user_role   NOT NULL DEFAULT 'STUDENT',
  wallet_address   eth_address,
  wallet_paired_at TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT users_email_format
    CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  CONSTRAINT users_wallet_paired
    CHECK ((wallet_address IS NULL) = (wallet_paired_at IS NULL))
);

-- Case-insensitive unique e-mail
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

-- Unique institutional student ID (matricola)
CREATE UNIQUE INDEX users_student_id_key ON users (student_id);

-- A wallet can be paired with at most one profile
CREATE UNIQUE INDEX users_wallet_address_key ON users (wallet_address);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
