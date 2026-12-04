import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { formatEthAddress } from '../../utils/formatters';
import {
  WalletIcon,
  UserIcon,
  LogOutIcon,
  PlusCircleIcon,
  AlertTriangleIcon,
} from '../common/Icons';

export function Navbar() {
  const { account, isConnected, isConnecting, isCorrectNetwork, connectWallet, disconnectWallet, switchNetwork } = useWeb3();
  const { user, isAuthenticated, role, logout } = useAuth();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    setIsUserMenuOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }) =>
    `px-3.5 py-2 rounded-control text-[14.5px] font-semibold transition-colors inline-flex items-center gap-1.5 ${
      isActive
        ? 'bg-primary text-surface'
        : 'text-ink-2 hover:bg-surface-subtle hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-50 bg-surface border-b border-line">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-7 h-16 flex items-center gap-5">
        <Link to="/" className="inline-flex items-center gap-2.5 text-primary flex-none group">
          <svg className="w-[30px] h-[30px] transition-transform duration-200 group-hover:scale-105" viewBox="0 0 28 28" aria-hidden="true">
            <rect width="28" height="28" rx="7" fill="#132544" />
            <rect x="6.5" y="13.5" width="5.5" height="8" rx="2" fill="#1D5BD6" />
            <rect x="15.5" y="6.5" width="6" height="15" rx="2.2" fill="#15803D" />
          </svg>
          <span className="font-display text-[21px] font-bold tracking-tight text-primary leading-none">
            PoliMarket
          </span>
          <span className="hidden sm:inline-block font-mono text-[11px] font-bold tracking-wider px-2.5 py-0.5 rounded-pill bg-brand-50 text-brand-500 border border-brand-100">
            POLIBA
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1.5">
          <NavLink to="/markets" className={navLinkClass}>
            Mercati
          </NavLink>
          {role === 'REPRESENTATIVE' && (
            <NavLink to="/create" className={navLinkClass}>
              <PlusCircleIcon className="w-4 h-4" />
              Crea proposta
            </NavLink>
          )}
        </nav>

        <div className="flex-1" />

        <div className="flex items-center gap-2.5">
          {isConnected && !isCorrectNetwork && (
            <button
              type="button"
              onClick={() => switchNetwork()}
              className="hidden sm:inline-flex items-center gap-1.5 h-[39px] px-3 rounded-control text-xs font-bold bg-against-light text-against border border-against-border border-b-2 hover:bg-against hover:text-surface transition-colors"
            >
              <AlertTriangleIcon className="w-3.5 h-3.5" />
              Passa a Hardhat
            </button>
          )}

          {isConnected ? (
            <div className="inline-flex items-center h-[39px] pl-3 pr-1.5 gap-2 border border-line border-b-2 rounded-control bg-surface">
              <span className={`w-2 h-2 rounded-full ${isCorrectNetwork ? 'bg-favor' : 'bg-brand-500'}`} />
              <WalletIcon className="w-3.5 h-3.5 text-ink-3" />
              <span className="font-mono text-[13px] font-bold text-ink">
                {formatEthAddress(account)}
              </span>
              <button
                type="button"
                onClick={disconnectWallet}
                title="Disconnetti wallet"
                className="p-1 rounded-sub text-ink-3 hover:text-ink hover:bg-surface-subtle transition-colors"
              >
                <LogOutIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <Button
              variant="outline"
              size="sm"
              icon={WalletIcon}
              isLoading={isConnecting}
              onClick={connectWallet}
              className="h-[39px]"
            >
              Collega Wallet
            </Button>
          )}

          {isAuthenticated ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                className="inline-flex items-center gap-2 h-[39px] pl-1.5 pr-3 border border-line border-b-2 rounded-control bg-surface hover:border-line-strong hover:bg-surface-subtle transition-colors"
              >
                <span className="w-[27px] h-[27px] rounded-full bg-primary text-surface font-display font-bold text-[11px] flex items-center justify-center">
                  {(user?.email?.[0] || 'U').toUpperCase()}
                </span>
                <span className="text-[13.5px] font-semibold text-ink hidden sm:inline max-w-[115px] truncate">
                  {user?.email || 'Profilo'}
                </span>
                <Badge variant={role?.toLowerCase()} size="xs">
                  {role}
                </Badge>
              </button>

              {isUserMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-52 bg-surface border border-line-strong border-b-2 rounded-card shadow-lg py-1.5 z-50"
                  onClick={() => setIsUserMenuOpen(false)}
                >
                  <div className="px-4 py-2 border-b border-line text-xs">
                    <p className="text-ink-3">Accesso come</p>
                    <p className="font-bold text-ink truncate">{user?.email}</p>
                  </div>
                  <Link
                    to="/profile"
                    className="flex items-center gap-2 px-4 py-2 text-[13px] font-semibold text-ink-2 hover:bg-surface-subtle hover:text-ink"
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    Profilo &amp; Wallet
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-4 py-2 text-[13px] font-semibold text-against hover:bg-against-light flex items-center gap-2"
                  >
                    <LogOutIcon className="w-3.5 h-3.5" />
                    Esci
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login">
              <Button variant="primary" size="sm" className="h-[39px]">
                Accedi
              </Button>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
