import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Card className="max-w-md w-full p-8 text-center">
        <span className="text-5xl font-extrabold text-brand-500 block mb-3 font-mono">404</span>
        <h2 className="font-display text-xl font-bold text-primary mb-2">Page not found</h2>
        <p className="text-sm text-ink-2 mb-6">
          The requested page or proposal is not present on the platform.
        </p>
        <Link to="/markets">
          <Button variant="primary" className="w-full">
            Back to Markets
          </Button>
        </Link>
      </Card>
    </div>
  );
}
