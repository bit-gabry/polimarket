# shared/

Contract data used by both backend and frontend. Everything except `payout.js`
is **generated**: do not edit it by hand, regenerate it.

| Path | Content |
| --- | --- |
| `abis/*.json` | ABI arrays of `MarketFactory`, `CampusMarket`, `IPayoutStrategy`, `ParimutuelStrategy` |
| `deployments/<network>.json` | `chainId`, `deployBlock`, `marketFactory`, `parimutuelStrategy`, `oracles`, `admin` |
| `test-vectors/payouts.json` | payouts computed by the real `ParimutuelStrategy.payout()` |
| `payout.js` | off-chain mirror of the payout formula (`parimutuelPayout`, `payoutMultiplier`) |

`deployments/localhost.json` holds the addresses of a fresh `hardhat node`
(they are deterministic). `deployments/sepolia.json` appears after the Sepolia
deploy (see `blockchain/scripts/README.md`).

## Regenerating

```bash
cd blockchain
npm run node                       # terminal 1: local chain
npm run deploy:local               # terminal 2: writes blockchain/deployments/localhost.json
npm run export:shared              # compiles and writes shared/
```

Run `export:shared` again after changing a contract or after a new deploy.
`deployBlock` is where the ingestion engine should start reading logs.

## Using it

Backend (Node, ESM) — read the files with paths relative to the module:

```js
import { readFileSync } from 'node:fs';
const sharedFile = (p) => JSON.parse(readFileSync(new URL(`../../../shared/${p}`, import.meta.url), 'utf8'));
const MARKET_FACTORY_ABI = sharedFile('abis/MarketFactory.json');
const { marketFactory, deployBlock } = sharedFile('deployments/localhost.json');
```

Frontend (Vite) — JSON files can be imported directly:

```js
import marketFactoryAbi from '../../../shared/abis/MarketFactory.json';
import localhost from '../../../shared/deployments/localhost.json';
import { parimutuelPayout } from '../../../shared/payout.js';
```

Notes:

- The ABIs replace any hand-written ABI: e.g. staking is `stakeInFavor()` /
  `stakeAgainst()` (payable) and the strategy function is
  `payout(stake, winningPool, totalPool)`.
- Docker builds use `./backend` and `./frontend` as context, so they cannot see
  `../shared`. Mount it (`- ./shared:/shared:ro`, then resolve the path from an
  env variable) or build from the repository root.
- Vite's dev server serves files outside `frontend/` only if allowed:
  `server: { fs: { allow: ['..'] } }` in `vite.config.js`.

## Strategy mirror

`payout.js` uses `BigInt`, exactly like the contract (`uint256`, rounding down).
Its tests replay every vector:

```bash
cd shared && npm test
```

Any other implementation (API, frontend) must produce the same `payout` values
for all `cases` and `scenarios` in `test-vectors/payouts.json`, and must fail
for the `reverts` (empty winning pool).
