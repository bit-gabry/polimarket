# PoliMarket

Prediction market per la governance partecipativa del Politecnico di Bari su rete Hardhat locale (`chainId: 31337`).

---

## 1. Avvio

```bash
docker compose up -d --build
```

Accedi all'applicazione su: **http://localhost**

---

## 2. Popolamento mercati e simulazione live

Con lo stack attivo, puoi popolare il database e la chain con mercati di esempio e simulare puntate in tempo reale:

```bash
# popola i mercati di esempio
docker compose exec backend node scripts/seed-markets.js

# simula puntate in tempo reale (CTRL+C per fermare)
docker compose exec backend node scripts/simulate-bets.js
```

---

## 3. Account demo e chiavi Hardhat

Il servizio `seed` crea automaticamente gli account demo al primo avvio (password comune: **`12345678`**). Ogni account Hardhat dispone di **10.000 ETH** di test importabili nel wallet browser tramite chiave privata.

| # | Email | Ruolo | Indirizzo | Chiave privata |
| --- | --- | --- | --- | --- |
| 0 | *(admin on-chain)* | - | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80` |
| 1 | `oracolo1@poliba.it` | `ORACLE_ADMIN` | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` |
| 2 | `oracolo2@poliba.it` | `ORACLE_ADMIN` | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` | `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a` |
| 3 | `oracolo3@poliba.it` | `ORACLE_ADMIN` | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` | `0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6` |
| 4 | `rappresentante@poliba.it` | `REPRESENTATIVE` | `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` | `0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a` |
| 5 | `studente1@poliba.it` | `STUDENT` | `0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc` | `0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba` |
| 6 | `studente2@poliba.it` | `STUDENT` | `0x976EA74026E726554dB657fA54763abd0C3a0aa9` | `0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e` |
| 7 | `studente3@poliba.it` | `STUDENT` | `0x14dC79964da2C08b23698B3D3cc7Ca32193d9955` | `0x4bbbf85ce3377467afe5d46f804f221813b2bb87f24d81f60f1fcdbf7cbf4356` |
| 8 | `studente4@poliba.it` | `STUDENT` | `0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f` | `0xdbda1821b80551c9d65939329250298aa3472ba22feea921c0cf5d620ea67b97` |
| 9 | `studente5@poliba.it` | `STUDENT` | `0xa0Ee7A142d267C1f36714E4a8F75612F20a79720` | `0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6` |

---

## 4. Comandi amministrativi

```bash
# cambia ruolo a un utente registrato
docker compose exec backend npm run admin -- set-role <email> <STUDENT|REPRESENTATIVE|ORACLE_ADMIN>

# aggiungi o rimuovi un indirizzo dalla whitelist on-chain dei rappresentanti
docker compose exec backend npm run admin -- whitelist <indirizzo>
docker compose exec backend npm run admin -- unwhitelist <indirizzo>
```
