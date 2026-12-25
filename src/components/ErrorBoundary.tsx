import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

function formatErrorMessage(error: Error | null | undefined): string {
  const raw = error?.message || 'An unexpected error occurred.';
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string };
    if (parsed && typeof parsed.error === 'string') {
      const lower = parsed.error.toLowerCase();
      if (lower.includes('resource-exhausted') || lower.includes('quota')) {
        return 'Cloud sync quota was temporarily reached. Your recent edits remain cached locally and will sync once quota resets.';
      }
      if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
        return 'Could not access cloud data for this account. Please sign in again or reload the app.';
      }
      if (lower.includes('offline') || lower.includes('network')) {
        return 'You appear to be offline. Changes are saved locally and will sync automatically when reconnected.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return raw;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: formatErrorMessage(error),
    };
  }

  componentDidCatch(error: Error) {
    console.error('Scriptio: Screenplay & Storyboard ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--md-surface)] text-[var(--md-on-surface)]">
          <div className="w-full max-w-lg rounded-[28px] bg-[var(--md-surface-container-low)] shadow-lg p-6 sm:p-8">
            <h1 className="font-headline text-2xl text-[var(--md-on-surface)]">
              Something went wrong
            </h1>
            <p className="mt-3 text-sm text-[var(--md-on-surface-variant)] leading-relaxed">
              {this.state.errorMessage}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                className="min-h-[44px] px-6 py-2.5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-bold hover:opacity-90 transition-opacity"
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[44px] px-5 py-2.5 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] transition-colors"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
