import React, { useState } from 'react';
import { MARKET_STATES } from '../../config/constants';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { web3Service } from '../../services/web3Service';
import { computeMarketOdds, estimateStakePayout } from '../../domain/market';
import { getPairedWallet } from '../../domain/portfolio';
import { formatAppError } from '../../utils/errorMessages';
import { Card } from '../common/Card';
import { Alert } from '../common/Alert';
import { StakeClosedCard } from './stake/StakeClosedCard';
import { StakeStepper } from './stake/StakeStepper';
import { StakeOutcomeStep } from './stake/StakeOutcomeStep';
import { StakeAmountStep } from './stake/StakeAmountStep';
import { StakeConfirmStep } from './stake/StakeConfirmStep';

export function StakeWidget({ market, initialSide = 'yes', isCreator, isOracle, onStakeSuccess }) {
  const { account, signer, isConnected, isCorrectNetwork, connectWallet, switchNetwork } = useWeb3();
  const { isAuthenticated, user } = useAuth();
  const [step, setStep] = useState(1);
  const [side, setSide] = useState(initialSide);
  const [amount, setAmount] = useState('0.10');
  const [isPending, setIsPending] = useState(false);
  const [confirmedTx, setConfirmedTx] = useState(null);
  const [error, setError] = useState(null);

  const isOpen = market.state === MARKET_STATES.OPEN;
  // stakes are signed only by the wallet paired with the logged-in account
  const pairedWalletAddress = getPairedWallet(user);
  const pairedWallet = pairedWalletAddress.toLowerCase() || null;
  const isPairedWallet = !!account && account.toLowerCase() === pairedWallet;
  const { favorEth, againstEth, totalEth, pctYes, multYes, multNo } = computeMarketOdds(market);
  const winPool = side === 'yes' ? favorEth : againstEth;
  const { amount: numAmt, estPayout, netProfit } = estimateStakePayout({
    winPoolEth: winPool,
    totalPoolEth: totalEth,
    amountEth: amount,
  });

  const handleConfirmStake = async () => {
    if (!signer || !isConnected || !isCorrectNetwork) return;
    setIsPending(true);
    setError(null);
    try {
      const signerAddress = (await signer.getAddress()).toLowerCase();
      if (!pairedWallet || signerAddress !== pairedWallet) {
        setError('Il wallet selezionato non è quello associato al tuo account.');
        return;
      }
      const positionCode = side === 'yes' ? 0 : 1;
      const receipt = await web3Service.stake(market.contractAddress, signer, positionCode, String(numAmt));
      setConfirmedTx(receipt?.hash || '0x');
      if (onStakeSuccess) onStakeSuccess();
    } catch (err) {
      setError(formatAppError(err, 'Transazione di puntata non riuscita.'));
    } finally {
      setIsPending(false);
    }
  };

  if (!isOpen) {
    return <StakeClosedCard market={market} />;
  }

  return (
    <Card className="sticky top-[136px]">
      <StakeStepper step={step} confirmedTx={confirmedTx} />

      <div className="p-[18px] animate-[stepSlide_0.24s_var(--ease-out)]">
        {error && (
          <Alert variant="error" className="mb-3.5">
            {error}
          </Alert>
        )}

        {(isCreator || isOracle) && (
          <Alert variant="warning" className="mb-3.5">
            {isCreator
              ? 'Il creatore del mercato non può effettuare puntate.'
              : 'I membri del comitato Oracle non possono partecipare alle puntate.'}
          </Alert>
        )}

        {step === 1 && (
          <StakeOutcomeStep
            side={side}
            onSelectSide={setSide}
            pctYes={pctYes}
            multYes={multYes}
            multNo={multNo}
            winPool={winPool}
            disabled={isCreator || isOracle}
            onNext={() => setStep(2)}
          />
        )}

        {step === 2 && (
          <StakeAmountStep
            side={side}
            amount={amount}
            onChangeAmount={setAmount}
            multYes={multYes}
            multNo={multNo}
            estPayout={estPayout}
            netProfit={netProfit}
            numAmt={numAmt}
            onBack={() => setStep(1)}
            onNext={() => setStep(3)}
          />
        )}

        {step === 3 && (
          <StakeConfirmStep
            side={side}
            numAmt={numAmt}
            estPayout={estPayout}
            confirmedTx={confirmedTx}
            isAuthenticated={isAuthenticated}
            pairedWallet={pairedWallet}
            pairedWalletAddress={pairedWalletAddress}
            isConnected={isConnected}
            isCorrectNetwork={isCorrectNetwork}
            isPairedWallet={isPairedWallet}
            account={account}
            isPending={isPending}
            onConnectWallet={() => connectWallet().catch(() => {})}
            onSwitchNetwork={() => switchNetwork()}
            onConfirmStake={handleConfirmStake}
            onBack={() => setStep(2)}
            onReset={() => {
              setConfirmedTx(null);
              setStep(1);
            }}
          />
        )}
      </div>
    </Card>
  );
}
