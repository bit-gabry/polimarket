import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useWeb3 } from '../../contexts/Web3Context';
import { useAuth } from '../../contexts/AuthContext';
import { marketService } from '../../services/marketService';
import { web3Service } from '../../services/web3Service';
import { CONTRACT_ADDRESSES } from '../../config/constants';
import { Button } from '../../components/common/Button';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Alert } from '../../components/common/Alert';
import { keccak256, toUtf8Bytes } from 'ethers';

export function CreateMarketPage() {
  const { account, signer, isConnected, isCorrectNetwork } = useWeb3();
  const { role } = useAuth();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'Campus Facilities',
    targetThreshold: 7000, // 70.0%
    deadline: '',
    trialStart: '',
    trialEnd: '',
    resolutionDeadline: '',
    strategyAddress: CONTRACT_ADDRESSES.PARIMUTUEL_STRATEGY,
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Compute Keccak-256 metadata hash of (title + description)
  const computedHash = formData.title && formData.description
    ? keccak256(toUtf8Bytes(JSON.stringify({ title: formData.title, description: formData.description })))
    : '0x0000000000000000000000000000000000000000000000000000000000000000';

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    // Timeline validity check: deadline <= trialStart < trialEnd < resolutionDeadline
    const deadlineTs = new Date(formData.deadline).getTime();
    const trialStartTs = new Date(formData.trialStart).getTime();
    const trialEndTs = new Date(formData.trialEnd).getTime();
    const resolutionDeadlineTs = new Date(formData.resolutionDeadline).getTime();

    if (deadlineTs > trialStartTs) {
      setError('Staking deadline must precede or equal trial start.');
      return;
    }
    if (trialStartTs >= trialEndTs) {
      setError('Trial start must precede trial end.');
      return;
    }
    if (trialEndTs >= resolutionDeadlineTs) {
      setError('Trial end must precede resolution deadline.');
      return;
    }

    setIsSubmitting(true);
    try {
      // 1. Submit off-chain proposal draft to backend
      const draftPayload = {
        title: formData.title,
        description: formData.description,
        target_threshold: Number(formData.targetThreshold),
        metadata_hash: computedHash,
        strategy_address: formData.strategyAddress,
        deadline: new Date(deadlineTs).toISOString(),
        trial_start: new Date(trialStartTs).toISOString(),
        trial_end: new Date(trialEndTs).toISOString(),
        resolution_deadline: new Date(resolutionDeadlineTs).toISOString(),
      };

      await marketService.createMarketDraft(draftPayload);

      // 2. On-chain deployment step will invoke MarketFactory.createMarket()
      // Placeholder notification for the skeleton phase
      alert('Draft proposal created successfully! Next step will sign MarketFactory.createMarket transaction.');
      navigate('/markets');
    } catch (err) {
      setError(err.message || 'Failed to create market draft');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Draft Campus Initiative Proposal
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Authorized Student Representatives deploy isolated CampusMarket contracts via the factory.
        </p>
      </div>

      {error && <Alert variant="error" title="Submission Error">{error}</Alert>}

      <Card>
        <CardHeader>
          <CardTitle>Proposal Metadata & Threshold Metric</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Proposal Title *
              </label>
              <input
                type="text"
                name="title"
                required
                maxLength={200}
                placeholder="e.g. Expand Library Weekend Hours"
                value={formData.title}
                onChange={handleChange}
                className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                Proposal Description *
              </label>
              <textarea
                name="description"
                required
                rows={4}
                placeholder="Detail the campus initiative, measurable outcome, and success criteria..."
                value={formData.description}
                onChange={handleChange}
                className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Category
                </label>
                <select
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
                >
                  <option value="Campus Facilities">Campus Facilities</option>
                  <option value="Academic Services">Academic Services</option>
                  <option value="Sustainability">Sustainability</option>
                  <option value="Student Welfare">Student Welfare</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  Target Threshold (basis points: 7000 = 70%)
                </label>
                <input
                  type="number"
                  name="targetThreshold"
                  required
                  min={1}
                  max={10000}
                  value={formData.targetThreshold}
                  onChange={handleChange}
                  className="w-full px-3.5 py-2 text-sm bg-slate-950 border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>

            {/* Timeline Controls */}
            <div className="pt-4 border-t border-slate-800">
              <h4 className="text-sm font-semibold text-slate-200 mb-3">
                Lifecycle Timeline Constraints (deadline ≤ trialStart &lt; trialEnd &lt; resolutionDeadline)
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Staking Deadline *</label>
                  <input
                    type="datetime-local"
                    name="deadline"
                    required
                    value={formData.deadline}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Trial Start *</label>
                  <input
                    type="datetime-local"
                    name="trialStart"
                    required
                    value={formData.trialStart}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Trial End *</label>
                  <input
                    type="datetime-local"
                    name="trialEnd"
                    required
                    value={formData.trialEnd}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Resolution Deadline *</label>
                  <input
                    type="datetime-local"
                    name="resolutionDeadline"
                    required
                    value={formData.resolutionDeadline}
                    onChange={handleChange}
                    className="w-full px-3 py-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-slate-200"
                  />
                </div>
              </div>
            </div>

            {/* Keccak-256 Preview */}
            <div className="p-3 bg-slate-950/80 rounded-lg border border-slate-800 text-xs">
              <span className="text-slate-400 block mb-1">Keccak-256 Metadata Hash Preview:</span>
              <code className="text-[11px] font-mono text-brand-400 break-all">{computedHash}</code>
            </div>

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              isLoading={isSubmitting}
            >
              Draft Proposal & Prepare Deployment
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
