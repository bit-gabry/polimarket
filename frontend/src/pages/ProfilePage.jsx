import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useWeb3 } from '../../contexts/Web3Context';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/common/Card';
import { Badge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Alert } from '../../components/common/Alert';
import { formatEthAddress, formatWeiToEth } from '../../utils/formatters';
import { WalletIcon, ShieldIcon, CheckCircleIcon, ExternalLinkIcon } from '../../components/common/Icons';

export function ProfilePage() {
  const { user, role, signInWithEthereum } = useAuth();
  const { account, signer, isConnected } = useWeb3();

  const [isLinking, setIsLinking] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const isWalletPaired = !!user?.wallet_address;

  const handlePairWallet = async () => {
    if (!account || !signer) {
      setFeedback({ type: 'error', text: 'Please connect your Web3 wallet first via the navigation bar.' });
      return;
    }

    setIsLinking(true);
    setFeedback(null);
    try {
      await signInWithEthereum(account, signer);
      setFeedback({ type: 'success', text: 'Wallet successfully paired with institutional profile via ERC-4361 SIWE!' });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'SIWE authentication failed' });
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
          Institutional Profile & Web3 Identity
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage your student credentials and paired Sepolia wallet for predictive staking and oracle duties.
        </p>
      </div>

      {feedback && (
        <Alert variant={feedback.type} title={feedback.type === 'success' ? 'Success' : 'Error'}>
          {feedback.text}
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Institutional Profile Card */}
        <Card>
          <CardHeader>
            <CardTitle>University Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <span className="text-xs text-slate-400 block">Institutional Email</span>
              <span className="font-semibold text-slate-200">{user?.email || 'student@poliba.it'}</span>
            </div>

            <div>
              <span className="text-xs text-slate-400 block mb-1">Assigned Role</span>
              <Badge variant={role?.toLowerCase()} size="sm">
                {role}
              </Badge>
            </div>

            <div className="p-3 bg-slate-950/60 rounded-lg border border-slate-800 text-xs text-slate-400 leading-relaxed">
              Institutional authentication is paired off-chain. State-changing transactions on Ethereum are signed directly by your wallet.
            </div>
          </CardContent>
        </Card>

        {/* Web3 Wallet Pairing Card (SIWE) */}
        <Card>
          <CardHeader>
            <CardTitle>Sign-In With Ethereum (SIWE)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <span className="text-xs text-slate-400 block">Paired Wallet Address</span>
              {isWalletPaired ? (
                <div className="flex items-center gap-2 mt-1">
                  <CheckCircleIcon className="w-4 h-4 text-emerald-400" />
                  <span className="font-mono text-xs text-slate-200">
                    {formatEthAddress(user.wallet_address, 10, 8)}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-amber-400 italic">No wallet paired yet</span>
              )}
            </div>

            <div>
              <span className="text-xs text-slate-400 block">Currently Connected Wallet</span>
              <span className="font-mono text-xs text-slate-300">
                {account ? formatEthAddress(account, 10, 8) : 'Not connected'}
              </span>
            </div>

            <Button
              variant="primary"
              size="sm"
              icon={WalletIcon}
              isLoading={isLinking}
              disabled={!isConnected}
              onClick={handlePairWallet}
              className="w-full"
            >
              {!isConnected
                ? 'Connect Wallet to Pair'
                : isWalletPaired
                ? 'Re-verify SIWE Signature'
                : 'Pair Wallet via SIWE'}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Activity and Positions Tabs Skeleton */}
      <Card>
        <CardHeader>
          <CardTitle>Active Staking Positions & Claims</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="py-8 text-center text-slate-400 text-xs">
            No active positions yet. Browse open markets to place predictive stakes.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
