// The app switcher's thumbnail would show a note. From Android 13 the system can be told not to
// take one (the card shows the window background instead). This is not FLAG_SECURE: screenshots and
// screen recording inside Cache stay allowed. The JS cover (src/ui/AppCover.tsx) covers older phones.
const { withMainActivity } = require('expo/config-plugins');

const MARK = '// cache-no-recents-thumbnail';

module.exports = function withNoRecentsThumbnail(config) {
  return withMainActivity(config, (c) => {
    const src = c.modResults.contents;
    if (src.includes(MARK)) return c;
    if (!/super\.onCreate\(null\)/.test(src))
      throw new Error('withNoRecentsThumbnail: onCreate not found');
    c.modResults.contents = src.replace(
      /super\.onCreate\(null\)/,
      `super.onCreate(null)
    ${MARK}
    if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)`,
    );
    return c;
  });
};
