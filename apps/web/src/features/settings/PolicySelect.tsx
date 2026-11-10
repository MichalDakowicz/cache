import type { Policy } from '@cache/core';

interface Props {
  label: string;
  value: Policy;
  biometric: boolean;
  onChange: (value: Policy) => void;
}

export function PolicySelect({ label, value, biometric, onChange }: Props) {
  return (
    <select
      className="select"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as Policy)}
    >
      <option value="none">Nothing</option>
      <option value="password">Password</option>
      {(biometric || value === 'biometric') && <option value="biometric">Biometrics</option>}
    </select>
  );
}
