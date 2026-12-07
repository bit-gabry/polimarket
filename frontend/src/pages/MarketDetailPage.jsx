import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { useSocket } from '../../contexts/SocketContext';
import { marketService } from '../../services/marketService';
import { web3Service } from '../../services/web3Service';
import { MARKET_STATES, MARKET_OUTCOMES } from '../../config/constants';
import { MarketStateBadge } from '../../components/markets/MarketStateBadge';
import { MarketOddsBar } from '../../components/markets/MarketOddsBar';
import { Button } from '../../components/common/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Alert } from '../../components/common/Alert';
import { Spinner } from '../../components/common/Spinner';
import { formatWeiToEth, formatBasisPoints, formatEthAddress, formatOddsMultiplier } from '../../utils/formatters';
import { formatDate, formatTimeRemaining } from '../../utils/dateUtils';
import { ShieldIcon, ClockIcon, WalletIcon, ArrowRightIcon, ExternalLinkIcon, CheckCircleIcon } from '../../components/common/Icons';

export function MarketDetailPage() {
  const { id } = useParams();
  const { account, signer, isConnected, isCorrectNetwork } = useWeb3();
  const { user, role } = useAuth();
  const { socket, subscribeToMarket, unsubscribeFromMarket } = useSocket();

  const [market, setMarket] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [stakeAmount, setStakeAmount] = useState('0.05');
  const [selectedOutcome, setSelectedOutcome] = useState(MARKET_OUTCOMES.IN_FAVOR);
  const [isTxPending, setIsTxPending] = useState(false);
  const [txMessage, setTxMessage] = useState(null);

  useEffect(() => {
    async function loadMarket() {
      try {
        setIsLoading(true);
        const data = await marketService.getMarketById(id);
        setMarket(data);
      } catch (err) {
        // Fallback placeholder data for layout visualization
        setMarket({
          id: id || '1',
          title: 'Extend Central Library Opening Hours to 24/7 during Exam Sessions',
          description: 'Proposed initiative to extend building access and study rooms continuously during January-February 2027 exams.',
          target_threshold: 7500,
          current_state: MARKET_STATES.OPEN,
          contract_address: '0x1234567890123456789012345678901234567890',
          creator_address: '0x9876543210987654321098765432109876543210',
          metadata_hash: '0xabcdef0123456789abcdef0123456789abcdef0123456789abcdef0123456789',
          deadline: new Date(Date.now() + 86400000 * 5).toISOString(),
          trial_start: new Date(Date.now() + 86400000 * 6).toISOString(),
          trial_end: new Date(Date.now() + 86400000 * 30).toISOString(),
          resolution_deadline: new Date(Date.now() + 86400000 * 37).toISOString(),
          total_in_favor: '1250000000000000000', // 1.25 ETH
          total_against: '750000000000000000',  // 0.75 ETH
          total_pool: '2000000000000000000',     // 2.0 ETH
          oracle_votes_favor: 1,
          oracle_votes_against: 0,
          oracles: [
            '0x1111111111111111111111111111111111111111',
            '0x2222222222222222222222222222222222222222',
            '0x3333333333333333333333333333333333333333',
          ],
        });
      } finally {
        setIsLoading(false);
      }
    }

    loadMarket();
    subscribeToMarket(id);

    // Socket listener for real-time odds & events
    if (socket) {
      socket.on('odds:updated', (payload) => {
        if (payload.marketId === id) {
          setMarket((prev) => ({ ...prev, ...payload }));
        }
      });
      socket.on('market:stateChanged', (payload) => {
        if (payload.marketId === id) {
          setMarket((prev) => ({ ...prev, current_state: payload.newState }));
        }
      });
    }

    return () => {
      unsubscribeFromMarket(id);
      if (socket) {
        socket.off('odds:updated');
        socket.off('market:stateChanged');
      }
    };
  }, [id, socket, subscribeToMarket, unsubscribeFromMarket]);

  if (isLoading || !market) {
    return (
      <div className="py-24 flex justify-center">
        <Spinner size="xl" className="text-brand-500" />
      </div>
    );
  }

  const isCreator = account && market.creator_address && account.toLowerCase() === market.creator_address.toLowerCase();
  const isOracle = account && market.oracles && market.oracles.some((o) => o.toLowerCase() === account.toLowerCase());
  const canStake = market.current_state === MARKET_STATES.OPEN && isConnected && isCorrectNetwork && !isCreator && !isOracle;

  // Staking handler stub
  const handleStake = async () => {
    if (!signer || !canStake) return;
    setIsTxPending(true);
    setTxMessage(null);
    try {
      const positionCode = selectedOutcome === MARKET_OUTCOMES.IN_FAVOR ? 0 : 1;
      await web3Service.stake(market.contract_address, signer, positionCode, stakeAmount);
      setTxMessage({ type: 'success', text: 'Stake successfully broadcast and confirmed on Sepolia!' });
    } catch (err) {
      setTxMessage({ type: 'error', text: err.reason || err.message || 'Staking transaction failed' });
    } finally {
      setIsTxPending(false);
    }
  };

  // Oracle attestation handler stub
  const handleAttest = async (isAboveThreshold) => {
    if (!signer || !isOracle) return;
    setIsTxPending(true);
    try {
      await web3Service.attest(market.contract_address, signer, isAboveThreshold);
      setTxMessage({ type: 'success', text: 'Oracle attestation submitted to consensus ledger.' });
    } catch (err) {
      setTxMessage({ type: 'error', text: err.reason || err.message || 'Attestation transaction failed' });
    } finally {
      setIsTxPending(false);
    }
  };

  // Claim handler stub
  const handleClaim = async () => {
    if (!signer) return;
    setIsTxPending(true);
    try {
      await web3Service.claim(market.contract_address, signer);
      setTxMessage({ type: 'success', text: 'Payout withdrawal completed via pull payment.' });
    } catch (err) {
      setTxMessage({ type: 'error', text: err.reason || err.message || 'Claim transaction failed' });
    } finally {
      setIsTxPending(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Back button & Breadcrumb */}
      <div>
        <Link to="/markets" className="text-xs text-brand-400 hover:text-brand-300 inline-flex items-center gap-1">
          ← Back to Markets Catalog
        </Link>
      </div>

      {/* Header and State */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-800">
        <div className="space-y-3 flex-1">
          <div className="flex items-center gap-3">
            <MarketStateBadge state={market.current_state} />
            <span className="text-xs text-slate-400">
              Contract: <span className="font-mono text-slate-300">{formatEthAddress(market.contract_address)}</span>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {market.title}
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed max-w-4xl">
            {market.description}
          </p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400 pt-2">
            <div>
              <span>Proposer: </span>
              <span className="font-mono text-slate-200">{formatEthAddress(market.creator_address)}</span>
            </div>
            <span>•</span>
            <div>
              <span>Target Metric: </span>
              <span className="font-bold text-slate-100">{formatBasisPoints(market.target_threshold)}</span>
            </div>
          </div>
        </div>

        {/* Total Pool Stat Card */}
        <div className="bg-slate-900 border border-slate-800 p-5 rounded-2xl min-w-[220px]">
          <span className="text-xs text-slate-400">Total Escrowed Pool</span>
          <div className="text-2xl font-black text-slate-100 mt-1">
            {formatWeiToEth(market.total_pool)} ETH
          </div>
          <div className="mt-2 text-xs text-slate-400">
            Parimutuel Payout Strategy
          </div>
        </div>
      </div>

      {/* Status Feedback Alert */}
      {txMessage && (
        <Alert variant={txMessage.type} title={txMessage.type === 'success' ? 'Success' : 'Error'}>
          {txMessage.text}
        </Alert>
      )}

      {/* Main Grid: Left side (Odds & Timelines), Right side (Action Boxes) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column (2 Cols) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Parimutuel Ratio & Odds Visualizer */}
          <Card>
            <CardHeader>
              <CardTitle>Pool Ratio & Odds Projections</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <MarketOddsBar
                favorAmount={market.total_in_favor}
                againstAmount={market.total_against}
              />

              <div className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-emerald-950/20 border border-emerald-900/40">
                  <span className="text-xs text-emerald-400 font-semibold uppercase tracking-wider">
                    In Favor Pool
                  </span>
                  <div className="text-xl font-bold text-slate-100 mt-1">
                    {formatWeiToEth(market.total_in_favor)} ETH
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Implied Odds: {formatOddsMultiplier(market.total_in_favor, market.total_pool)}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-rose-950/20 border border-rose-900/40">
                  <span className="text-xs text-rose-400 font-semibold uppercase tracking-wider">
                    Against Pool
                  </span>
                  <div className="text-xl font-bold text-slate-100 mt-1">
                    {formatWeiToEth(market.total_against)} ETH
                  </div>
                  <div className="text-xs text-slate-400 mt-1">
                    Implied Odds: {formatOddsMultiplier(market.total_against, market.total_pool)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Lifecycle Timelines */}
          <Card>
            <CardHeader>
              <CardTitle>Market Governance Timeline</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-400 block mb-1">Staking Deadline</span>
                  <span className="font-semibold text-slate-200 block">{formatDate(market.deadline)}</span>
                  <span className="text-[10px] text-slate-500 mt-1 block">{formatTimeRemaining(market.deadline)}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-400 block mb-1">Trial Start</span>
                  <span className="font-semibold text-slate-200 block">{formatDate(market.trial_start)}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-400 block mb-1">Trial End</span>
                  <span className="font-semibold text-slate-200 block">{formatDate(market.trial_end)}</span>
                </div>
                <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                  <span className="text-slate-400 block mb-1">Resolution Deadline</span>
                  <span className="font-semibold text-slate-200 block">{formatDate(market.resolution_deadline)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Institutional Oracle Committee Panel */}
          <Card>
            <CardHeader>
              <CardTitle>3-Member Institutional Oracle Committee</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-slate-400">
                Assigned from the university administration registry. A 2-of-3 boolean consensus settles this market.
              </p>
              <div className="space-y-2">
                {market.oracles?.map((oracleAddress, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 rounded-lg bg-slate-950/50 border border-slate-800 text-xs font-mono"
                  >
                    <span className="text-slate-300">
                      Oracle #{idx + 1}: {formatEthAddress(oracleAddress)}
                    </span>
                    <span className="text-slate-500">Attestation Pending</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: User Action Box */}
        <div className="space-y-6">
          {/* 1. Staking Interface (for Students) */}
          <Card>
            <CardHeader>
              <CardTitle>Place Staking Position</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {market.current_state !== MARKET_STATES.OPEN ? (
                <div className="text-xs text-slate-400 py-4 text-center">
                  Predictive staking is closed for this market.
                </div>
              ) : isCreator ? (
                <div className="text-xs text-amber-400/90 py-2">
                  EVM Restriction: Market creator cannot stake on their own proposal.
                </div>
              ) : isOracle ? (
                <div className="text-xs text-amber-400/90 py-2">
                  EVM Restriction: Oracle committee members cannot stake.
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOutcome(MARKET_OUTCOMES.IN_FAVOR)}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        selectedOutcome === MARKET_OUTCOMES.IN_FAVOR
                          ? 'bg-emerald-950/60 border-emerald-500 text-emerald-300 ring-2 ring-emerald-500/30'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      In Favor
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedOutcome(MARKET_OUTCOMES.AGAINST)}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        selectedOutcome === MARKET_OUTCOMES.AGAINST
                          ? 'bg-rose-950/60 border-rose-500 text-rose-300 ring-2 ring-rose-500/30'
                          : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Against
                    </button>
                  </div>

                  <div>
                    <label className="text-xs text-slate-400 block mb-1.5">
                      Amount to Stake (ETH)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.001"
                      value={stakeAmount}
                      onChange={(e) => setStakeAmount(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
                    />
                  </div>

                  <Button
                    variant={selectedOutcome === MARKET_OUTCOMES.IN_FAVOR ? 'favor' : 'against'}
                    className="w-full"
                    isLoading={isTxPending}
                    disabled={!canStake}
                    onClick={handleStake}
                  >
                    {!isConnected ? 'Connect Wallet to Stake' : `Stake ${stakeAmount} ETH`}
                  </Button>
                </>
              )}
            </CardContent>
          </Card>

          {/* 2. Oracle Attestation Box (Visible to assigned committee members) */}
          {isOracle && (
            <Card className="border-sky-800/40">
              <CardHeader>
                <CardTitle className="text-sky-400">Oracle Attestation Panel</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-xs text-slate-300">
                  You are an assigned committee member for this market. Submit your attestation after trial ends.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="favor"
                    size="sm"
                    isLoading={isTxPending}
                    onClick={() => handleAttest(true)}
                  >
                    Attest Above
                  </Button>
                  <Button
                    variant="against"
                    size="sm"
                    isLoading={isTxPending}
                    onClick={() => handleAttest(false)}
                  >
                    Attest Below
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 3. Pull Payment Claim Box */}
          <Card>
            <CardHeader>
              <CardTitle>Claim Payout / Refund</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-slate-400">
                PoliMarket uses the Pull Payment pattern. Winners or stakers on cancelled markets withdraw entitlements directly.
              </p>
              <Button
                variant="outline"
                className="w-full"
                isLoading={isTxPending}
                disabled={!isConnected || (market.current_state !== MARKET_STATES.RESOLVED && market.current_state !== MARKET_STATES.CANCELLED)}
                onClick={handleClaim}
              >
                Withdraw Entitlement
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
