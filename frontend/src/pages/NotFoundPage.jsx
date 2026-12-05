import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center shadow-xl">
        <span className="text-5xl font-extrabold text-brand-500 block mb-3 font-mono">404</span>
        <h2 className="text-xl font-bold text-slate-100 mb-2">Page Not Found</h2>
        <p className="text-sm text-slate-400 mb-6">
          The requested page or market proposal could not be located on the platform.
        </p>
        <Link to="/markets">
          <Button variant="primary" className="w-full">
            Return to Markets Catalog
          </Button>
        </Link>
      </div>
    </div>
  );
}
