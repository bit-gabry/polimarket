import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { ArrowRightIcon } from '../components/common/Icons';

export function LoginPage() {
  const { login } = useAuth();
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
      setError(err.message || 'Accesso non riuscito. Verifica le credenziali istituzionali.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 p-1 gap-1 border border-line rounded-control bg-canvas mb-5">
        <Link
          to="/login"
          className="text-center py-2 rounded-sub text-sm font-semibold bg-primary text-surface"
        >
          Accedi
        </Link>
        <Link
          to="/register"
          className="text-center py-2 rounded-sub text-sm font-semibold text-ink-2 hover:text-ink transition-colors"
        >
          Registrati
        </Link>
      </div>

      {error && (
        <Alert variant="error" title="Errore di autenticazione" className="mb-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleEmailLogin} className="space-y-4">
        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
            Email istituzionale
          </label>
          <input
            type="email"
            required
            placeholder="nome.cognome@email.it"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface transition-colors"
          />
        </div>

        <div>
          <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
            Password
          </label>
          <input
            type="password"
            required
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface transition-colors"
          />
        </div>

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          icon={ArrowRightIcon}
          isLoading={isLoading}
        >
          Accedi
        </Button>
      </form>
    </div>
  );
}
