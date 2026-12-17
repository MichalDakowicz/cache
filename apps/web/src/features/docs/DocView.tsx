import { useEffect, useMemo, useRef, useState } from 'react';
import {
  deriveTitle,
  extractOutline,
  extractTags,
  findImageTokens,
  isEmptyDoc,
  splitImages,
  wordCount,
  type Doc,
  type LinkTarget,
  type OutlineItem,
  isRefused,
} from '@cache/core';
import { ABOUT_MAX } from '../ask/selection';
import { openAskAbout } from '../ask/openAsk';
import { ImageAttach } from '../images/ImageAttach';
import { ImageHeader } from '../images/ImageHeader';
import { ImageViewer } from '../images/ImageViewer';
import { useRegisterEditor } from '../conflict/editorBus';
import { SplitView } from '../conflict/SplitView';
import { useSplit } from '../conflict/useSplit';
import { registerContextMenu } from '../../ui/menuStore';
import { baseOf } from '../sync/bases';
import { refusedItems } from '../sync/refusedMenu';
import { useOpenRowWatch } from '../sync/useOpenRowWatch';
import { useRefusedRows } from '../sync/useRefusedRows';
import { DocEditor } from './DocEditor';
import { useDocFinder } from './useDocFinder';
import { useDocMotion, type DocMotion } from './useDocMotion';
import { DocIcon } from './docIcons';
import { DocSide } from './DocSide';
import { topLine, wordsLabel } from './docLabels';
import { Outline } from './Outline';
import { OutlinePill } from './OutlinePill';
import { useDocActions } from './useDocActions';
import { useDocEditor } from './useDocEditor';
import { useDocImages } from './useDocImages';
import { useDocLinks } from './useDocLinks';
import { useDocSave } from './useDocSave';
import { useFocusMode } from './useFocusMode';

const NEW_DOC = '# ';

interface Props {
  /** Null for a doc that is not saved yet; it is created with its first words. */
  doc: Doc | null;
  onClose: () => void;
  onOpenNote: (id: string) => void;
  onOpenDoc: (id: string) => void;
  motion?: DocMotion;
  /** A new doc got its id on first save. */
  onCreated?: (id: string) => void;
}

