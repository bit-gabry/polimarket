# Data Access layer

The only place that runs SQL. The API services (`src/services`), the ingestion
engine and the Keeper import from `src/repositories/index.js`; schema and
migrations are in `backend/db/`.

```js
import 'dotenv/config';                 // DATABASE_URL must be set before the import below
import * as repo from './repositories/index.js';
```

## Conventions

- Every function takes the query runner as **last argument** (default: the
  shared pool). Pass a transaction client to compose several calls:

  ```js
  await repo.withTransaction(async (client) => {
    const draft = await repo.createDraft(input, client);
    await repo.setUserRole(userId, 'REPRESENTATIVE', client);
  });
  ```

- Results are camelCase objects; missing rows return `null`.
- Wei amounts are **decimal strings** (JSON-safe): use `BigInt(value)` for math.
- Ids, block numbers and counts are numbers; timestamps are `Date`.
- Addresses and hashes can be passed in any case (checksummed is fine): they are
  stored and returned lowercase.
- Constraint errors are thrown as-is; map them with `isUniqueViolation`,
  `isForeignKeyViolation`, `isCheckViolation` (e.g. to HTTP 409 / 400).

## Functions

| Module | Functions | Used by |
| --- | --- | --- |
| users | `createUser`, `findUserById`, `findUserByEmail`, `findUserByStudentId`, `findUserByWallet`, `pairWallet`, `unpairWallet`, `setUserRole`, `updateUserAccess`, `toPublicUser` | auth, SIWE, admin |
| drafts | `createDraft`, `findDraftById`, `findDraftByMetadataHash`, `listDraftsByCreator`, `updateDraft`, `deleteDraft` | `POST /markets`, `/create-market` |
| markets | `findMarketById`, `findMarketByContractAddress`, `listMarkets`, `listMarketsForOracle`, `listActiveMarkets`, `listPoolTotals` | `/markets`, `/oracle`, Keeper recovery, Redis rebuild |
| events | `listStakesByMarket`, `listRecentStakes`, `listAttestations`, `getPortfolio`, `listMovements` | `/markets/:id`, `/markets/activity`, `/profile` |
| sync | `getCheckpoint`, `saveCheckpoint` | ingestion engine |
| ingestion | `ingestBlockRange` | ingestion engine |

`updateDraft` and `deleteDraft` return `null` / `false` once the draft has been
deployed on-chain.

## Ingestion

The ingestion engine decodes the logs of a finalized block range and passes
them to `ingestBlockRange`, which applies all of them and advances the
checkpoint in **one transaction**:

```js
const from = ((await repo.getCheckpoint('campus-markets')) ?? DEPLOY_BLOCK - 1) + 1;
const applied = await repo.ingestBlockRange({
  stream: 'campus-markets',
  toBlock,
  // logs: Ethers v6 EventLog objects (contract.queryFilter), in [from, toBlock]
  events: logs.map((log) => ({
    name: log.eventName,                 // 'MarketCreated', 'StakePlaced', ...
    contractAddress: log.address,
    txHash: log.transactionHash,
    logIndex: log.index,
    blockNumber: log.blockNumber,
    blockTime: blockTimestamps.get(log.blockNumber),  // block.timestamp, Unix seconds
    args: log.args.toObject(),           // plain object, not the Ethers Result
  })),
});
// after the commit: update Redis / publish only where applied === true
for (const { name, marketId, applied: changed } of applied) { /* ... */ }
```

- Supported events: `MarketCreated`, `StakePlaced`, `MarketClosed`,
  `AttestSubmitted`, `CancelVoteSubmitted`, `MarketResolved`, `MarketCancelled`,
  `PayoutClaimed`.
- Replaying a range is harmless: duplicates return `applied: false`.
- State changes only move forward (`OPEN → PENDING → RESOLVED/CANCELLED`).
- A market created on-chain without a matching draft is ignored
  (`applied: false`), together with its later events.
- If any event fails, nothing of the range is stored and the checkpoint does
  not move.

## Tests

Integration tests run against a real PostgreSQL and **truncate every table**,
so use a separate database:

```bash
docker compose up -d postgres
docker compose exec postgres createdb -U user polimarket_test
cd backend
TEST_DATABASE_URL=postgres://user:password@localhost:5432/polimarket_test npm test
```

The test runner applies the migrations to the test database by itself.
Without `TEST_DATABASE_URL` the tests are skipped.
