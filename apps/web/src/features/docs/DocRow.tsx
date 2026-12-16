import {
  memo,
  type CSSProperties,
  type KeyboardEvent,
  type FormEvent,
  type ClipboardEvent,
} from 'react';
import { parseImageLine } from '@cache/core';
import { ImageFigure } from '../images/ImageFigure';
import type { DocImageRows } from './useDocImages';
import type { Edge, LineInfo } from './docLines';
import { isPrimary, keepsSelection } from '../../lib/primaryButton';
import { InlineText } from './InlineText';
import { offsetAtPoint } from './rowPoint';

export interface EditHandlers {
  ref: (el: HTMLElement | null) => void;
  onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
  onInput: (e: FormEvent<HTMLElement>) => void;
  onPaste: (e: ClipboardEvent<HTMLElement>) => void;
  onBlur: (e: React.FocusEvent<HTMLElement>) => void;
}

interface Props {
  index: number;
  text: string;
  info: LineInfo;
  active: boolean;
  /** Fence lines show while the caret is inside their block. */
  reveal: boolean;
  edge: Edge;
  edit: EditHandlers;
  onActivate: (row: number, col: number) => void;
  /** A mouse press that may turn into a drag across lines; col is null on the line being edited. */
  onPress: (row: number, col: number | null) => void;
  onToggle: (row: number) => void;
  onLink: (title: string) => void;
  /** Present on image lines. */
  images?: DocImageRows | undefined;
  /** An image added just now. */
  grow?: boolean;
}

function Shown({
  text,
  info,
  index,
  onToggle,
}: Pick<Props, 'text' | 'info' | 'index' | 'onToggle'>) {
  switch (info.kind) {
    case 'blank':
      return null;
    case 'hr':
      return <hr />;
    case 'code':
      return <span data-r={0}>{text || '​'}</span>;
    case 'fence':
      return <span data-r={0}>{text}</span>;
    default:
      break;
  }
  const mark =
    info.kind === 'ul' ? (
      <span className="dot" aria-hidden />
    ) : info.kind === 'ol' ? (
      <span className="num" aria-hidden>
        {/\d+/.exec(text)?.[0]}.
      </span>
    ) : info.kind === 'task' ? (
      <button
        type="button"
        className="box"
        role="checkbox"
        aria-checked={info.done}
        tabIndex={-1}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onToggle(index)}
      />
    ) : null;
  return (
    <>
      {mark}
      <span className="txt">
        <InlineText text={text} from={info.marker} />
      </span>
    </>
  );
}

export const DocRow = memo(function DocRow(p: Props) {
  const { info, active, index, text } = p;
  const cls = [
    'ln',
    `k-${info.kind}`,
    info.kind === 'h' ? `h${info.level}` : '',
    info.done ? 'done' : '',
    p.edge ? `cb-${p.edge}` : '',
    p.reveal ? 'show' : '',
    active ? 'on' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style =
    info.level && info.kind !== 'h' ? ({ '--lv': info.level } as CSSProperties) : undefined;
  const token = info.kind === 'image' ? parseImageLine(text) : null;
  if (token && p.images) {
    const { ops, onKey } = p.images;
    return (
      <div
        className={cls}
        data-row={index}
        onFocus={(e) => {
          if (!active && e.target.classList.contains('img')) p.onActivate(index, 0);
        }}
        onKeyDown={(e) => onKey(e, index)}
      >
        <ImageFigure key={token.id} token={token} ops={ops} grow={p.grow ?? false} />
      </div>
    );
  }
  return (
    <div
      className={cls}
      style={style}
      data-row={index}
      onMouseDown={(e) => {
        if (keepsSelection(e)) return;
        if (active) return isPrimary(e) ? p.onPress(index, null) : undefined;
        const target = e.target as HTMLElement;
        const link = target.closest<HTMLElement>('[data-link]');
        if (link) {
          e.preventDefault();
          return isPrimary(e) ? p.onLink(link.dataset.link ?? '') : undefined;
        }
        if (target.closest('.box')) return;
        const col = offsetAtPoint(e.currentTarget, e.clientX, e.clientY) ?? text.length;
        if (e.shiftKey || !isPrimary(e)) {
          e.preventDefault();
          return p.onActivate(index, col);
        }
        // not prevented: the browser starts selecting, across lines if the mouse drags on
        p.onPress(index, col);
      }}
    >
      {active ? (
        <div
          ref={p.edit.ref}
          className="ed"
          contentEditable="plaintext-only"
          spellCheck={false}
          onKeyDown={p.edit.onKeyDown}
          onInput={p.edit.onInput}
          onPaste={p.edit.onPaste}
          onBlur={p.edit.onBlur}
        />
      ) : (
        <Shown text={text} info={info} index={index} onToggle={p.onToggle} />
      )}
    </div>
  );
});
