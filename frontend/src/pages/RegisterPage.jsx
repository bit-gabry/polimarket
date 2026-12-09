import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { POLIBA_DEPARTMENTS } from '../config/categories';
import { USER_ROLES } from '../config/constants';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { ArrowLeftIcon, ArrowRightIcon, ShieldIcon } from '../components/common/Icons';

const STEPS = [
  [1, '1. Identità PoliBa'],
  [2, '2. Sicurezza'],
  [3, '3. Wallet Web3'],
];

const WALLETS = [
  ['MM', 'MetaMask'],
  ['CB', 'Coinbase Wallet'],
  ['RB', 'Rabby'],
];

export function RegisterPage() {
  const { register, signInWithEthereum } = useAuth();
  const { connectWallet } = useWeb3();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState(POLIBA_DEPARTMENTS[0]);
  const [role, setRole] = useState(USER_ROLES.STUDENT);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [walletChoice, setWalletChoice] = useState('MM');
  const [isLoading, setIsLoading] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [error, setError] = useState(null);

  const handleNextStep1 = () => {
    setError(null);
    if (!firstName.trim() || !lastName.trim() || !studentId.trim() || !email.includes('@')) {
      setError('Compila nome, cognome, matricola e email istituzionale valida.');
      return;
    }
    setStep(2);
  };

  const handleNextStep2 = () => {
    setError(null);
    if (password.length < 8) {
      setError('La password deve contenere almeno 8 caratteri.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Le password non coincidono.');
      return;
    }
    if (!acceptedTerms) {
      setError('Accetta il regolamento PoliBa per proseguire.');
      return;
    }
    setStep(3);
  };

  const submitRegistration = async (withWallet) => {
    setIsLoading(true);
    setError(null);
    let created = accountCreated;
    try {
      if (!created) {
        await register({
          email,
          password,
          firstName,
          lastName,
          studentId,
        });
        created = true;
        setAccountCreated(true);
      }

      if (withWallet) {
        // Always connect the selected provider: the browser may inject another
        // wallet by default (e.g. MetaMask when the user picks Rabby).
        const connected = await connectWallet(walletChoice);
        if (!connected?.account || !connected?.signer) {
          throw new Error('Wallet non connesso. Autorizza la connessione per firmare la verifica.');
        }
        await signInWithEthereum(connected.account, connected.signer);
      }

      showToast(withWallet ? 'Account creato e wallet collegato' : 'Account PoliBa creato con successo');
      navigate('/markets');
    } catch (err) {
      const message = err?.message || 'Registrazione non riuscita.';
      setError(
        created
          ? `Account creato, ma il wallet non è stato collegato: ${message} Puoi riprovare o collegarlo dal profilo.`
          : message
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div>
      <div className="grid grid-cols-2 p-1 gap-1 border border-line rounded-control bg-canvas mb-5">
        <Link
          to="/login"
          className="text-center py-2 rounded-sub text-sm font-semibold text-ink-2 hover:text-ink transition-colors"
        >
          Accedi
        </Link>
        <Link
          to="/register"
          className="text-center py-2 rounded-sub text-sm font-semibold bg-primary text-surface"
        >
          Registrati
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2.5 mb-5">
        {STEPS.map(([n, label]) => (
          <div key={n} className="flex flex-col gap-1.5">
            <div
              className={`h-1.5 rounded-pill transition-colors ${
                step === n ? 'bg-brand-500' : step > n ? 'bg-favor' : 'bg-surface-subtle'
              }`}
            />
            <span
              className={`font-mono text-[11px] font-bold ${
                step === n ? 'text-brand-500' : step > n ? 'text-favor' : 'text-ink-3'
              }`}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      {error && (
        <Alert variant="error" title="Verifica dati" className="mb-4">
          {error}
        </Alert>
      )}

      {step === 1 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              Identità universitaria
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Passaggio 1 di 3 · Verifica l&apos;appartenenza al Politecnico di Bari
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Nome</label>
              <input
                type="text"
                placeholder="Giulia"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Cognome</label>
              <input
                type="text"
                placeholder="Lorusso"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Matricola</label>
              <input
                type="text"
                placeholder="es. 765432"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface font-mono"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Ruolo</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full h-[43px] px-3 text-[14px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
              >
                <option value={USER_ROLES.STUDENT}>Studente</option>
                <option value={USER_ROLES.REPRESENTATIVE}>Rappresentante</option>
                <option value={USER_ROLES.ORACLE_ADMIN}>Membro Oracle</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Email istituzionale
            </label>
            <input
              type="email"
              placeholder="nome.cognome@studenti.poliba.it"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
            <p className="text-xs text-ink-3 mt-1.5">
              Sono ammessi indirizzi <b className="text-ink-2">@poliba.it</b> e <b className="text-ink-2">@studenti.poliba.it</b>
            </p>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Dipartimento PoliBa
            </label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full h-[43px] px-3 text-[14px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            >
              {POLIBA_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <Button variant="accent" className="w-full" icon={ArrowRightIcon} onClick={handleNextStep1}>
            Continua
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              Sicurezza account
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Passaggio 2 di 3 · Proteggi il tuo profilo <b className="text-ink">{email}</b>
            </p>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Password</label>
            <input
              type="password"
              placeholder="Minimo 8 caratteri"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Conferma password</label>
            <input
              type="password"
              placeholder="Ripeti la password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <label className="flex items-start gap-2.5 text-[13px] text-ink-2 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-1 accent-brand-500"
            />
            <span>
              Accetto il regolamento delle prove policy del Politecnico di Bari e la verifica trasparente su rete Sepolia.
            </span>
          </label>

          <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(1)}>
              Indietro
            </Button>
            <Button variant="accent" icon={ArrowRightIcon} onClick={handleNextStep2}>
              Continua
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              Collega il wallet Web3
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Passaggio 3 di 3 · Necessario per puntare e riscuotere le vincite
            </p>
          </div>

          <div className="space-y-2">
            {WALLETS.map(([code, name]) => (
              <button
                key={code}
                type="button"
                onClick={() => setWalletChoice(code)}
                className={`flex items-center justify-between gap-3 w-full border border-b-2 px-3.5 py-3 rounded-control text-sm font-semibold text-left transition-all ${
                  walletChoice === code
                    ? 'border-brand-500 bg-brand-50'
                    : 'border-line bg-surface hover:border-primary hover:bg-primary-soft'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span
                    className={`w-8 h-8 rounded-sub font-mono font-bold text-xs flex items-center justify-center text-surface ${
                      walletChoice === code ? 'bg-brand-500' : 'bg-primary'
                    }`}
                  >
                    {code}
                  </span>
                  {name}
                </span>
                <span className={`text-xs font-bold ${walletChoice === code ? 'text-brand-500' : 'text-ink-3'}`}>
                  {walletChoice === code ? 'Selezionato' : 'Scegli'}
                </span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-[auto_1fr] gap-2.5">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
              Indietro
            </Button>
            <Button
              variant="accent"
              icon={ShieldIcon}
              isLoading={isLoading}
              onClick={() => submitRegistration(true)}
            >
              Firma SIWE e completa
            </Button>
          </div>

          <Button
            variant="ghost"
            className="w-full border border-line"
            disabled={isLoading}
            onClick={() => submitRegistration(false)}
          >
            Salta per ora e collega dopo
          </Button>
        </div>
      )}
    </div>
  );
}
