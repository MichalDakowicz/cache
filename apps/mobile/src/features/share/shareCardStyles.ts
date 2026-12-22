import { font } from '../../theme/fonts';
import { radius, space } from '../../theme/theme';
import { makeStyles } from '../../theme/useStyles';

export const useShareCardStyles = makeStyles(({ c }) => ({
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
