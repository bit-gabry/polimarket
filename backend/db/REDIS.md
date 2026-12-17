# Redis key schema

Redis is the fast layer of the off-chain stack: odds cache, cross-process
Pub/Sub and BullMQ job queue. It is **never the source of truth**: every value
can be rebuilt from PostgreSQL and the chain.

`docker-compose.yaml` runs Redis with AOF persistence (`appendfsync everysec`)
and `maxmemory-policy noeviction`, as required by BullMQ.

Typed helpers for the odds cache and the Pub/Sub channel are in
[`backend/src/redis/`](../src/redis/README.md): use them instead of raw keys.

## Conventions

- Key segments are separated by `:`; `{id}` is `markets.id` from PostgreSQL.
- Wei amounts are decimal strings (`BigInt.toString()`), never JS `Number`.
- Addresses and hashes are lowercase `0x` hex strings (same rule as PostgreSQL).
- Each key family has a single writer, listed below.

| Key / channel | Type | Writer | Readers | Expiry |
| --- | --- | --- | --- | --- |
| `market:{id}:odds` | hash | Ingestion engine | API gateway | none (rebuildable) |
| `market-events` | Pub/Sub channel | Ingestion engine | API gateways | n/a |
| `bull:keeper:*` | BullMQ queue | Ingestion engine (producer) | Keeper worker | managed by BullMQ |
| `siwe:nonce:{nonce}` | string | API gateway | API gateway | 300 s |

## Odds cache: `market:{id}:odds`

| Field | Value |
| --- | --- |
| `totalInFavor` | Wei staked on IN_FAVOR |
| `totalAgainst` | Wei staked on AGAINST |
| `totalPool` | `totalInFavor + totalAgainst` |
| `participants` | distinct staker addresses |
| `multiplierInFavor` | payout per 1 Wei staked on IN_FAVOR, scaled by 1e18 (`totalPool * 1e18 / totalInFavor`, `"0"` if the side is empty) |
| `multiplierAgainst` | same for AGAINST |
| `updatedBlock` | block number of the last ingested stake |

```text
HSET market:12:odds totalInFavor 3000000000000000000 totalAgainst 1000000000000000000 \
     totalPool 4000000000000000000 participants 5 \
     multiplierInFavor 1333333333333333333 multiplierAgainst 4000000000000000000 \
     updatedBlock 7123456
```

- **Write:** the ingestion engine sets all fields with one `HSET`, only after the
  SQL transaction of the same block range has committed. Multipliers are computed
  by the Strategy mirror with `BigInt`, exactly like `IPayoutStrategy.payout`.
- **Read:** `GET /markets` and `GET /markets/:id` use `HGETALL`. On a miss the API
  reads the `market_pool_totals` view and writes the hash back.
- **Rebuild:** at startup the ingestion engine repopulates the hash of every
  non-DRAFT market from `market_pool_totals`.

## Pub/Sub: `market-events`

Every message is a JSON envelope:

```json
{
  "type": "stake:confirmed",
  "marketId": "12",
  "blockNumber": 7123456,
  "txHash": "0x…",
  "data": {}
}
```

| `type` | Source event | `data` |
| --- | --- | --- |
| `stake:confirmed` | `StakePlaced` | `userAddress`, `outcome`, `amount` |
| `odds:updated` | after each ingested stake | the fields of `market:{id}:odds` |
| `oracle:attested` | `AttestSubmitted` | `oracleAddress`, `isAboveThreshold`, `attestationCount` |
| `oracle:cancelVoted` | `CancelVoteSubmitted` | `oracleAddress`, `cancelVoteCount` |
| `market:stateChanged` | `MarketCreated`, `MarketClosed`, `MarketResolved`, `MarketCancelled` | `state`, `winningOutcome` (if RESOLVED), `cancelReason` (if CANCELLED) |

- `type` is also the Socket.io event name: each gateway forwards `data` to the
  room `market:{marketId}`.
- Messages are published only after the SQL commit. Pub/Sub is at-most-once: a
  client that reconnects must reload the market through the REST API.

## Job queue: `keeper` (BullMQ)

BullMQ stores the queue under `bull:keeper:*`: never read or write these keys
directly.

| Job name | `jobId` | Run at | Contract call |
| --- | --- | --- | --- |
| `close-market` | `close-{contractAddress}` | `deadline` + 15 s | `closeMarket()` |
| `cancel-timeout` | `timeout-{contractAddress}` | `resolutionDeadline` + 15 s | `cancelMarketDueToTimeout()` |

- **Data:** `{ "marketId": "12", "contractAddress": "0x…" }`.
- **Producer:** the ingestion engine adds both jobs when it ingests
  `MarketCreated`, with `delay = max(0, runAt - Date.now())`.
- **Margin:** the contract checks `block.timestamp`, not the server clock
  (`closeMarket` needs `>= deadline`, `cancelMarketDueToTimeout` needs
  `> resolutionDeadline`); 15 s covers one Sepolia slot (12 s).
- **Idempotency:** BullMQ ignores a job whose `jobId` is already in the queue.
  Custom ids must not contain `:`, hence the `-` separator. Once a job has been
  removed its id can be reused, so the Keeper always reads `currentState`
  on-chain first and only sends the transaction if the market is still `OPEN`
  (close) or `PENDING` (cancel); otherwise the job completes without effects.
- **Retries:** `attempts: 5`, exponential backoff starting at 30 s.
- **Cleanup:** `removeOnComplete: { age: 86400 }`, `removeOnFail: { age: 604800 }`.
- **Recovery:** at startup the Keeper re-adds the jobs of every market that is
  `OPEN` or `PENDING` in PostgreSQL; the fixed ids prevent duplicates.

## SIWE nonces: `siwe:nonce:{nonce}`

1. `GET /auth/nonce` creates a random alphanumeric nonce (at least 8 characters,
   as required by ERC-4361) and stores it for the logged-in user:
   `SET siwe:nonce:{nonce} {userId} EX 300 NX`.
2. `POST /auth/siwe/verify` consumes it with `GETDEL siwe:nonce:{nonce}`: a nonce
   is valid once. A missing key means expired or already used, and the stored
   `userId` must match the session user.

## Memory

With `noeviction` Redis rejects writes when memory is full, so every key family
is bounded: one odds hash per market, nonces expire after 5 minutes, and BullMQ
jobs are removed by the age limits above.
