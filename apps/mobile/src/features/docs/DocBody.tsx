import { useEffect, useMemo, useRef } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { classify, codeEdges, parseImageLine } from '@cache/core';
import { blockOfRow, docBlocks, type DocBlock } from '../../lib/docBlocks';
import { space } from '../../theme/theme';
import { useInsets } from '../../ui/insets';
import { Txt } from '../../ui/Txt';
import { ImageAttach } from '../images/ImageAttach';
import { ImageFigure } from '../images/ImageFigure';
import { ImageHeader } from '../images/ImageHeader';
import type { ImageOps } from '../images/types';
import { imageTokens } from '../notes/useNoteImages';
import { DocLine } from './DocLine';
import type { LineProps } from './lineProps';
import { TableBlock } from './TableBlock';
import { useDocScroll } from './useDocScroll';
import type { DocEditorApi } from './useDocEditor';

interface Props {
  editor: DocEditorApi;
  /** The meta line under the title: tags, edited, words, read time. */
  meta: string;
  onLink: (title: string) => void;
  /** Scroll to a line (the Outline sheet); `n` changes with every request. */
  jump: { row: number; n: number } | null;
  /** What its pictures can ask for. */
  ops: ImageOps;
  onPasteImage: LineProps['onPasteImage'];
}

/**
 * The doc as one scrolling list: the title line, the meta line, then every other line. Only the
 * lines near the screen are drawn, so a long doc stays light; only the caret's line is an input.
 * Images sit as in a note (boards 40 and 46): header images on top, those in the text on their own
 * lines, attachments at the end.
 */
export function DocBody({ editor, meta, onLink, jump, ops, onPasteImage }: Props) {
  const insets = useInsets();
  const list = useRef<FlatList<DocBlock>>(null);
  const seen = useRef(new Set<number>());
  const { lines, version, active, ask } = editor;
  const infos = useMemo(() => classify(lines), [version]);
  const blocks = useMemo(() => docBlocks(infos, editor.ids), [version]);
  const block = infos[active?.row ?? -1]?.block ?? -1;
  const edges = useMemo(() => codeEdges(infos, block), [infos, block]);
  const labels = useMemo(() => lines.map((l) => /\d+/.exec(l)?.[0] ?? ''), [version]);

  const scroll = useDocScroll(list, blocks);
  useEffect(() => {
    if (jump) scroll.toRow(jump.row, 0);
  }, [jump?.n]);
  // a new caret line out of sight (Enter at the bottom, a tapped outline row) is brought in;
  // a table cell brings itself in, since a tall table is never seen as a whole
  useEffect(() => {
    if (!ask || !active) return;
    // a line or cell taken since a jump was asked wins over that jump's retries
    scroll.cancel(active.cell < 0 ? active.row : -1);
    if (active.cell >= 0) return;
    const index = blockOfRow(blocks, active.row);
    if (index >= 0 && !seen.current.has(index)) scroll.toRow(active.row, 0.4);
  }, [ask?.n]);
  const viewable = useRef(
    ({ viewableItems }: { viewableItems: { index?: number | null | undefined }[] }) => {
      seen.current = new Set(viewableItems.map((v) => v.index ?? -1));
    },
  ).current;

  const render = ({ item }: { item: DocBlock }) => {
    if (item.kind === 'meta') {
      return (
        <Txt size={12} tone="faint" style={{ marginBottom: space.s4, paddingHorizontal: space.s4 }}>
          {meta}
        </Txt>
      );
    }
    if (item.kind === 'table') {
      return (
        <View style={{ paddingHorizontal: space.s4 }}>
          <TableBlock
            lines={lines}
            start={item.start}
            end={item.end}
            editor={editor}
            onLink={onLink}
            reveal={scroll.reveal}
          />
        </View>
      );
    }
    const { row } = item;
    const info = infos[row]!;
    const token = info.kind === 'image' ? parseImageLine(lines[row] ?? '') : null;
    if (token) {
      return (
        <View style={{ paddingHorizontal: space.s4 }}>
          <ImageFigure key={token.id} token={token} ops={ops} />
        </View>
      );
    }
    const on = active?.row === row && active.cell < 0;
    // the side gutters beside a line put the caret in it
    return (
      <Pressable
        accessible={false}
        style={{ paddingHorizontal: space.s4 }}
        onPress={() => editor.activate(row)}
      >
        <DocLine
          row={row}
          text={lines[row] ?? ''}
          kind={info.kind}
          level={info.level}
          marker={info.marker}
          done={info.done}
          edge={edges[row] ?? ''}
          shown={info.block === block}
          label={labels[row] ?? ''}
          active={on}
          ask={on ? ask : null}
          epoch={on ? editor.epoch : 0}
          act={on ? editor.act : 0}
          editor={editor}
          onLink={onLink}
          onPasteImage={onPasteImage}
        />
      </Pressable>
    );
  };

  return (
    <FlatList
      ref={list}
      data={blocks}
      extraData={version}
      keyExtractor={(b) => b.key}
      renderItem={render}
      keyboardShouldPersistTaps="handled"
      removeClippedSubviews={false}
      initialNumToRender={16}
      windowSize={9}
      onViewableItemsChanged={viewable}
      viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
      onScrollToIndexFailed={scroll.onFailed}
      onScroll={scroll.onScroll}
      onScrollBeginDrag={() => scroll.cancel()}
      scrollEventThrottle={32}
      contentContainerStyle={{ flexGrow: 1 }}
      ListHeaderComponent={
        <View style={{ paddingHorizontal: space.s4 }}>
          <ImageHeader images={imageTokens(editor.frame.head)} ops={ops} />
        </View>
      }
      // all the room under the last line writes there, as under a note's body: the bottom inset too
      ListFooterComponentStyle={{ flexGrow: 1 }}
      ListFooterComponent={
        <>
          <View style={{ paddingHorizontal: space.s4 }}>
            <ImageAttach images={imageTokens(editor.frame.attach)} ops={ops} />
          </View>
          <Pressable
            accessibilityLabel="Write"
            style={{ flexGrow: 1, minHeight: 80 + space.s8 + insets.bottom }}
            onPress={editor.focusEnd}
          />
        </>
      }
    />
  );
}
