-- =============================================================================
-- 003 - Markets and oracle committees
-- A market is created as DRAFT by POST /markets (proposal text + Keccak-256
-- metadata hash). When the MarketCreated event is ingested, the draft is matched
-- by metadata_hash and linked to its CampusMarket contract.
-- =============================================================================
BEGIN;

CREATE TABLE markets (
  id                  BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id          BIGINT       NOT NULL REFERENCES users (id),

  -- proposal metadata (off-chain, bound on-chain through metadata_hash)
  title               TEXT         NOT NULL,
  description         TEXT         NOT NULL,
  target_threshold    INTEGER      NOT NULL,   -- integer-scaled, e.g. basis points (70% = 7000)
  metadata_hash       bytes32_hex  NOT NULL,
  strategy_address    eth_address  NOT NULL,   -- allow-listed IPayoutStrategy

  -- timeline (mirrors the CampusMarket constructor parameters)
  deadline            TIMESTAMPTZ  NOT NULL,
  trial_start         TIMESTAMPTZ  NOT NULL,
  trial_end           TIMESTAMPTZ  NOT NULL,
  resolution_deadline TIMESTAMPTZ  NOT NULL,

  -- lifecycle (projected from MarketClosed / MarketResolved / MarketCancelled)
  current_state       market_state NOT NULL DEFAULT 'DRAFT',
  winning_outcome     market_outcome,
  cancel_reason       TEXT,

  -- deployment data (from MarketCreated; NULL while DRAFT)
  contract_address    eth_address,
  creator_address     eth_address,
  deploy_tx_hash      bytes32_hex,
  deploy_block_number BIGINT,

  created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),

  CONSTRAINT markets_metadata_hash_key   UNIQUE (metadata_hash),
  CONSTRAINT markets_contract_address_key UNIQUE (contract_address),
  CONSTRAINT markets_title_length
    CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT markets_target_threshold
    CHECK (target_threshold >= 0),
  -- same rule enforced by MarketFactory.createMarket
  CONSTRAINT markets_timeline
    CHECK (deadline <= trial_start
       AND trial_start < trial_end
       AND trial_end < resolution_deadline),
  CONSTRAINT markets_deployed
    CHECK ((current_state = 'DRAFT') = (contract_address IS NULL)),
  CONSTRAINT markets_deploy_data
    CHECK (num_nulls(contract_address, creator_address, deploy_tx_hash, deploy_block_number) IN (0, 4)),
  CONSTRAINT markets_deploy_block
    CHECK (deploy_block_number >= 0),
  CONSTRAINT markets_winning_outcome
    CHECK ((current_state = 'RESOLVED') = (winning_outcome IS NOT NULL)),
  CONSTRAINT markets_cancel_reason
    CHECK (cancel_reason IS NULL OR current_state = 'CANCELLED')
);

CREATE INDEX markets_state_idx   ON markets (current_state, deadline);
CREATE INDEX markets_creator_idx ON markets (creator_id);

CREATE TRIGGER markets_set_updated_at
  BEFORE UPDATE ON markets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- 3-member oracle committee copied from MarketFactory.oracleRegistry
-- (MarketCreated.oracles); position = index in the address[3] array
CREATE TABLE market_oracles (
  market_id      BIGINT      NOT NULL REFERENCES markets (id) ON DELETE CASCADE,
  position       SMALLINT    NOT NULL,
  oracle_address eth_address NOT NULL,

  PRIMARY KEY (market_id, position),
  CONSTRAINT market_oracles_position CHECK (position BETWEEN 0 AND 2),
  CONSTRAINT market_oracles_unique_member UNIQUE (market_id, oracle_address)
);

-- /oracle portal: markets assigned to a given administrator
CREATE INDEX market_oracles_address_idx ON market_oracles (oracle_address);

COMMIT;
