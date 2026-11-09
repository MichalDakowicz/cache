export function Mark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="19" y="6" width="34" height="40" rx="9" fill="currentColor" opacity=".35" />
      <rect x="11" y="16" width="34" height="42" rx="9" fill="currentColor" />
      <path
        d="M20 31h16M20 39h16M20 47h9"
        style={{ stroke: 'var(--bg)', strokeWidth: 4, strokeLinecap: 'round', fill: 'none' }}
      />
    </svg>
  );
}
