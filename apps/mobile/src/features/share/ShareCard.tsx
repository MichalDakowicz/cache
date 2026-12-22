import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { shareIn } from '../../../modules/share-in';
import { leaveCard } from '../../lib/leaveCard';
import { shareBody, shareHost } from '../../lib/shareText';
import { isForeground, onAppState } from '../../native/appState';
import { caretProps } from '../../theme/caretProps';
import { space } from '../../theme/theme';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { Pill } from '../../ui/Pill';
import { toast, ToastHost } from '../../ui/Toast';
import { Txt } from '../../ui/Txt';
import { CardPics } from '../images/CardPics';
import { GrowIn } from '../images/GrowIn';
import { useShareCardStyles } from './shareCardStyles';

interface Props {
  text: string;
  /** The pictures kept so far, in the order they were shared. */
  pictures: string[];
  /** Pictures are still being kept, or the note is being saved. */
  busy: boolean;
  saving: boolean;
  change: (text: string) => void;
  /** Resolves to whether the card may leave. */
  save: () => Promise<boolean>;
  round: number;
  current: (round: number) => boolean;
  /** Cancelled: what was kept for the card goes. */
  discard: () => void;
  leaveWithToast: (text: string) => Promise<void>;
}

/** Boards 19, 20 and 57: what was shared, over the sending app. */
export function ShareCard(props: Props) {
  const { text, pictures, busy, saving, change, discard } = props;
  const s = useShareCardStyles();
  const { c, scheme } = s.theme;
  const insets = useInsets();
  const calm = useCalm();
  const [typing, setTyping] = useState(false);
  const shown = useRef(new Animated.Value(0)).current;
  const host = shareHost(text);

  const leaving = useRef(false);
  const field = useRef<TextInputInstance>(null);
  const firstRound = useRef(props.round);
  // Also for a share that follows a finished card: the same field, so it never loses the focus
  // to a card being built over it
  useEffect(() => {
    leaving.current = false;
    Animated.timing(shown, {
      toValue: 1,
      duration: calm ? 0 : SHOW_MS,
      easing: easeIn,
      useNativeDriver: true,
    }).start();
    if (props.round !== firstRound.current) field.current?.focus();
  }, [calm, shown, props.round]);

  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);

  const still = useRef(calm);
  still.current = calm;
  const leave = useRef((then: () => Promise<void>) => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    leaveCard(
      (end) =>
        Animated.timing(shown, {
          toValue: 0,
          duration: still.current ? 0 : HIDE_MS,
          easing: easeOut,
          useNativeDriver: true,
        }).start(end),
      () => void then(),
      { isForeground, onAppState },
    );
  }).current;
  // a share that came while the card was leaving has its own: the window stays for it
  const last = useRef(props);
  last.current = props;
  const staysFor = (round: number) => () => !last.current.current(round);
  // a save under way is not undone: Close, Cancel and Back wait for it
  const inSave = useRef(saving);
  inSave.current = saving;
  const cancel = useRef(() => {
    if (inSave.current) return;
    const stays = staysFor(last.current.round);
    discard();
    leave(() => (stays() ? Promise.resolve() : shareIn.close()));
  }).current;
  const save = async () => {
    const stays = staysFor(props.round);
    if (!(await props.save())) return;
    leave(() =>
      stays() ? Promise.resolve(toast('Note saved')) : props.leaveWithToast('Note saved'),
    );
  };

  // Android Back, which the window keeps from the app's screens behind it
  useEffect(() => {
    const sub = shareIn.addListener('onBack', cancel);
    return () => sub.remove();
  }, [cancel]);

  const lift = shown.interpolate({ inputRange: [0, 1], outputRange: [space.s6, 0] });

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[s.root, { paddingTop: insets.top + space.s2 }]}
    >
      <Animated.View
        style={[
          s.scrim,
          {
            backgroundColor: '#000',
            opacity: Animated.multiply(shown, scheme === 'dark' ? 0.53 : 0.2),
          },
        ]}
      >
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={cancel} />
      </Animated.View>
      {/* over the card, so neither it nor the keyboard covers a message */}
      <View>
        <ToastHost bottom={space.s2} />
      </View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          s.card,
          {
            marginBottom: typing ? space.s2 : insets.bottom + space.s7,
            opacity: shown,
            transform: [{ translateY: lift }],
          },
        ]}
      >
        {pictures.length ? (
          <GrowIn isNew>
            <CardPics pics={pictures} firstTextPic={null} />
          </GrowIn>
        ) : null}
        <TextInput
          ref={field}
          value={text}
          onChangeText={change}
          multiline
          autoFocus
          placeholder="Write it down…"
          placeholderTextColor={c.faint}
          {...caretProps(c)}
          accessibilityLabel="New note"
          style={[s.input, (host !== null || pictures.length > 0) && s.short]}
        />
        {host !== null ? (
          <View style={s.link}>
            <Icon name="link" size={14} color={c.dim} />
            <Txt size={12} tone="dim" numberOfLines={1}>
              {host}
            </Txt>
          </View>
        ) : null}
        <View style={s.foot}>
          <Pill label="Cancel" variant="ghost" onPress={cancel} />
          <Pill
            label="Save"
            variant="primary"
            disabled={busy || shareBody(text, pictures) === null}
            onPress={() => void save()}
          />
        </View>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
