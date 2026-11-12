interface Props {
  back: boolean;
  onAskNow: () => void;
  /** The chat is still answering something: one answer at a time. */
  disabled?: boolean | undefined;
}

/** A question waiting for the server: never sent by itself, only when the person says so. */
export function OfflineStep({ back, onAskNow, disabled }: Props) {
  return (
    <div className="steps">
      <div>
        {back ? (
          <>
            <span className="status">Your server is back</span>
            <button className="pill ask-now" disabled={disabled} onClick={onAskNow}>
              Ask now
            </button>
          </>
        ) : (
          <span className="status off">Needs your server</span>
        )}
      </div>
    </div>
  );
}
