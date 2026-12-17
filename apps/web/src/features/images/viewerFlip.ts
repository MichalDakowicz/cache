const EASE = 'cubic-bezier(.2,.75,.15,1)';
const EASE_OUT = 'cubic-bezier(.4,0,1,1)';
const IN = 220;
const OUT = 140;

const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const from = (thumb: Element, pic: Element): Keyframe => {
  const a = thumb.getBoundingClientRect();
  const b = pic.getBoundingClientRect();
  return {
    transformOrigin: '0 0',
    transform: `translate(${a.left - b.left}px,${a.top - b.top}px) scale(${a.width / b.width},${a.height / b.height})`,
  };
};
const AT_REST = { transformOrigin: '0 0', transform: 'none' };

const rest = (viewer: Element) => [
  ...viewer.querySelectorAll('.viewer-corner, .viewer-nav, .viewer-cap'),
];

/** The picture grows out of its thumbnail as the scrim fades in. */
export function openViewerMotion(viewer: HTMLElement, thumb: Element | null): void {
  if (!viewer.animate) return;
  const timing = { duration: IN, easing: EASE };
  const pic = viewer.querySelector('.viewer-pic');
  if (still() || !thumb || !pic) {
    viewer.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    return;
  }
  pic.animate([from(thumb, pic), AT_REST], timing);
  viewer.querySelector('.viewer-scrim')?.animate([{ opacity: 0 }, { opacity: 0.96 }], timing);
  for (const el of rest(viewer)) {
    el.animate([{ opacity: 0 }, { opacity: 1 }], { ...timing, delay: 60, fill: 'backwards' });
  }
}

/** Back into the thumbnail, then `done`; at once when there is nothing to animate. */
export function closeViewerMotion(
  viewer: HTMLElement,
  thumb: Element | null,
  done: () => void,
): void {
  if (!viewer.animate) return done();
  const timing = { duration: OUT, easing: EASE_OUT, fill: 'forwards' as const };
  const pic = viewer.querySelector('.viewer-pic');
  const scrim = viewer.querySelector('.viewer-scrim');
  if (still() || !thumb || !pic || !scrim) {
    viewer.animate([{ opacity: 1 }, { opacity: 0 }], timing).onfinish = done;
    return;
  }
  pic.animate([AT_REST, from(thumb, pic)], timing);
  for (const el of rest(viewer)) {
    el.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, duration: 100 });
  }
  scrim.animate([{ opacity: 0.96 }, { opacity: 0 }], timing).onfinish = done;
}

export function fadeIn(el: Element): void {
  el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: IN, easing: EASE });
}

/** A new image opens a gap where it lands and grows into it. */
export function growIn(figure: HTMLElement): void {
  if (!figure.animate) return;
  if (still()) return fadeIn(figure);
  const height = `${figure.offsetHeight}px`;
  figure.style.overflow = 'hidden';
  figure.animate([{ height: '0px', marginTop: '0px', marginBottom: '0px' }, { height }], {
    duration: IN,
    easing: EASE,
  }).onfinish = () => {
    figure.style.overflow = '';
  };
}

const SHOWN_WAIT_MS = 1000;

/** growIn once the picture has its size: until then the gap stays shut. Returns a cancel. */
export function growWhenShown(figure: HTMLElement): () => void {
  if (!figure.animate || still() || figure.querySelector('img')?.complete) {
    growIn(figure);
    return () => undefined;
  }
  const shut = { height: '0px', margin: '0px', overflow: 'hidden' };
  Object.assign(figure.style, shut);
  const stop = () => {
    clearTimeout(timer);
    figure.removeEventListener('load', go, true);
    Object.assign(figure.style, { height: '', margin: '', overflow: '' });
  };
  const go = () => {
    stop();
    growIn(figure);
  };
  // `load` does not bubble, so it is caught on the way down
  figure.addEventListener('load', go, true);
  // a picture that never arrives shows its placeholder
  const timer = setTimeout(go, SHOWN_WAIT_MS);
  return stop;
}
