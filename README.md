# PoliMarket

Prediction market per la governance partecipativa del Politecnico di Bari.
L'intera applicazione gira su una **rete Hardhat locale** (chainId `31337`):
nessun servizio esterno, nessuna chiave reale, nessun deploy su Sepolia.

```
Browser (http://localhost)
   │  SPA React  ──────────────►  API REST + Socket.IO  (http://localhost:5001)
   │                                   │            │
   │                                   ▼            ▼
   │                              PostgreSQL      Redis
   │                              (read model)   (odds, coda Keeper)
   │
   └── wallet EIP-1193 ───────►  Hardhat node (http://localhost:8545)
                                       ▲
                          contratti deployati una volta
                                       ▲
                         ingestion ────┘  chain → PostgreSQL/Redis
                         keeper    ──────  chiude i mercati scaduti
```

---

## 1. Prerequisiti

- **Docker Desktop** (Windows/macOS) oppure Docker Engine + Compose v2 (Linux).
- Almeno **4 GB di RAM** liberi per Docker.
- Un wallet browser compatibile EIP-1193 per le transazioni:
  MetaMask, Rabby o Coinbase Wallet. Serve solo per firmare; la consultazione
  dell'app funziona anche senza wallet.
- **Node.js non è richiesto sull'host**: build, test e migrazioni girano nei
  container.

Porte usate (devono essere libere):

| Porta | Servizio |
| --- | --- |
| `80` | frontend (`http://localhost`) |
| `5001` | API REST + Socket.IO |
| `8545` | nodo Hardhat (RPC) |
| `5432` | PostgreSQL |
| `6379` | Redis |
| `8080` | Adminer (UI PostgreSQL) |
| `8081` | Redis Commander (UI Redis) |
| `5050` | pgAdmin |

---

## 2. Avvio da zero

Da qualunque macchina con Docker:

```bash
git clone <url-del-repository> polimarket
cd polimarket

# build di tutte le immagini e avvio dello stack
docker compose up -d --build

# i one-shot devono risultare Exited (0): ps -a mostra anche i container terminati
docker compose ps -a
```

Alla prima esecuzione:

1. parte il nodo **Hardhat** (`blockchain`, healthcheck su `8545`);
2. il servizio **contracts** deploya `ParimutuelStrategy` e `MarketFactory`;
3. **migrate** crea lo schema PostgreSQL;
4. partono **backend**, **ingestion**, **keeper** e **frontend**.

Controllo rapido:

```bash
curl http://localhost:5001/health
# {"status":"ok"}

curl http://localhost:5001/config
# {"chainId":31337,"marketFactory":"0xe7f1...","parimutuelStrategy":"0x5FbD...","rpcUrl":"http://localhost:8545"}
```

Poi apri **http://localhost**.

