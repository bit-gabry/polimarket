import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { useMarketEvents } from '../contexts/SocketContext';
import { useWalletBalance } from '../hooks/useWalletBalance';
import { useClipboard } from '../hooks/useClipboard';
import { web3Service } from '../services/web3Service';
import { authService } from '../services/authService';
import { MARKET_STATES } from '../config/constants';
import { Card } from '../components/common/Card';
import { ProfileHeaderCard } from '../components/profile/ProfileHeaderCard';
import { ProfileStatsGrid } from '../components/profile/ProfileStatsGrid';
import { ActivePositionsTable } from '../components/profile/ActivePositionsTable';
import { ClosedPositionsTable } from '../components/profile/ClosedPositionsTable';
import { MovementsTable } from '../components/profile/MovementsTable';
import {
  formatEthAddress,
  formatRoleLabel,
  formatUserDisplayName,
  formatWeiToEth,
  getUserInitials,
} from '../utils/formatters';
import { formatAppError } from '../utils/errorMessages';
import { getPairedWallet, splitPositionsByStatus } from '../domain/portfolio';

export function ProfilePage() {
  const { user, role, portfolio, refreshProfile } = useAuth();
  const { signer } = useWeb3();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('active');
  // claims sent from this page (marketId -> { amount, txHash }), shown at once:
  // the read model catches up later
  const [localClaims, setLocalClaims] = useState({});
  const [movements, setMovements] = useState([]);
  const [claimingId, setClaimingId] = useState(null);

  // Balance of the wallet paired with the account, read from the node through a
  // read-only provider: it does not depend on the account active in the browser wallet.
  const pairedWallet = getPairedWallet(user);
  const { balance: walletBalance, refreshBalance: loadBalance } = useWalletBalance(pairedWallet);
  const { copied, copy } = useClipboard();

  // positions, pools, market states and the paired wallet balance follow the chain
  useMarketEvents(
    (event) => {
      refreshProfile();
      const isOwnStake =
        event?.type === 'stake:confirmed' &&
        String(event.userAddress || '').toLowerCase() === pairedWallet.toLowerCase();
      if (!event || isOwnStake) loadBalance();
    },
    {
      types: ['stake:confirmed', 'odds:updated', 'market:stateChanged'],
    }
  );

  // stakes and claims of the paired wallet, reloaded with the portfolio
  useEffect(() => {
    let active = true;
    authService
      .getMovements()
      .then((data) => {
        if (active) setMovements(data?.movements ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [portfolio]);

  // GET /users/me returns the on-chain positions of the paired wallet.
  const positions = portfolio;
  const fullName = formatUserDisplayName(user, 'Utente');
  const initials = getUserInitials(user);
  const roleLabel = formatRoleLabel(role);
  const { activePositions, closedPositions } = splitPositionsByStatus(positions);

  const handleCopyAddress = () => {
    copy(pairedWallet, {
      successMessage: 'Indirizzo copiato negli appunti',
      errorMessage: 'Impossibile copiare l’indirizzo',
    });
  };

  const handleClaim = async (position) => {
    if (!signer) {
      showToast('Collega il wallet per riscuotere la vincita');
      return;
    }
    setClaimingId(position.marketId);
    try {
      const { receipt, amount } = await web3Service.claim(position.contractAddress, signer);
      const paid = amount === null ? null : amount.toString();
      setLocalClaims((prev) => ({
        ...prev,
        [position.marketId]: { amount: paid, txHash: receipt.hash },
      }));
      const isRefund = position.state === MARKET_STATES.CANCELLED;
      const what = paid === null ? '' : ` di ${formatWeiToEth(paid, 4)} ETH`;
      showToast(
        `${isRefund ? `Rimborso${what} riscosso` : `Vincita${what} riscossa`}, tx ${formatEthAddress(receipt.hash, 8, 6)}`
      );
      loadBalance();
      // the claim reaches the read model after a few blocks
      setTimeout(() => refreshProfile(), 4000);
    } catch (err) {
      showToast(formatAppError(err, 'Errore durante la riscossione.'));
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="max-w-[1020px] mx-auto space-y-[18px]">
      <div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">Profilo</h1>
      </div>

      <ProfileHeaderCard
        fullName={fullName}
        initials={initials}
        role={role}
        roleLabel={roleLabel}
        email={user?.email}
        displayAddress={pairedWallet}
        copied={copied}
        onCopyAddress={handleCopyAddress}
      />

      <ProfileStatsGrid
        walletBalance={walletBalance}
        activeCount={activePositions.length}
        closedCount={closedPositions.length}
      />

      <Card>
        <div className="flex gap-1 px-4 border-b border-line overflow-x-auto">
          {[
            ['active', 'Posizioni attive', activePositions.length],
            ['history', 'Storico & Riscossioni', closedPositions.length],
            ['movements', 'Movimenti', movements.length],
          ].map(([key, label, count]) => {
            const isActive = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`group py-3 px-3.5 text-[13.5px] font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors inline-flex items-center gap-2 ${
                  isActive
                    ? 'text-brand-500 border-brand-500'
                    : 'text-ink-2 border-transparent hover:text-ink'
                }`}
              >
                {label}
                <span
                  className={`font-mono text-[11px] font-bold leading-none px-1.5 py-1 rounded-pill border transition-colors ${
                    isActive
                      ? 'bg-brand-50 text-brand-500 border-brand-100'
                      : 'bg-surface-subtle text-ink-3 border-line group-hover:text-ink-2'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {activeTab === 'active' && <ActivePositionsTable positions={activePositions} />}

        {activeTab === 'history' && (
          <ClosedPositionsTable
            positions={closedPositions}
            localClaims={localClaims}
            movements={movements}
            claimingId={claimingId}
            onClaim={handleClaim}
          />
        )}

        {activeTab === 'movements' && <MovementsTable movements={movements} />}
      </Card>
    </div>
  );
}
