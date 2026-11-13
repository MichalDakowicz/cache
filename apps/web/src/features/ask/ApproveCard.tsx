import type { PendingCall } from './toolSteps';
import { argLines } from './toolSteps';

interface Props {
  call: PendingCall;
  onAllow: () => void;
  onDeny: () => void;
}

/** The run is paused on this call: Allow once or Deny. */
export function ApproveCard({ call, onAllow, onDeny }: Props) {
  const lines = argLines(call.args);
  return (
    <div className="approve" role="group" aria-label="Approval needed">
      <p className="approve-t">
        Run <span className="mono">{`${call.server}.${call.tool}`}</span>?
      </p>
      {lines.length > 0 && (
        <p className="tool-out mono">
          {lines.map((l, i) => (
            <span key={i}>{l}</span>
          ))}
        </p>
      )}
      {!call.readOnly && <p className="s">This tool can change things on {call.server}.</p>}
      <div className="approve-acts">
        <button className="pill ghost" onClick={onDeny}>
          Deny
        </button>
        <button className="pill primary" onClick={onAllow}>
          Allow once
        </button>
      </div>
    </div>
  );
}
