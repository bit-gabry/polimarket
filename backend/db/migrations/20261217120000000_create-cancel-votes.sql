-- Up Migration
-- CancelVoteSubmitted(address indexed oracle, uint8 voteCount)
-- CampusMarket accepts one cancel vote per committee member (hasVotedCancel)
CREATE TABLE cancel_votes (
  id             BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  market_id      BIGINT      NOT NULL REFERENCES markets (id),
  oracle_address eth_address NOT NULL,
  tx_hash        bytes32_hex NOT NULL,
  log_index      INTEGER     NOT NULL,
  block_number   BIGINT      NOT NULL,
  block_time     TIMESTAMPTZ NOT NULL,

  CONSTRAINT cancel_votes_event_key UNIQUE (tx_hash, log_index),
  CONSTRAINT cancel_votes_one_per_oracle UNIQUE (market_id, oracle_address),
  CONSTRAINT cancel_votes_committee_member
    FOREIGN KEY (market_id, oracle_address)
    REFERENCES market_oracles (market_id, oracle_address),
  CONSTRAINT cancel_votes_log_index CHECK (log_index >= 0),
  CONSTRAINT cancel_votes_block_number CHECK (block_number >= 0)
);

CREATE INDEX cancel_votes_market_idx ON cancel_votes (market_id);

-- Down Migration
DROP TABLE cancel_votes;
