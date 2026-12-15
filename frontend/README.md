# PoliMarket Frontend SPA

Decentralized prediction market client for university governance on the local Hardhat node (chainId 31337).

## Architectural Overview

The frontend is a React Single Page Application (SPA) designed according to the PoliMarket Architectural Design Document:
- **Direct Wallet-to-Chain Commands (QA1):** State-changing actions (`createMarket`, `stake`, `attest`, `claim`) are signed directly in the browser via EIP-1193 wallet providers (MetaMask / Ethers.js v6) without custodial intermediaries.
- **Off-Chain Projections & CQRS Read Models (QA3, QA5):** Fast catalog browsing and odds previews are served via REST APIs from PostgreSQL read models and Redis aggregates.
- **Real-Time Push Updates:** Live market updates (`odds:updated`, `market:stateChanged`, `oracle:attested`) are pushed from the backend WebSocket gateway via Socket.io.
- **Institutional SIWE Pairing:** Off-chain institutional profiles (email/password) are paired cryptographically with Ethereum wallets via ERC-4361 (Sign-In with Ethereum).

---

## Directory Structure

```text
frontend/
├── img/                       # Brand assets (logo.png, logo.svg)
├── scripts/
│   └── build-html.js          # Cross-platform build script for dist/index.html
├── src/
│   ├── components/
│   │   ├── common/            # Reusable UI primitives (Button, Card, Badge, Alert, Modal, Icons)
│   │   ├── layout/            # Navbar, Footer, AppLayout, ProtectedRoute
│   │   └── markets/           # Market-specific components (MarketCard, MarketOddsBar, MarketStateBadge)
│   ├── config/
│   │   ├── abis.js            # Smart contract ABIs (MarketFactory, CampusMarket, ParimutuelStrategy)
│   │   └── constants.js       # App constants, network IDs, states, roles
│   ├── contexts/
│   │   ├── AuthContext.jsx    # Institutional authentication & ERC-4361 SIWE management
│   │   ├── SocketContext.jsx  # Socket.io real-time connection & room subscriptions
│   │   └── Web3Context.jsx    # EIP-1193 wallet provider, accounts, network switching
│   ├── pages/
│   │   ├── CreateMarketPage.jsx   # Proposal drafting for Student Representatives
│   │   ├── LoginPage.jsx          # Institutional login & SIWE wallet sign-in
│   │   ├── MarketDetailPage.jsx   # Market overview, odds mirror, staking, attestations, claims
│   │   ├── MarketsPage.jsx        # Catalog grid, search, status filters
│   │   ├── NotFoundPage.jsx       # 404 handler
│   │   ├── ProfilePage.jsx        # Institutional credentials & paired wallet view
│   │   ├── RegisterPage.jsx       # Institutional registration simulation
│   │   └── UnauthorizedPage.jsx   # 403 access guard
│   ├── services/
│   │   ├── apiClient.js       # Base HTTP client with JWT Bearer injection
│   │   ├── authService.js     # /auth endpoints & SIWE nonce/verify
│   │   ├── marketService.js   # /markets endpoints & odds
│   │   └── web3Service.js     # Contract runners for on-chain transactions
│   ├── utils/
│   │   ├── dateUtils.js       # Timelines, countdowns, date formatting
│   │   └── formatters.js      # Wei-to-ETH, address truncation, basis points
│   ├── App.jsx                # Application root with router & context tree
│   ├── index.css              # Tailwind CSS styles & custom scrollbars
│   └── main.jsx               # React DOM entry point
├── Dockerfile                 # Multi-stage Docker build with Nginx
├── nginx.conf                 # SPA routing configuration (try_files $uri /index.html)
├── package.json               # Dependencies and build scripts
└── tailwind.config.js         # Tailwind configuration & custom palette
```

---

## Utility Pages & Navigation Matrix

| Path | Purpose | Required Role / Guard |
| :--- | :--- | :--- |
| `/` or `/markets` | Catalog of campus initiatives, state filters, and search | Authenticated |
| `/markets/:id` | Detailed view: parimutuel odds, staking, 2-of-3 oracle panel, claim box | Authenticated (actions need a wallet) |
| `/create` | Proposal drafting with timeline validation rules | `REPRESENTATIVE` only |
| `/profile` | Institutional student profile & SIWE wallet pairing | Authenticated |
| `/login` | Institutional email/password sign-in & SIWE quick connect | Guest only (signed-in users go to `/markets`) |
| `/register` | University profile creation simulation | Public (also used to retry wallet pairing) |
| `/unauthorized` | 403 Access Denied explanation | Authenticated |
| `*` | 404 Not Found fallback | Authenticated |

---

## Development & Build

### Running with Docker (Recommended)
From the project root:
```bash
docker compose up -d --build
```

The app is served on `http://localhost` (Nginx, port 80). It talks to the API on
`http://<host>:5001` and to the Hardhat node on `http://127.0.0.1:8545`
(chainId 31337). The full from-scratch procedure lives in the repository root
`README.md`.