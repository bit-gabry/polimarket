# PostgreSQL schema

Off-chain read model of PoliMarket (CQRS query side). The Ethereum contracts stay
the source of truth: these tables store user profiles, proposal drafts and the
projection of the `MarketFactory` / `CampusMarket` events.

## Migrations

The schema is managed with [node-pg-migrate](https://salsita.github.io/node-pg-migrate/).
Each file in `migrations/` is plain SQL with an `-- Up Migration` and a
`-- Down Migration` section; files run in name order, each in its own
transaction, and the applied ones are recorded in the `pgmigrations` table.

| Migration | Content |
| --- | --- |
| `…_create-types` | domains (`eth_address`, `bytes32_hex`, `wei_amount`), enums, `updated_at` trigger |
| `…_create-users` | `users` |
| `…_create-drafts` | `drafts` |
| `…_create-markets` | `markets`, `market_oracles` |
| `…_create-chain-events` | `stakes`, `claims`, `oracle_logs`, view `market_pool_totals` |
| `…_create-sync-state` | `sync_state` (block checkpoint) |
| `…_add-draft-category` | `drafts.category` (catalogue category, off-chain only) |

### Running

With Docker, the one-shot `migrate` service waits for Postgres, applies the
pending migrations and exits; `backend` starts only after it succeeded:

```bash
docker compose up -d migrate      # only database + migrations
docker compose logs migrate       # "Migrations complete!"
```

From the host (Postgres exposed on `localhost:5432`):

```bash
cd backend
npm install
export DATABASE_URL=postgres://user:password@localhost:5432/polimarket
npm run migrate up                # apply pending migrations
npm run migrate down              # roll back the last one
npm run migrate:create add-foo    # new SQL migration file
```

Rules:

- Never edit a migration that is already on `dev`: add a new one.
- A database created by the old `db/init` scripts is not tracked by
  `pgmigrations`: recreate it once with `docker compose down -v`.

## Conventions for the backend

- **Addresses and hashes** are lowercase `0x` hex strings: call `.toLowerCase()`
  on values coming from Ethers.js before writing them.
- **Wei amounts** are `NUMERIC(78,0)` (full `uint256` range). `pg` returns them as
  strings: convert with `BigInt(value)`, never with `Number`.
- **Block timestamps** (`uint256` seconds) are stored as `TIMESTAMPTZ`
  (`to_timestamp($1)`).
- **Event ingestion is idempotent**: `stakes`, `claims` and `oracle_logs` are
  unique on `(tx_hash, log_index)`, so the catch-up can safely re-read logs:

  ```sql
  INSERT INTO stakes (market_id, user_address, outcome, amount_staked,
                      tx_hash, log_index, block_number, block_time)
  VALUES ($1, $2, $3, $4, $5, $6, $7, to_timestamp($8))
  ON CONFLICT (tx_hash, log_index) DO NOTHING;
  ```

  Upserts and the `sync_state.last_processed_block` update of the same block
  range must run in a single SQL transaction.

## Market lifecycle

1. `POST /markets` inserts a row in `drafts` with the Keccak-256
   `metadata_hash` of the proposal; the representative then calls
   `MarketFactory.createMarket` with that hash.
2. When `MarketCreated` is ingested, the draft is found by `metadata_hash` and a
   row is inserted in `markets` with `draft_id`, contract address, creator,
   strategy, timeline and deployment block; the 3 oracles of the event go into
   `market_oracles`. The foreign key `(draft_id, metadata_hash)` guarantees that
   the on-chain hash matches the draft, and a draft can be deployed only once.
   Markets created on-chain without a draft are not indexed (they have no
   off-chain metadata).
3. `MarketClosed` → `PENDING`; `MarketResolved` → `RESOLVED` + `winning_outcome`;
   `MarketCancelled` → `CANCELLED` + `cancel_reason`.

| Event | Table |
| --- | --- |
| `StakePlaced(user, position, amount)` | `stakes` |
| `AttestSubmitted(oracle, isAboveThreshold)` | `oracle_logs` |
| `PayoutClaimed(user, amount)` | `claims` |

The CHECK constraints mirror the contract rules (timeline order, one attestation
per committee member, one claim per user, winning outcome only when `RESOLVED`).

Redis keys, channels and queues are documented in [`REDIS.md`](./REDIS.md).
