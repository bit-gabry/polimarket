# Frontend source layout

Single-page React application built with `esbuild` and `tailwindcss`.

```
pages/ (route orchestrators)
  ├─ components/  presentational UI grouped by feature and common primitives
  ├─ hooks/       stateful domain hooks (wallet balance, socket rooms, wizards, clipboard)
  ├─ contexts/    app-wide providers (Auth, Web3, Socket.io, Toast)
  ├─ services/    HTTP REST client, WebSocket-free API facades, and ethers v6 contract calls
  └─ domain/      pure domain rules shared with tests (odds, entitlement, schedule, metadata hash)
```

| Folder | Role |
| --- | --- |
| `pages/` | Route-level orchestrators (`MarketsPage`, `MarketDetailPage`, `CreateMarketPage`, `ProfilePage`, `OraclePage`, `RepresentativesPage`, `LoginPage`, `RegisterPage`). Keep JSX composition clean and delegate data fetching/state to `hooks/`. |
| `components/` | Presentational components organized by domain (`markets/`, `profile/`, `create-market/`, `oracle/`, `charts/`, `modals/`, `layout/`, `common/`). |
| `hooks/` | Custom React hooks encapsulating side effects, Socket.IO room subscriptions, clipboard feedback, paired-wallet balance reads, and multi-step form logic. |
| `contexts/` | Global React contexts: `Web3Context` (EIP-1193/EIP-6963 browser wallet, Rabby priority), `AuthContext` (JWT + ERC-4361 SIWE), `SocketContext` (real-time gateway + `useMarketEvents`), `ToastContext`. |
| `services/` | `apiClient` (fetch wrapper + 401 session handling), `authService`, `marketService`, `configService`, `publishDraft`, and `web3Service` (ethers v6 + node-synced pending nonces). |
| `domain/` | Pure functions with zero React/DOM coupling: odds & payout calculation, catalog filtering/sorting, portfolio entitlement (`hasEntitlement`), canonical proposal metadata hashing, and schedule validation. |
| `utils/` | Stateless formatting (`formatters.js`, `dateUtils.js`), error normalization (`errorMessages.js`), SIWE message building (`siwe.js`), provider discovery (`walletProviders.js`), and chart series reconstruction (`marketHistory.js`). |
| `config/` | Shared enums (`MARKET_STATES`, `MARKET_OUTCOMES`, `USER_ROLES`), Hardhat network settings, categories, departments, palette, and contract ABIs. |

## Rules

- Keep presentational components free of direct `fetch`, `ethers`, or `socket.io` calls; route those through `services/`, `contexts/`, and `hooks/`.
- Pure business rules belong in `domain/` or `utils/` as plain `.js` modules so they can be unit-tested directly with `node --test`.
- On-chain transactions go through `web3Service` so nonces are synchronized with the node (`pending`) before signing.
