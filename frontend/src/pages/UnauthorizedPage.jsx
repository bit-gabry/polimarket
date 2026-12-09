import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { Card } from '../components/common/Card';
import { ShieldIcon } from '../components/common/Icons';

export function UnauthorizedPage() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <Card className="max-w-md w-full p-8 text-center">
        <div className="inline-flex p-4 rounded-full bg-warn-light text-warn border border-warn-border mb-4">
          <ShieldIcon className="w-10 h-10" />
        </div>
        <h2 className="font-display text-xl font-bold text-primary mb-2">Accesso limitato</h2>
        <p className="text-sm text-ink-2 mb-6 leading-relaxed">
          Non possiedi i permessi istituzionali richiesti (Rappresentante degli Studenti o membro del Comitato Oracle) per accedere a questa sezione.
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
