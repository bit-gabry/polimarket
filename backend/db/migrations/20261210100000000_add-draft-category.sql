-- Up Migration
-- Thematic category chosen in the creation wizard (catalogue filters).
-- Off-chain only: it is not part of metadata_hash.
ALTER TABLE drafts
  ADD COLUMN category TEXT NOT NULL DEFAULT 'studio',
  ADD CONSTRAINT drafts_category
    CHECK (category IN ('studio', 'mensa', 'trasporti', 'residenze', 'biblioteca', 'eventi'));

CREATE INDEX drafts_category_idx ON drafts (category);

-- Down Migration
DROP INDEX drafts_category_idx;
ALTER TABLE drafts DROP CONSTRAINT drafts_category, DROP COLUMN category;
