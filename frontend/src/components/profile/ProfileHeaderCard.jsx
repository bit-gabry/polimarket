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
    <Card className="p-[22px] flex flex-col md:flex-row md:items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-primary border-2 border-brand-500 text-surface font-display text-[19px] font-bold flex items-center justify-center flex-none">
          {initials}
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display text-xl font-bold text-primary">{fullName}</span>
            <Badge variant={role?.toLowerCase()}>{roleLabel}</Badge>
          </div>
          <div className="text-[13.5px] text-ink-2 mt-0.5">{email || '-'}</div>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            <span
              className={`w-2 h-2 rounded-full ${
                displayAddress ? 'bg-favor' : 'bg-brand-500'
              }`}
            />
            <span className="font-mono text-[13px] font-bold text-ink">
              {displayAddress ? formatEthAddress(displayAddress, 6, 4) : 'Nessun wallet associato'}
            </span>
            {displayAddress && (
              <button
                type="button"
                onClick={onCopyAddress}
                className={`inline-flex items-center gap-1.5 h-[30px] px-2.5 rounded-control border text-xs font-semibold transition-colors ${
                  copied
                    ? 'bg-favor-light border-favor-border text-favor'
                    : 'bg-canvas border-line text-ink-2 hover:border-line-strong hover:text-ink'
                }`}
              >
                {copied ? <CheckIcon className="w-3.5 h-3.5" /> : <CopyIcon className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copiato' : 'Copia indirizzo'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
