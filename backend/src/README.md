# Backend source layout

Three processes share this code: the **API gateway** (`server.js`), the
**ingestion engine** (`ingestion/index.js`) and the **Keeper** (`keeper/index.js`).
The admin and demo scripts in `../scripts` reuse the same modules.

```
HTTP request
  └─ routes/        parse the request, call one service, send the JSON
       └─ services/ business rules and validation, throw HttpError
            ├─ repositories/  SQL (the only place that queries PostgreSQL)
            └─ redis/         odds cache, market-events Pub/Sub, SIWE nonces
```

| Folder | Role |
| --- | --- |
| `routes/` | Express routers, one per path prefix (`/auth`, `/markets`, `/users`, `/oracle`). No SQL and no business rules: they read params with `http/params.js` and delegate to a service. Async errors reach the error handler of `app.js` (Express 5). |
| `services/` | `authService` (registration, login, SIWE), `marketService` (catalogue with live odds, detail, activity feed, proposals), `userService` (profile, movements), `oracleService` (assigned markets, representatives). They throw `HttpError`s, which `app.js` turns into `{ error }` responses. |
| `http/` | `errors.js` (`HttpError`, `badRequest`, `notFound`, …) and `params.js` (integers, ids, timestamps, addresses, state and category filters). |
| `auth/` | `password.js` (scrypt), `tokens.js` (JWT), `siwe.js` (nonces and ERC-4361 verification). Used by the auth service, the `requireAuth` middleware and `scripts/admin.js`. |
| `middleware/` | `requireAuth` and `requireRole`. |
| `domain/` | Shared vocabulary: market states and outcomes in the order of the Solidity enums, categories, and the proposal metadata hash (same rule as the frontend integrity check). |
| `config/` | Environment helpers, defaults, deployment file loader, security settings (JWT, CORS, SIWE), chain settings served by `GET /config`. |
| `realtime/` | Socket.IO server: browsers join the room of a market; `redis/events.js` forwards the market-events messages. |
| `repositories/` | Data access layer, see [its README](repositories/README.md). |
| `redis/` | Redis layer, see [its README](redis/README.md). |
| `ingestion/` | Chain → PostgreSQL → Redis pipeline, see [its README](ingestion/README.md). |
| `keeper/` | BullMQ jobs that close and time out markets. |
| `db/` | PostgreSQL pool, transactions and value conversions. |

## Rules

- A route never imports a repository: it goes through a service.
- Only `repositories/` runs SQL and only `redis/` builds Redis keys and messages,
  so the API and the ingestion engine read and write the same formats.
- Every error the client should see is an `HttpError` with its status and
  message; any other error becomes `500 { error: 'Internal server error' }`
  and is logged.
