import { useEffect, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { highlight, resultHint, resultLabel, type SearchResult } from '@cache/core';
import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { withPlace } from '../../lib/placeNames';
import { ACTIONS, offlineNote, resultKey, type SearchAction } from '../../lib/searchEntries';
import { Icon, type IconName } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { Txt } from '../../ui/Txt';
import { noteTouch } from '../lock/activity';
import { isOpen } from '../lock/lockStore';
import { openDoc, openNote } from '../notes/noteNav';
import { ScopeSeg } from '../workspaces/ScopeSeg';
import { useSearch } from './useSearch';
import { caretProps } from '../../theme/caretProps';

const useStyles = makeStyles(({ c, ink }) => ({
  input: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s1,
    marginHorizontal: -space.s2,
    paddingRight: space.s2,
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  group: { paddingTop: space.s3, paddingBottom: space.s1, paddingHorizontal: space.s3 },
  row: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    paddingHorizontal: space.s3,
    borderRadius: radius.r2,
  },
  sel: { backgroundColor: ink(0.08) },
  foot: {
    paddingVertical: space.s2,
    paddingHorizontal: space.s4,
    borderTopWidth: 1,
    borderTopColor: c.line,
    backgroundColor: c.bg,
  },
}));

// the search field would keep the keyboard up over the opened note or doc
const openResult = (r: SearchResult): void => {
  Keyboard.dismiss();
  if (r.kind === 'doc') openDoc(r.id);
  else openNote(r.id);
};

/** Boards 14 and 15: notes by what is typed, then the two actions; offline says exact words. */
export function SearchScreen({
  onBack,
  onAction,
}: {
  onBack: () => void;
  onAction: (action: SearchAction['id']) => void;
}) {
  const s = useStyles();
  const { c } = s.theme;
  const insets = useInsets();
  const [query, setQuery] = useState('');
  const { results, offline, terms, scope, places } = useSearch(query);
  const foot = offlineNote(offline, query);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isOpen()) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const now = Date.now();
  const row = (
    key: string,
    icon: IconName,
    selected: boolean,
    onPress: () => void,
    body: React.ReactNode,
    hint?: string,
  ) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      style={[s.row, selected && s.sel]}
      onPress={onPress}
    >
      <Icon name={icon} size={16} color={c.dim} />
      <View style={{ flex: 1 }}>{body}</View>
      {hint ? (
        <Txt size={12} tone="faint">
          {hint}
        </Txt>
      ) : null}
    </Pressable>
  );

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={{ flex: 1, paddingTop: insets.top, paddingHorizontal: space.s4 }}
    >
      <View style={s.input}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={s.icon}
          onPress={onBack}
        >
          <Icon name="back" />
        </Pressable>
        <TextInput
          autoFocus
          value={query}
          onChangeText={(text) => {
            if (!isOpen()) return;
            noteTouch();
            setQuery(text);
          }}
          returnKeyType="search"
          onSubmitEditing={() => results[0] && openResult(results[0])}
          {...caretProps(c)}
          accessibilityLabel="Search"
          style={{ flex: 1, padding: 0, fontSize: 15, fontFamily: font(400), color: c.text }}
        />
        {query ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear"
            style={s.icon}
            onPress={() => setQuery('')}
          >
            <Icon name="close" />
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingVertical: space.s2 }}
      >
        {scope.multi ? (
          <ScopeSeg choice={scope.choice} inFolder={scope.inFolder} onChoose={scope.set} />
        ) : null}
        {results.length > 0 ? (
          <>
            <Txt size={12} weight={500} tone="dim" style={s.group}>
              Notes
            </Txt>
            {results.map((r, i) =>
              row(
                resultKey(r),
                r.kind === 'doc' ? 'doc' : 'note',
                i === 0,
                () => openResult(r),
                <Txt size={14} tone={i === 0 ? 'text' : 'soft'} numberOfLines={1}>
                  {highlight(resultLabel(r), terms).map((seg, j) => (
                    <Txt key={j} size={14} tone="text" weight={seg.hit ? 600 : 400}>
                      {seg.text}
                    </Txt>
                  ))}
                </Txt>,
                withPlace(resultHint(r, now), places.get(resultKey(r)) ?? ''),
              ),
            )}
          </>
        ) : null}
        <Txt size={12} weight={500} tone="dim" style={s.group}>
          Actions
        </Txt>
        {ACTIONS.map((a) =>
          row(
            a.id,
            a.icon,
            false,
            () => onAction(a.id),
            <Txt size={14} tone="soft">
              {a.label}
            </Txt>,
          ),
        )}
      </ScrollView>
      {foot ? (
        <View style={[s.foot, { marginHorizontal: -space.s4 }]}>
          <Txt size={12} tone="faint" align="right">
            {foot}
          </Txt>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
