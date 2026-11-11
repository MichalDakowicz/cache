import {
  memo,
  type CSSProperties,
  type KeyboardEvent,
  type FormEvent,
  type ClipboardEvent,
} from 'react';
import type { Edge, LineInfo } from './docLines';
import { pipeRanges } from '../../lib/mdTable';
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
  onToggle: (row: number) => void;
  onLink: (title: string) => void;
}

/** A table row shown raw (the caret is in its table): the pipes faint. */
function RawRow({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  let at = 0;
  for (const [from, to] of pipeRanges(text)) {
    if (from > at)
      parts.push(
        <span key={at} data-r={at}>
          {text.slice(at, from)}
        </span>,
      );
    parts.push(
      <span key={from} className="syn" data-r={from}>
        {text.slice(from, to)}
      </span>,
    );
    at = to;
  }
  parts.push(
    <span key={at} data-r={at}>
      {text.slice(at) || '​'}
    </span>,
  );
  return <>{parts}</>;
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
    case 'table':
      return <RawRow text={text} />;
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
  return (
    <div
      className={cls}
      style={style}
      data-row={index}
      onMouseDown={(e) => {
        if (active) return;
        const target = e.target as HTMLElement;
        const link = target.closest<HTMLElement>('[data-link]');
        if (link) {
          e.preventDefault();
          return p.onLink(link.dataset.link ?? '');
        }
        if (target.closest('.box')) return;
        e.preventDefault();
        p.onActivate(index, offsetAtPoint(e.currentTarget, e.clientX, e.clientY) ?? text.length);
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
