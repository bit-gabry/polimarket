import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useWeb3 } from '../../contexts/Web3Context';
import { Modal } from '../common/Modal';
import { Alert } from '../common/Alert';
import { Button } from '../common/Button';
import { formatEthAddress } from '../../utils/formatters';
import { LiveTicker } from './LiveTicker';
import { Navbar } from './Navbar';

export function AppLayout() {
  const { user } = useAuth();
  const { account } = useWeb3();

  const pairedWallet = user?.walletAddress || user?.wallet_address || '';
  const mismatch = Boolean(
    account && pairedWallet && account.toLowerCase() !== pairedWallet.toLowerCase()
  );
  const mismatchKey = mismatch ? `${account.toLowerCase()}:${pairedWallet.toLowerCase()}` : null;
  const [dismissedKey, setDismissedKey] = useState(null);

  // A new login or a different active wallet shows the warning again.
  useEffect(() => {
    if (!mismatchKey) setDismissedKey(null);
  }, [mismatchKey]);

  const showMismatchWarning = Boolean(mismatchKey) && dismissedKey !== mismatchKey;
  const closeMismatchWarning = () => setDismissedKey(mismatchKey);

  return (
    <div className="flex flex-col min-h-screen bg-canvas text-ink">
      <div className="sticky top-0 z-50 bg-surface">
        <LiveTicker />
        <Navbar />
      </div>
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-7 py-8">
        <Outlet />
      </main>

      <Modal
        isOpen={showMismatchWarning}
        onClose={closeMismatchWarning}
        size="sm"
        title="Wallet non associato"
        subtitle={`Accesso effettuato come ${user?.email || 'utente'}`}
      >
        <Alert variant="warning" className="mb-4">
          <p>Il wallet attualmente selezionato non è quello associato al tuo account.</p>
          <div className="mt-2 space-y-1 font-mono text-xs">
            <div>
              Wallet attivo: <span className="font-bold text-ink">{formatEthAddress(account, 6, 4)}</span>
            </div>
            <div>
              Wallet associato:{' '}
              <span className="font-bold text-ink">{formatEthAddress(pairedWallet, 6, 4)}</span>
            </div>
          </div>
          <p className="mt-2">
            Per operare con il wallet corretto, selezionalo nel provider del browser oppure associa
            il wallet attivo dal profilo.
          </p>
        </Alert>
        <Button variant="primary" className="w-full" onClick={closeMismatchWarning}>
          Ho capito
        </Button>
      </Modal>
    </div>
  );
}
