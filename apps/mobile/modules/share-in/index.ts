import { requireNativeModule, type EventSubscription } from 'expo';

export interface SharePayload {
  text: string;
  /** The sender's title for it (browsers send the page's), or ''. */
  subject: string;
}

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
  close(): Promise<void>;
  /** Ends the share window at once and leaves a toast over the app underneath. */
  closeWithToast(text: string, look: ToastLook): Promise<void>;
  /** Opens Cache itself and ends the share window. */
  openApp(): Promise<void>;
  addListener(event: 'onShare' | 'onBack', listener: () => void): EventSubscription;
}

/** Android only: the share window's side of `ShareActivity`. */
export const shareIn: ShareIn = requireNativeModule('ShareIn');
