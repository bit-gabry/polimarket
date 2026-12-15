# Redis layer

Typed helpers for the odds cache and the `market-events` Pub/Sub channel. The
key schema and the rules (single writer, publish after the SQL commit) are in
[`backend/db/REDIS.md`](../../db/REDIS.md).

```js
import 'dotenv/config';                 // REDIS_URL (default redis://localhost:6379)
import * as cache from './redis/index.js';
```

Client: [ioredis](https://github.com/redis/ioredis), the library BullMQ
already needs. Use it for every Redis access, so the whole backend shares
the same client and options.

## Conventions

- Like the repositories, every helper takes the client as **last argument**
  (default: the shared connection `getRedis()`, created on first use).
- Build key and channel names only with `oddsKey`, `siweNonceKey`,
  `socketRoom`, `MARKET_EVENTS_CHANNEL`, `KEEPER_QUEUE`. An invalid market id
  throws instead of creating `market:undefined:odds`.
- Wei amounts and multipliers are **decimal strings**; `participants` and
  `updatedBlock` are numbers (same as the repositories).
- Subscribers and BullMQ need **their own connection**:
  `createRedis(url, { maxRetriesPerRequest: null })` for BullMQ.
- `closeRedis()` closes the shared connection (shutdown, tests).

## Odds cache: `market:{id}:odds`

| Function | Used by | What it does |
| --- | --- | --- |
| `computeOdds(totals, updatedBlock)` | ingestion | totals from `market_pool_totals` → `MarketOdds`, with the multipliers of the Strategy mirror |
| `writeOdds(marketId, odds)` | ingestion | validates and writes the whole hash with one `HSET` |
| `rebuildOdds(totalsList, checkpoint)` | ingestion (startup) | rewrites every hash from `repo.listPoolTotals()` in one pipeline |
| `readOdds(marketId)` | API | `MarketOdds` or `null` on a miss (an incomplete hash is a miss) |
| `readOddsMany(marketIds)` | API (`GET /markets`) | `Map` id → odds or `null`, one round trip |
| `readOddsOrLoad(marketId, loadTotals)` | API (`GET /markets/:id`) | read-through: on a miss loads from PostgreSQL and writes back **only if the key is still missing**, so a newer value from the ingestion engine is never overwritten |

```js
// ingestion engine, after the SQL commit of a block range
const market = await repo.findMarketById(marketId);
await cache.writeOdds(marketId, cache.computeOdds(market, blockNumber));

// API
const odds = await cache.readOddsOrLoad(id, async (marketId) => {
  const market = await repo.findMarketById(marketId);
  return market && { ...market, updatedBlock: await repo.getCheckpoint('campus-markets') };
});
```

## Pub/Sub: `market-events`

| Function | Used by | What it does |
| --- | --- | --- |
| `createMarketEvent(type, { marketId, blockNumber, txHash }, data)` | ingestion | builds the JSON envelope, validating `data` for each type |
| `publishMarketEvent(event)` | ingestion | validates and publishes; returns the number of receivers |
| `subscribeMarketEvents(handler, { onError })` | API gateway | opens a dedicated connection, parses and validates each message, returns `unsubscribe()` |
| `forwardToSocketIo(io)` | API gateway | handler that emits `type` with `data` (plus `marketId`, `txHash`, `blockNumber`) to the room `market:{id}`; `stake:confirmed` is also broadcast to every client as `activity:stake` (live ticker) |
| `parseMarketEvent(message)` | anyone | parses a raw message, throws if invalid |

| `type` | `data` |
| --- | --- |
| `stake:confirmed` | `userAddress`, `outcome` (`IN_FAVOR`/`AGAINST`, or 0/1), `amount` |
| `odds:updated` | the `MarketOdds` fields |
| `oracle:attested` | `oracleAddress`, `isAboveThreshold` (boolean), `attestationCount` (1-3) |
| `market:stateChanged` | `state`, plus `winningOutcome` if `RESOLVED`, `cancelReason` if `CANCELLED` |

Addresses and hashes are lowercased, outcomes converted to their names and
amounts to decimal strings.

```js
// ingestion engine, for each applied event, after the SQL commit
await cache.publishMarketEvent(
  cache.createMarketEvent('stake:confirmed', { marketId: a.marketId, ...a.event }, {
    userAddress: a.event.args.user,
    outcome: a.event.args.position,
    amount: a.event.args.amount,
  }),
);

// API gateway, at startup
const unsubscribe = await cache.subscribeMarketEvents(cache.forwardToSocketIo(io));
io.on('connection', (socket) => {
  socket.on('market:join', (marketId) => socket.join(cache.socketRoom(marketId)));
});
```

- Invalid messages and handler errors go to `onError` (default:
  `console.error`) and never stop the subscription.
- ioredis reconnects and re-subscribes by itself. While Redis is down,
  `subscribeMarketEvents` waits until it is back.
- Pub/Sub is at-most-once: on reconnection the client reloads the market
  through the REST API.

## Tests

```bash
cd backend
npm test                                                 # unit tests only
TEST_REDIS_URL=redis://localhost:6379/15 npm test        # + integration (Redis from docker compose)
```

The integration tests only touch market ids ≥ 900001 and a random channel,
but use a separate database index (`/15`) anyway.
