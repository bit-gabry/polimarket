# Legenda Ruoli e Contratti

---

## Mappatura Ruoli e Account

Durante l'esecuzione dello script [`deploy.js`](./deploy.js) su nodo locale (rete Hardhat predefinita), i ruoli vengono assegnati ai primi account generati dalla mnemonica standard:

| Ruolo | Account Hardhat | Indirizzo Pubblico | Descrizione |
|---|---|---|---|
| **Deployer / Admin** | Signer #0 | `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266` | Esegue il deploy, detiene i permessi di amministrazione sulla Factory (`onlyAdmin`). |
| **Oracolo 1** | Signer #1 | `0x70997970C51812dc3A010C7d01b50e0d17dc79C8` | 1° membro del registro oracoli (`oracleRegistry[0]`). |
| **Oracolo 2** | Signer #2 | `0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC` | 2° membro del registro oracoli (`oracleRegistry[1]`). |
| **Oracolo 3** | Signer #3 | `0x90F79bf6EB2c4f870365E785982E1f101E93b906` | 3° membro del registro oracoli (`oracleRegistry[2]`). |
| *Account Utenti / Studenti* | Signer #4+ | `0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65` ... | Disponibili per essere abilitati come Rappresentanti o per piazzare scommesse nei mercati. |

---

## Inserimento rappresentanti

### Dalla UI (Pannello Amministratore)
1. L'Admin accede alla pagina di gestione (`/admin`) della dApp con il wallet `0xf39Fd6...`.
2. Seleziona uno studente registrato sulla piattaforma.
3. Clicca su **"Abilita come Rappresentante"**.
4. MetaMask firma la transazione invocando `setRepresentativeStatus(0x15d34..., true)`. Da quel momento il wallet può creare mercati.

### Tramite Script `addRepresentative.js`
Abilita il Signer #4 (`0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65`) direttamente:
```bash
npx hardhat run scripts/addRepresentative.js --network localhost
```
Lo script recupera l'indirizzo della Factory deployata dal file generato in `deployments/` e invia la transazione firmata dall'Admin.

---

## Deploy su Sepolia

Chiavi e indirizzi si salvano con `hardhat vars`, fuori dalla repo (mai nel `.env`):

```bash
npx hardhat vars set SEPOLIA_RPC_URL        # es. endpoint Infura/Alchemy
npx hardhat vars set SEPOLIA_PRIVATE_KEY    # wallet admin con ETH di Sepolia
npx hardhat vars set ORACLE_ADDRESSES       # 3 indirizzi separati da virgola
npx hardhat run scripts/deploy.js --network sepolia
```

Senza `ORACLE_ADDRESSES` il deploy su Sepolia si ferma: sulle reti locali gli oracoli restano i Signer #1-#3.
`deploy.js` salva anche `chainId` e `deployBlock` (blocco del deploy della Factory, da cui parte l'ingestion).

## Esportazione verso shared/

```bash
npm run export:shared
```

Compila i contratti e scrive in `../shared/` gli ABI, gli indirizzi presenti in `deployments/` e i test vector dei payout.

## Test dei contratti

```bash
cd blockchain
npm test            # suite Hardhat: MarketFactory, CampusMarket, ParimutuelStrategy
npm run coverage    # report in coverage/index.html
```

La suite copre quorum 2 su 3, finestre temporali, esclusioni di creatore e oracoli,
payout e rimborsi, pull payment e reentrancy (`contracts/test/ClaimAttacker.sol`,
usato solo dai test). Copertura: 100% delle istruzioni, circa 99% dei rami.

