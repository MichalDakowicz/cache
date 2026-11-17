// React Native's OkHttp client keeps a 10 MB disk cache (cacheDir/http-cache) that can hold note
// responses unencrypted. This registers a client factory without a cache; it keeps React Native's
// cookie jar and its no-timeout defaults (the app sets its own timeouts).
const { withMainApplication } = require('expo/config-plugins');

const MARK = '// cache-no-http-cache';

module.exports = function withNoHttpCache(config) {
  return withMainApplication(config, (c) => {
    const src = c.modResults.contents;
    if (src.includes(MARK)) return c;
    if (!/super\.onCreate\(\)/.test(src)) throw new Error('withNoHttpCache: onCreate not found');
    c.modResults.contents = src.replace(
      /super\.onCreate\(\)/,
      `super.onCreate()
    ${MARK}
    com.facebook.react.modules.network.OkHttpClientProvider.setOkHttpClientFactory(
      com.facebook.react.modules.network.OkHttpClientFactory {
        com.facebook.react.modules.network.OkHttpClientProvider.createClientBuilder().build()
      }
    )`,
    );
    return c;
  });
};
