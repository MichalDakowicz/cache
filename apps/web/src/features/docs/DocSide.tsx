import type { LinkTarget } from '@cache/core';
import { DocSideGroup } from './DocSideGroup';

interface Props {
  linked: LinkTarget[];
  mentioned: LinkTarget[];
  onOpen: (target: LinkTarget) => void;
}

export function DocSide({ linked, mentioned, onOpen }: Props) {
  return (
    <aside className="doc-side">
      <DocSideGroup label="Linked here" items={linked} onOpen={onOpen} />
      <DocSideGroup label="Mentioned in" items={mentioned} onOpen={onOpen} />
    </aside>
  );
}