I servizi `contracts` e `migrate` devono terminare con codice `0`; è normale
che restino nello stato `Exited (0)`. Se `contracts` esce con errore, vedi la
sezione [Problemi comuni](#9-problemi-comuni).

### Configurazione opzionale (`.env`)

Lo stack funziona senza `.env`: `docker-compose.yaml` contiene già i default
locali. Per personalizzare, crea un `.env` nella radice (non committarlo):

```dotenv
POSTGRES_USER=user
POSTGRES_PASSWORD=password
POSTGRES_DB=polimarket

PORT=5001
FRONTEND_PORT=80

# consigliato: evita che le sessioni decadano al riavvio del backend
# JWT_SECRET=<almeno-32-caratteri>
```

> La porta del backend è cablata nel bundle frontend (`5001`). Se la cambi,
> aggiorna anche `frontend/src/config/constants.js` e ricostruisci il frontend.

---

## 3. Dati demo e account

Il servizio `seed` viene eseguito **automaticamente a ogni `docker compose up`**,
dopo le migrazioni e il deploy dei contratti. Crea o aggiorna gli utenti demo,
associa i wallet Hardhat e mette in whitelist il rappresentante. È idempotente:
puoi rilanciarlo senza duplicare nulla.

```bash
# esecuzione manuale (facoltativa)
docker compose run --rm --no-deps seed
# oppure, con lo stack già attivo
docker compose exec backend npm run admin -- seed
```

Gli account hanno tutti password **`12345678`**, wallet già associato e
dipartimento assegnato automaticamente tra `DEI`, `DMMM`, `DIF`, `DICATECH` e
`ARCOD`:

| Email | Ruolo | Wallet Hardhat | Indirizzo |
| --- | --- | --- | --- |
| `oracolo1@poliba.it` | `ORACLE_ADMIN` | #1 | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` |
| `oracolo2@poliba.it` | `ORACLE_ADMIN` | #2 | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` |
| `oracolo3@poliba.it` | `ORACLE_ADMIN` | #3 | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` |
| `rappresentante@poliba.it` | `REPRESENTATIVE` | #4 | `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` |
| `studente1@poliba.it` | `STUDENT` | #5 | `0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc` |
| `studente2@poliba.it` | `STUDENT` | #6 | `0x976EA74026E726554dB657fA54763abd0C3a0aa9` |
| `studente3@poliba.it` | `STUDENT` | #7 | `0x14dC79964da2C08b23698B3D3cc7Ca32193d9955` |
| `studente4@poliba.it` | `STUDENT` | #8 | `0x23618e81E3f5cdF7f54C3d65f7FBc0aBf5B21E8f` |
| `studente5@poliba.it` | `STUDENT` | #9 | `0xa0Ee7A142d267C1f36714E4a8F75612F20a79720` |

Gli indirizzi degli oracoli vengono letti direttamente da `MarketFactory`, quindi
seguono sempre il registro deployato nei contratti. Il wallet #4 è anche
**whitelisted on-chain** come rappresentante, quindi può pubblicare mercati.

Il wallet #0 (`0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`) è l'**admin
on-chain** e il firmatario usato dal backend: non è un utente della piattaforma,
perché il ruolo `ADMIN` non esiste nel database.

### Chiavi private di test

Sono le chiavi pubbliche standard di Hardhat. **Non usarle mai su una rete
reale**: servono solo per importare gli account nel wallet browser.

| # | Uso | Chiave privata |
| --- | --- | --- |
| 0 | admin / deployer | `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80` |
| 1 | oracolo 1 | `0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d` |
| 2 | oracolo 2 | `0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a` |
| 3 | oracolo 3 | `0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6` |
| 4 | rappresentante | `0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a` |
| 5 | studente 1 | `0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba` |
| 6 | studente 2 | `0x92db14e403b83dfe3df233f83dfa3a0d7096f21ca9b0d6d6b8d88b2b4ec1564e` |
| 7 | studente 3 | `0x4bbbf85ce3377467afe5d46f804f221813b2bb87f24d81f60f1fcdbf7cbf4356` |
| 8 | studente 4 | `0xdbda1821b80551c9d65939329250298aa3472ba22feea921c0cf5d620ea67b97` |
| 9 | studente 5 | `0x2a871d0798f97d79848a013d4936a73bf4cc922c825d33c1cf7073dff6d409c6` |

In MetaMask o Rabby: **Import account → Private key**. Ogni account ha 10.000
ETH di test.

### Comandi amministrativi

Registrazione e associazione del wallet sono libere; ruoli e whitelist on-chain
sono invece decisi dall'amministrazione:

```bash
# cambia ruolo a un utente già registrato
docker compose exec backend npm run admin -- set-role <email> ORACLE_ADMIN

# abilita on-chain un indirizzo (l'admin è l'account #0)
docker compose exec backend npm run admin -- whitelist <address>
docker compose exec backend npm run admin -- whitelist <address> --remove

# ruolo REPRESENTATIVE + whitelist del wallet già associato all'utente
docker compose exec backend npm run admin -- promote-representative <email>
```

Dopo un cambio di ruolo l'utente deve **effettuare di nuovo il login**: il
ruolo è dentro il JWT.

---

## 4. Configurare il wallet (Hardhat)

L'app prova ad aggiungere/cambiare rete automaticamente alla connessione. In
alternativa, aggiungi la rete a mano:

| Campo | Valore |
| --- | --- |
| Network name | `Hardhat Localhost` |
| RPC URL | `http://127.0.0.1:8545` |
| Chain ID | `31337` |
| Currency symbol | `ETH` |
| Block explorer | *(vuoto)* |

Se compare un errore di rete o di firma, verifica che il wallet sia su
**chainId 31337** e che l'account selezionato sia quello atteso (es. #4 per
pubblicare un mercato).

---

## 5. Percorso completo nell'interfaccia

### Registrazione e associazione wallet

