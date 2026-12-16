import type { ImagePlace } from '@cache/core';
import { item, type MenuItem } from '../../ui/menuStore';

export interface ImageMenuActions {
  place: (to: ImagePlace) => void;
  caption: () => void;
  save: () => void;
  remove: () => void;
}

const PLACES: [ImagePlace, string][] = [
  ['header', 'Header'],
  ['text', 'In the text'],
  ['attachment', 'Attachments'],
];

export function imageMenu(at: ImagePlace, offline: boolean, act: ImageMenuActions): MenuItem[] {
  return [
    ...PLACES.map(([to, label]): MenuItem => ({
      kind: 'item',
      icon: 'check',
      label,
      checked: to === at,
      onSelect: () => {
        if (to !== at) act.place(to);
      },
    })),
    item('edit', 'Caption…', undefined, act.caption),
    {
      kind: 'item',
      icon: 'download',
      label: 'Save original',
      disabled: offline,
      onSelect: act.save,
    },
    { kind: 'separator' },
    item('trash', 'Remove', 'Del', act.remove, true),
  ];
}
