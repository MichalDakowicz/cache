import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { useInsets } from './insets';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from './motion';
import { createStore, useStore } from '../lib/store';
import { toastLeft } from '../lib/toastLeft';
import { useIsOpen } from '../features/lock/lockStore';
import { onForget } from '../features/sync/forgetHooks';
import { radius, space } from '../theme/theme';
import { makeStyles } from '../theme/useStyles';
import { Txt } from './Txt';

const DEFAULT_SECONDS = 3;

interface ToastAction {
  label: string;
  run: () => void;
}

interface ToastOptions {
  seconds?: number;
  /** Shows an Undo button; called when it is taken. */
  undo?: (() => void) | undefined;
  /** Shows a button with its own label; `undo` is this with the label "Undo". */
  action?: ToastAction | undefined;
}

interface State {
  text: string | null;
  id: number;
  seconds: number;
  /** When it hides (ms). Two hosts can show it (the app's, the image viewer's): one end for both. */
  until: number;
  action: ToastAction | null;
}

const toasts = createStore<State>({
  text: null,
  id: 0,
  seconds: DEFAULT_SECONDS,
  until: 0,
  action: null,
});

onForget(() => toasts.set({ text: null, action: null }));

/** One toast at a time, in one fixed place above the dock; a new one replaces the old. */
export function toast(
  text: string,
  { seconds = DEFAULT_SECONDS, undo, action }: ToastOptions = {},
): void {
  toasts.set({
    text,
    id: toasts.get().id + 1,
    seconds,
    until: Date.now() + seconds * 1000,
    action: action ?? (undo ? { label: 'Undo', run: undo } : null),
  });
}

/** Takes down the toast whose Undo is `undo`, if it is still up: what it would undo is over. */
export function dismissToast(undo: () => void): void {
  if (toasts.get().action?.run === undo) toasts.set({ text: null, action: null });
}

const useStyles = makeStyles(({ c }) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  pill: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingLeft: space.s5,
    paddingRight: space.s5,
    borderRadius: radius.pill,
    overflow: 'hidden',
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 8,
  },
  withAction: { paddingRight: space.s2 },
  action: { height: 44, justifyContent: 'center', paddingHorizontal: space.s4 },
  bar: { position: 'absolute', left: 0, bottom: 0, height: 2, backgroundColor: c.text },
}));

/** `bottom` places it over something else than the dock. */
export function ToastHost({ bottom }: { bottom?: number }) {
  const s = useStyles();
  const insets = useInsets();
  const calm = useCalm();
  const { text, id, seconds, until, action } = useStore(toasts);
  const open = useIsOpen();
  const opacity = useRef(new Animated.Value(0)).current;
  const drain = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!text) return;
    const ms = calm ? 0 : SHOW_MS;
    const left = toastLeft(until, seconds, Date.now());
    Animated.timing(opacity, {
      toValue: 1,
      duration: ms,
      easing: easeIn,
      useNativeDriver: true,
    }).start();
    drain.setValue(left.share);
    Animated.timing(drain, {
      toValue: 0,
      duration: left.ms,
      easing: Easing.linear,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(() => {
      Animated.timing(opacity, {
        toValue: 0,
        duration: calm ? 0 : HIDE_MS,
        easing: easeOut,
        useNativeDriver: true,
      }).start(({ finished }) => finished && toasts.set({ text: null, action: null }));
    }, left.ms);
    return () => clearTimeout(timer);
  }, [id, text, seconds, until, calm, opacity, drain]);

  // a toast belongs to what the owner is looking at: none over the lock, none left for after it
  useEffect(() => {
    if (!open) toasts.set({ text: null, action: null });
  }, [open]);

  if (!text || !open) return null;
  const take = () => {
    const run = action?.run;
    toasts.set({ text: null, action: null });
    run?.();
  };
  return (
    <View pointerEvents="box-none" style={[s.wrap, { bottom: bottom ?? insets.bottom + 100 }]}>
      <Animated.View style={[s.pill, action && s.withAction, { opacity }]}>
        <Txt size={13.5}>{text}</Txt>
        {action ? (
          <Pressable accessibilityRole="button" style={s.action} onPress={take}>
            <Txt size={13.5} weight={500}>
              {action.label}
            </Txt>
          </Pressable>
        ) : null}
        <Animated.View
          pointerEvents="none"
          style={[
            s.bar,
            {
              width: '100%',
              opacity: 0.4,
              transformOrigin: 'left center',
              transform: [{ scaleX: drain }],
            },
          ]}
        />
      </Animated.View>
    </View>
  );
}
