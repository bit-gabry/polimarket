import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Card className="max-w-md w-full p-8 text-center">
        <span className="text-5xl font-extrabold text-brand-500 block mb-3 font-mono">404</span>
        <h2 className="font-display text-xl font-bold text-primary mb-2">Pagina non trovata</h2>
        <p className="text-sm text-ink-2 mb-6">
          La pagina o la proposta richiesta non è presente sulla piattaforma.
        </p>
        <Link to="/markets">
          <Button variant="primary" className="w-full">
            Torna ai Mercati
          </Button>
        </Link>
      </Card>
    </div>
  );
}
