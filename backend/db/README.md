# PostgreSQL schema

Off-chain read model of PoliMarket (CQRS query side). The Ethereum contracts stay
the source of truth: these tables store user profiles, proposal metadata and the
projection of the `MarketFactory` / `CampusMarket` events.

## Files

The scripts in `init/` run in alphabetical order:

| File | Content |
| --- | --- |
| `001_types.sql` | domains (`eth_address`, `bytes32_hex`, `wei_amount`), enums, `updated_at` trigger |
| `002_users.sql` | `users` |
| `003_markets.sql` | `markets`, `market_oracles` |
| `004_chain_events.sql` | `stakes`, `claims`, `oracle_logs`, view `market_pool_totals` |
| `005_sync_state.sql` | `sync_state` (block checkpoint) |

## Running

`docker-compose.yaml` mounts `backend/db/init` into `/docker-entrypoint-initdb.d`,
so Postgres executes the scripts **only when the data volume is empty**
(first start). To recreate the database after changing the schema:

```bash
docker compose down -v          # deletes the pgdata volume and all its data
docker compose up -d postgres
```

To apply the scripts to an already running database:

```bash
for f in backend/db/init/*.sql; do
  docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U user -d polimarket < "$f"
done
```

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

1. `POST /markets` inserts a row with `current_state = 'DRAFT'` and the
   Keccak-256 `metadata_hash` of the proposal.
2. When `MarketCreated` is ingested, the draft is found by `metadata_hash` and
   updated with `contract_address`, `creator_address`, `deploy_tx_hash`,
   `deploy_block_number` and `current_state = 'OPEN'`; the 3 oracles of the event
   go into `market_oracles`.
3. `MarketClosed` → `PENDING`; `MarketResolved` → `RESOLVED` + `winning_outcome`;
   `MarketCancelled` → `CANCELLED` + `cancel_reason`.

| Event | Table |
| --- | --- |
| `StakePlaced(user, position, amount)` | `stakes` |
| `AttestSubmitted(oracle, isAboveThreshold)` | `oracle_logs` |
| `PayoutClaimed(user, amount)` | `claims` |

The CHECK constraints mirror the contract rules (timeline order, one attestation
per committee member, one claim per user, winning outcome only when `RESOLVED`).
