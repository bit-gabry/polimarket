-- Up Migration
-- Proposals drafted off-chain by a representative (POST /markets).
-- metadata_hash is the Keccak-256 hash of the proposal text that the
-- representative passes to MarketFactory.createMarket.
CREATE TABLE drafts (
  id                  BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  creator_id          BIGINT      NOT NULL REFERENCES users (id),
  title               TEXT        NOT NULL,
  description         TEXT        NOT NULL,
  target_threshold    INTEGER     NOT NULL,   -- integer-scaled, e.g. basis points (70% = 7000)
  metadata_hash       bytes32_hex NOT NULL,
  strategy_address    eth_address NOT NULL,   -- allow-listed IPayoutStrategy
  deadline            TIMESTAMPTZ NOT NULL,
  trial_start         TIMESTAMPTZ NOT NULL,
  trial_end           TIMESTAMPTZ NOT NULL,
  resolution_deadline TIMESTAMPTZ NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT drafts_metadata_hash_key UNIQUE (metadata_hash),
  -- referenced by markets (draft_id, metadata_hash)
  CONSTRAINT drafts_id_metadata_hash_key UNIQUE (id, metadata_hash),
  CONSTRAINT drafts_title_length
    CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  CONSTRAINT drafts_target_threshold
    CHECK (target_threshold >= 0),
  -- same rule enforced by MarketFactory.createMarket
  CONSTRAINT drafts_timeline
    CHECK (deadline <= trial_start
       AND trial_start < trial_end
       AND trial_end < resolution_deadline)
);

CREATE INDEX drafts_creator_idx ON drafts (creator_id);

CREATE TRIGGER drafts_set_updated_at
  BEFORE UPDATE ON drafts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Down Migration
DROP TABLE drafts;
