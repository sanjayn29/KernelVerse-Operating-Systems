import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card card-pad mx-auto max-w-xl" role="alert">
        <h2 className="text-lg font-semibold text-err">Kernel panic (in the UI, not your computer)</h2>
        <p className="mt-2 text-sm text-muted">Something went wrong while rendering this view: {this.state.error.message}</p>
        <button className="btn-primary mt-4" onClick={() => { this.setState({ error: null }); window.location.reload(); }}>Reload</button>
      </div>
    );
  }
}
