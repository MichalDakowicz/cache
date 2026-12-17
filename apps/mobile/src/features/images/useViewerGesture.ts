import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, type GestureResponderEvent } from 'react-native';
import {
  clampPan,
  claimMove,
  landedPage,
  pageDrag,
  pinchZoom,
  swipePage,
  type Claim,
} from '../../lib/viewerGesture';

const SETTLE_MS = 180;
/** Below this a released pinch snaps back to the picture's own size. */
const SNAP_ZOOM = 1.05;

interface Options {
  box: { w: number; h: number };
  room: { before: boolean; after: boolean };
  /** A swipe landed on the page before (-1) or after (1). */
  onPage: (by: -1 | 1) => void;
  /** Reduced motion: settles at once. */
  calm: boolean;
}

const gap = (e: GestureResponderEvent): number => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

/**
 * Pinch (1–4×), drag when zoomed, swipe sideways at 1× for the next picture. Nothing else: no
 * swipe down, no double tap. Zoom is about the picture's centre (shortcut: no pinch focal point).
 */
export function useViewerGesture(options: Options) {
  const now = useRef(options);
  now.current = options;
  const zoom = useRef(1);
  const pan = useRef({ x: 0, y: 0 });
  const base = useRef({ zoom: 1, pan: { x: 0, y: 0 }, gap: 0, dx: 0, dy: 0, fingers: 0 });
  /** What this touch has become; until then it moves nothing. */
  const taken = useRef<Claim>(null);
  const values = useMemo(
    () => ({
      scale: new Animated.Value(1),
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      page: new Animated.Value(0),
    }),
    [],
  );

  // a settle still running when the viewer closes must not page a viewer that is gone
  useEffect(() => () => values.page.stopAnimation(), [values]);

  const show = () => {
    values.scale.setValue(zoom.current);
    values.x.setValue(pan.current.x);
    values.y.setValue(pan.current.y);
  };
  const reset = () => {
    zoom.current = 1;
    pan.current = { x: 0, y: 0 };
    show();
    values.page.setValue(0);
  };

  const responder = useMemo(() => {
    const rebase = (e: GestureResponderEvent, dx: number, dy: number) => {
      base.current = {
        zoom: zoom.current,
        pan: { ...pan.current },
        gap: gap(e),
        dx,
        dy,
        fingers: e.nativeEvent.touches.length,
      };
    };
    return PanResponder.create({
      // taken on touch down: a Modal claims every touch nobody inside it takes at the start, and a
      // move is then never offered to the views inside it, so a claim on move would never come
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e, g) => {
        taken.current = null;
        rebase(e, g.dx, g.dy);
      },
      onPanResponderMove: (e, g) => {
        const fingers = e.nativeEvent.touches.length;
        const was = taken.current;
        taken.current = claimMove(was, fingers, zoom.current, g);
        // counted from here, so nothing jumps by what the touch travelled before
        if (taken.current !== was || fingers !== base.current.fingers) rebase(e, g.dx, g.dy);
        if (!taken.current) return;
        const { box, room } = now.current;
        if (taken.current === 'swipe') {
          values.page.setValue(pageDrag(g.dx - base.current.dx, room));
          return;
        }
        if (was === 'swipe') values.page.setValue(0);
        if (fingers > 1) zoom.current = pinchZoom(base.current.zoom, base.current.gap, gap(e));
        const to = {
          x: base.current.pan.x + g.dx - base.current.dx,
          y: base.current.pan.y + g.dy - base.current.dy,
        };
        pan.current = clampPan(zoom.current, box, to);
        show();
      },
      onPanResponderRelease: (_e, g) => {
        const { box, room, onPage, calm } = now.current;
        if (zoom.current < SNAP_ZOOM) {
          zoom.current = 1;
          pan.current = { x: 0, y: 0 };
          show();
        } else {
          pan.current = clampPan(zoom.current, box, pan.current);
          show();
          return;
        }
        // the whole travel, not the track's: a quick flick may be claimed on its only move
        const by = taken.current === 'swipe' ? swipePage(g.dx, g.vx, box.w, room) : 0;
        Animated.timing(values.page, {
          toValue: -by * box.w,
          duration: calm ? 0 : SETTLE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start(({ finished }) => {
          const landed = landedPage(finished, by);
          if (landed === null) return;
          if (landed !== 0) onPage(landed);
          else values.page.setValue(0);
        });
      },
      onPanResponderTerminate: () => {
        zoom.current = Math.max(1, zoom.current);
        pan.current = clampPan(zoom.current, now.current.box, pan.current);
        show();
        values.page.setValue(0);
      },
    });
  }, [values]);

  return { handlers: responder.panHandlers, values, reset };
}
