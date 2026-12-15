import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keccak256, toUtf8Bytes } from 'ethers';
import { marketService } from '../services/marketService';
import { configService } from '../services/configService';
import { assertCanPublish, publishDraft, publicationSurelyFailed } from '../services/publishDraft';
import { useToast } from '../contexts/ToastContext';
import { useWeb3 } from '../contexts/Web3Context';
import { MARKET_STATES } from '../config/constants';
import { CATEGORIES, CAT_LABEL } from '../config/categories';
import { MarketCard } from '../components/markets/MarketCard';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Alert } from '../components/common/Alert';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, ShieldIcon } from '../components/common/Icons';
import { formatAppError } from '../utils/errorMessages';

const WIZARD_STEPS = [
  [1, 'Fase 1', 'Proposta'],
  [2, 'Fase 2', 'Metrica & Soglia'],
  [3, 'Fase 3', 'Calendario'],
  [4, 'Fase 4', 'Revisione & Firma'],
];

const pad = (n) => String(n).padStart(2, '0');

/** Value for <input type="datetime-local"> (local time, minutes), `days` from now. */
const toLocalInput = (days) => {
  const d = new Date(Date.now() + days * 864e5);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const formatLocal = (value) =>
  value ? new Date(value).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : '—';

export function CreateMarketPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { account, signer } = useWeb3();

  const [step, setStep] = useState(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('studio');
  const [description, setDescription] = useState('');
  const [metric, setMetric] = useState('');
  const [thresholdPct, setThresholdPct] = useState('70');
  // the only payout strategy allow-listed on the MarketFactory
  const distribution = 'Parimutuel (proporzionale al pool)';
  const [deadline, setDeadline] = useState(() => toLocalInput(7));
  const [trialStart, setTrialStart] = useState(() => toLocalInput(9));
  const [trialEnd, setTrialEnd] = useState(() => toLocalInput(23));
  const [resolutionDeadline, setResolutionDeadline] = useState(() => toLocalInput(27));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const targetThreshold = Math.round((Number(thresholdPct) || 70) * 100);
  const computedHash =
    title && description
      ? keccak256(
          toUtf8Bytes(
            JSON.stringify({
              title: title.trim(),
              description: description.trim(),
              target_threshold: targetThreshold,
            })
          )
        )
      : '0x0000000000000000000000000000000000000000000000000000000000000000';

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

  const handlePublish = async () => {
    setError(null);
    const deadlineTs = new Date(deadline).getTime();
    const startTs = new Date(trialStart).getTime();
    const endTs = new Date(trialEnd).getTime();
    const resTs = new Date(resolutionDeadline).getTime();

    if ([deadlineTs, startTs, endTs, resTs].some(Number.isNaN)) {
      setError('Compila data e ora di tutte le scadenze.');
      return;
    }
    if (deadlineTs <= Date.now()) {
      setError('La chiusura delle puntate deve essere nel futuro.');
      return;
    }
    if (deadlineTs > startTs || startTs >= endTs || endTs >= resTs) {
      setError('Verifica la sequenza temporale: chiusura ≤ inizio prova < fine prova < scadenza esito.');
      return;
    }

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

  return (
    <div className="max-w-[1020px] mx-auto">
      <div className="mb-5">
        <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
          Iniziativa Studenti &amp; Organi PoliBa
        </div>
        <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">
          Nuova proposta
        </h1>
        <p className="text-ink-2 text-[14.5px] mt-1">
          Procedura guidata in 4 fasi per attivare un nuovo mercato policy nel campus
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-5">
        {WIZARD_STEPS.map(([n, kicker, label]) => {
          const active = step === n;
          const done = step > n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => {
                if (n > 1 && !title.trim()) {
                  setError('Inserisci prima il titolo della proposta.');
                  return;
                }
                setError(null);
                setStep(n);
              }}
              className={`flex items-center gap-3 p-3.5 border border-b-2 rounded-control text-left transition-colors ${
                active
                  ? 'border-brand-500 bg-brand-50'
                  : done
                  ? 'border-favor-border bg-surface'
                  : 'border-line bg-surface'
              }`}
            >
              <span
                className={`w-[26px] h-[26px] rounded-full font-mono text-xs font-bold flex items-center justify-center flex-none ${
                  active
                    ? 'bg-brand-500 text-surface'
                    : done
                    ? 'bg-favor text-surface'
                    : 'bg-surface-subtle text-ink-2'
                }`}
              >
                {done ? <CheckIcon className="w-3.5 h-3.5" /> : n}
              </span>
              <div className="min-w-0">
                <div
                  className={`font-mono text-[10.5px] font-bold uppercase tracking-wide ${
                    active ? 'text-brand-500' : 'text-ink-3'
                  }`}
                >
                  {kicker}
                </div>
                <div className="text-[13.5px] font-bold text-ink truncate">{label}</div>
              </div>
            </button>
          );
        })}
      </div>

      {error && (
        <Alert variant="error" title="Verifica proposta" className="mb-5">
          {error}
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_336px] gap-[22px] items-start">
        <Card className="p-6 animate-[stepSlide_0.25s_var(--ease-out)]">
          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-[19px] font-bold text-primary">
                  1. Definisci la proposta policy
                </h2>
                <p className="text-[13.5px] text-ink-2 mt-1">
                  Formula una domanda chiara verificabile al termine della sperimentazione al Politecnico di Bari.
                </p>
              </div>

              <div>
                <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Titolo proposta</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="es. Apertura aule disegno ArCoD nei weekend di sessione"
                  className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                />
              </div>

              <div>
                <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Categoria</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full h-[43px] px-3 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                >
                  {CATEGORIES.filter((c) => c !== 'tutti').map((c) => (
                    <option key={c} value={c}>{CAT_LABEL[c]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">
                  Descrizione e fonte dati ufficiale PoliBa
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Specifica come verrà condotta la sperimentazione nel campus e quale fonte ufficiale certificherà il risultato."
                  className="w-full p-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface resize-y"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-line">
                <span className="text-xs text-ink-3">Passaggio 1 di 4</span>
                <Button
                  variant="accent"
                  icon={ArrowRightIcon}
                  onClick={() => {
                    if (!title.trim()) {
                      setError('Inserisci un titolo per la proposta.');
                      return;
                    }
                    setError(null);
                    setStep(2);
                  }}
                >
                  Continua
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-[19px] font-bold text-primary">
                  2. Metrica e soglia oggettiva
                </h2>
                <p className="text-[13.5px] text-ink-2 mt-1">
                  Stabilisci il parametro misurabile che determinerà l&apos;esito Sì o No.
                </p>
              </div>

              <div>
                <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Indicatore misurato</label>
                <input
                  type="text"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value)}
                  placeholder="es. Occupazione media aule studio DEI"
                  className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Soglia obiettivo (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={thresholdPct}
                    onChange={(e) => setThresholdPct(e.target.value)}
                    className="w-full h-[43px] px-3.5 text-[14.5px] font-mono bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Modalità distribuzione</label>
                  <div className="w-full h-[43px] px-3 flex items-center text-[14.5px] bg-surface-subtle border border-line border-b-2 rounded-control text-ink-2">
                    {distribution}
                  </div>
                </div>
              </div>

              <p className="text-xs text-ink-3">
                Il comitato Oracle PoliBa confronterà la misurazione finale con questa soglia.
              </p>

              <div className="flex items-center justify-between pt-4 border-t border-line">
                <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(1)}>
                  Indietro
                </Button>
                <Button
                  variant="accent"
                  icon={ArrowRightIcon}
                  onClick={() => {
                    if (!metric.trim()) {
                      setError('Specifica l’indicatore misurato.');
                      return;
                    }
                    setError(null);
                    setStep(3);
                  }}
                >
                  Continua
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-[19px] font-bold text-primary">
                  3. Calendario della sperimentazione
                </h2>
                <p className="text-[13.5px] text-ink-2 mt-1">
                  Imposta la chiusura delle puntate e la finestra di osservazione.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Chiusura puntate</label>
                  <input
                    type="datetime-local"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                    className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Scadenza verifica Oracle</label>
                  <input
                    type="datetime-local"
                    value={resolutionDeadline}
                    onChange={(e) => setResolutionDeadline(e.target.value)}
                    className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Inizio prova</label>
                  <input
                    type="datetime-local"
                    value={trialStart}
                    onChange={(e) => setTrialStart(e.target.value)}
                    className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                  />
                </div>
                <div>
                  <label className="text-[13px] font-semibold text-ink-2 block mb-1.5">Fine prova</label>
                  <input
                    type="datetime-local"
                    value={trialEnd}
                    onChange={(e) => setTrialEnd(e.target.value)}
                    className="w-full h-[43px] px-3.5 text-[14.5px] bg-canvas border border-line border-b-2 rounded-control text-ink focus:border-brand-500 focus:bg-surface"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-line">
                <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(2)}>
                  Indietro
                </Button>
                <Button variant="accent" icon={ArrowRightIcon} onClick={() => setStep(4)}>
                  Rivedi proposta
                </Button>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-[19px] font-bold text-primary">
                  4. Revisione e firma on-chain
                </h2>
                <p className="text-[13.5px] text-ink-2 mt-1">
                  Controlla tutti i parametri prima di salvare e pubblicare il mercato.
                </p>
              </div>

              <div className="border border-line rounded-control bg-canvas px-4 divide-y divide-line text-[13.5px]">
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Titolo</span>
                  <b className="text-ink text-right max-w-[300px]">{title}</b>
                </div>
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Categoria</span>
                  <b className="text-ink">{CAT_LABEL[category]}</b>
                </div>
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Metrica &amp; Soglia</span>
                  <b className="text-ink text-right">{metric} (≥ {thresholdPct}%)</b>
                </div>
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Chiusura puntate</span>
                  <b className="font-mono text-ink">{formatLocal(deadline)}</b>
                </div>
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Finestra prova</span>
                  <b className="font-mono text-ink">{formatLocal(trialStart)} → {formatLocal(trialEnd)}</b>
                </div>
                <div className="flex justify-between py-2.5 text-ink-2">
                  <span>Hash metadati</span>
                  <b className="font-mono text-ink text-xs">{computedHash.slice(0, 16)}…</b>
                </div>
              </div>

              <p className="text-xs text-ink-3">
                {account
                  ? `La pubblicazione chiede al wallet ${account.slice(0, 6)}…${account.slice(-4)} di firmare createMarket().`
                  : 'Collega il wallet del rappresentante (abilitato on-chain) per firmare la pubblicazione.'}
              </p>

              <div className="flex items-center justify-between pt-4 border-t border-line">
                <Button variant="secondary" icon={ArrowLeftIcon} onClick={() => setStep(3)}>
                  Indietro
                </Button>
                <Button variant="accent" icon={ShieldIcon} isLoading={isSubmitting} onClick={handlePublish}>
                  Firma e pubblica proposta
                </Button>
              </div>
            </div>
          )}
        </Card>

        <div className="sticky top-[136px] space-y-4">
          <div>
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-brand-500 mb-2">
              Anteprima Card Live
            </div>
            <MarketCard market={previewMarket} isPreview />
          </div>

          <Card className="p-[18px]">
            <h3 className="font-display text-[16.5px] font-bold text-primary mb-2.5">
              Parametri rete
            </h3>
            <div className="divide-y divide-line text-[13px]">
              <div className="flex justify-between py-2 text-ink-2">
                <span>Verifica esito</span>
                <b className="text-ink">Comitato PoliBa</b>
              </div>
              <div className="flex justify-between py-2 text-ink-2">
                <span>Quorum</span>
                <b className="text-ink">2 su 3</b>
              </div>
              <div className="flex justify-between py-2 text-ink-2">
                <span>Strategia</span>
                <b className="text-ink">{distribution}</b>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
