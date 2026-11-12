export const ABOUT_MAX = 16000;

/** The selected text, from a field or the page; empty when nothing is selected. */
export function selectedText(target: Element): string {
  const field = target.closest('input, textarea');
  if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
    if (field instanceof HTMLInputElement && field.type === 'password') return '';
    const { selectionStart: a, selectionEnd: b } = field;
    return a !== null && b !== null ? field.value.slice(a, b) : '';
  }
  return String(getSelection() ?? '');
}

/**
 * "Ask about this" is offered only for text in notes and docs: never on the vault or envs
 * screens, never in a password field.
 */
export function askAboutText(target: Element): string | null {
  if (!target.closest('[data-section="notes"]')) return null;
  const text = selectedText(target).trim();
  return text ? text.slice(0, ABOUT_MAX) : null;
}
