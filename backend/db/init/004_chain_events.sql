-- =============================================================================
-- 004 - On-chain event read models
-- Rows projected from CampusMarket events. Every row is identified by
-- (tx_hash, log_index), so the block catch-up can re-ingest the same logs with
-- INSERT ... ON CONFLICT (tx_hash, log_index) DO NOTHING.
-- =============================================================================
BEGIN;

-- StakePlaced(address indexed user, Outcome position, uint256 amount)
CREATE TABLE stakes (
  id            BIGINT         GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  market_id     BIGINT         NOT NULL REFERENCES markets (id),
  user_address  eth_address    NOT NULL,
  outcome       market_outcome NOT NULL,
  amount_staked wei_amount     NOT NULL,
  tx_hash       bytes32_hex    NOT NULL,
  log_index     INTEGER        NOT NULL,
  block_number  BIGINT         NOT NULL,
  block_time    TIMESTAMPTZ    NOT NULL,

  CONSTRAINT stakes_event_key UNIQUE (tx_hash, log_index),
  CONSTRAINT stakes_amount_positive CHECK (amount_staked > 0),
  CONSTRAINT stakes_log_index CHECK (log_index >= 0),
  CONSTRAINT stakes_block_number CHECK (block_number >= 0)
);

CREATE INDEX stakes_market_idx ON stakes (market_id, outcome);
CREATE INDEX stakes_user_idx   ON stakes (user_address);

-- PayoutClaimed(address indexed user, uint256 amount)
-- CampusMarket allows a single claim per user (hasClaimed)
CREATE TABLE claims (
  id             BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  market_id      BIGINT      NOT NULL REFERENCES markets (id),
  user_address   eth_address NOT NULL,
  amount_claimed wei_amount  NOT NULL,
  tx_hash        bytes32_hex NOT NULL,
  log_index      INTEGER     NOT NULL,
  block_number   BIGINT      NOT NULL,
  block_time     TIMESTAMPTZ NOT NULL,

  CONSTRAINT claims_event_key UNIQUE (tx_hash, log_index),
  CONSTRAINT claims_one_per_user UNIQUE (market_id, user_address),
  CONSTRAINT claims_amount_positive CHECK (amount_claimed > 0),
  CONSTRAINT claims_log_index CHECK (log_index >= 0),
  CONSTRAINT claims_block_number CHECK (block_number >= 0)
);

CREATE INDEX claims_user_idx ON claims (user_address);

-- AttestSubmitted(address indexed oracle, bool isAboveThreshold)
-- CampusMarket accepts one attestation per committee member (hasAttested)
CREATE TABLE oracle_logs (
  id                 BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  market_id          BIGINT      NOT NULL,
  oracle_address     eth_address NOT NULL,
  is_above_threshold BOOLEAN     NOT NULL,
  tx_hash            bytes32_hex NOT NULL,
  log_index          INTEGER     NOT NULL,
  block_number       BIGINT      NOT NULL,
  block_time         TIMESTAMPTZ NOT NULL,

  CONSTRAINT oracle_logs_event_key UNIQUE (tx_hash, log_index),
  CONSTRAINT oracle_logs_one_per_oracle UNIQUE (market_id, oracle_address),
  CONSTRAINT oracle_logs_committee_member
    FOREIGN KEY (market_id, oracle_address)
    REFERENCES market_oracles (market_id, oracle_address),
  CONSTRAINT oracle_logs_log_index CHECK (log_index >= 0),
  CONSTRAINT oracle_logs_block_number CHECK (block_number >= 0)
);

-- Pool totals per market (e.g. to rebuild the Redis odds cache after a restart)
CREATE VIEW market_pool_totals AS
SELECT m.id                                                                   AS market_id,
       COALESCE(SUM(s.amount_staked) FILTER (WHERE s.outcome = 'IN_FAVOR'), 0) AS total_in_favor,
       COALESCE(SUM(s.amount_staked) FILTER (WHERE s.outcome = 'AGAINST'), 0)  AS total_against,
       COALESCE(SUM(s.amount_staked), 0)                                       AS total_pool,
       COUNT(DISTINCT s.user_address)                                          AS participants
FROM markets m
LEFT JOIN stakes s ON s.market_id = m.id
GROUP BY m.id;

COMMIT;
