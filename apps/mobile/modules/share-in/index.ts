import { requireNativeModule, type EventSubscription } from 'expo';

export interface SharePayload {
  text: string;
  /** The sender's title for it (browsers send the page's), or ''. */
  subject: string;
  /** content:// addresses of shared pictures, never one of Cache's own. */
  uris: string[];
  /** Something was shared that Cache will not take. */
  refused: boolean;
  /** Names the share window: the same after Android builds it again. */
  token: string;
  /** What started the window, the same delivered again, or a later share to the same window. */
  from: 'launch' | 'replay' | 'new';
}

/** A shared picture copied into the app's cache. */
export type SharedCopy = { uri: string; size: number; name: string | null } | { tooBig: true };

export interface ToastLook {
  /** Colours as `processColor` gives them. */
  panel: number;
  line: number;
  text: number;
  /** dp above the bottom inset. */
  bottom: number;
}

interface ShareIn {
  /** The share that is waiting, once; null when there is none. */
  take(): SharePayload | null;
  /**
   * Copies a shared picture, reading at most `maxBytes` for at most `timeoutMs`; null when it
   * cannot be read.
   */
  copy(uri: string, maxBytes: number, timeoutMs: number): Promise<SharedCopy | null>;
  /** Ends the share window, unless a share came that the caller has not seen. */
  close(): void;
  /** Ends it the same way and leaves a toast over the app underneath. */
  closeWithToast(text: string, look: ToastLook): void;
  /** Opens Cache itself and ends the share window. */
  openApp(): Promise<void>;
  addListener(event: 'onShare' | 'onBack', listener: () => void): EventSubscription;
  /** The share window came to the front or left it. */
  addListener(event: 'onFront', listener: (e: { front: boolean }) => void): EventSubscription;
}

/** Android only: the share window's side of `ShareActivity`. */
export const shareIn: ShareIn = requireNativeModule('ShareIn');
