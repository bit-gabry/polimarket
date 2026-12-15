-- Up Migration
-- Deployed CampusMarket contracts. A row is created when the MarketCreated event
-- is ingested: the draft is found by metadata_hash, and the on-chain values of
-- the event (timeline, strategy, creator) are stored as the authoritative ones.
CREATE TABLE markets (
  id                  BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  draft_id            BIGINT       NOT NULL,
  metadata_hash       bytes32_hex  NOT NULL,
  contract_address    eth_address  NOT NULL,
  creator_address     eth_address  NOT NULL,
  strategy_address    eth_address  NOT NULL,

  -- timeline (from MarketCreated)
  deadline            TIMESTAMPTZ  NOT NULL,
  trial_start         TIMESTAMPTZ  NOT NULL,
  trial_end           TIMESTAMPTZ  NOT NULL,
  resolution_deadline TIMESTAMPTZ  NOT NULL,

  -- lifecycle (projected from MarketClosed / MarketResolved / MarketCancelled)
  current_state       market_state NOT NULL DEFAULT 'OPEN',
  winning_outcome     market_outcome,
  cancel_reason       TEXT,

  deploy_tx_hash      bytes32_hex  NOT NULL,
  deploy_block_number BIGINT       NOT NULL,
  created_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now(),

  -- one market per draft, and the on-chain hash must match the draft
  CONSTRAINT markets_draft_key UNIQUE (draft_id),
  CONSTRAINT markets_draft_fk
    FOREIGN KEY (draft_id, metadata_hash) REFERENCES drafts (id, metadata_hash),
  CONSTRAINT markets_contract_address_key UNIQUE (contract_address),
  CONSTRAINT markets_timeline
    CHECK (deadline <= trial_start
       AND trial_start < trial_end
       AND trial_end < resolution_deadline),
  CONSTRAINT markets_deploy_block
    CHECK (deploy_block_number >= 0),
  CONSTRAINT markets_winning_outcome
    CHECK ((current_state = 'RESOLVED') = (winning_outcome IS NOT NULL)),
  CONSTRAINT markets_cancel_reason
    CHECK (cancel_reason IS NULL OR current_state = 'CANCELLED')
);

CREATE INDEX markets_state_idx ON markets (current_state, deadline);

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

-- Down Migration
DROP TABLE market_oracles;
DROP TABLE markets;
