interface Props {
  label: string;
  on: boolean;
  onToggle: () => void;
  disabled?: boolean | undefined;
}

/** The drawn on/off switch. Its look comes from the `.switch` rules of popovers and Settings rows. */
export function Switch({ label, on, onToggle, disabled }: Props) {
  return (
    <button
      className="switch"
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
    />
  );
}
