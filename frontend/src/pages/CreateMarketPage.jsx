import React from 'react';
import { useCreateMarketForm } from '../hooks/useCreateMarketForm';
import { Card } from '../components/common/Card';
import { Alert } from '../components/common/Alert';
import { WizardStepsBar } from '../components/create-market/WizardStepsBar';
import { ProposalStep } from '../components/create-market/ProposalStep';
import { MetricThresholdStep } from '../components/create-market/MetricThresholdStep';
import { ScheduleStep } from '../components/create-market/ScheduleStep';
import { ReviewPublishStep } from '../components/create-market/ReviewPublishStep';
import { CreateMarketSidebar } from '../components/create-market/CreateMarketSidebar';

export function CreateMarketPage() {
  const {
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
    distribution,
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
    computedHash,
    previewMarket,
    handlePublish,
  } = useCreateMarketForm();

  return (
    <div className="max-w-[1020px] mx-auto">
      <div className="mb-5 flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
            Iniziativa Studenti &amp; Organi PoliBa
          </div>
          <h1 className="font-display text-[30px] font-bold tracking-tight text-primary">
            Nuova proposta
          </h1>
        </div>
        <span className="inline-flex items-center gap-2 h-8 px-3 rounded-pill border border-line bg-surface font-mono text-[11px] font-bold uppercase tracking-wider text-ink-3">
          <span className="w-2 h-2 rounded-full bg-brand-500" aria-hidden="true" />
          Fase {step} di 4
        </span>
      </div>

      <WizardStepsBar step={step} onSelectStep={goToStep} />

      {error && (
        <Alert variant="error" title="Verifica proposta" className="mb-5">
          {error}
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_336px] gap-[22px] items-start">
        <Card className="p-6 animate-[stepSlide_0.25s_var(--ease-out)]">
          {step === 1 && (
            <ProposalStep
              title={title}
              onChangeTitle={setTitle}
              category={category}
              onChangeCategory={setCategory}
              description={description}
              onChangeDescription={setDescription}
              onNext={() => goToStep(2)}
            />
          )}

          {step === 2 && (
            <MetricThresholdStep
              metric={metric}
              onChangeMetric={setMetric}
              thresholdPct={thresholdPct}
              onChangeThresholdPct={setThresholdPct}
              distribution={distribution}
              onBack={() => setStep(1)}
              onNext={() => goToStep(3, { requireMetric: true })}
            />
          )}

          {step === 3 && (
            <ScheduleStep
              deadline={deadline}
              onChangeDeadline={setDeadline}
              resolutionDeadline={resolutionDeadline}
              onChangeResolutionDeadline={setResolutionDeadline}
              trialStart={trialStart}
              onChangeTrialStart={setTrialStart}
              trialEnd={trialEnd}
              onChangeTrialEnd={setTrialEnd}
              onBack={() => setStep(2)}
              onNext={() => setStep(4)}
            />
          )}

          {step === 4 && (
            <ReviewPublishStep
              title={title}
              category={category}
              metric={metric}
              thresholdPct={thresholdPct}
              deadline={deadline}
              trialStart={trialStart}
              trialEnd={trialEnd}
              computedHash={computedHash}
              account={account}
              isSubmitting={isSubmitting}
              onBack={() => setStep(3)}
              onPublish={handlePublish}
            />
          )}
        </Card>

        <CreateMarketSidebar previewMarket={previewMarket} distribution={distribution} />
      </div>
    </div>
  );
}
