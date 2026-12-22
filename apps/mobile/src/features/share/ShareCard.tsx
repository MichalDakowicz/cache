import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, KeyboardAvoidingView, Pressable, TextInput, View } from 'react-native';
import { shareIn } from '../../../modules/share-in';
import { shareBody, shareHost } from '../../lib/shareText';
import { caretProps } from '../../theme/caretProps';
import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { easeIn, easeOut, HIDE_MS, SHOW_MS, useCalm } from '../../ui/motion';
import { Pill } from '../../ui/Pill';
import { ToastHost } from '../../ui/Toast';
import { Txt } from '../../ui/Txt';
import { CardPics } from '../images/CardPics';
import { GrowIn } from '../images/GrowIn';

const useStyles = makeStyles(({ c }) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  card: {
    flexShrink: 1,
    marginHorizontal: space.s2,
    padding: space.s4,
    borderRadius: radius.r3,
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.lineHi,
    elevation: 10,
  },
  input: {
    flexShrink: 1,
    minHeight: 72,
    padding: 0,
    fontSize: 14.5,
    lineHeight: 14.5 * 1.6,
    fontFamily: font(400),
    color: c.soft,
    textAlignVertical: 'top',
  },
  short: { minHeight: 40 },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.s2, marginTop: space.s3 },
  foot: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: space.s2,
    marginTop: space.s4,
  },
}));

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
  /** Cancelled: what was kept for the card goes. */
  discard: () => void;
  leaveWithToast: (text: string) => Promise<void>;
}

/** Boards 19, 20 and 57: what was shared, over the sending app. */
export function ShareCard(props: Props) {
  const { text, pictures, busy, saving, change, discard } = props;
  const s = useStyles();
  const { c, scheme } = s.theme;
  const insets = useInsets();
  const calm = useCalm();
  const [typing, setTyping] = useState(false);
  const shown = useRef(new Animated.Value(0)).current;
  const host = shareHost(text);

  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      duration: calm ? 0 : SHOW_MS,
      easing: easeIn,
      useNativeDriver: true,
    }).start();
  }, [calm, shown]);

  useEffect(() => {
    const up = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const down = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      up.remove();
      down.remove();
    };
  }, []);

  const leaving = useRef(false);
  const leave = useRef((then: () => Promise<void>) => {
    if (leaving.current) return;
    leaving.current = true;
    Keyboard.dismiss();
    Animated.timing(shown, {
      toValue: 0,
      duration: HIDE_MS,
      easing: easeOut,
      useNativeDriver: true,
    }).start(() => void then());
  }).current;
  // a save under way is not undone: Close, Cancel and Back wait for it
  const inSave = useRef(saving);
  inSave.current = saving;
  const cancel = useRef(() => {
    if (inSave.current) return;
    discard();
    leave(shareIn.close);
  }).current;
  const save = async () => {
    if (!(await props.save())) return;
    leave(() => props.leaveWithToast('Note saved'));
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
