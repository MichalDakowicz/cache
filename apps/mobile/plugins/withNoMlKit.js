// expo-camera's own plugin switches the barcode scanner off; its document scanner (Google ML Kit
// and Play Services too) has no plugin option, only this Gradle property. With both off the APK
// holds no Google ML Kit, Play Services or datatransport.
const { withAndroidManifest, withGradleProperties } = require('expo/config-plugins');

// expo-camera's manifest still carries an inert ML Kit meta-data tag; remove it from the merge.
const DEPENDENCIES = 'com.google.mlkit.vision.DEPENDENCIES';

module.exports = function withNoMlKit(config) {
  config = withAndroidManifest(config, (c) => {
    const manifest = c.modResults.manifest;
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    const app = manifest.application?.[0];
    if (app) {
      app['meta-data'] = (app['meta-data'] ?? []).filter(
        (m) => m.$['android:name'] !== DEPENDENCIES,
      );
      app['meta-data'].push({ $: { 'android:name': DEPENDENCIES, 'tools:node': 'remove' } });
    }
    return c;
  });
  return withGradleProperties(config, (c) => {
    const key = 'expo.camera.document-scanner-enabled';
    c.modResults = c.modResults.filter((item) => !(item.type === 'property' && item.key === key));
    c.modResults.push({ type: 'property', key, value: 'false' });
    return c;
  });
};
