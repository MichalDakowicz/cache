// Every frame from tap to first render is the dark app background (tokens dark `bg`), also on a
// phone set to Light: the window, the Android 12 splash (no icon) and the system bars. The JS
// theme (Settings -> Theme) takes over after launch.
const { withAndroidStyles, withAndroidColors, AndroidConfig } = require('expo/config-plugins');

const BG = '#0A0A0B';

function setItem(style, name, value) {
  style.item = (style.item ?? []).filter((i) => i.$.name !== name);
  style.item.push({ $: { name }, _: value });
}

module.exports = function withDarkLaunch(config) {
  config = withAndroidColors(config, (c) => {
    c.modResults = AndroidConfig.Colors.assignColorValue(c.modResults, {
      name: 'splashscreen_background',
      value: BG,
    });
    c.modResults = AndroidConfig.Colors.assignColorValue(c.modResults, {
      name: 'cache_launch_bg',
      value: BG,
    });
    return c;
  });
  return withAndroidStyles(config, (c) => {
    const styles = c.modResults.resources.style ?? [];
    for (const s of styles) {
      if (s.$.name !== 'AppTheme' && s.$.name !== 'Theme.App.SplashScreen') continue;
      if (s.$.name === 'AppTheme') s.$.parent = 'Theme.AppCompat.NoActionBar';
      setItem(s, 'android:windowBackground', '@color/cache_launch_bg');
      setItem(s, 'android:statusBarColor', '@color/cache_launch_bg');
      setItem(s, 'android:navigationBarColor', '@color/cache_launch_bg');
      setItem(s, 'android:windowLightStatusBar', 'false');
      setItem(s, 'android:windowLightNavigationBar', 'false');
      setItem(s, 'android:enforceNavigationBarContrast', 'false');
      setItem(s, 'android:enforceStatusBarContrast', 'false');
      if (s.$.name === 'Theme.App.SplashScreen') {
        setItem(s, 'android:windowSplashScreenBackground', '@color/cache_launch_bg');
        setItem(s, 'android:windowSplashScreenAnimatedIcon', '@android:color/transparent');
      }
    }
    return c;
  });
};
