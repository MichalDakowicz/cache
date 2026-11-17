import * as Clipboard from 'expo-clipboard';

/** Puts text on the clipboard; resolves true when it went. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
