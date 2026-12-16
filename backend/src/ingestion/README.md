# Ingestion engine and Keeper

Off-chain read side of PoliMarket: keeps PostgreSQL and Redis aligned with the
`MarketFactory` / `CampusMarket` contracts, and automates the time-based state
transitions. Owner: Davis Dileo.

```
chain ──► Adapter ──► catch-up ──► ingestBlockRange (one SQL transaction)
                                        │ after COMMIT
                                        ▼
                               Observer (IngestionEvents)
                     ┌──────────────┼──────────────────┐
                Pub/Sub         odds cache          Keeper jobs
           (market-events)  (market:{id}:odds)     (BullMQ queue)
                                                        │
                                                 Keeper worker ──► closeMarket()
                                                                   cancelMarketDueToTimeout()
```

## Modules

| File | Pattern | Role |
| --- | --- | --- |
| `adapter/EthersChainAdapter.js` | Adapter | JSON-RPC via Ethers.js v6: safe block (`finalized` tag, or tip − N on Hardhat), batched `eth_getLogs`, event decoding |
| `adapter/InMemoryChainAdapter.js` | Adapter (test double) | same interface without a node, for unit tests |
| `catchUp.js` | - | idempotent catch-up from `last_processed_block + 1` up to the safe block, in ranges stored atomically by `repo.ingestBlockRange` |
| `observer.js` | Observer | in-process subject notified after each commit; awaits listeners in order and isolates their failures |
| `postCommit.js` | listeners | `market-events` messages, `market:{id}:odds` hash, Keeper jobs, startup cache rebuild; keys, odds and envelopes come from the Redis layer (`src/redis`) |
| `../keeper/jobs.js` | - | `close-market` / `cancel-timeout` jobs with fixed `jobId`s, startup recovery |
| `../keeper/processor.js` | - | reads `currentState` on-chain, simulates, then sends the transaction |

Key and message formats follow [`backend/db/REDIS.md`](../../db/REDIS.md).

## Guarantees

- **No gaps, no duplicates (QA3).** Events and checkpoint of a block range are
  committed together; every write is idempotent on `(tx_hash, log_index)`.
  After a crash the next pass restarts from the first uncommitted block.
- **Reorg safety.** Only blocks up to the safe block are read.
- **Rebuildable cache.** Redis is written only after the SQL commit, with values
  recomputed from PostgreSQL, and rebuilt from `market_pool_totals` at startup.
- **Liveness (QA2).** Each market gets a close job at `deadline + 15 s` and a
  timeout job at `resolutionDeadline + 15 s`. The Keeper acts only if the market
  is still `OPEN` / `PENDING`, retries 5 times with exponential backoff, and
  re-adds the jobs of active markets at startup. Both contract functions are
  permissionless, so the Keeper is a convenience, not a single point of failure.
- **Keeper wallet.** Pays gas only; it cannot move staked funds or decide outcomes.

Run **one** ingestion process per database.

## Configuration (`backend/.env`, never committed)

| Variable | Default | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | - | PostgreSQL |
| `REDIS_URL` | `redis://localhost:6379` | odds cache, Pub/Sub, BullMQ |
| `RPC_URL` | `http://localhost:8545` | JSON-RPC endpoint |
| `FACTORY_ADDRESS` | - | deployed `MarketFactory` |
| `START_BLOCK` | `0` | factory deployment block |
| `DEPLOYMENT_FILE` | - | instead of the two above: JSON written by `blockchain/scripts/deploy.js` (docker-compose) |
| `CONFIRMATIONS` | `0` | `0` = `finalized` tag (Sepolia); `N` = tip − N (Hardhat: use `1`) |
| `RANGE_SIZE` | `2000` | blocks per SQL transaction |
| `POLL_INTERVAL_MS` | `12000` | pause between passes |
| `KEEPER_PRIVATE_KEY` | - | Keeper gas wallet |

## Running locally

With docker-compose everything starts together (see the root `README.md`):
`docker compose up -d --build`, then `npm run test:e2e`. Without Docker for
the Node.js processes:

```bash
docker compose up -d migrate redis blockchain
cd blockchain && npx hardhat compile && npx hardhat run scripts/deploy.js --network localhost && cd ..
cd backend
npm run ingestion      # terminal 1
npm run keeper         # terminal 2
npm run e2e            # terminal 3: full market lifecycle on Hardhat
```

`npm run e2e` creates a draft and a market, stakes, waits for the Keeper to close
the market, attests with two oracles and claims, checking PostgreSQL and Redis
at every step. It refuses to run on any chain other than Hardhat (31337).

## Tests

```bash
npm test                                         # unit tests, no services needed
TEST_REDIS_URL=redis://localhost:6379 npm test   # also BullMQ end-to-end
```

## Known limits

- ABIs are read from `shared/abis` (regenerate them with `npm run export:shared`
  in `blockchain/`); in docker-compose `shared/` is mounted on `/shared`.
- Market events are read without an address filter; the repositories ignore
  contracts that are not indexed markets.
- Pub/Sub is at-most-once: clients reload the market through the REST API after
  reconnecting.
