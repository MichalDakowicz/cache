import type { CSSProperties } from 'react';
import { undoToast, useToast } from '../lib/toast';

export function ToastHost() {
  const toast = useToast();
  const style = { '--dur': `${toast?.seconds ?? 3}s` } as CSSProperties;
  return (
    <div className={`toast${toast?.open ? ' show' : ''}`} role="status" style={style}>
      <span className="toast-text">{toast?.text}</span>
      {toast?.action && (
        <button className="pill ghost" style={{ height: 32 }} onClick={undoToast}>
          {toast.action.label}
        </button>
      )}
      <span className="bar" key={toast?.id} />
    </div>
  );
}
