/** The result of a tool call; it is text the tool returned, never a link. */
export interface ToolSource {
  /** 1-based, after the notes and web pages; the [n] marker in the answer. */
  n: number;
  kind: 'tool';
  server: string;
  tool: string;
  args: Record<string, unknown>;
  /** First non-empty line of the result, at most 80 characters. */
  summary: string;
  /** The result, clipped to 4,000 characters. */
  text: string;
}

export type ToolStepState = 'ok' | 'failed' | 'unreachable' | 'denied' | 'skipped' | 'pending';

/** One tool call of a turn, as much as redrawing its step needs. */
export interface ToolStep {
  server: string;
  tool: string;
  args: Record<string, unknown>;
  state: ToolStepState;
  summary?: string;
  /** The number of its source (ok steps). */
  n?: number;
  /** The saved call waiting for an answer (pending steps). */
  pendingId?: string;
  /** The tool is read-only (pending steps): the approval card then has no warning line. */
  readOnly?: boolean;
}

/** A tool call that waits for the owner's OK; the run's own state stays on the server. */
export interface PendingCall {
  id: string;
  position: number;
  server: string;
  tool: string;
  args: Record<string, unknown>;
}
