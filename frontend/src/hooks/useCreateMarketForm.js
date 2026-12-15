import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { marketService } from '../services/marketService';
import { configService } from '../services/configService';
import { assertCanPublish, publishDraft, publicationSurelyFailed } from '../services/publishDraft';
import { useToast } from '../contexts/ToastContext';
import { useWeb3 } from '../contexts/Web3Context';
import { MARKET_STATES } from '../config/constants';
import { formatAppError } from '../utils/errorMessages';
import { toLocalDateTimeInput } from '../utils/dateUtils';
import { proposalMetadataHash, validateMarketSchedule, ZERO_BYTES32 } from '../domain/proposal';

// the only payout strategy allow-listed on the MarketFactory
const DISTRIBUTION_LABEL = 'Parimutuel (proporzionale al pool)';

/**
 * State machine and on-chain publication workflow for the 4-step market proposal wizard.
 * Handles draft creation, `MarketFactory.createMarket()`, and rollback deletion on failure.
 */
export function useCreateMarketForm() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { account, signer } = useWeb3();

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('studio');
  const [description, setDescription] = useState('');
  const [metric, setMetric] = useState('');
  const [thresholdPct, setThresholdPct] = useState('70');
  const [deadline, setDeadline] = useState(() => toLocalDateTimeInput(7));
  const [trialStart, setTrialStart] = useState(() => toLocalDateTimeInput(9));
  const [trialEnd, setTrialEnd] = useState(() => toLocalDateTimeInput(23));
  const [resolutionDeadline, setResolutionDeadline] = useState(() => toLocalDateTimeInput(27));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const targetThreshold = Math.round((Number(thresholdPct) || 70) * 100);
  const computedHash =
    title && description
      ? proposalMetadataHash({ title, description, targetThreshold })
      : ZERO_BYTES32;

  const previewMarket = {
    id: 'preview',
    title: title.trim() || 'Nuova proposta di prova policy nel Campus Orabona',
    category,
    state: MARKET_STATES.OPEN,
    metric: metric.trim() || 'Indicatore di utilizzo PoliBa',
    thresholdLabel: `Soglia ≥ ${thresholdPct || 70}%`,
    targetThreshold: (Number(thresholdPct) || 70) * 100,
    totalInFavor: '1000000000000000000',
    totalAgainst: '1000000000000000000',
    totalPool: '2000000000000000000',
  };

  const goToStep = (targetStep, { requireMetric = false } = {}) => {
    if (targetStep > 1 && !title.trim()) {
      setError('Inserisci prima il titolo della proposta.');
      return;
    }
    if (requireMetric && !metric.trim()) {
      setError('Specifica l’indicatore misurato.');
      return;
    }
    setError(null);
    setStep(targetStep);
  };

  const handlePublish = async () => {
    setError(null);
    const schedule = validateMarketSchedule({
      deadline,
      trialStart,
      trialEnd,
      resolutionDeadline,
    });
    if (!schedule.valid) {
      setError(schedule.error);
      return;
    }
    const { deadlineTs, startTs, endTs, resTs } = schedule.timestamps;

    if (!signer || !account) {
      setError('Collega il wallet del rappresentante: la pubblicazione va firmata on-chain.');
      return;
    }

    setIsSubmitting(true);
    let draft = null;
    try {
      // 0. wallet whitelisted and deadline in the future, before saving anything
      await assertCanPublish({ deadline: new Date(deadlineTs).toISOString() }, { signer, account });
      // 1. the backend stores the proposal and computes the metadata hash
      const { parimutuelStrategy } = await configService.get();
      ({ draft } = await marketService.createMarketDraft({
        title,
        description,
        target_threshold: targetThreshold,
        category,
        strategy_address: parimutuelStrategy,
        deadline: new Date(deadlineTs).toISOString(),
        trial_start: new Date(startTs).toISOString(),
        trial_end: new Date(endTs).toISOString(),
        resolution_deadline: new Date(resTs).toISOString(),
      }));
      // 2. on-chain market, signed by the representative's wallet
      await publishDraft(draft, { signer, account });
      showToast('Mercato pubblicato on-chain · comparirà nel catalogo tra pochi secondi');
      navigate('/markets');
    } catch (err) {
      const reason = formatAppError(err, 'Impossibile pubblicare la proposta.');
      if (!draft) {
        setError(reason);
      } else if (publicationSurelyFailed(err)) {
        // no market was created: discard the saved proposal, nothing is kept as a draft
        await marketService.deleteDraft(draft.id).catch(() => {});
        setError(`Pubblicazione non riuscita: ${reason} La proposta non è stata salvata: puoi riprovare.`);
      } else {
        setError(
          `Esito della pubblicazione non confermato (${reason}). Controlla il catalogo tra qualche minuto prima di riprovare.`
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    account,
    step,
    setStep,
    goToStep,
    title,
    setTitle,
    category,
    setCategory,
    description,
    setDescription,
    metric,
    setMetric,
    thresholdPct,
    setThresholdPct,
    distribution: DISTRIBUTION_LABEL,
    deadline,
    setDeadline,
    trialStart,
    setTrialStart,
    trialEnd,
    setTrialEnd,
    resolutionDeadline,
    setResolutionDeadline,
    isSubmitting,
    error,
    setError,
    computedHash,
    previewMarket,
    handlePublish,
  };
}
