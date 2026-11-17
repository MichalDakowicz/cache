import { columnsFor, columnWidth, placeCards } from '@cache/core';

type Card = { style: { width: string; transform: string }; offsetHeight: number };
export type MasonryBox = {
  clientWidth: number;
  style: { height: string };
  dataset: { glide?: string };
  children: ArrayLike<unknown>;
};

export type Memo = { width: number; placed: boolean };

const cardsOf = (box: MasonryBox) => Array.from(box.children as ArrayLike<Card>);

export function clearBox(box: MasonryBox, memo: Memo) {
  box.style.height = '';
  for (const card of cardsOf(box)) {
    card.style.width = '';
    card.style.transform = '';
  }
  memo.width = 0;
  memo.placed = false;
}

export function layoutBox(box: MasonryBox, gap: number, memo: Memo) {
  const width = box.clientWidth;
  const cards = cardsOf(box);
  const columns = columnsFor(width, 240, 4, gap);
  const colWidth = columnWidth(width, columns, gap);
  // Heights depend on the width, so set every width before reading any height.
  for (const card of cards) card.style.width = `${colWidth}px`;
  const { positions, height } = placeCards(
    cards.map((card) => card.offsetHeight),
    columns,
    colWidth,
    gap,
  );
  // Glide only for content changes, never on first layout or while the width is changing.
  box.dataset.glide = memo.placed && width === memo.width ? 'on' : 'off';
  memo.width = width;
  memo.placed = true;
  cards.forEach((card, i) => {
    const at = positions[i];
    if (at) card.style.transform = `translate(${at.x}px, ${at.y}px)`;
  });
  box.style.height = `${height}px`;
}
