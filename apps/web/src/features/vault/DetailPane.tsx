import type { ReactNode } from 'react';
import { Scroller } from '../../ui/Scroller';

/** The detail stays in view while a long list scrolls beside it, and scrolls on its own when taller than the screen. */
export function DetailPane({ id, children }: { id: string; children: ReactNode }) {
  return (
    <Scroller hostClassName="detail-pane pane-detail" className="detail-scroll" resetKey={id}>
      {children}
    </Scroller>
  );
}
