import { Pressable, ScrollView, View } from 'react-native';
import type { Cell } from '@cache/core';
import { splitTitle } from '@cache/core';
import { space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';
import { Icon } from '../../ui/Icon';
import { useInsets } from '../../ui/insets';
import { Pill } from '../../ui/Pill';
import { Txt } from '../../ui/Txt';
import { ConflictRow } from './ConflictRow';
import type { SplitData } from './useSplit';

const useStyles = makeStyles(({ c }) => ({
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.s2 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  acts: {
    gap: space.s1,
    paddingTop: space.s3,
    paddingHorizontal: space.s4,
    backgroundColor: c.bg,
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  sides: { flexDirection: 'row' },
}));

function Side({ head, cells, data }: { head: string; cells: Cell[]; data: SplitData }) {
  return (
    <View style={{ marginTop: space.s5 }}>
      <Txt size={12} weight={500} tone="dim" style={{ marginBottom: space.s1 }}>
        {head}
      </Txt>
      {cells.map((cell, i) => (
        <ConflictRow
          key={i}
          cell={cell}
          who={head}
          off={cell.pick !== null && data.excluded.has(cell.pick)}
          onToggle={data.onToggle}
        />
      ))}
    </View>
  );
}

/**
 * Board 18: the open note while its two versions wait for a choice. This phone's lines above the
 * other device's, changed lines tinted and tappable, the choices pinned at the bottom.
 */
export function ConflictView({ data, onBack }: { data: SplitData; onBack: () => void }) {
  const s = useStyles();
  const insets = useInsets();
  return (
    <View style={{ flex: 1, paddingTop: insets.top }}>
      <View style={s.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={s.icon}
          onPress={onBack}
        >
          <Icon name="back" />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: space.s4, paddingBottom: space.s6 }}>
        <Txt size={20} weight={600} heading accessibilityRole="header">
          {splitTitle}
        </Txt>
        <Txt size={13.5} tone="dim" lh={1.55} style={{ marginTop: space.s2 }}>
          {data.sub}
        </Txt>
        <Side head={data.heads.mine} cells={data.mine} data={data} />
        <Side head={data.heads.other} cells={data.theirs} data={data} />
      </ScrollView>
      <View style={[s.acts, { paddingBottom: insets.bottom + space.s4 }]}>
        <View style={s.sides}>
          <Pill
            label={data.keepMine}
            variant="ghost"
            onPress={data.onKeepMine}
            style={{ flex: 1 }}
          />
          <Pill
            label={data.keepOther}
            variant="ghost"
            onPress={data.onKeepOther}
            style={{ flex: 1 }}
          />
        </View>
        <Pill label={data.primary} variant="primary" size="lg" block onPress={data.onPrimary} />
      </View>
    </View>
  );
}
