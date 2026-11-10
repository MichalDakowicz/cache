import { Component, type ErrorInfo, type ReactNode } from 'react';

type Props = { children: ReactNode };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  override render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <pre
        style={{
          margin: 32,
          whiteSpace: 'pre-wrap',
          color: 'var(--text)',
          font: '12px var(--mono, monospace)',
        }}
      >
        {error.stack ?? error.message}
      </pre>
    );
  }
}
