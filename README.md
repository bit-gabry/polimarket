# polimarket
SAPD Group 1

## Local stack

```bash
docker compose up -d --build
docker compose ps                      # contracts and migrate: exited (0)
docker compose logs -f ingestion keeper
```

| Service | Role |
| --- | --- |
| `postgres`, `redis` | read model, odds cache, Pub/Sub, Keeper queue |
| `blockchain` | Hardhat node on `localhost:8545` (chainId 31337), one block per second |
| `contracts` | one-shot: deploys the contracts once (`blockchain/scripts/deploy-local.js`) |
| `migrate` | one-shot: database migrations |
| `ingestion` | chain → PostgreSQL → Redis odds, `market-events`, Keeper jobs |
| `keeper` | closes markets after the deadline, cancels them after the resolution timeout |
| `adminer`, `redis-commander` | database and Redis UIs on ports 8080 and 8081 |
| `backend` | REST API and Socket.IO gateway on `localhost:5001` (5000 is taken by AirPlay on macOS) |
| `frontend` | web app on `localhost` (port 80) |

API security settings (in `.env`, all optional on the local stack):
`JWT_SECRET` (at least 32 characters; when empty the API generates a random one
at every start, so sessions end on restart), `FRONTEND_ORIGINS` (origins allowed
by CORS and by Sign-In with Ethereum) and `CHAIN_ID` (31337 on Hardhat).

Local accounts (public Hardhat keys, never use them on a real network): admin
#0, oracles #1-#3, Keeper #19.

## Accounts and roles

Registration always creates a `STUDENT`. Roles and the on-chain whitelist of
representatives are set by an administrator with `backend/scripts/admin.js`:

```bash
docker compose exec backend npm run admin -- seed       # demo accounts (password: password123)
docker compose exec backend npm run admin -- set-role <email> ORACLE_ADMIN
docker compose exec backend npm run admin -- promote-representative <email>   # role + whitelist of the paired wallet
docker compose exec backend npm run admin -- whitelist <address> [--remove]
```

`seed` creates three oracles (`oracolo1-3@poliba.it`, wallets #1-#3, the
committee of the deployment), a representative (`rappresentante@poliba.it`,
wallet #4, whitelisted) and two students (`studente1-2@poliba.it`, wallets
#5-#6). Import those Hardhat keys in MetaMask to use them.

The Hardhat chain lives in memory. After `docker compose down` or a restart
of `blockchain`, reset the whole stack, otherwise PostgreSQL and Redis still
describe the old chain (the `contracts` step stops with an error in that case):

```bash
docker compose down -v && docker compose up -d --build
```

## End-to-end tests

With the stack running:

```bash
cd backend && npm install
npm run test:e2e                       # about 1.5 minutes
```

They play every role with the Hardhat accounts and check that PostgreSQL,
Redis and the Keeper follow the chain, in four markets run in parallel:

| Flow | Checks |
| --- | --- |
| resolution, test-vector scenarios 0 and 1 | draft linked by metadata hash, odds and multipliers in Redis, close by the Keeper, 2-of-3 quorum, payouts equal to `shared/test-vectors/payouts.json`, losers and double claims rejected, only the dust left, `market-events` messages |
| no quorum | the Keeper cancels after the resolution deadline, refunds of both sides |
| empty winning pool | the quorum cancels the market, refund |

They write to the development database and only run on Hardhat (chainId
31337). Defaults are the ports published by docker-compose; override them with
`E2E_RPC_URL`, `E2E_DATABASE_URL`, `E2E_REDIS_URL`.
