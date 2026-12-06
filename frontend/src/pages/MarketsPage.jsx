import React, { useState, useEffect } from 'react';
import { MarketCard } from '../components/markets/MarketCard';
import { marketService } from '../services/marketService';
import { MARKET_STATES } from '../config/constants';
import { Spinner } from '../components/common/Spinner';
import { TrendingUpIcon, ShieldIcon } from '../components/common/Icons';

// Mock sample proposals to provide a visual skeleton when offline/initial phase
const SKELETON_SAMPLE_MARKETS = [
  {
    id: '1',
    title: 'Extend Central Library Opening Hours to 24/7 during Exam Sessions',
    description: 'Proposed initiative to extend building access and study rooms continuously during January-February 2027 exams.',
    target_threshold: 7500, // 75.0%
    current_state: MARKET_STATES.OPEN,
    deadline: new Date(Date.now() + 86400000 * 5).toISOString(),
    total_in_favor: '1250000000000000000', // 1.25 ETH
    total_against: '750000000000000000',  // 0.75 ETH
    total_pool: '2000000000000000000',     // 2.0 ETH
    category: 'Campus Services',
  },
  {
    id: '2',
    title: 'Install 50 Additional EV & E-Bike Charging Stations on North Campus',
    description: 'Infrastructure upgrade project subject to at least 60% student adoption within the 90-day trial period.',
    target_threshold: 6000, // 60.0%
    current_state: MARKET_STATES.PENDING,
    deadline: new Date(Date.now() - 86400000 * 2).toISOString(),
    total_in_favor: '3500000000000000000', // 3.5 ETH
    total_against: '2100000000000000000', // 2.1 ETH
    total_pool: '5600000000000000000',     // 5.6 ETH
    category: 'Sustainability',
  },
  {
    id: '3',
    title: 'Subsidize Public Transport Commuter Passes by 50% for Enrolled Students',
    description: 'Student Council agreement with local municipal transit operator to evaluate budget feasibility.',
    target_threshold: 8000, // 80.0%
    current_state: MARKET_STATES.RESOLVED,
    deadline: new Date(Date.now() - 86400000 * 20).toISOString(),
    total_in_favor: '8000000000000000000',
    total_against: '1200000000000000000',
    total_pool: '9200000000000000000',
    category: 'Student Welfare',
  },
];

export function MarketsPage() {
  const [markets, setMarkets] = useState(SKELETON_SAMPLE_MARKETS);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    async function fetchMarkets() {
      try {
        setIsLoading(true);
        const data = await marketService.getMarkets();
        if (data && Array.isArray(data) && data.length > 0) {
          setMarkets(data);
        }
      } catch (err) {
        // Fallback to skeleton sample data if backend endpoint is not yet up
        console.info('Backend not reachable, rendering skeleton sample markets:', err.message);
      } finally {
        setIsLoading(false);
      }
    }

    fetchMarkets();
  }, []);

  const filteredMarkets = markets.filter((market) => {
    const matchesFilter =
      activeFilter === 'ALL' || market.current_state === activeFilter;
    const matchesSearch =
      market.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      market.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-brand-950/40 border border-slate-800 p-8 sm:p-10">
        <div className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-950/80 border border-brand-800/60 text-xs font-semibold text-brand-400 mb-4">
            <ShieldIcon className="w-4 h-4" />
            Decentralized Governance Prediction Markets
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-4">
            Stake on Campus Initiatives.{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-sky-400">
              Shape University Policy.
            </span>
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed mb-6">
            Authorized student representatives propose measurable university projects.
            Students stake Ether in favor or against the outcome threshold, settled trustlessly by a 2-of-3 institutional oracle committee.
          </p>

          <div className="flex flex-wrap gap-4 text-xs text-slate-400 border-t border-slate-800/80 pt-4">
            <div>
              <span className="font-semibold text-slate-200">Parimutuel Solvency:</span> Zero liquidity subsidies
            </div>
            <div>•</div>
            <div>
              <span className="font-semibold text-slate-200">2-of-3 Quorum:</span> Institutional resolution
            </div>
            <div>•</div>
            <div>
              <span className="font-semibold text-slate-200">Sepolia EVM:</span> Pull payment claims
            </div>
          </div>
        </div>
      </section>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* State Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto w-full sm:w-auto">
          {[
            { id: 'ALL', label: 'All Markets' },
            { id: MARKET_STATES.OPEN, label: 'Open for Staking' },
            { id: MARKET_STATES.PENDING, label: 'In Trial' },
            { id: MARKET_STATES.RESOLVED, label: 'Resolved' },
            { id: MARKET_STATES.CANCELLED, label: 'Cancelled' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search input */}
        <div className="w-full sm:w-72">
          <input
            type="text"
            placeholder="Search proposals..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3.5 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500 transition-colors"
          />
        </div>
      </div>

      {/* Markets Grid */}
      {isLoading ? (
        <div className="py-20 flex justify-center">
          <Spinner size="lg" className="text-brand-500" />
        </div>
      ) : filteredMarkets.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/40 rounded-xl border border-slate-800">
          <p className="text-slate-400 text-sm">No markets found matching the criteria.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMarkets.map((market) => (
            <MarketCard key={market.id} market={market} />
          ))}
        </div>
      )}
    </div>
  );
}
