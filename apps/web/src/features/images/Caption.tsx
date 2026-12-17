import { useLayoutEffect, useRef, type FormEvent } from 'react';

interface Props {
  as: 'figcaption' | 'p';
  text: string;
  onSave: (text: string) => void;
  className?: string;
}

const hold = (e: FormEvent) => e.stopPropagation();

/** A caption typed in place; kept on blur, Enter and Escape leave it. */
export function Caption({ as: Tag, text, onSave, className }: Props) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current && ref.current.textContent !== text) ref.current.textContent = text;
  }, [text]);

  return (
    <Tag
      ref={ref as never}
      className={className}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      data-ph="Add a caption"
      // the editor around it must not read these as its own
      onInput={hold}
      onBeforeInput={hold}
      onPaste={hold}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        e.currentTarget.blur();
      }}
      onBlur={(e) => {
        const next = (e.currentTarget.textContent ?? '').trim();
        if (next !== text) onSave(next);
      }}
    />
  );
}