export function DocView({ doc, motion, onClose, onOpenNote, onOpenDoc, onCreated }: Props) {
  const actions = useDocActions();
  const save = useDocSave(
    doc?.id ?? null,
    doc?.body ?? NEW_DOC,
    doc?.updatedAt ?? new Date().toISOString(),
    baseOf(doc),
    onCreated,
  );
  const [body, setBody] = useState(save.start);
  const editor = useDocEditor(
    save.start,
    (next) => {
      setBody(next);
      save.change(next);
    },
    !doc,
  );
  const images = useDocImages(editor, {
    parent: () => save.parent(editor.read()),
    id: save.id,
    discard: async () => {
      if (isEmptyDoc(editor.read()) && !save.hasPending()) await save.discard();
    },
  });
  useRegisterEditor('docs', doc?.id ?? null, {
    read: editor.read,
    replace: (next) => {
      editor.replace(next);
      setBody(next);
    },
    swap: (next) => {
      editor.swap(next);
      setBody(next);
    },
    rebase: save.rebase,
    flush: save.flush,
    // a doc only being read stays that way; one being edited gets its caret back at its line's end
    focus: () => {
      if (editor.active >= 0)
        editor.activate(editor.active, editor.lines[editor.active]?.length ?? 0);
    },
    close: onClose,
  });
  // another device's edit, or the merged result of this one's save, swaps in while nothing is typed
  const elsewhere = useOpenRowWatch('docs', doc?.id ?? null, {
    idle: save.idle,
    held: save.held,
    read: editor.read,
    adopt: (next, base) => {
      save.rebase(base);
      editor.replace(next);
      setBody(next);
      save.setEditedAt(base.updatedAt);
    },
  });
  const split = useSplit('docs', doc?.id ?? null);
  const refused = isRefused(useRefusedRows(), 'docs', doc?.id ?? null);
  // right-click anywhere on the page offers Try again and Discard while the doc is refused
  const docId = doc?.id ?? null;
  const docTitle = doc?.title || 'Doc';
  useEffect(() => {
    if (!refused || !docId) return;
    return registerContextMenu('doc-open', () => [
      { kind: 'head', text: docTitle },
      ...refusedItems('docs', docId),
    ]);
  }, [refused, docId, docTitle]);
  const root = useRef<HTMLDivElement>(null);
  useDocFinder(root, editor, !motion?.closing);
  useDocMotion(root, motion);
  const [focus, setFocus] = useFocusMode();
  const links = useDocLinks(doc?.id ?? null, body);

  // line numbers are the editor's, which holds no header or attachment lines
  const outline = useMemo(() => extractOutline(splitImages(body).text), [body]);
  const tokens = findImageTokens(body);
  const current = Math.max(
    0,
    outline.reduce((at, h, i) => (h.line <= editor.active ? i : at), -1),
  );

  const goHeading = (item: OutlineItem) => {
    const row = document.querySelector(`[data-row="${item.line}"]`);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    row?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
  };
  const openTarget = (t: LinkTarget) => (t.kind === 'note' ? onOpenNote(t.id) : onOpenDoc(t.id));
  const openTitle = (title: string) => {
    const key = title.toLowerCase();
    const named = (x: { title: string }) => x.title.trim().toLowerCase() === key;
    const note = links.notes.find(named);
    const other = links.docs.find((d) => named(d) && d.id !== doc?.id);
    if (note) onOpenNote(note.id);
    else if (other) onOpenDoc(other.id);
  };

  const top = topLine(extractTags(body), save.editedAt, body, undefined, refused, elsewhere);

  // a save that failed keeps the doc open, so its text is not thrown away
  const close = () =>
    void save.flush().then(() => {
      if (!save.hasPending()) onClose();
    });

  return (
    <div
      ref={root}
      className={split ? 'doc split' : 'doc'}
      data-ctx={refused ? 'doc-open' : undefined}
      data-ai-excluded={doc?.aiExcluded || undefined}
    >
      <Outline items={outline} current={current} onGo={goHeading} />
      <article {...images.handlers}>
        <div className="doc-top">
          <button className="icon-btn sm" title="Back to notes" onClick={close}>
            <DocIcon name="back" />
          </button>
          <span>{top}</span>
          {doc?.aiExcluded && (
            <span className="kept" role="img" aria-label="Kept out of AI" title="Kept out of AI">
              <DocIcon name="eye-off" />
            </span>
          )}
          <span className="grow" />
          <OutlinePill items={outline} current={current} onGo={goHeading} />
          <button
            className="icon-btn sm"
            title="Copy text"
            aria-label="Copy text"
            onClick={() => actions.copy({ body: editor.read() })}
          >
            <DocIcon name="copy" />
          </button>
          <button
            className="icon-btn sm"
            title="Add image"
            aria-label="Add image"
            onMouseDown={(e) => e.preventDefault()}
            onClick={images.pick}
          >
            <DocIcon name="image" />
          </button>
          <button
            className="pill ghost"
            disabled={doc?.aiExcluded === true}
            title={doc?.aiExcluded ? 'Kept out of AI' : undefined}
            onClick={() =>
              openAskAbout(
                doc
                  ? { kind: 'doc', id: doc.id, title: doc.title || deriveTitle(body) }
                  : { text: body.slice(0, ABOUT_MAX) },
              )
            }
          >
            <DocIcon name="ask" />
            Ask about this
          </button>
          <button
            className="pill"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setFocus(!focus)}
          >
            <DocIcon name="focus" />
            Focus<kbd>F</kbd>
          </button>
        </div>
        <ImageHeader images={tokens.filter((t) => t.place === 'header')} ops={images.rows.ops} />
        <DocEditor editor={editor} onLink={openTitle} images={images.rows} />
        <ImageAttach
          images={tokens.filter((t) => t.place === 'attachment')}
          ops={images.rows.ops}
        />
      </article>
      <DocSide linked={links.linked} mentioned={links.mentioned} onOpen={openTarget} />
      {split && (
        <SplitView
          data={split}
          page
          top={
            <div className="doc-top">
              <button className="icon-btn sm" title="Back to notes" onClick={close}>
                <DocIcon name="back" />
              </button>
              <span>{top}</span>
            </div>
          }
        />
      )}
      <ImageViewer viewer={images.viewer} ops={images.rows.ops} />
      <p className="focus-foot">{`Focus · ${wordsLabel(wordCount(body))} · Esc to leave`}</p>
    </div>
  );
}
