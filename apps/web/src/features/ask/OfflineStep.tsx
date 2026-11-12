interface Props {
  back: boolean;
  onAskNow: () => void;
}

/** A question waiting for the server: never sent by itself, only when the person says so. */
export function OfflineStep({ back, onAskNow }: Props) {
  return (
    <div className="steps">
      <div>
        {back ? (
          <>
            <span className="status">Your server is back</span>
            <button className="pill ask-now" onClick={onAskNow}>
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
