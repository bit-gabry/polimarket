# Simulatore di puntate in tempo reale

Questo documento spiega come avviare, configurare e fermare
`backend/scripts/simulate-bets.js`.

Lo script genera un flusso continuo di puntate **on-chain** sui mercati attivi
della piattaforma locale. Non scrive direttamente nel database: invia vere
transazioni alla chain Hardhat, poi l'ingestion engine aggiorna PostgreSQL,
Redis e la UI.

> Lo script è pensato solo per la chain Hardhat locale (`chainId 31337`) e usa
> gli ETH di test degli account #5–#19. Non usarlo su una rete reale.

I comandi sono scritti su una riga sola per funzionare sia in PowerShell sia in
bash.

---

## 1. Prerequisiti

Prima di avviare il simulatore servono:

1. stack Docker attivo;
2. contratti deployati e backend in esecuzione;
3. database migrato e seed eseguito;
4. almeno un mercato in stato `OPEN` con deadline futura.

Controlla lo stato:

```bash
docker compose ps
```

Devono essere attivi almeno `blockchain`, `postgres`, `redis`, `backend` e
`ingestion`. I servizi `contracts`, `migrate` e `seed` sono one-shot: è normale
vederli `Exited (0)`.

Se hai appena riavviato il container `blockchain`, la chain è vuota: serve un
reset completo prima di continuare.

```bash
docker compose down -v
docker compose up -d --build
```

Attenzione: `down -v` cancella anche database e volumi. Usalo solo quando vuoi
ripartire da zero.

---

## 2. Portare lo script nel container backend

Il file si trova in:

```text
backend/scripts/simulate-bets.js
```

Il container backend non lo vede finché non lo copi o non ricostruisci
l'immagine.

### Opzione A — copia a caldo, senza rebuild

```bash
docker compose cp backend/scripts/simulate-bets.js backend:/app/scripts/simulate-bets.js
```

Questa copia si perde se il container backend viene ricreato.

### Opzione B — rebuild dell'immagine

```bash
docker compose up -d --build backend
```

Il `Dockerfile` copia tutta la cartella `backend/`, quindi lo script entra
nell'immagine e resta disponibile anche dopo un recreate.

---

## 3. Attivare il simulatore

Non c'è un interruttore nella UI: il simulatore è **attivo finché il processo è
in esecuzione**.

```bash
docker compose exec backend node scripts/simulate-bets.js
```

All'avvio vedrai un banner simile:

```text
[sim] attivo: 15 wallet (#5..#19), intervallo 700 ms, importi 0.01-0.4 ETH
[sim] RPC http://blockchain:8545
[sim] profilo SÌ netto   -> #3 "Occupazione aule studio DEI"
[sim] SÌ 0.127 ETH · 0x9965…A4dc · SÌ netto · #3 "Occupazione aule studio DEI" · pool SÌ 68.4% / NO 31.6%
```

Lo script continua finché non lo fermi con **Ctrl+C**.

---

## 4. Configurazione

Tutti i parametri sono variabili d'ambiente passate con `-e`.

| Variabile | Default | Descrizione |
| --- | --- | --- |
| `BET_INTERVAL_MS` | `700` | pausa base tra due puntate |
| `BET_MIN_ETH` | `0.01` | importo minimo di ogni puntata |
| `BET_MAX_ETH` | `0.40` | importo massimo |
| `BET_WALLETS` | `15` | quanti wallet usare, a partire da #5 (max 15) |
| `MARKET_REFRESH_MS` | `5000` | ogni quanto rileggere i mercati attivi |
| `RUN_ONCE` | non impostata | `RUN_ONCE=1` fa una sola puntata e termina |

Esempi:

```bash
# flusso più veloce e puntate più grandi
docker compose exec -e BET_INTERVAL_MS=350 -e BET_MIN_ETH=0.02 -e BET_MAX_ETH=0.8 backend node scripts/simulate-bets.js

# solo 5 wallet, puntate piccole
docker compose exec -e BET_WALLETS=5 -e BET_MIN_ETH=0.005 -e BET_MAX_ETH=0.05 backend node scripts/simulate-bets.js

# una sola puntata, poi esce
docker compose exec -e RUN_ONCE=1 backend node scripts/simulate-bets.js
```

---

## 5. Come vengono scelte le puntate

A ogni mercato viene assegnato uno dei quattro profili:

| Profilo | Tendenza del pool |
| --- | --- |
| `SÌ netto` | circa 85% SÌ / 15% NO |
| `SÌ` | circa 65% SÌ / 35% NO |
| `NO netto` | circa 15% SÌ / 85% NO |
| `NO` | circa 35% SÌ / 65% NO |

Le prime due puntate di ogni mercato sono una per lato: in questo modo nessun
mercato resta al 100% SÌ o 100% NO. Dopo le prime due, il profilo sbilancia
progressivamente il volume verso il lato previsto.

Il simulatore **non decide l'esito finale** del mercato: modifica il pool e
quindi le quote. La risoluzione resta compito degli oracle.

---

## 6. Verifica che funzioni

### Log del simulatore

Ogni riga mostra lato, importo, wallet, profilo, mercato e percentuali del pool
lette direttamente dal contratto.

### Log dell'ingestion

```bash
docker compose logs -f ingestion
```

Qui devono comparire gli eventi di stake importati dalla chain.

### Database

```bash
docker compose exec postgres psql -U user -d polimarket -c "SELECT count(*) AS puntate, sum(amount_staked) AS totale_wei FROM stakes;"
```

Il conteggio deve crescere mentre il simulatore gira.

### UI

Apri il catalogo o un mercato: quote e pool devono aggiornarsi in tempo reale
tramite Socket.IO.

---

## 7. Fermare il simulatore

Premi **Ctrl+C** nel terminale in cui sta girando.

Lo script attende la puntata corrente, chiude il provider e il pool PostgreSQL.

---

## 8. Problemi comuni

### `nessun mercato OPEN con deadline futura: attendo…`

Non ci sono mercati puntabili. Verifica:

```bash
docker compose exec postgres psql -U user -d polimarket -c "SELECT id, contract_address, current_state, deadline FROM markets ORDER BY id;"
```

Crea un mercato dalla UI come rappresentante oppure controlla che la deadline
non sia già passata.

### `Questo simulatore usa le chiavi Hardhat: serve chainId 31337`

Il wallet o il provider punta a un'altra rete. Controlla `RPC_URL` e che la
chain locale sia attiva.

### `Deadline elapsed` o `Market closed`

Il mercato è scaduto o è stato chiuso tra la lettura e la transazione. Lo script
salta la puntata e ricarica la lista.

### La chain cambia ma database e UI no

L'ingestion non sta girando o è indietro:

```bash
docker compose ps ingestion
docker compose logs -f ingestion
```

La blockchain è la fonte di verità; PostgreSQL, Redis e UI sono aggiornati
dall'ingestion.

### Dopo un rebuild lo script non c'è più

Hai usato la copia a caldo e il container è stato ricreato. Ricopia il file
oppure usa il rebuild:

```bash
docker compose up -d --build backend
```

### Il servizio `contracts` esce con errore

La chain è stata riavviata senza azzerare i volumi. Serve un reset completo:

```bash
docker compose down -v
docker compose up -d --build
```

---

## 9. Riepilogo rapido

```bash
# 1. stack attivo
docker compose up -d

# 2. script nel container
docker compose cp backend/scripts/simulate-bets.js backend:/app/scripts/simulate-bets.js

# 3. simulatore attivo
docker compose exec backend node scripts/simulate-bets.js

# 4. stop
# Ctrl+C
```
