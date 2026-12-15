import React from 'react';
import { AlertTriangleIcon } from './Icons';
import { Button } from './Button';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[70vh] flex items-center justify-center p-6 bg-canvas">
          <div className="max-w-md w-full bg-surface border border-line border-b-[3px] border-b-primary rounded-modal p-8 text-center">
            <div className="inline-flex p-3.5 rounded-full bg-against-light text-against border border-against-border mb-4">
              <AlertTriangleIcon className="w-8 h-8" />
            </div>
            <h2 className="font-display text-xl font-bold text-primary mb-2">Qualcosa è andato storto</h2>
            <p className="text-[13.5px] text-ink-2 mb-5">
              Si è verificato un errore imprevisto nell'interfaccia. Prova a ricaricare o torna ai mercati.
            </p>
            {this.state.error && (
              <pre className="font-mono text-xs text-against bg-canvas p-3 rounded-control overflow-x-auto text-left mb-5 border border-line max-h-32">
                {this.state.error.toString()}
              </pre>
            )}
            <Button variant="primary" onClick={this.handleReset} className="w-full">
              Torna alla Home
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
