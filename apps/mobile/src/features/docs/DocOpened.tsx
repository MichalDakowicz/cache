import { useCallback, useMemo } from 'react';
import { useStore } from '../../lib/store';
import { splitImages, type Doc } from '@cache/core';
import { currentHeading, outlineOf } from '../../lib/docOutline';
import type { DocRoute } from '../../lib/docRoute';
import { AddImageSheet } from '../images/AddImageSheet';
import { useImageOps } from '../images/useImageOps';
import { closeDoc, menus } from '../notes/noteNav';
import { NoteFoot } from '../notes/NoteFoot';
import { OpenShell } from '../notes/OpenShell';
import { DocBar } from './DocBar';
import { DocBody } from './DocBody';
import { OutlineSheet } from './OutlineSheet';
import { useDocPicks } from './useDocPicks';
import { useDocSession } from './useDocSession';
import { useDocWikilinks } from './useDocWikilinks';
import { useOutlineJump } from './useOutlineJump';

interface OpenedProps {
  route: DocRoute;
  doc: Doc | null;
  animated: object;
  onBound: (key: number, id: string) => void;
}

/** One open doc: its bar, its text, its foot and its outline sheet, over the split view in a conflict. */
export function DocOpened({ route, doc, animated, onBound }: OpenedProps) {
  const { editor, id, split, meta, foot, body, flush, images } = useDocSession(route, doc, onBound);
  const outline = useOutlineJump(editor);
  const picks = useDocPicks(id, editor);
  const { docImage } = useStore(menus);
  const { ops, layer } = useImageOps(images);
  // line numbers are the editor's, which holds no header or attachment lines
  const items = useMemo(() => outlineOf(splitImages(body).text), [body]);

  const back = useCallback(() => {
    void flush();
    closeDoc();
  }, [flush]);
  const onLink = useDocWikilinks(id, back);

  return (
    <>
      <OpenShell animated={animated} tint={null} split={split} onBack={back}>
        <DocBar
          onBack={back}
          outline={items.length > 0}
          onOutline={outline.open}
          menu={id !== null}
          onMenu={() => {
            if (!id) return;
            picks.mark();
            menus.set({ docSheet: id });
          }}
        />
        <DocBody
          editor={editor} meta={meta} onLink={onLink} jump={outline.jump}
          ops={ops}
          onPasteImage={picks.paste}
        />
        <NoteFoot label={foot} />
        <OutlineSheet
          visible={outline.visible}
          items={items}
          current={currentHeading(items, editor.active?.row ?? 0)}
          onPick={outline.pick}
          onClose={outline.close}
        />
      </OpenShell>
      {layer}
      <AddImageSheet
        visible={id !== null && docImage === id}
        onClose={() => menus.set({ docImage: null })}
        onChoose={(source) => {
          menus.set({ docImage: null });
          void picks.choose(source);
        }}
      />
    </>
  );
}
