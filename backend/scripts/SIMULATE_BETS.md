```bash
# Mercati demo: 8 aperti, 3 chiusi, 1 annullato. --force = aggiunge un altro blocco di 12.
docker compose exec backend node scripts/seed-markets.js

# Puntate continue sui mercati attivi. Ctrl+C per fermare. RUN_ONCE=1 = una sola puntata.
docker compose exec backend node scripts/simulate-bets.js
```

Le opzioni si passano con `-e NOME=valore` prima di `backend`.

- `seed-markets.js`: `--force` in coda al comando (aggiunge altri 12 mercati), `SHORT_DEADLINE_SECONDS` (attesa prima della chiusura), `CANCEL_DELAY_SECONDS` (attesa prima dell’annullamento), `MARKET_REFRESH_MS` (polling del database).
- `simulate-bets.js`: `BET_INTERVAL_MS` (pausa tra puntate), `BET_MIN_ETH` / `BET_MAX_ETH` (importi ordinari), `BET_HIGH_CHANCE` (probabilità puntata alta), `BET_HIGH_MIN_ETH` / `BET_HIGH_MAX_ETH` (importi puntate alte), `BET_WALLETS` (numero wallet #5..#18, max 14), `MARKET_REFRESH_MS` (refresh mercati), `RUN_ONCE=1` (una sola puntata).