1. Apri `http://localhost` → vieni reindirizzato a `/login`.
2. Vai su `/register`, crea un account (email/password, minimo 8 caratteri).
   Ogni nuovo account nasce `STUDENT`.
3. Da `/profile` collega il wallet e firma il messaggio **SIWE** per
   associarlo all'account. L'indirizzo viene normalizzato EIP-55.

### Pubblicare un mercato (rappresentante)

1. Accedi con `rappresentante@poliba.it` / `12345678` (o con un utente
   promosso con `promote-representative`).
2. Collega il wallet #4.
3. Vai su `/create`, compila le 4 fasi e premi **Firma e pubblica proposta**.
4. Il frontend:
   - crea una **bozza off-chain** (`POST /markets`) con il `metadata_hash`
     calcolato dal backend;
   - chiede al wallet di firmare `createMarket(...)` sulla `MarketFactory`.
5. L'**ingestion** collega il mercato creato alla bozza tramite
   `metadata_hash` e lo rende visibile in `/markets` in 1–2 secondi.

Se la firma on-chain viene rifiutata, la bozza resta salvata e può essere
ripubblicata dal Profilo.

### Scommettere, risolvere, riscuotere

1. Apri un mercato da `/markets/:id`.
2. Con un wallet qualsiasi scegli **A favore** o **Contro** e firma
   `stakeInFavor()` / `stakeAgainst()`.
3. Alla scadenza delle puntate il **Keeper** chiama `closeMarket()` da solo
   (circa 15 s dopo il `deadline`, senza intervento manuale) → stato `PENDING`.
4. Dopo la fine della prova, **2 oracoli su 3** firmano `attest(...)` →
   stato `RESOLVED` (o `CANCELLED` se il lato vincente è vuoto).
5. I vincitori firmano `claim()` per ritirare la vincita; in caso di
   cancellazione entrambi i lati vengono rimborsati.

> Le date della procedura guidata hanno granularità **giornaliera**, quindi il
> ciclo completo da UI richiede giorni. Per verificare subito l'intero ciclo
> (chiusura Keeper, quorum, payout) usa il test end-to-end della sezione 8.

---

## 6. Contratti deployati

Su una chain Hardhat nuova gli indirizzi sono deterministici:

| Contratto | Indirizzo |
| --- | --- |
| `MarketFactory` | `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512` |
| `ParimutuelStrategy` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` |
| Oracoli (committee) | `0x7099…79C8`, `0x3C44…93BC`, `0x90F7…b906` |
| Admin / deployer | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` |

La fonte autorevole è `shared/deployments/localhost.json`, montata nei
container. Il backend la espone con `GET /config`; il frontend non ha più
indirizzi cablati nel bundle.

Se la chain viene riavviata senza reset dei volumi, `contracts` si ferma e
chiede un reset completo: è voluto, per non riusare indirizzi di una chain
diversa.

