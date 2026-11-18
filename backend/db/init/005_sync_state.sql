-- =============================================================================
-- 005 - Synchronisation checkpoint
-- Last finalized block processed by the ingestion engine. It must be advanced
-- in the same SQL transaction as the event upserts of that block range.
-- =============================================================================
BEGIN;

CREATE TABLE sync_state (
  stream               TEXT        PRIMARY KEY,   -- e.g. 'campus-markets'
  last_processed_block BIGINT      NOT NULL,
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT sync_state_block CHECK (last_processed_block >= 0)
);

CREATE TRIGGER sync_state_set_updated_at
  BEFORE UPDATE ON sync_state
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
