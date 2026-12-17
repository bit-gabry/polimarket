import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useWeb3 } from '../contexts/Web3Context';
import { useToast } from '../contexts/ToastContext';
import { DEPARTMENTS } from '../config/categories';
import { signSiwe } from '../utils/siwe';
import { SUPPORTED_WALLETS } from '../utils/walletProviders';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { SelectDropdown } from '../components/common/SelectDropdown';
import { StepBar } from '../components/common/StepBar';
import { ArrowLeftIcon, ArrowRightIcon, ShieldIcon } from '../components/common/Icons';
import { formatAppError } from '../utils/errorMessages';

const STEPS = [
  [1, null, 'Identity'],
  [2, null, 'Security'],
  [3, null, 'Web3 Wallet'],
];

const ROLES = [
  ['STUDENT', 'Student'],
  ['REPRESENTATIVE', 'Representative'],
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
      setError('Fill in first name, last name, student ID and a valid institutional email.');
      return;
    }
    setStep(2);
  };

  const handleNextStep2 = () => {
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('The passwords do not match.');
      return;
    }
    if (!acceptedTerms) {
      setError('Accept the terms and privacy policy to continue.');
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
        throw new Error('Wallet not connected. Authorize the connection to sign the verification.');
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
      showToast('Account created and wallet linked');
      navigate('/markets');
    } catch (err) {
      setError(formatAppError(err, 'Registration failed.'));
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
          Sign in
        </Link>
        <Link
          to="/register"
          className="text-center py-2 rounded-sub text-sm font-semibold bg-primary text-surface"
        >
          Sign up
        </Link>
      </div>

      <StepBar steps={STEPS} step={step} compact colsClassName="grid-cols-3" className="mb-5" />

      {error && (
        <Alert variant="error" title="Check data" className="mb-4">
          {error}
        </Alert>
      )}

      {step === 1 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              University identity
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Step 1 of 3: Personal details and affiliation
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">First name</label>
              <input
                type="text"
                placeholder="Julia"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Last name</label>
              <input
                type="text"
                placeholder="Brown"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Student ID</label>
              <input
                type="text"
                placeholder="e.g. 765432"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface font-mono"
              />
            </div>
            <div>
              <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Department</label>
              <SelectDropdown
                value={department}
                onChange={setDepartment}
                options={DEPARTMENTS}
                ariaLabel="Department"
                triggerClassName="w-full h-[43px] px-3 text-[14px] font-semibold bg-canvas border border-line border-b-2 rounded-control text-ink hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:bg-surface"
              />
            </div>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
              Institutional email
            </label>
            <input
              type="email"
              placeholder="first.last@email.it"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
            <p className="text-xs text-ink-3 mt-1.5">Enter a valid email address.</p>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Role</label>
            <SelectDropdown
              value={role}
              onChange={setRole}
              options={ROLES}
              ariaLabel="Role"
              triggerClassName="w-full h-[43px] px-3 text-[14px] font-semibold bg-canvas border border-line border-b-2 rounded-control text-ink hover:border-line-strong hover:bg-surface-subtle focus:outline-none focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <Button variant="accent" className="w-full" icon={ArrowRightIcon} onClick={handleNextStep1}>
            Continue
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              Account security
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Step 2 of 3: Protect your profile <b className="text-ink">{email}</b>
            </p>
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Password</label>
            <input
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
            />
          </div>

          <div>
            <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Confirm password</label>
            <input
              type="password"
              placeholder="Repeat password"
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
            <span>I accept the terms and privacy policy.</span>
          </label>

          <div className="grid grid-cols-[auto_1fr] gap-2.5 pt-1">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(1)}>
              Back
            </Button>
            <Button variant="accent" icon={ArrowRightIcon} onClick={handleNextStep2}>
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 animate-[stepSlide_0.24s_var(--ease-out)]">
          <div>
            <h2 className="font-display text-[23px] font-bold tracking-tight text-primary">
              Connect your Web3 wallet
            </h2>
            <p className="text-[13.5px] text-ink-2 mt-1">
              Step 3 of 3: mandatory, the wallet is linked to the profile with a signature
            </p>
          </div>

          <div className="space-y-2">
            {SUPPORTED_WALLETS.map(({ code, name }) => (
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
                  {walletChoice === code ? 'Selected' : 'Choose'}
                </span>
              </button>
            ))}
          </div>

          <p className="text-xs text-ink-3">
            If the wallet is already registered to another account, creation is blocked.
          </p>

          <div className="grid grid-cols-[auto_1fr] gap-2.5">
            <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
              Back
            </Button>
            <Button
              variant="accent"
              icon={ShieldIcon}
              isLoading={isLoading}
              onClick={handleRegister}
            >
              Sign and register
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}