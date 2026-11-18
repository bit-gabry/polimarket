-- =============================================================================
-- 001 - Shared types
-- Domains, enums and helpers used by the PoliMarket off-chain read model.
--
-- Ethereum values are stored as lowercase, 0x-prefixed hex strings: the backend
-- must normalise them (e.g. address.toLowerCase()) before writing.
-- =============================================================================
BEGIN;

-- 20-byte Ethereum address
CREATE DOMAIN eth_address AS TEXT
  CHECK (VALUE ~ '^0x[0-9a-f]{40}$');

-- 32-byte value: transaction hashes and Keccak-256 metadata hashes
CREATE DOMAIN bytes32_hex AS TEXT
  CHECK (VALUE ~ '^0x[0-9a-f]{64}$');

-- uint256 amount in Wei (at most 78 decimal digits)
CREATE DOMAIN wei_amount AS NUMERIC(78, 0)
  CHECK (VALUE >= 0);

CREATE TYPE user_role AS ENUM ('STUDENT', 'REPRESENTATIVE', 'ORACLE_ADMIN');

-- DRAFT exists only off-chain; the other values mirror CampusMarket.State
CREATE TYPE market_state AS ENUM ('DRAFT', 'OPEN', 'PENDING', 'RESOLVED', 'CANCELLED');

-- Mirrors CampusMarket.Outcome
CREATE TYPE market_outcome AS ENUM ('IN_FAVOR', 'AGAINST');

-- Keeps updated_at current on every UPDATE
CREATE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

COMMIT;
