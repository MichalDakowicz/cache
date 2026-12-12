/**
 * What a workspace delete does once the contents are counted again at the moment of asking:
 * `go` as the card showed, `quick` when it has emptied meanwhile (no card needed), `ask` when the
 * number changed (the card is shown again with the new one, so nothing is trashed unseen).
 */
export function decideDelete(shown: number, now: number): 'go' | 'quick' | 'ask' {
  if (now === 0) return 'quick';
  return now === shown ? 'go' : 'ask';
}
