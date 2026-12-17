import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useWeb3 } from '../../contexts/Web3Context';
import { Modal } from '../common/Modal';
import { Alert } from '../common/Alert';
import { formatEthAddress } from '../../utils/formatters';
import { getPairedWallet } from '../../domain/portfolio';
import { LiveTicker } from './LiveTicker';
import { Navbar } from './Navbar';

export function AppLayout() {
  const { user } = useAuth();
  const { account } = useWeb3();

  const pairedWallet = getPairedWallet(user);
  const mismatch = Boolean(
    account && pairedWallet && account.toLowerCase() !== pairedWallet.toLowerCase()
  );

  return (
    <>
      <div
        className="flex flex-col min-h-screen text-ink"
        inert={mismatch ? true : undefined}
        aria-hidden={mismatch || undefined}
      >
        <div className="sticky top-0 z-50 bg-surface">
          <LiveTicker />
          <Navbar />
        </div>
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-7 py-8">
          <Outlet />
        </main>
      </div>

      <Modal
        isOpen={mismatch}
        size="sm"
        dismissible={false}
        title="Wallet not linked"
        subtitle={`Signed in as ${user?.email || 'user'}`}
      >
        <Alert variant="warning" className="mb-4">
          <p>The currently selected wallet is not the one linked to your account.</p>
          <div className="mt-2 space-y-1 font-mono text-xs">
            <div>
              Active wallet: <span className="font-bold text-ink">{formatEthAddress(account, 6, 4)}</span>
            </div>
            <div>
              Linked wallet:{' '}
              <span className="font-bold text-ink">{formatEthAddress(pairedWallet, 6, 4)}</span>
            </div>
          </div>
          <p className="mt-2">
            Select the address linked to the account in the browser wallet or link
            the active wallet from the profile. The notice disappears when the two addresses match.
          </p>
        </Alert>
      </Modal>
    </>
  );
}
