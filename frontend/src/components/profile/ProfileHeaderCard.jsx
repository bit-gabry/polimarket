import React from 'react';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { formatEthAddress } from '../../utils/formatters';
import { CopyIcon, CheckIcon } from '../common/Icons';

export function ProfileHeaderCard({
  fullName,
  initials,
  role,
  roleLabel,
  email,
  displayAddress,
  copied,
  onCopyAddress,
}) {
  return (
    <Card className="relative">
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-brand-500 via-primary to-brand-500" />
      <div className="p-[22px] pt-[26px] flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="relative flex-none">
            <div className="w-16 h-16 rounded-full bg-primary border-2 border-brand-500 text-surface font-display text-[21px] font-bold flex items-center justify-center">
              {initials}
            </div>
            <span
              className={`absolute bottom-0 right-0 w-4 h-4 rounded-full border-2 border-surface ${
                displayAddress ? 'bg-favor' : 'bg-brand-500'
              }`}
              title={displayAddress ? 'Wallet collegato' : 'Wallet non collegato'}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-[22px] font-bold tracking-tight text-primary">
                {fullName}
              </span>
              <Badge variant={role?.toLowerCase()}>{roleLabel}</Badge>
            </div>
            <div className="text-[13.5px] text-ink-2 mt-0.5 truncate">{email || '-'}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto rounded-control border border-line bg-canvas px-3.5 py-2.5">
          <div className="min-w-0">
            <div className="font-mono text-[10.5px] font-bold uppercase tracking-wider text-ink-3">
              Wallet associato
            </div>
            <div className="font-mono text-[13px] font-bold text-ink mt-0.5">
              {displayAddress ? formatEthAddress(displayAddress, 6, 4) : 'Nessun wallet associato'}
            </div>
          </div>
          {displayAddress && (
            <button
              type="button"
              onClick={onCopyAddress}
              className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-control border text-xs font-semibold transition-colors flex-none ${
                copied
                  ? 'bg-favor-light border-favor-border text-favor'
                  : 'bg-surface border-line text-ink-2 hover:border-line-strong hover:text-ink'
              }`}
            >
              {copied ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiato' : 'Copia'}</span>
            </button>
          )}
        </div>
      </div>
    </Card>
  );
}