Il comitato oracoli è un array fisso di 3 indirizzi impostato nel costruttore
della Factory (Signer #1-#3 in locale, `ORACLE_ADDRESSES` altrove). Il servizio
`seed` legge direttamente questi indirizzi dal contratto, quindi utenti Oracle
nel database e registro on-chain restano allineati.

---

## 7. Comandi operativi

```bash
# stato e log
docker compose ps -a
docker compose logs -f backend ingestion keeper

# reset completo: cancella chain, database e cache
docker compose down -v
docker compose up -d --build

# ricostruire solo un servizio
docker compose up -d --build frontend
docker compose up -d --build backend

# fermare tutto senza perdere i dati
docker compose down
```

Ricorda: **la chain Hardhat vive in memoria**. Un semplice `docker compose
down` (senza `-v`) e poi `up` riavvia il nodo con una chain vuota mentre
PostgreSQL/Redis conservano i dati vecchi. Dopo un riavvio del nodo usa sempre
`down -v`.

---

## 8. Test

Tutto dentro i container, dall'host non serve Node.

### Backend (unit + API)

```bash
docker compose exec backend npm test
```

Atteso: **58 pass, 2 skip** (i test di integrazione Redis/PostgreSQL si
attivano solo con `TEST_REDIS_URL` / `TEST_DATABASE_URL`).

### Contratti Solidity

L'immagine `blockchain` non include la cartella `test`; la si monta al volo.
Disattiva anche il mining a intervallo, che altera i timestamp nei test:

```bash
docker compose run --rm --no-deps \
  -e HARDHAT_MINING_INTERVAL= \
  -v ./blockchain/test:/app/test:ro \
  -v ./shared:/shared:ro \
  blockchain npm test
```

Atteso: **33 passing**.

### Shared payout mirror

```bash
docker compose exec backend node --test /shared/payout.test.js
```

Atteso: **4 pass**.

### End-to-end chain → PostgreSQL → Redis → Keeper

Con lo stack avviato (circa 2 minuti):

```bash
docker compose exec backend npm run e2e
```

Crea bozza e mercato on-chain, scommette, attende la chiusura del Keeper, fa
attestare 2 oracoli su 3, verifica payout e claim:

```
✅ End-to-end OK: chain → PostgreSQL → Redis → Keeper all aligned
```

Esiste anche la suite E2E più ampia (`npm run test:e2e`) con mercati in
parallelo; usa `E2E=1` ed è pensata per l'ambiente di sviluppo.

---

## 9. Problemi comuni

**`contracts` esce con codice 1 / "MarketFactory already deployed"**
La chain è stata riavviata ma i volumi sono vecchi. Reset completo:
`docker compose down -v && docker compose up -d --build`.

**`contracts` resta in attesa**
Il nodo Hardhat non è ancora healthy. Controlla
`docker compose logs blockchain` e che la porta `8545` sia libera.

**La porta 80 è occupata (macOS/AirPlay, IIS, altro)**
Imposta `FRONTEND_PORT=8088` nel `.env` e apri `http://localhost:8088`.
Se cambi la porta, aggiungi l'origine a `FRONTEND_ORIGINS`
(es. `http://localhost:8088`) per CORS e SIWE.

**Il wallet non si connette / "chain non supportata"**
Aggiungi manualmente la rete Hardhat (sezione 4) e verifica il chainId
`31337`. L'app usa EIP-6963: se hai più estensioni, scegli esplicitamente il
wallet nella modale.

**Errore SIWE "invalid EIP-55 address" o "nonce does not belong…"**
L'indirizzo deve essere checksummed e il nonce è legato alla sessione. Esci,
rientra e ripeti l'associazione da `/profile`; non riutilizzare un nonce.

**Sessione scaduta dopo un riavvio del backend**
Senza `JWT_SECRET` l'API genera un segreto casuale a ogni avvio: rifai il
login. Per sessioni persistenti imposta `JWT_SECRET` (≥ 32 caratteri).

**Ho creato il mercato on-chain ma non compare**
Attendi 1–2 s e controlla `docker compose logs -f ingestion`. Se hai resettato
la chain senza `-v`, l'ingestion sta leggendo una chain diversa da quella nel
database: reset completo.

**Il mercato non si chiude alla scadenza**
Il Keeper lavora su tempi reali. Se hai avanzato l'orologio della chain con
`evm_increaseTime`, la coda BullMQ non avanza: usa il test E2E oppure chiama
`closeMarket()` dal wallet dopo la scadenza.

---

## 10. Limiti noti

- Solo **Hardhat locale**: la pipeline Docker non supporta Sepolia né altre
  reti. Gli script opzionali di deploy su Sepolia non fanno parte di questo
  stack.
- La chain non è persistente: ogni riavvio del container `blockchain` richiede
  `docker compose down -v`.
- Il frontend punta al backend su `<hostname>:5001`; cambiare `PORT` richiede
  di aggiornare `frontend/src/config/constants.js` e ricostruire.
- Gli account demo e `seed` funzionano solo su chain Hardhat.
- Le date della UI sono giornaliere: il ciclo completo "in giornata" si prova
  con `npm run e2e`, non dalla procedura guidata.

---

## 11. Struttura del repository

| Percorso | Contenuto |
| --- | --- |
| `docker-compose.yaml` | stack completo: chain, contratti, DB, cache, API, worker, UI |
| `blockchain/` | contratti Solidity, test Hardhat, script di deploy |
| `backend/` | API Express + Socket.IO, migrazioni, ingestion, keeper, script admin |
| `frontend/` | SPA React (build esbuild) servita da Nginx |
| `shared/` | ABI, indirizzi deployati e test vector dei payout condivisi |

Documentazione di dettaglio: `frontend/README.md`, `blockchain/scripts/README.md`,
`shared/README.md`, `backend/src/ingestion/README.md`.
