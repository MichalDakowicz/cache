import type { ReactNode } from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme/theme';

export type IconName =
  | 'note'
  | 'search'
  | 'settings'
  | 'lock'
  | 'qr'
  | 'back'
  | 'chevron'
  | 'eye'
  | 'eye-off'
  | 'link'
  | 'warn'
  | 'check'
  | 'dice'
  | 'refresh'
  | 'plus'
  | 'pin'
  | 'list'
  | 'rows'
  | 'doc'
  | 'copy'
  | 'more'
  | 'tag'
  | 'archive'
  | 'trash'
  | 'workspace'
  | 'folder'
  | 'edit'
  | 'close'
  | 'image'
  | 'camera'
  | 'upload'
  | 'download'
  | 'key'
  | 'env'
  | 'globe'
  | 'finger';

/** The 24 px grid of the boards, 1.75 stroke; drawn at 14-20 px. */
const SHAPES: Record<IconName, () => ReactNode> = {
  note: () => (
    <>
      <Rect x="5" y="3.5" width="14" height="17" rx="3" />
      <Path d="M9 8.5h6M9 12h6M9 15.5h3.5" />
    </>
  ),
  key: () => (
    <>
      <Circle cx="8" cy="15" r="4" />
      <Path d="m11 12 8.5-8.5M16 7l2.5 2.5" />
    </>
  ),
  env: () => (
    <Path d="M9 4.5H8a2 2 0 0 0-2 2V10a2 2 0 0 1-2 2 2 2 0 0 1 2 2v3.5a2 2 0 0 0 2 2h1M15 4.5h1a2 2 0 0 1 2 2V10a2 2 0 0 0 2 2 2 2 0 0 0-2 2v3.5a2 2 0 0 1-2 2h-1" />
  ),
  globe: () => (
    <>
      <Circle cx="12" cy="12" r="8.5" />
      <Path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
    </>
  ),
  finger: () => (
    <Path d="M6 10.5A6.3 6.3 0 0 1 12 5.5a6.3 6.3 0 0 1 6 5M5.5 14.5v-1M18.5 13v3.5M12 9.5a3.5 3.5 0 0 0-3.5 3.5c0 2.2-.4 3.8-1.4 5.5M12 9.5a3.5 3.5 0 0 1 3.5 3.5c0 2.8.3 4.6 1.4 6.5M12 13c0 3-.4 5-1.5 7" />
  ),
  search: () => (
    <>
      <Circle cx="11" cy="11" r="6.5" />
      <Path d="m16 16 4 4" />
    </>
  ),
  settings: () => (
    <>
      <Path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <Circle cx="15" cy="7" r="2" />
      <Circle cx="9" cy="17" r="2" />
    </>
  ),
  lock: () => (
    <>
      <Rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  qr: () => (
    <>
      <Rect x="4" y="4" width="6" height="6" rx="1.5" />
      <Rect x="14" y="4" width="6" height="6" rx="1.5" />
      <Rect x="4" y="14" width="6" height="6" rx="1.5" />
      <Path d="M14 14h2.5v2.5M20 14v.01M14 20h.01M17 20h3v-3" />
    </>
  ),
  back: () => <Path d="m15 6-6 6 6 6" />,
  chevron: () => <Path d="m9 6 6 6-6 6" />,
  eye: () => (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  'eye-off': () => (
    <>
      <Path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <Circle cx="12" cy="12" r="3" />
      <Path d="m4 4 16 16" />
    </>
  ),
  link: () => (
    <>
      <Path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <Path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  warn: () => (
    <>
      <Path d="M12 4 21 19.5H3z" />
      <Path d="M12 10v4M12 17h.01" />
    </>
  ),
  dice: () => (
    <>
      <Rect x="4" y="4" width="16" height="16" rx="4" />
      <Path d="M9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01" strokeWidth={2.6} />
    </>
  ),
  refresh: () => <Path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4.5V9H15" />,
  plus: () => <Path d="M12 5v14M5 12h14" />,
  pin: () => (
    <>
      <Path d="M9 3.5h6l-1 6.5 3 3H7l3-3z" />
      <Path d="M12 13v7.5" />
    </>
  ),
  list: () => <Path d="m4 7 1.5 1.5L8 6M4 15l1.5 1.5L8 14M11 7.5h9M11 15.5h9" />,
  doc: () => (
    <>
      <Path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" />
      <Path d="M14 3.5V8h4.5M9 13h6M9 16.5h4" />
    </>
  ),
  copy: () => (
    <>
      <Rect x="8.5" y="8.5" width="11" height="11" rx="2.5" />
      <Path d="M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" />
    </>
  ),
  rows: () => <Path d="M4 6.5h16M4 12h16M4 17.5h16" />,
  more: () => <Path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth={3} />,
  tag: () => (
    <>
      <Path d="M3.5 12.5V5A1.5 1.5 0 0 1 5 3.5h7.5l8 8-8 8z" />
      <Circle cx="8" cy="8" r="1.2" />
    </>
  ),
  archive: () => (
    <>
      <Rect x="3.5" y="4.5" width="17" height="4.5" rx="1.5" />
      <Path d="M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4" />
    </>
  ),
  trash: () => <Path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />,
  check: () => <Path d="m5 12.5 4.5 4.5L19 7.5" />,
  workspace: () => (
    <>
      <Path d="m12 4 8 4.2-8 4.2-8-4.2z" />
      <Path d="m4 12.2 8 4.2 8-4.2M4 16.2l8 4.2 8-4.2" />
    </>
  ),
  folder: () => (
    <Path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  ),
  edit: () => (
    <>
      <Path d="M4.5 19.5 5 16 15.5 5.5a2.1 2.1 0 0 1 3 3L8 19z" />
      <Path d="m14 7 3 3" />
    </>
  ),
  close: () => <Path d="m7 7 10 10M17 7 7 17" />,
  image: () => (
    <>
      <Rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <Circle cx="9" cy="10" r="1.75" />
      <Path d="m20.5 15.5-4.5-4.5-9 8.5" />
    </>
  ),
  camera: () => (
    <>
      <Path d="M3.5 9A2.5 2.5 0 0 1 6 6.5h1.5l1.5-2h6l1.5 2H18A2.5 2.5 0 0 1 20.5 9v8.5A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5z" />
      <Circle cx="12" cy="13" r="3.5" />
    </>
  ),
  upload: () => <Path d="M12 15V4M7 9l5-5 5 5M5 20h14" />,
  download: () => <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
};

interface Props {
  name: IconName;
  size?: number;
  color?: string;
}

export function Icon({ name, size = 20, color }: Props) {
  const { c } = useTheme();
  const stroke = color ?? c.dim;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {SHAPES[name]()}
    </Svg>
  );
}
