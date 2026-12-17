import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { MarketCard } from '../components/markets/MarketCard';
import { CategoryPills, CategorySidebar } from '../components/markets/catalog/CategoryFilter';
import { MarketsStatsBar } from '../components/markets/catalog/MarketsStatsBar';
import { MarketsToolbar } from '../components/markets/catalog/MarketsToolbar';
import { useMarketsCatalog } from '../hooks/useMarketsCatalog';
import { Spinner } from '../components/common/Spinner';
import { Alert } from '../components/common/Alert';

export function MarketsPage() {
  const [searchParams] = useSearchParams();
  const searchQuery = (searchParams.get('q') || '').toLowerCase();

  const {
    markets,
    filteredMarkets,
    stats: { totalVolumeWei, openCount, totalParticipants, categoryCounts },
    activeCat,
    setActiveCat,
    activeStatus,
    setActiveStatus,
    onlyStaked,
    setOnlyStaked,
    stakedCount,
    sortBy,
    setSortBy,
    isLoading,
    error,
  } = useMarketsCatalog(searchQuery);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[228px_minmax(0,1fr)] gap-[30px] items-start">
      <CategorySidebar
        activeCat={activeCat}
        onSelectCategory={setActiveCat}
        categoryCounts={categoryCounts}
      />

      <section>
        <div className="mb-5">
          <div className="font-mono text-[11.5px] font-bold uppercase tracking-wider text-brand-500 mb-1">
            Osservatorio Policy
          </div>
          <h1 className="font-display text-[30px] font-bold tracking-tight leading-tight text-primary">
            Mercati di Ateneo
          </h1>
        </div>

        <MarketsStatsBar
          totalVolumeWei={totalVolumeWei}
          openCount={openCount}
          totalParticipants={totalParticipants}
        />

        <CategoryPills activeCat={activeCat} onSelectCategory={setActiveCat} />

        <MarketsToolbar
          activeStatus={activeStatus}
          onSelectStatus={setActiveStatus}
          sortBy={sortBy}
          onChangeSort={setSortBy}
          onlyStaked={onlyStaked}
          onToggleStaked={() => setOnlyStaked((value) => !value)}
          stakedCount={stakedCount}
        />

        {error && (
          <Alert variant="warning" title="Connessione backend non attiva" className="mb-5">
            {error} I mercati verranno caricati automaticamente appena le API saranno disponibili.
          </Alert>
        )}

        {isLoading ? (
          <div className="py-20 flex justify-center">
            <Spinner size="lg" className="text-brand-500" />
          </div>
        ) : filteredMarkets.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-[18px]">
            {filteredMarkets.map((market) => (
              <MarketCard key={market.id} market={market} />
            ))}
          </div>
        ) : (
          <div className="py-14 px-5 text-center text-ink-3 bg-surface border border-line border-b-2 rounded-card">
            <b className="block font-display text-[17px] text-primary mb-1">
              Nessun mercato disponibile
            </b>
            <span>
              {markets.length === 0
                ? 'Non ci sono ancora proposte attive o il backend non è collegato.'
                : onlyStaked && stakedCount === 0
                ? 'Non hai ancora effettuato puntate su nessun mercato.'
                : 'Prova a modificare i filtri o i termini di ricerca.'}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
