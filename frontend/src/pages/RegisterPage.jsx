import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { DEPARTMENTS } from '../config/categories';
import { signSiwe } from '../utils/siwe';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { SelectDropdown } from '../components/common/SelectDropdown';
import { ArrowLeftIcon, ArrowRightIcon, ShieldIcon } from '../components/common/Icons';

const STEPS = [
  [1, '1. Identità'],
  [2, '2. Sicurezza'],
  [3, '3. Wallet Web3'],
];

const WALLETS = [
  ['RB', 'Rabby'],
  ['MM', 'MetaMask'],
  ['CB', 'Coinbase Wallet'],
];

const ROLES = [
  ['STUDENT', 'Studente'],
  ['REPRESENTATIVE', 'Rappresentante'],
  ['ORACLE_ADMIN', 'Oracle'],
];

export function RegisterPage() {
  const { register } = useAuth();
  const { connectWallet } = useWeb3();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState(DEPARTMENTS[0]);
  const [role, setRole] = useState('STUDENT');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [walletChoice, setWalletChoice] = useState('RB');
  const [isLoading, setIsLoading] = useState(false);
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
      setError('Accetta il regolamento delle prove policy per proseguire.');
      return;
    }
    setStep(3);
  };

  const handleRegister = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Registration is mandatory with a wallet: connect the chosen provider,
      // prove ownership with SIWE, then create the account and the pairing in
      // one request. If the wallet is already registered the backend refuses.
      // Always connect the selected provider: the browser may inject another
      // wallet by default (e.g. MetaMask when the user picks Rabby).
      const connected = await connectWallet(walletChoice);
      if (!connected?.account || !connected?.signer) {
        throw new Error('Wallet non connesso. Autorizza la connessione per firmare la verifica.');
      }
      const proof = await signSiwe(connected.account, connected.signer, { anonymous: true });
      await register({
        email,
        password,
        firstName,
        lastName,
        studentId,
        role,
        department,
        walletAddress: proof.account,
        siweMessage: proof.message,
        siweSignature: proof.signature,
      });
      showToast('Account creato e wallet collegato');
      navigate('/markets');
    } catch (err) {
      const isRejected = err?.code === 4001 || err?.code === 'ACTION_REJECTED';
      setError(
        isRejected
          ? 'Firma annullata dal wallet. Puoi riprovare quando vuoi.'
          : err?.shortMessage || err?.message || 'Registrazione non riuscita.'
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
              Passaggio 1 di 3 · Dati anagrafici e affiliazione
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
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Dipartimento</label>
              <SelectDropdown
                value={department}
                onChange={setDepartment}
                options={DEPARTMENTS}
                ariaLabel="Dipartimento"
                triggerClassName="w-full h-[43px] px-3 text-[14px] font-semibold bg-canvas border border-line border-b-2 rounded-control text-ink hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Email istituzionale
            </label>
            <input
              type="email"
              placeholder="nome.cognome@email.it"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
            <p className="text-xs text-ink-3 mt-1.5">Inserisci un indirizzo email valido.</p>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Ruolo</label>
            <SelectDropdown
              value={role}
              onChange={setRole}
              options={ROLES}
              ariaLabel="Ruolo"
              triggerClassName="w-full h-[43px] px-3 text-[14px] font-semibold bg-canvas border border-line border-b-2 rounded-control text-ink hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:bg-surface"
            />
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
            <span>Accetto il regolamento delle prove policy.</span>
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
              Passaggio 3 di 3 · Obbligatorio: il wallet viene associato al profilo con una firma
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

          <p className="text-xs text-ink-3">
            Se il wallet è già registrato su un altro account, la creazione viene bloccata.
          </p>

          <div className="grid grid-cols-[auto_1fr] gap-2.5">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
              Indietro
            </Button>
            <Button
              variant="accent"
              icon={ShieldIcon}
              isLoading={isLoading}
              onClick={handleRegister}
            >
              Firma e registrati
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}