import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useWeb3 } from '../../contexts/Web3Context';
import { Button } from '../../components/common/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Alert } from '../../components/common/Alert';
import { WalletIcon, UserIcon } from '../../components/common/Icons';

export function LoginPage() {
  const { login, signInWithEthereum } = useAuth();
  const { account, signer, isConnected, connectWallet } = useWeb3();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const from = location.state?.from?.pathname || '/markets';

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed. Please verify institutional credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSiweLogin = async () => {
    if (!isConnected) {
      await connectWallet();
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await signInWithEthereum(account, signer);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Sign-In with Ethereum failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto my-12 space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-white tracking-tight">
          Sign In to PoliMarket
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          University credentials simulation paired with Ethereum Sepolia wallet.
        </p>
      </div>

      {error && <Alert variant="error" title="Authentication Error">{error}</Alert>}

      <Card>
        <CardContent className="space-y-6 pt-6">
          <form onSubmit={handleEmailLogin} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Institutional Email
              </label>
              <input
                type="email"
                required
                placeholder="name@studenti.poliba.it"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">
                Password
              </label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={isLoading}
            >
              Sign In with Institutional ID
            </Button>
          </form>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-slate-800"></div>
            <span className="flex-shrink mx-4 text-xs text-slate-500 uppercase">Or</span>
            <div className="flex-grow border-t border-slate-800"></div>
          </div>

          <Button
            type="button"
            variant="outline"
            icon={WalletIcon}
            className="w-full"
            isLoading={isLoading}
            onClick={handleSiweLogin}
          >
            {!isConnected ? 'Connect Wallet (SIWE)' : 'Sign In with Ethereum (SIWE)'}
          </Button>

          <p className="text-center text-xs text-slate-400">
            Don't have an institutional profile?{' '}
            <Link to="/register" className="text-brand-400 hover:text-brand-300 font-semibold">
              Register here
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
