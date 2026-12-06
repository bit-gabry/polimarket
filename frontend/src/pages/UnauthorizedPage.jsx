import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ShieldIcon } from '../components/common/Icons';

export function UnauthorizedPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-xl">
        <div className="inline-flex p-4 rounded-full bg-amber-950/60 text-amber-400 border border-amber-800/40 mb-4">
          <ShieldIcon className="w-10 h-10" />
        </div>
        <h2 className="text-xl font-bold text-slate-100 mb-2">Access Restricted</h2>
        <p className="text-sm text-slate-400 mb-6 leading-relaxed">
          You do not possess the required institutional permissions (e.g. Student Representative whitelist or Oracle Committee appointment) to access this view.
        </p>
        <Link to="/markets">
          <Button variant="primary" className="w-full">
            Back to Markets Catalog
          </Button>
        </Link>
      </div>
    </div>
  );
}
